import assert from 'node:assert/strict';
import { test } from 'node:test';

const values = new Map();
globalThis.localStorage = {
  getItem: (k) => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, String(v)),
  removeItem: (k) => values.delete(k),
  clear: () => values.clear(),
};
globalThis.window = new EventTarget();

const { readDb, writeDb } = await import('@/mocks/mockDatabase');
const { kitchenMockRepository: repo } = await import('@/services/kitchen/mock/kitchenMockRepository');
const { validateStockDisposal } = await import('@/utils/kitchen/kitchenValidation');
const { todayInput } = await import('@/utils/format');

const VP = { id: 'u_lan', role: 'VICE_PRINCIPAL', campusId: 'c1' };
const COOK_A = { id: 'u_cook_a', role: 'KITCHEN_STAFF', campusId: 'c1' };
const WRITE_OFF = 'WRITE_OFF';

const rejects = (promise, status) => assert.rejects(promise, (err) => err.status === status);
const stockOf = (campusId, foodId) => readDb().foodStock.find((s) => s.campusId === campusId && s.foodId === foodId)?.quantity || 0;
const today = todayInput();

test('validateStockDisposal: xuất hủy nhận cả lô hết hạn lẫn lô còn hạn hư hỏng; bắt lý do, số lượng, trùng lô', () => {
  const lotById = {
    fresh: { qty: 5, expiryDate: '2999-01-01' },
    old: { qty: 5, expiryDate: '2000-01-01' },
  };
  const ok = (lotId, extra = {}) => validateStockDisposal({ reason: 'Hết hạn', lines: [{ lotId, qty: 2 }], ...extra }, { lotById });

  assert.deepEqual(ok('old'), {});
  assert.deepEqual(ok('fresh'), {}, 'lô còn hạn hư hỏng xuất hủy được');
  assert.ok(ok('old', { reason: ' a ' }).reason, 'lý do ngắn bị chặn');
  assert.ok(ok('fresh', { lines: [{ lotId: 'fresh', qty: 6 }] })['lines.0.qty'], 'không vượt tồn lô');
  assert.ok(ok('fresh', { lines: [{ lotId: 'fresh', qty: 0 }] })['lines.0.qty'], 'số lượng phải lớn hơn 0');
  assert.ok(
    ok('fresh', {
      lines: [
        { lotId: 'fresh', qty: 1 },
        { lotId: 'fresh', qty: 1 },
      ],
    })['lines.1.lotId'],
    'không chọn trùng lô',
  );
  assert.ok(ok('fresh', { lines: [] }).lines, 'cần ít nhất một lô');
});

test('xuất hủy kho khô: trừ lô hết hạn và lô còn hạn hư hỏng; ghi lịch sử là xuất, không lẫn hoàn kho', async () => {
  const food = (await repo.getDryStock(VP)).foods[2];
  const line = { foodId: food.foodId, receivedQty: 8, rejectedQty: 0, mfgDate: '2026-09-01', expiryDate: '2027-06-30', unitPrice: 20000 };
  const base = { campusId: 'c1', date: today, supplierId: 'sup_01', note: '' };
  await repo.createStockReceipt({ ...base, items: [{ ...line, lotNo: 'L-DISP-A' }] }, VP);
  await repo.createStockReceipt({ ...base, items: [{ ...line, lotNo: 'L-DISP-B' }] }, VP);

  const lotsNow = () => repo.getStockLots({ campusId: 'c1' }, VP);
  const lotA = (await lotsNow()).find((l) => l.lotNo === 'L-DISP-A');
  const lotB = (await lotsNow()).find((l) => l.lotNo === 'L-DISP-B');
  assert.ok(lotA && !lotA.expired);
  // Phiếu nhập không cho hạn đã qua: cho lô B hết hạn bằng cách sửa thẳng dữ liệu mẫu
  writeDb((db) => {
    db.stockLots.find((l) => l.id === lotB.id).expiryDate = '2020-01-01';
    return db;
  });
  assert.equal((await lotsNow()).find((l) => l.id === lotB.id).expired, true);

  const damaged = { campusId: 'c1', reason: 'Bao bì rách, đổ vỡ', lines: [{ lotId: lotA.id, qty: 3 }] };
  await rejects(repo.createStockDisposal({ ...damaged, reason: '' }, VP), 422);
  await rejects(repo.createStockDisposal({ ...damaged, lines: [{ lotId: lotA.id, qty: lotA.qty + 1 }] }, VP), 422);
  await rejects(repo.createStockDisposal(damaged, COOK_A), 403);

  const before = stockOf('c1', food.foodId);
  const record = await repo.createStockDisposal(damaged, VP);
  assert.match(record.code, /^XH-/);
  assert.ok(Math.abs(stockOf('c1', food.foodId) - (before - 3)) < 1e-6, 'trừ tồn tổng');
  assert.ok(Math.abs((await lotsNow()).find((l) => l.id === lotA.id).qty - (lotA.qty - 3)) < 1e-6, 'lô còn hạn hư hỏng bị trừ');

  const midStock = stockOf('c1', food.foodId);
  const off = await repo.createStockDisposal(
    { campusId: 'c1', reason: 'Hết hạn sử dụng', lines: [{ lotId: lotB.id, qty: lotB.qty }] },
    VP,
  );
  assert.match(off.code, /^XH-/);
  assert.notEqual(off.code, record.code, 'phiếu đánh số tiếp');
  assert.ok(Math.abs(stockOf('c1', food.foodId) - (midStock - lotB.qty)) < 1e-6);
  assert.ok(!(await lotsNow()).some((l) => l.id === lotB.id), 'lô đã xuất hết không còn trong danh sách');

  const item = await repo.getDryStockItem({ foodId: food.foodId }, VP);
  assert.ok(
    item.transactions.some((t) => t.type === WRITE_OFF && t.code === off.code && t.quantity < 0),
    'xuất hủy ghi là xuất',
  );
});

test('điểm trường có mã lạ (mã BE thật) vẫn có lô demo hết hạn để lập phiếu xuất hủy; tồn tổng khớp để trừ không âm', async () => {
  const VP2 = { ...VP, campusId: '2' };
  const lots = await repo.getStockLots({ campusId: '2' }, VP2);
  assert.ok(
    lots.some((l) => l.expired),
    'có lô hết hạn để xuất hủy',
  );
  assert.equal((await repo.getStockLots({ campusId: '2' }, VP2)).length, lots.length, 'gọi lại không dựng thêm lô');

  const expired = lots.find((l) => l.expired);
  const before = stockOf('2', expired.foodId);
  assert.ok(before >= expired.qty, 'tồn tổng đã cộng theo lô demo');
  const record = await repo.createStockDisposal(
    { campusId: '2', reason: 'Hết hạn sử dụng', lines: [{ lotId: expired.id, qty: expired.qty }] },
    VP2,
  );
  assert.match(record.code, /^XH-/);
  assert.ok(Math.abs(stockOf('2', expired.foodId) - (before - expired.qty)) < 1e-6);
});
