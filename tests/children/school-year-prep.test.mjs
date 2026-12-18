import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  resolveIntakeYear,
  lockedYearMessage,
  lockedYearOf,
  preparingYearOf,
} from '@/utils/schoolYearPrep';

/* Ngày mở chuẩn bị của năm học sắp diễn ra (BE G94-180, CFG-YR-05, CHD-11, CHD-12): hàm thuần xét năm khóa, năm tiếp nhận. */
const active = { id: '2026-2027', label: '2026 - 2027', startDate: '2026-09-01', endDate: '2027-05-31', status: 'ACTIVE', preparing: false, prepDate: '2026-07-15' };
const locked = { id: '2027-2028', label: '2027 - 2028', startDate: '2027-09-01', endDate: '2028-05-31', status: 'PLANNED', preparing: false, prepDate: '2027-08-01' };
const preparing = { ...locked, preparing: true };
const noPrepDate = { id: '2028-2029', label: '2028 - 2029', status: 'PLANNED', preparing: false, prepDate: null };

test('CHD-12: năm sau chưa tới ngày mở chuẩn bị là năm bị khóa', () => {
  const years = [active, locked];
  assert.equal(lockedYearOf(years, '2027-2028'), locked);
  assert.equal(preparingYearOf(years, '2027-2028'), null);
  assert.equal(lockedYearOf(years, '2026-2027'), null);
});

test('CHD-11: năm sau đang chuẩn bị mở tiếp nhận', () => {
  assert.equal(preparingYearOf([active, preparing], '2027-2028'), preparing);
  assert.equal(lockedYearOf([active, preparing], '2027-2028'), null);
});

test('tiếp nhận dùng năm còn hạn, chờ qua khoảng trống rồi dùng năm mở chuẩn bị', () => {
  assert.equal(resolveIntakeYear([locked, active], '2027-05-31'), active);
  assert.equal(resolveIntakeYear([active, locked], '2027-06-01'), null);
  assert.equal(resolveIntakeYear([active, preparing], '2027-08-01'), preparing);
  assert.equal(resolveIntakeYear([preparing, active], '2027-08-01'), preparing);
  assert.equal(resolveIntakeYear([], '2027-08-01'), null);
  assert.equal(resolveIntakeYear([{ ...active, status: 'CLOSED' }], '2027-04-01'), null);
  assert.equal(resolveIntakeYear([preparing], '2028-06-01'), null);
});

test('chỉ xét năm sắp diễn ra gần nhất như API tiếp nhận', () => {
  const later = { ...preparing, id: '2028-2029', startDate: '2028-09-01', endDate: '2029-05-31' };
  assert.equal(resolveIntakeYear([later, locked], '2027-08-01'), null);
  assert.equal(resolveIntakeYear([later, preparing], '2027-08-01'), preparing);
});

test('năm không có prepDate coi như chưa mở', () => {
  const years = [active, noPrepDate];
  assert.equal(lockedYearOf(years, '2028-2029'), noPrepDate);
  assert.equal(resolveIntakeYear(years, '2027-06-01'), null);
  assert.equal(lockedYearMessage(noPrepDate), 'Năm học 2028 - 2029 chưa tới ngày mở chuẩn bị – chỉ xem.');
});

test('lockedYearMessage ghi ngày mở chuẩn bị dd/mm/yyyy', () => {
  assert.equal(lockedYearMessage(locked), 'Năm học 2027 - 2028 mở chuẩn bị từ 01/08/2027 – chỉ xem.');
});
