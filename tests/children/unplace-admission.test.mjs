import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.window = new EventTarget();

const { axiosClient } = await import('@/services/http/axiosClient');
const { childrenApi } = await import('@/services/children/api/childrenApi');
const { readDb, resetDb, writeDb } = await import('@/mocks/mockDatabase');
const { childrenMockRepository: children, ensureChildRecordsSeeded } = await import('@/services/children/mock/childrenMockRepository');
const { canUnplaceAdmission } = await import('@/utils/children/childrenPermissions');

/*
 * Bỏ xếp lớp (user chốt 2026-12-20): trẻ Sắp nhập học đã có lớp dự kiến về Chờ xếp lớp, đăng ký năm sau giữ nguyên (CHD-11).
 * Dùng API xếp lớp năm học mới sẵn có, chỉ gửi đăng ký của trẻ này.
 */
const PRINCIPAL = { id: 'u_hung', role: 'PRINCIPAL', campusId: 'c1' };
const TEACHER = { id: 'u_gv', role: 'TEACHER', campusId: 'c1' };
const planned = {
  id: 'k1',
  status: 'PENDING_PLACEMENT',
  campusId: 'c1',
  plannedAdmission: {
    schoolYearId: '6',
    campusId: 'c1',
    classId: '70',
    className: 'Lớp năm sau',
    startDate: '2027-09-06',
    status: 'PLACED',
  },
};
const vicePrincipal = (codes, campusId = '1') => ({
  id: '9',
  role: 'VICE_PRINCIPAL',
  campusId,
  locationIds: [campusId],
  bePermissions: codes,
});

beforeEach(() => {
  resetDb();
  ensureChildRecordsSeeded();
});

test('quyền: chỉ trẻ Sắp nhập học đã có lớp dự kiến, theo quyền xếp lớp năm học mới', () => {
  assert.equal(canUnplaceAdmission(planned, PRINCIPAL), true);
  assert.equal(canUnplaceAdmission(planned, TEACHER), false);
  assert.equal(canUnplaceAdmission({ ...planned, plannedAdmission: null }, PRINCIPAL), false);
  assert.equal(canUnplaceAdmission({ ...planned, plannedAdmission: { ...planned.plannedAdmission, classId: null } }, PRINCIPAL), false);
  assert.equal(canUnplaceAdmission(planned, vicePrincipal(['CHILD_ENROLL', 'CHILD_PLACEMENT'])), false);
});

const stubPlacements = (newAdmissions) => {
  const calls = [];
  axiosClient.defaults.adapter = async (config) => {
    calls.push({ method: config.method, url: config.url, body: config.data ? JSON.parse(config.data) : null });
    const data = config.method === 'get' ? { newAdmissions } : 1;
    return { data: { code: 200, desc: 'ok', data }, status: 200, statusText: 'OK', headers: {}, config };
  };
  return calls;
};

test('API: tìm đăng ký của trẻ rồi lưu lớp trống, không gửi trẻ khác', async () => {
  const calls = stubPlacements([
    { admissionId: 80, childId: 12, targetClassId: 70 },
    { admissionId: 81, childId: 11, targetClassId: 70 },
  ]);
  await childrenApi.unplaceAdmission('11', '6');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    ['get /school-years/6/placements', 'put /school-years/6/placements'],
  );
  assert.deepEqual(calls[1].body, { items: [], newAdmissions: [{ admissionId: 81, toClassId: null }] });
});

test('API: trẻ không còn đăng ký trong năm ⇒ 409, không lưu', async () => {
  const calls = stubPlacements([{ admissionId: 80, childId: 12, targetClassId: 70 }]);
  await assert.rejects(childrenApi.unplaceAdmission('11', '6'), (err) => err.status === 409);
  assert.equal(calls.length, 1);
});

test('mock: đăng ký về PENDING, giữ năm và ngày vào học; giáo viên bị chặn', async () => {
  const child = readDb().children.find((c) => c.campusId === 'c1' && c.status !== 'LEFT');
  const admission = {
    id: 'adm1',
    childId: child.id,
    schoolYearId: '2027-2028',
    campusId: 'c1',
    classId: 'x',
    startDate: '2027-09-06',
    status: 'PLACED',
  };
  writeDb((d) => {
    d.plannedAdmissions = [admission];
  });
  await assert.rejects(children.unplaceAdmission(child.id, '2027-2028', TEACHER), (err) => err.status === 403);
  await children.unplaceAdmission(child.id, '2027-2028', PRINCIPAL);
  assert.deepEqual(readDb().plannedAdmissions, [{ ...admission, classId: null, status: 'PENDING' }]);
  await assert.rejects(children.unplaceAdmission(child.id, '2027-2028', PRINCIPAL), (err) => err.status === 409);
});

test('danh sách: nút "Bỏ xếp lớp" ẩn khi năm chỉ xem, mở hộp xác nhận', () => {
  const src = readFileSync('src/pages/children/ChildrenListPage.jsx', 'utf8');
  assert.match(src, /!yearLocked &&\s*canUnplaceAdmission\(c, user\) && \{\s*label: 'Bỏ xếp lớp'/);
  assert.match(src, /<UnplaceAdmissionModal/);
});
