import assert from 'node:assert/strict';
import { test } from 'node:test';

const { autoLotNo, uniqueLotNo, isAutoLotNo } = await import('@/utils/kitchen/stockReceiptForm');

test('số lô gợi ý thêm đuôi -2, -3… khi đã có, không phân biệt hoa thường', () => {
  const base = 'L261125-TP001';
  assert.equal(uniqueLotNo(base, new Set()), base);
  assert.equal(uniqueLotNo(base, new Set(['l261125-tp001'])), 'L261125-TP001-2');
  assert.equal(uniqueLotNo(base, new Set(['l261125-tp001', 'l261125-tp001-2'])), 'L261125-TP001-3');
  assert.equal(uniqueLotNo('', new Set()), '');
});

test('nhận ra số lô còn là bản tự sinh (gốc hoặc kèm đuôi số), số lô gõ tay thì không', () => {
  const base = 'L261125-TP001';
  assert.equal(isAutoLotNo(base, base), true);
  assert.equal(isAutoLotNo('L261125-TP001-2', base), true);
  assert.equal(isAutoLotNo('L261125-TP001-A', base), false);
  assert.equal(isAutoLotNo('LO-NCC-77', base), false);
  assert.equal(isAutoLotNo('', ''), false);
});

test('số lô tự sinh L{yyMMdd}-{mã thực phẩm} từ ngày nhập', () => {
  assert.equal(autoLotNo('2026-11-25', 'TP001'), 'L261125-TP001');
  assert.equal(autoLotNo('2027-01-05', ' TP012 '), 'L270105-TP012');
});

test('thiếu ngày nhập hoặc mã thực phẩm thì không sinh số lô', () => {
  assert.equal(autoLotNo('', 'TP001'), '');
  assert.equal(autoLotNo('2026-11-25', ''), '');
  assert.equal(autoLotNo('25/11/2026', 'TP001'), '');
});

const { validateReceiptForm, emptyLine } = await import('@/utils/kitchen/stockReceiptForm');
const { validateDryIntakeForm } = await import('@/utils/kitchen/dryIntakeForm');

const filled = (foodId, lotNo, over = {}) =>
  emptyLine({ foodId, lotNo, expiryDate: '2027-01-01', purchaseQty: '1', unitPrice: '1000', ...over });

test('hai dòng trùng số lô bị báo lỗi kể cả khác thực phẩm, không phân biệt hoa thường', () => {
  const form = { campusId: '1', supplierId: '1', receivedDate: '2026-12-07', note: '', lines: [filled('1', 'L1'), filled('2', ' l1 ')] };
  const errors = validateReceiptForm(form);
  assert.equal(errors['lines.0.lotNo'], undefined);
  assert.ok(errors['lines.1.lotNo']);
  assert.deepEqual(validateReceiptForm({ ...form, lines: [filled('1', 'L1'), filled('2', 'L2')] }), {});
});

test('kiểm nhận hàng khô: chỉ dòng đạt mới thành lô nên chỉ dòng đạt bị so trùng số lô', () => {
  const form = { supplierId: '1', note: '', lines: [filled('1', 'L1', { passed: true }), filled('2', 'L1', { passed: true })] };
  assert.ok(validateDryIntakeForm(form)['lines.1.lotNo']);
  const rejected = { ...form, lines: [form.lines[0], filled('2', 'L1', { passed: false, note: 'Trả lại' })] };
  assert.deepEqual(validateDryIntakeForm(rejected), {});
});
