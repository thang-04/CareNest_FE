import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unlinkedLines } from '../../src/models/education-plan/classPlan.js';

test('Ô tuần: chỉ dòng gõ tay chưa ứng với hoạt động nào bị báo "Chưa gắn MT"', () => {
  const picks = [
    { id: 'a', text: 'Trò chuyện: Trò chuyện về cây xanh' },
    { id: 'h', text: 'Hoạt động học: Thể dục: Bật xa tại chỗ' },
  ];
  const text = 'Trò chuyện về cây xanh\nHát bài Lý cây xanh\n\nBật xa tại chỗ';
  assert.deepEqual(unlinkedLines(text, picks), ['Hát bài Lý cây xanh']);
  assert.deepEqual(unlinkedLines('Hát', []), ['Hát']);
  assert.deepEqual(unlinkedLines('', picks), []);
});
