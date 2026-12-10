import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignLine,
  cellKey,
  cellLinesOf,
  emptyWeekPlan,
  insertCellLine,
  linkTypedActivities,
  pickOf,
  picksOfLine,
  rowCell,
  setCellLine,
  weekRows,
} from '../../src/models/education-plan/classPlan.js';

test('Ô tuần theo dòng: luôn có dòng trống cuối khi soạn; dán nhiều dòng thành nhiều dòng; Enter chèn dòng trống', () => {
  assert.deepEqual(cellLinesOf('Hát\n\nMúa\n', true), ['Hát', '', 'Múa', '']);
  assert.deepEqual(cellLinesOf('Hát\n\nMúa', false), ['Hát', 'Múa']);
  const lines = cellLinesOf('Hát', true);
  assert.equal(setCellLine(lines, 1, 'Múa\nVẽ'), 'Hát\nMúa\nVẽ');
  assert.equal(insertCellLine(['Hát', 'Múa'], 0), 'Hát\n\nMúa');
});

test('Gán thẻ cho dòng: giữ chữ cô viết, thay lượt cũ của dòng; dòng khớp theo nội dung thẻ hoặc dòng đã gán', () => {
  const noMt = { id: 'a', cardId: 'a', goalIds: [], text: 'Trò chuyện: Trò chuyện về cây xanh' };
  const withMt = { id: 'b', cardId: 'b', goalIds: ['5'], text: 'Trò chuyện: Kể tên các loại cây' };
  assert.deepEqual(
    picksOfLine([noMt], 'Trò chuyện về cây xanh và ích lợi').map((p) => p.id),
    ['a'],
  );
  const next = assignLine([noMt], 'Trò chuyện về cây xanh và ích lợi', withMt);
  assert.deepEqual(
    next.map((p) => [p.id, p.line]),
    [['b', 'Trò chuyện về cây xanh và ích lợi']],
  );
  assert.deepEqual(
    picksOfLine(next, 'Trò chuyện về cây xanh và ích lợi').map((p) => p.id),
    ['b'],
  );
  assert.deepEqual(picksOfLine(next, 'Hát'), []);
  // Hoạt động học "Môn: đề tài": dòng đề tài khớp phần sau dấu hai chấm
  assert.equal(picksOfLine([{ id: 'h', text: 'Hoạt động học: Thể dục: Bật xa tại chỗ' }], 'Bật xa tại chỗ').length, 1);
});

test('Dòng đã gán tay: còn chữ thì giữ MT, sửa chữ thì mất MT', () => {
  const r = weekRows().find((x) => x.key !== 'hoc');
  const doc = emptyWeekPlan({ classId: 1, yearPlanId: 1, weekStart: '2026-12-07', weekNo: 1, themeId: 1 });
  const g = (doc.grid[r.key] ||= rowCell(doc, r));
  g.allWeek = false;
  const key = cellKey(r.key, 0);
  g.days[0] = 'Trò chuyện về cây xanh và ích lợi';
  const a = { id: 'b', goalIds: ['5'], slots: [r.key], text: 'Trò chuyện: Kể tên các loại cây' };
  doc.picks = { [key]: assignLine([], g.days[0], pickOf(a)) };
  linkTypedActivities(doc, [a]);
  assert.equal(doc.picks[key].length, 1);
  g.days[0] = 'Trò chuyện về lá cây';
  linkTypedActivities(doc, [a]);
  assert.equal(doc.picks[key].length, 0);
});
