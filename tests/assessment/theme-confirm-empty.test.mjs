import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../../src/pages/assessment/ThemeEvaluationPage.jsx', import.meta.url), 'utf8');

test('chủ đề chưa có mục tiêu: nút xác nhận khóa kèm lý do', () => {
  assert.match(page, /ev\.goals\.length === 0\s*\? 'Chủ đề chưa có mục tiêu, chưa xác nhận được'/);
});

test('chưa ô nào Đạt: hộp xác nhận cảnh báo trước', () => {
  assert.match(page, /const nothingMet =/);
  assert.match(page, /nothingMet \? 'Chưa mục tiêu nào được ghi Đạt/);
});
