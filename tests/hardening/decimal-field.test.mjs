import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { transformWithOxc } from 'vite';
import { dishTotals, ingredientQty } from '@/utils/menu-planning/menuCalculations';
import { overLotStock } from '@/utils/kitchen/stockLots';

/*
 * Ô số thập phân dùng chung: type="number" đọc dấu thập phân theo ngôn ngữ trình duyệt, Chrome tiếng Anh nhận "3,5" thành 35.
 */
const read = (file) => readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8');
const source = `import { forwardRef } from ${JSON.stringify(import.meta.resolve('react'))};
const TextField = 'input';
${read('components/form/DecimalField.jsx').replace(/^import [\s\S]*?;\r?\n/gm, '')}`;
const { code } = await transformWithOxc(source, 'DecimalField.jsx', { lang: 'jsx', jsx: { runtime: 'automatic' } });
const runnable = code.replace(/from "(react\/[\w-]+)"/g, (_, id) => `from ${JSON.stringify(import.meta.resolve(id))}`);
const { DecimalField } = await import(`data:text/javascript;base64,${Buffer.from(runnable).toString('base64')}`);

// Ô giả: như trình duyệt, gán value đưa con trỏ về cuối
const inputOf = (text, caret = text.length) => ({
  text,
  selectionStart: caret,
  get value() {
    return this.text;
  },
  set value(next) {
    this.text = next;
    this.selectionStart = next.length;
  },
  setSelectionRange(start) {
    this.selectionStart = start;
  },
});
const render = (props) => DecimalField.render(props, null).props;
const typeInto = (value, target) => {
  const out = [];
  render({ value, onChange: (v) => out.push(v) }).onChange({ target });
  return out;
};

test('hiện dấu phẩy, không dùng ô số của trình duyệt', () => {
  assert.notEqual(render({ value: 3.5 }).type, 'number');
  assert.equal(render({ value: 3.5 }).inputMode, 'decimal');
  assert.equal(render({ value: 3.5 }).value, '3,5');
  assert.equal(render({ value: '3.' }).value, '3,');
  for (const empty of ['', null, undefined]) assert.equal(render({ value: empty }).value, '');
});

test('gõ dấu phẩy hay dấu chấm đều báo lên cùng một số', () => {
  for (const typed of ['3,5', '3.5', ' 3,5 ']) assert.deepEqual(typeInto('', inputOf(typed)), ['3.5'], typed);
  assert.deepEqual(typeInto('3', inputOf('3,')), ['3.']);
  assert.deepEqual(typeInto('3', inputOf('')), ['']);
});

test('không nhận chữ, dấu âm; giữ số đang có và vị trí con trỏ', () => {
  for (const [typed, caret] of [
    ['3a,5', 2],
    ['3-,5', 2],
    ['3e,5', 2],
  ]) {
    const target = inputOf(typed, caret);
    assert.deepEqual(typeInto('3.5', target), [], typed);
    assert.equal(target.value, '3,5');
    assert.equal(target.selectionStart, 1);
  }
});

test('gõ dấu chấm giữa số: hiện thành dấu phẩy, con trỏ không nhảy về cuối', () => {
  const target = inputOf('3.5', 2);
  assert.deepEqual(typeInto('35', target), ['3.5']);
  assert.equal(target.value, '3,5');
  assert.equal(target.selectionStart, 2);
});

test('số có hai dấu phân cách giữ nguyên chữ đã gõ để kiểm lỗi chặn, không tự đoán thành số khác', () => {
  const [value] = typeInto('1.250', inputOf('1.250.000'));
  assert.equal(value, '1.250.000');
  assert.ok(Number.isNaN(Number(value)));
  assert.equal(render({ value }).value, '1.250.000');
});

// Ô số nguyên được giữ type="number"
const INTEGER_INPUTS = { 'components/menu-planning/FoodEditor.jsx': 1 };
const DECIMAL_FILES = [
  ...['DryIntakeCard', 'FreshRoundCard', 'FreshHandlingCard', 'IssueLotAllocation'].map((f) => `components/kitchen/${f}.jsx`),
  ...['InspectionCells', 'InspectionDialogs'].map((f) => `components/kitchen/inspection/${f}.jsx`),
  ...['MealEditor', 'NutritionAppliedStructure', 'NutritionSetupGroup', 'FoodEditor'].map((f) => `components/menu-planning/${f}.jsx`),
  ...['StockDisposalFormPage', 'StockReceiptEditorPage', 'StockReceiptFormPage'].map((f) => `pages/kitchen/${f}.jsx`),
  ...['DishFormPage', 'AllergyMenuFormPage'].map((f) => `pages/menu-planning/${f}.jsx`),
];
for (const file of DECIMAL_FILES)
  test(`${file}: ô số lẻ dùng DecimalField`, () => {
    const text = read(file);
    assert.match(text, /<DecimalField/);
    assert.equal((text.match(/type="number"|\? 'number'/g) || []).length, INTEGER_INPUTS[file] || 0);
    // DecimalField báo thẳng giá trị, không phải event
    for (const [field] of text.matchAll(/<DecimalField[\s\S]*?\/>/g)) assert.doesNotMatch(field, /e\.target/);
  });

test('định lượng gõ dở sai dạng không làm bảng dinh dưỡng thành NaN', () => {
  assert.equal(ingredientQty({ portions: { 'ag-4': '1.2.3' } }, 'ag-4'), null);
  assert.equal(ingredientQty({ portions: { 'ag-4': '3.5' } }, 'ag-4'), 3.5);
  const totals = dishTotals({ ingredients: [{ foodId: '1', portions: { 'ag-4': '.' } }] }, {}, 1, 'ag-4');
  assert.equal(totals.noQuantity, true);
});

test('chọn lô: lượng lấy quá tồn của một lô thì không cho ghi xuất', () => {
  const lots = [
    { id: 'a', qty: 2 },
    { id: 'b', qty: 5 },
  ];
  assert.equal(overLotStock(lots, { a: '2.5', b: '1' }), true);
  assert.equal(overLotStock(lots, { a: '2', b: '1.5' }), false);
  assert.equal(overLotStock(lots, {}), false);
});
