import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_LINE_HINT, cellLineHint, cellLinesOf } from '@/models/education-plan/classPlan';

test('ô tuần trống: dòng gõ luôn có chữ gợi ý để nhìn thấy và bấm được', () => {
  const lines = cellLinesOf('', true);
  assert.deepEqual(lines, ['']);
  assert.equal(cellLineHint(lines.length, 0, undefined), EMPTY_LINE_HINT);
});

test('gợi ý riêng của ô (Đề tài, Chơi tự do…) được giữ nguyên', () => {
  assert.equal(cellLineHint(1, 0, 'Đề tài'), 'Đề tài');
});

test('ô đã có chữ: chỉ dòng trống cuối có "+ Thêm dòng", các dòng chữ không có gợi ý', () => {
  const lines = cellLinesOf('Thể dục sáng\nTrò chơi', true);
  assert.equal(lines.length, 3);
  assert.equal(cellLineHint(lines.length, 0, 'Đề tài'), undefined);
  assert.equal(cellLineHint(lines.length, 1, undefined), undefined);
  assert.equal(cellLineHint(lines.length, 2, undefined), '+ Thêm dòng');
});
