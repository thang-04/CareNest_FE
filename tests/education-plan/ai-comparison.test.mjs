import assert from 'node:assert/strict';
import test from 'node:test';
import { compareText } from '../../src/models/education-plan/aiComparison.mjs';

test('Đối chiếu giữ đúng hai bản, kể cả dấu câu, tiếng Việt và xuống dòng', () => {
  for (const [current, next] of [
    ['Bé hái lá.\r\nCô hỏi', 'Bé xếp lá.\nCô hỏi?'],
    ['Lá '.repeat(1100), 'Hạt-'.repeat(1100)],
    ['Cô mời', 'Cô mời'],
  ]) {
    const parts = compareText(current, next);
    assert.equal(parts.map((p) => p.current).join(''), current);
    assert.equal(parts.map((p) => p.next).join(''), next);
  }
});

test('Phân biệt thêm, sửa, xóa và giữ nguyên', () => {
  assert.equal(compareText('', 'Thêm')[0].kind, 'add');
  assert.equal(compareText('Xóa', '')[0].kind, 'remove');
  assert.deepEqual(compareText('Lá xanh', 'Lá đỏ').map((p) => p.kind), ['same', 'edit']);
  assert.deepEqual(compareText('Lá xanh', 'Lá').map((p) => p.kind), ['same', 'remove']);
});
