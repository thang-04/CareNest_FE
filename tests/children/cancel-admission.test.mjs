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

const { canCancelAdmission, canWithdrawChild } = await import('@/utils/children/childrenPermissions');

/*
 * Hủy nhập học (user chốt 2026-12-18): trẻ Sắp nhập học không vào học nữa ⇒ HT/PHT hủy (cho nghỉ hôm nay qua API sẵn có),
 * giữ hồ sơ; làm được cả khi năm sắp diễn ra chưa mở chuẩn bị (màn chỉ xem).
 */
const PRINCIPAL = { id: 'u_hung', role: 'PRINCIPAL', campusId: 'c1' };
const TEACHER = { id: 'u_gv', role: 'TEACHER', campusId: 'c1' };
const planned = {
  id: 'k1',
  status: 'PENDING_PLACEMENT',
  campusId: 'c1',
  plannedAdmission: { schoolYearId: 3, startDate: '2027-09-01' },
};
const listSrc = readFileSync('src/pages/children/ChildrenListPage.jsx', 'utf8');
const profileSrc = readFileSync('src/pages/children/ChildProfilePage.jsx', 'utf8');
const modalSrc = readFileSync('src/components/children/CancelAdmissionModal.jsx', 'utf8');

test('quyền: chỉ trẻ Sắp nhập học, cùng quyền Cho nghỉ học, không khi đã có lịch nghỉ', () => {
  assert.equal(canWithdrawChild(planned, PRINCIPAL), true);
  assert.equal(canCancelAdmission(planned, PRINCIPAL), true);
  assert.equal(canCancelAdmission(planned, TEACHER), false);
  assert.equal(canCancelAdmission({ ...planned, plannedAdmission: null }, PRINCIPAL), false);
  assert.equal(canCancelAdmission({ ...planned, scheduledLeaveOn: '2027-01-04' }, PRINCIPAL), false);
  assert.equal(canCancelAdmission({ ...planned, status: 'LEFT' }, PRINCIPAL), false);
});

test('danh sách: năm sắp diễn ra chưa mở chuẩn bị vẫn có cột thao tác, chỉ còn "Hủy nhập học"', () => {
  assert.match(listSrc, /const showActions = !isTeacherRole\(user\) && \(!yearLocked \|\| !!prepLocked\);/);
  assert.match(listSrc, /canCancelAdmission\(c, user\) && \{\s*label: 'Hủy nhập học'/);
  assert.match(listSrc, /!yearLocked && canEditChild\(c, user\)/);
  assert.match(listSrc, /!yearLocked &&\s*!canCancelAdmission\(c, user\) &&\s*canWithdrawChild\(c, user\)/);
  assert.match(listSrc, /<CancelAdmissionModal/);
});

test('hồ sơ: nút "Hủy nhập học" trong khung Sắp nhập học, không phụ thuộc khóa năm', () => {
  assert.match(profileSrc, /\{canCancelAdmission\(child, user\) && \(/);
  assert.match(profileSrc, /<CancelAdmissionModal child=\{child\}/);
});

test('hộp hủy: nghỉ từ hôm nay theo giờ BE, lý do bắt buộc, dùng API cho nghỉ học', () => {
  assert.match(modalSrc, /withdrawChild\(child\.id, \{ leftAt: options\.today, reason: reason\.trim\(\) \}, user\)/);
  assert.match(modalSrc, /'Nhập lý do hủy nhập học'/);
  assert.match(modalSrc, /confirmDisabled=\{loading \|\| !!error \|\| !options \|\| blocked\}/);
});
