import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPaperMeasure, reserveScrollbarGutter, scrollParentOf } from '../../src/components/print/paperFit.js';

// Mô phỏng layout thật của modal In: thân modal cao BODY_H, thanh cuộn rộng SCROLLBAR, khung xem trước có padding 24px.
// Tờ A4 ngang 1123 × 794px. Số chọn để tờ rơi đúng ngưỡng: không cuộn thì cao hơn thân, có cuộn thì vừa.
const BODY_W = 1090;
const BODY_H = 778;
const SCROLLBAR = 17;
const PAD = 24;
const SHEET = { offsetWidth: 1123, offsetHeight: 794 };

const layout = () => {
  const box = { style: {}, firstElementChild: SHEET };
  const stage = { style: {} };
  const scroller = { style: {}, overflowY: 'auto', parentElement: null };
  const frame = { overflowY: 'auto', parentElement: scroller };
  const contentH = () => parseFloat(stage.style.height || '0') + 2 * PAD;
  const scrollbarShown = () => scroller.style.scrollbarGutter === 'stable' || contentH() > BODY_H;
  Object.defineProperty(frame, 'clientWidth', { get: () => BODY_W - (scrollbarShown() ? SCROLLBAR : 0) });
  const styleOf = (el) => ({ overflowY: el.overflowY ?? 'visible', paddingLeft: `${PAD}px`, paddingRight: `${PAD}px` });
  return { box, stage, frame, scroller, styleOf };
};

// ResizeObserver gọi lại mỗi khi lần ghi trước làm khung đổi cỡ: đếm số vòng tới khi hàm đo thôi ghi
const settle = (measure, max = 20) => {
  let rounds = 0;
  while (measure() && rounds < max) rounds += 1;
  return rounds;
};

test('khung in không chừa chỗ thanh cuộn: tờ ở ngưỡng cuộn bị lặp phóng/thu mãi (lỗi nháy modal In M3)', () => {
  const { box, stage, frame, styleOf } = layout();
  assert.equal(settle(createPaperMeasure(frame, stage, box, styleOf)), 20);
});

test('PrintPaperFit chừa chỗ thanh cuộn ở thân modal thì vòng đo dừng ngay, tờ không nháy', () => {
  const { box, stage, frame, scroller, styleOf } = layout();
  const restore = reserveScrollbarGutter(scrollParentOf(frame, styleOf));
  assert.equal(scroller.style.scrollbarGutter, 'stable');
  assert.ok(settle(createPaperMeasure(frame, stage, box, styleOf)) <= 1);
  restore();
  assert.equal(scroller.style.scrollbarGutter, undefined);
});

test('hàm đo không ghi lại DOM khi cỡ khung không đổi', () => {
  const { box, stage, frame, scroller, styleOf } = layout();
  reserveScrollbarGutter(scroller);
  const measure = createPaperMeasure(frame, stage, box, styleOf);
  assert.equal(measure(), true);
  assert.equal(measure(), false);
  assert.equal(Math.round(parseFloat(stage.style.width)), BODY_W - SCROLLBAR - 2 * PAD);
});
