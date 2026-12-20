import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  clear: () => storage.clear(),
};
globalThis.window = new EventTarget();

const { PLACEMENT_TAB, placementTabOf, placementClassOf, placementClassOptions, placementList, placementScope } = await import(
  '@/utils/children/placementTabs'
);

/*
 * G94-180 (user chốt 21/12/2026): màn Xếp lớp có 3 tab Chờ xếp lớp / Đã có lớp dự kiến / Chuyển lớp.
 * PHT chỉ thấy trẻ điểm trường mình được xếp lớp; Hiệu trưởng lọc Điểm trường + Lớp, PHT lọc Lớp.
 */
const waiting = { id: 'w1', fullName: 'Phạm Đức Hiếu', code: 'HS1', status: 'PENDING_PLACEMENT', campusId: 'c2' };
const scheduled = {
  id: 's1',
  fullName: 'Hoàng Văn Hải',
  code: 'HS2',
  status: 'ACTIVE',
  campusId: 'c1',
  classId: 'la1',
  className: 'Lớp Lá 1',
  nextClass: { classId: 'la1', className: 'Lớp Lá 1', from: '2026-12-30' },
};
const studying = { id: 'a1', fullName: 'Trần An', code: 'HS3', status: 'ACTIVE', campusId: 'c1', classId: 'la2', className: 'Lớp Lá 2' };
const moving = {
  id: 'a2',
  fullName: 'Lê Bình',
  code: 'HS4',
  status: 'ACTIVE',
  campusId: 'c2',
  classId: 'mam1',
  className: 'Lớp Mầm 1',
  nextClass: { classId: 'la2', className: 'Lớp Lá 2', from: '2027-01-04' },
};
const left = { id: 'l1', fullName: 'Đã nghỉ', code: 'HS5', status: 'LEFT', campusId: 'c1' };
const all = [waiting, scheduled, studying, moving, left];

test('chia tab: chờ xếp lớp, lớp chưa bắt đầu, đang học (kể cả có lịch chuyển)', () => {
  assert.equal(placementTabOf(waiting), PLACEMENT_TAB.WAITING);
  assert.equal(placementTabOf(scheduled), PLACEMENT_TAB.SCHEDULED);
  assert.equal(placementTabOf(studying), PLACEMENT_TAB.TRANSFER);
  assert.equal(placementTabOf(moving), PLACEMENT_TAB.TRANSFER);
  assert.equal(placementTabOf(left), null);
});

test('lớp để lọc: lớp dự kiến ở tab Đã có lớp dự kiến, lớp đang học ở tab Chuyển lớp', () => {
  assert.deepEqual(placementClassOf(scheduled), { id: 'la1', name: 'Lớp Lá 1', campusId: 'c1' });
  assert.deepEqual(placementClassOf(moving), { id: 'mam1', name: 'Lớp Mầm 1', campusId: 'c2' });
  assert.equal(placementClassOf(waiting), null);
});

test('phạm vi: PHT chỉ giữ trẻ mình xếp được, Hiệu trưởng giữ cả trường', () => {
  const vp = {
    id: 'u_vp',
    role: 'VICE_PRINCIPAL',
    bePermissions: ['CHILD_PLACEMENT'],
    bePermissionScopes: { CHILD_PLACEMENT: ['c1'] },
    locationIds: ['c1'],
  };
  const principal = { id: 'u_ht', role: 'PRINCIPAL', bePermissions: ['CHILD_PLACEMENT'], locationIds: [] };
  const canPlace = (c, user) => user.role === 'PRINCIPAL' || (c.campusId === 'c1' && c.status !== 'LEFT');
  assert.deepEqual(
    placementScope(all, vp, canPlace).map((c) => c.id),
    ['s1', 'a1'],
  );
  assert.equal(placementScope(all, principal, canPlace).length, 5);
});

test('danh sách theo tab, từ khóa, điểm trường, lớp; trẻ tới ngày đi học chưa có lớp lên đầu', () => {
  const due = { ...waiting, id: 'w2', fullName: 'Vương Chi', campusId: 'c1', startDue: true };
  const rows = [waiting, due, scheduled, studying, moving];
  assert.deepEqual(
    placementList(rows, { tab: PLACEMENT_TAB.WAITING }).map((c) => c.id),
    ['w2', 'w1'],
  );
  assert.deepEqual(
    placementList(rows, { tab: PLACEMENT_TAB.WAITING, campusId: 'c2' }).map((c) => c.id),
    ['w1'],
  );
  assert.deepEqual(
    placementList(rows, { tab: PLACEMENT_TAB.TRANSFER }).map((c) => c.id),
    ['a1', 'a2'],
  );
  assert.deepEqual(
    placementList(rows, { tab: PLACEMENT_TAB.TRANSFER, classId: 'mam1' }).map((c) => c.id),
    ['a2'],
  );
  assert.deepEqual(
    placementList(rows, { tab: PLACEMENT_TAB.SCHEDULED, keyword: 'hai' }).map((c) => c.id),
    ['s1'],
  );
  assert.deepEqual(placementList(rows, { tab: PLACEMENT_TAB.SCHEDULED, classId: 'la2' }), []);
});

test('ô Lớp: lớp của các trẻ trong tab, theo điểm trường đang chọn, không trùng, xếp theo tên', () => {
  const rows = [scheduled, studying, moving, { ...studying, id: 'a3' }];
  assert.deepEqual(
    placementClassOptions(rows, { tab: PLACEMENT_TAB.TRANSFER }).map((c) => c.id),
    ['la2', 'mam1'],
  );
  assert.deepEqual(
    placementClassOptions(rows, { tab: PLACEMENT_TAB.TRANSFER, campusId: 'c2' }).map((c) => c.id),
    ['mam1'],
  );
  assert.deepEqual(
    placementClassOptions(rows, { tab: PLACEMENT_TAB.SCHEDULED }).map((c) => c.id),
    ['la1'],
  );
  assert.deepEqual(placementClassOptions([waiting], { tab: PLACEMENT_TAB.WAITING }), []);
});

test('màn Xếp lớp: 3 tab, lọc trong phạm vi xếp lớp, HT có ô Điểm trường, ô Lớp trừ tab Chờ xếp lớp', () => {
  const src = readFileSync('src/pages/children/ClassPlacementPage.jsx', 'utf8');
  const tabs = readFileSync('src/utils/children/placementTabs.js', 'utf8');
  assert.match(tabs, /'Chờ xếp lớp'/);
  assert.match(tabs, /'Đã có lớp dự kiến'/);
  assert.match(tabs, /'Chuyển lớp'/);
  assert.match(src, /placementScope\(children, user, canPlaceChild\)/);
  assert.match(src, /\{isPrincipal\(user\) && \(\s*<CampusFilter/);
  assert.match(src, /tab !== PLACEMENT_TAB\.WAITING && \(/);
  assert.match(src, /changeTab\(placementTabOf\(selected\) \|\| PLACEMENT_TAB\.TRANSFER\)/);
});
