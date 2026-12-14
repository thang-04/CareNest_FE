import assert from 'node:assert/strict';
import { test } from 'node:test';

const { diffCells, linesWithDiffs, changedLines, adjustmentBySupplier, adjustmentSummary, UNASSIGNED_SUPPLIER } = await import(
  '@/utils/kitchen/forecastDiffs'
);

const FISH = { id: '1', name: 'Cá basa', purchaseUnit: 'kg' };
const VEG = { id: '2', name: 'Cải ngọt', purchaseUnit: 'kg' };
const EGG = { id: '3', name: 'Trứng gà', purchaseUnit: 'quả' };
const diff = (food, date, ordered, needed) => ({
  date,
  food,
  purchaseOrdered: ordered,
  purchaseNeeded: needed,
  purchaseDiff: needed - ordered,
});
const forecast = {
  lines: [
    { food: FISH, supplierId: '10', supplierName: 'Thủy sản Minh Thu', byDate: [{ date: '2026-12-16', supplierId: '10' }] },
    {
      food: VEG,
      supplierId: '20',
      supplierName: 'HTX Rau Đường An',
      byDate: [
        { date: '2026-12-16', supplierId: '20' },
        { date: '2026-12-17', supplierId: '10' },
      ],
    },
  ],
  supplierDiffs: [
    diff(VEG, '2026-12-16', 5.5, 5.2),
    diff(FISH, '2026-12-16', 6, 6.6),
    diff(VEG, '2026-12-17', 4, 4.5),
    diff(EGG, '2026-12-17', 0, 30),
  ],
};

test('diffCells indexes diffs by food and date', () => {
  const cells = diffCells(forecast.supplierDiffs);
  assert.equal(cells.get('1|2026-12-16').purchaseNeeded, 6.6);
  assert.equal(cells.get('2|2026-12-17').purchaseDiff, 0.5);
  assert.equal(cells.get('1|2026-12-17'), undefined);
});

test('linesWithDiffs adds food missing from confirmed lines', () => {
  const lines = linesWithDiffs(forecast);
  assert.deepEqual(
    lines.map((l) => l.food.id),
    ['1', '2', '3'],
  );
  assert.deepEqual(lines[2], { food: EGG, purchaseTotal: 0, byDate: [], supplierId: null, supplierName: null });
});

test('changedLines keeps changed lines sorted by supplier then food', () => {
  assert.deepEqual(
    changedLines(forecast).map((l) => l.food.name),
    ['Trứng gà', 'Cải ngọt', 'Cá basa'],
  );
});

test('groups by supplier of the day', () => {
  const groups = adjustmentBySupplier(forecast);
  assert.deepEqual(
    groups.map((g) => g.name),
    [UNASSIGNED_SUPPLIER, 'HTX Rau Đường An', 'Thủy sản Minh Thu'],
  );
  assert.deepEqual(
    groups[2].rows.map((r) => `${r.date} ${r.food.name}`),
    ['2026-12-16 Cá basa', '2026-12-17 Cải ngọt'],
  );
  assert.deepEqual(adjustmentSummary(groups), { foodCount: 3, supplierCount: 3 });
});

// Ngày được cấp bởi NCC 30 (không phải NCC chính 20 của dòng): không được mang tên NCC 20
const substitute = {
  lines: [
    {
      food: VEG,
      supplierId: '20',
      supplierName: 'HTX Rau Đường An',
      byDate: [{ date: '2026-12-18', supplierId: '30' }],
    },
  ],
  supplierDiffs: [diff(VEG, '2026-12-18', 1, 2)],
};

test('day supplier not on the line is not labelled with the line supplier', () => {
  const groups = adjustmentBySupplier(substitute);
  assert.deepEqual(
    groups.map((g) => g.name),
    [UNASSIGNED_SUPPLIER],
  );
});

test('passed supplier names label the day supplier', () => {
  const groups = adjustmentBySupplier(substitute, new Map([['30', 'Rau sạch Bình An']]));
  assert.deepEqual(
    groups.map((g) => g.name),
    ['Rau sạch Bình An'],
  );
});

test('empty diffs give empty results', () => {
  const none = { lines: forecast.lines, supplierDiffs: [] };
  assert.equal(diffCells(none.supplierDiffs).size, 0);
  assert.deepEqual(adjustmentBySupplier(none), []);
  assert.deepEqual(changedLines(none), []);
});
