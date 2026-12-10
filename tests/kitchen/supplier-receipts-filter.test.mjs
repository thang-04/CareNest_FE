import assert from 'node:assert/strict';
import { test } from 'node:test';

const { filterSupplierReceipts, hasSupplierReceiptFilters, EMPTY_SUPPLIER_RECEIPT_FILTERS } = await import(
  '@/utils/kitchen/supplierReceipts'
);

const rows = [
  { id: '1', campusId: '1', date: '2026-08-31', status: 'CONFIRMED' },
  { id: '2', campusId: '2', date: '2026-11-23', status: 'CANCELLED' },
  { id: '3', campusId: '1', date: '2026-11-25', status: 'DRAFT' },
  { id: '4', campusId: '2', date: '2026-12-11', status: 'DRAFT' },
];
const ids = (list) => list.map((r) => r.id);

test('Chi tiết NCC: bộ lọc trống giữ mọi phiếu', () => {
  assert.deepEqual(ids(filterSupplierReceipts(rows, EMPTY_SUPPLIER_RECEIPT_FILTERS)), ['1', '2', '3', '4']);
  assert.equal(hasSupplierReceiptFilters(EMPTY_SUPPLIER_RECEIPT_FILTERS), false);
});

test('Chi tiết NCC: lọc trạng thái, điểm trường (id số hay chuỗi) và khoảng ngày tính cả hai đầu', () => {
  assert.deepEqual(ids(filterSupplierReceipts(rows, { status: 'DRAFT' })), ['3', '4']);
  assert.deepEqual(ids(filterSupplierReceipts(rows, { campusId: 2 })), ['2', '4']);
  assert.deepEqual(ids(filterSupplierReceipts(rows, { from: '2026-11-23', to: '2026-11-25' })), ['2', '3']);
  assert.deepEqual(ids(filterSupplierReceipts(rows, { status: 'DRAFT', campusId: '1', from: '2026-11-01' })), ['3']);
  assert.equal(hasSupplierReceiptFilters({ ...EMPTY_SUPPLIER_RECEIPT_FILTERS, to: '2026-12-01' }), true);
});
