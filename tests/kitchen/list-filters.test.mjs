import assert from 'node:assert/strict';
import { test } from 'node:test';

const { matchesKeyword, overlapsRange, filterForecasts, filterReceiptsByKeyword, filterShortfalls, clampPage } = await import(
  '@/utils/kitchen/listFilters'
);

test('matchesKeyword bỏ dấu, không phân biệt hoa thường', () => {
  assert.equal(matchesKeyword('Rau muống', 'rau muong'), true);
  assert.equal(matchesKeyword('Thịt lợn', 'ga'), false);
  assert.equal(matchesKeyword('bất kỳ', ''), true);
  assert.equal(matchesKeyword(null, 'a'), false);
});

test('overlapsRange tính chạm mép là giao, bỏ trống thì không chặn', () => {
  assert.equal(overlapsRange('2026-12-01', '2026-12-05', '2026-12-05', ''), true);
  assert.equal(overlapsRange('2026-12-01', '2026-12-05', '', '2026-12-01'), true);
  assert.equal(overlapsRange('2026-12-01', '2026-12-05', '2026-12-06', '2026-12-10'), false);
  assert.equal(overlapsRange('2026-12-01', '2026-12-05', '', ''), true);
});

test('filterForecasts theo trạng thái, bỏ bản current null khi đang lọc trạng thái', () => {
  const rows = [
    { id: 1, current: true, periodFrom: '2026-12-01', periodTo: '2026-12-05' },
    { id: 2, current: false, periodFrom: '2026-11-24', periodTo: '2026-11-28' },
    { id: 3, current: null, periodFrom: '2026-11-17', periodTo: '2026-11-21' },
  ];
  assert.deepEqual(
    filterForecasts(rows, { state: 'current' }).map((r) => r.id),
    [1],
  );
  assert.deepEqual(
    filterForecasts(rows, { state: 'replaced' }).map((r) => r.id),
    [2],
  );
  assert.deepEqual(
    filterForecasts(rows, {}).map((r) => r.id),
    [1, 2, 3],
  );
  assert.deepEqual(
    filterForecasts(rows, { from: '2026-11-28', to: '2026-12-01' }).map((r) => r.id),
    [1, 2],
  );
  assert.deepEqual(filterForecasts(null, {}), []);
});

test('filterReceiptsByKeyword lọc theo tên nhà cung cấp', () => {
  const rows = [
    { id: 1, supplierName: 'Công ty Hòa Bình' },
    { id: 2, supplierName: null },
  ];
  assert.deepEqual(
    filterReceiptsByKeyword(rows, 'hoa binh').map((r) => r.id),
    [1],
  );
  assert.equal(filterReceiptsByKeyword(rows, '').length, 2);
});

test('filterShortfalls lọc theo tên thực phẩm và ngày ăn', () => {
  const rows = [
    { mealDate: '2026-12-02', food: { name: 'Gạo tẻ' } },
    { mealDate: '2026-12-09', food: { name: 'Đường' } },
  ];
  assert.equal(filterShortfalls(rows, { q: 'gao' }).length, 1);
  assert.equal(filterShortfalls(rows, { from: '2026-12-03' }).length, 1);
  assert.equal(filterShortfalls(rows, { to: '2026-12-02' }).length, 1);
  assert.equal(filterShortfalls(rows, {}).length, 2);
});

test('clampPage kẹp trang về khoảng hợp lệ', () => {
  assert.equal(clampPage(3, 16, 8), 2);
  assert.equal(clampPage(5, 0, 8), 1);
  assert.equal(clampPage(0, 10, 8), 1);
  assert.equal(clampPage(2, 9, 8), 2);
});

test('danh sách bản dự trù truyền pageSize cho DataTable để sang được trang 2', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/kitchen/FreshForecastList.jsx', 'utf8');
  // DataTable thiếu pageSize thì tính tổng trang = 1 và kéo mọi trang về trang 1
  assert.match(source, /<DataTable[\s\S]*?pageSize=\{DEFAULT_PAGE_SIZE\}[\s\S]*?\/>/);
});

test('phiếu nhập của nhà cung cấp truyền pageSize cho DataTable để sang được trang 2', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/kitchen/SupplierReceiptsCard.jsx', 'utf8');
  assert.match(source, /<DataTable[\s\S]*?pageSize=\{DEFAULT_PAGE_SIZE\}[\s\S]*?\/>/);
});
