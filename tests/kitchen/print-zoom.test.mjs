import assert from 'node:assert/strict';
import { test } from 'node:test';

const { autoZoom, clampZoom, fitZoom, stepZoom } = await import('@/components/print/printZoom');

const A4_LANDSCAPE = 1123;

test('khung rộng hơn tờ giấy: mở ở cỡ thật, không tự phóng', () => {
  assert.equal(autoZoom(1800, A4_LANDSCAPE), 1);
});

test('khung hẹp hơn tờ giấy: tự thu vừa khung', () => {
  assert.equal(autoZoom(1000, A4_LANDSCAPE), 1000 / A4_LANDSCAPE);
});

test('khung rất hẹp: thu không dưới 50%', () => {
  assert.equal(autoZoom(200, A4_LANDSCAPE), 0.5);
});

test('vừa khung được phóng quá 100% khi người dùng bấm, giới hạn 200%', () => {
  assert.equal(clampZoom(fitZoom(1800, 794)), 2);
  assert.equal(clampZoom(fitZoom(1000, 794)), 1.26);
});

test('bước +/− nhảy theo mốc 10% và dừng ở 50–200%', () => {
  assert.equal(stepZoom(1, 1), 1.1);
  assert.equal(stepZoom(1, -1), 0.9);
  assert.equal(stepZoom(0.87, 1), 0.9);
  assert.equal(stepZoom(0.87, -1), 0.8);
  assert.equal(stepZoom(2, 1), 2);
  assert.equal(stepZoom(0.5, -1), 0.5);
});
