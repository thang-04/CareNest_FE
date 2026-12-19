import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activityDrafts,
  activityTargets,
  applyRewrite,
  cardsLostByRewrite,
  dropAllPending,
  existingNames,
  pendingAiCount,
  replacedDrafts,
  restoreCards,
  rewriteRequestGoals,
} from '../../src/models/education-plan/aiClassContent.mjs';

const goals = [
  { id: '10', lines: ['Hát cũ', 'Vỗ tay'] },
  { id: '11', lines: ['Đọc thơ'] },
];
const cards = [
  { id: 'a', name: 'Hát cùng cô', goalIds: ['10'], contentRefs: ['10:0'] },
  { id: 'b', name: 'Gõ phách', goalIds: ['10'], contentRefs: ['10:1'] },
  { id: 'c', name: 'Thơ', goalIds: ['11'], contentRefs: ['11:0'] },
  { id: 'd', name: 'Thẻ chung', goalIds: ['10'], contentRefs: [] },
];
const current = { 10: { text: '- Hát cũ\n- Vỗ tay', lines: ['Hát cũ', 'Vỗ tay'] }, 11: { text: '- Đọc thơ', lines: ['Đọc thơ'] } };

test('EDU-115: phạm vi tất cả / mục tiêu / một dòng và thẻ sẽ mất', () => {
  assert.equal(rewriteRequestGoals(goals).length, 2);
  const one = rewriteRequestGoals(goals, { goalId: '10', lineIndex: 1 });
  assert.deepEqual(one, [{ id: '10', lines: ['Hát cũ', 'Vỗ tay'], lineIndex: 1 }]);
  assert.deepEqual(
    cardsLostByRewrite(cards, one).map((c) => c.id),
    ['b'],
  );
  assert.deepEqual(
    cardsLostByRewrite(cards, rewriteRequestGoals(goals)).map((c) => c.id),
    ['a', 'b', 'c'],
  );
});

test('EDU-115: AI trả lại nội dung cũ không tạo khác biệt hoặc gỡ thẻ', () => {
  const requestGoals = rewriteRequestGoals(goals, { goalId: '10', lineIndex: 1 });
  const result = applyRewrite({ requestGoals, current, cards, matches: [{ goalId: 10, text: ' Vỗ tay ' }] });
  assert.equal(result.changed, 0);
  assert.deepEqual(result.cards, cards);
  assert.deepEqual(result.pending, {});
});

test('EDU-115: bỏ tất cả chỉ khôi phục hoạt động đã có, không khôi phục gợi ý AI chờ duyệt', () => {
  const requestGoals = rewriteRequestGoals(goals, { goalId: '10' });
  const result = applyRewrite({ requestGoals, current, cards, matches: [{ goalId: 10, text: 'Hát nhóm' }], cardPending: { b: null } });
  assert.deepEqual(result.pending['10'].removedPending, { b: null });
  assert.deepEqual(dropAllPending(result.cards, goals, {}, result.pending).cards.map((c) => c.id).sort(), ['a', 'c', 'd']);
});

test('EDU-115: thay một dòng chỉ gỡ thẻ của dòng đó, ✗ trả lại cả thẻ', () => {
  const requestGoals = rewriteRequestGoals(goals, { goalId: '10', lineIndex: 1 });
  const result = applyRewrite({ requestGoals, current, cards, matches: [{ goalId: 10, text: 'Vỗ tay theo nhịp.', source: 'AI' }] });
  assert.equal(result.rows['10'], '- Hát cũ\n- Vỗ tay theo nhịp.');
  assert.deepEqual(
    result.cards.map((c) => c.id),
    ['a', 'c', 'd'],
  );
  assert.equal(result.pending['10'].before, current['10'].text);
  // Chỉ dòng được viết lại được tô xanh
  assert.equal(result.pending['10'].lineIndex, 1);
  assert.deepEqual(
    restoreCards(result.cards, result.pending['10'].removed).map((c) => c.id),
    ['a', 'c', 'd', 'b'],
  );
});

test('EDU-115: thay cả mục tiêu; mục tiêu không có gợi ý hoặc đã sửa trong lúc chờ giữ nguyên', () => {
  const requestGoals = rewriteRequestGoals(goals);
  const edited = { ...current, 11: { text: '- Đọc thơ mới', lines: ['Đọc thơ mới'] } };
  const matches = [
    { goalId: 10, text: 'Hát to rõ.', source: 'CURRICULUM_C' },
    { goalId: 10, text: 'Hát nhóm.', source: 'AI' },
    { goalId: 11, text: 'Đọc ca dao.', source: 'RAG' },
  ];
  const result = applyRewrite({ requestGoals, current: edited, cards, matches });
  assert.equal(result.rows['10'], '- Hát to rõ.\n- Hát nhóm.');
  assert.equal(result.rows['11'], undefined);
  assert.equal(result.skipped, 1);
  assert.deepEqual(result.pending['10'].sources, ['CURRICULUM_C', 'AI']);
  assert.equal(result.pending['10'].lineIndex, null);
  assert.deepEqual(
    result.cards.map((c) => c.id),
    ['c', 'd'],
  );
});

test('EDU-114: nút chung chỉ gửi dòng chưa có thẻ; nút từng mục tiêu gửi mọi dòng; mục tiêu trống bỏ qua', () => {
  const list = [...goals, { id: '12', lines: [] }];
  const used = [
    { id: 'a', contentRefs: ['10:0'] },
    { id: 'c', contentRefs: ['11:0'] },
  ];
  const all = activityTargets(list, used);
  assert.deepEqual(
    all.map((g) => [g.id, g.lines, g.index]),
    [['10', ['Vỗ tay'], [1]]],
  );
  assert.deepEqual(activityTargets(list, used, '10')[0].index, [0, 1]);
  assert.deepEqual(activityTargets(list, used, '12'), []);
});

test('EDU-114: thẻ gắn đúng dòng thật; nội dung đổi trong lúc chờ thì bỏ', () => {
  const targets = activityTargets(goals, [{ id: 'a', contentRefs: ['10:0'] }]);
  const items = [
    { goalId: '10', slot: 'hoc', name: 'Gõ phách', lines: [0, 5] },
    { goalId: '11', slot: 'hoc', name: 'Thơ', lines: [0] },
    { goalId: '99', slot: 'hoc', name: 'Lạ', lines: [0] },
  ];
  const { drafts, skipped } = activityDrafts(items, targets, { 10: goals[0].lines, 11: ['Đọc thơ mới'] });
  assert.deepEqual(
    drafts.map((d) => [d.name, d.contentRefs, d.goalIds]),
    [['Gõ phách', ['10:1'], ['10']]],
  );
  assert.equal(skipped, 1);
});

test('EDU-114 bấm lại: ✨ một MT thay đúng thẻ nháp AI của MT đó, nút chung không thay', () => {
  const cards = [
    { id: 'a', name: 'Thể dục sáng', goalIds: ['1'] },
    { id: 'b', name: 'Nháp MT1', goalIds: ['1'] },
    { id: 'c', name: 'Nháp MT2', goalIds: ['2'] },
  ];
  const pending = { b: null, c: null };
  assert.deepEqual(
    replacedDrafts(cards, pending, 1).map((c) => c.id),
    ['b'],
  );
  assert.deepEqual(replacedDrafts(cards, pending, null), []);
});

test('EDU-114 bấm lại: tên hoạt động đã có của MT, bỏ trống và trùng', () => {
  const cards = [
    { id: 'a', name: ' Thể dục sáng ', goalIds: ['1'] },
    { id: 'b', name: 'Thể dục sáng', goalIds: ['1', '2'] },
    { id: 'c', name: '', goalIds: ['1'] },
    { id: 'd', name: 'Đọc thơ', goalIds: ['2'] },
  ];
  assert.deepEqual(existingNames(cards, 1), ['Thể dục sáng']);
  assert.deepEqual(existingNames(cards, '2'), ['Thể dục sáng', 'Đọc thơ']);
});

test('nút "Giữ tất cả": đếm gợi ý AI chờ gồm thẻ hoạt động nháp và nội dung viết lại, không có thì 0', () => {
  assert.equal(pendingAiCount({}, {}), 0);
  assert.equal(pendingAiCount(undefined, undefined), 0);
  assert.equal(pendingAiCount({ c1: null, c2: { id: 'r' } }, {}), 2);
  assert.equal(pendingAiCount({ c1: null }, { 7: { before: 'x' }, 8: { before: 'y' } }), 3);
});

test('nút "Bỏ tất cả": xóa thẻ AI nháp, trả nội dung cũ và thẻ đã bị thay, không đụng thẻ cô tự soạn', () => {
  const own = { id: 'own', name: 'Cô soạn', goalIds: ['1'] };
  const draft = { id: 'ai1', name: 'AI gợi ý', goalIds: ['1'] };
  const lost = { id: 'old', name: 'Thẻ cũ', goalIds: ['2'] };
  const goals = [{ id: '1' }, { id: '2' }];
  const result = dropAllPending([own, draft], goals, { ai1: null }, { 2: { before: 'chữ cũ', removed: [lost] } });
  assert.deepEqual(
    result.cards.map((c) => c.id),
    ['own', 'old'],
  );
  assert.deepEqual(result.rows, [{ goal: { id: '2' }, contents: 'chữ cũ' }]);
  assert.deepEqual(dropAllPending([own], goals, {}, {}), { cards: [own], rows: [] });
});
