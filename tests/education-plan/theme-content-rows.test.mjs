import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentLinesOf, contentRowsOf, setContentRow } from '../../src/models/education-plan/classPlan.js';
import { activityTargets, replacedDrafts } from '../../src/models/education-plan/aiClassContent.mjs';

test('EDU-114: xem thì chỉ dòng có chữ, chỉ số khớp contentLinesOf', () => {
  const text = '- Hát\n\n- Vỗ tay ';
  assert.deepEqual(contentRowsOf(text, false), [
    { text: 'Hát', index: 0 },
    { text: 'Vỗ tay', index: 1 },
  ]);
  assert.deepEqual(contentLinesOf(text), ['Hát', 'Vỗ tay']);
});

test('EDU-114: đang soạn giữ dòng trống giữa, luôn có dòng trống cuối, giữ dấu cách đang gõ', () => {
  const rows = contentRowsOf('- Hát\n\n- Vỗ ', true);
  assert.deepEqual(
    rows.map((r) => [r.text, r.index]),
    [
      ['Hát', 0],
      ['', null],
      ['Vỗ ', 1],
      ['', null],
    ],
  );
  assert.equal(contentRowsOf('', true).length, 1);
});

test('EDU-114: gõ vào dòng trống cuối thành dòng mới; xuống dòng trong một hàng thành dấu cách', () => {
  const rows = contentRowsOf('- Hát', true);
  assert.equal(setContentRow(rows, 1, 'Múa'), '- Hát\n- Múa');
  assert.equal(setContentRow(rows, 0, 'Hát\nto'), '- Hát to');
  assert.equal(setContentRow(rows, 1, ''), '- Hát');
});

test('EDU-114: ✨ một dòng chỉ gửi dòng đó và chỉ thay nháp AI của dòng đó', () => {
  const goals = [{ id: '10', no: 1, text: 'MT', lines: ['Hát', 'Vỗ tay'] }];
  const t = activityTargets(goals, [], '10', 1);
  assert.deepEqual(t[0].index, [1]);
  assert.deepEqual(t[0].lines, ['Vỗ tay']);
  const cards = [
    { id: 'a', goalIds: ['10'], contentRefs: ['10:0'] },
    { id: 'b', goalIds: ['10'], contentRefs: ['10:1'] },
  ];
  const pending = { a: null, b: null };
  assert.deepEqual(
    replacedDrafts(cards, pending, '10', 1).map((c) => c.id),
    ['b'],
  );
  assert.deepEqual(
    replacedDrafts(cards, pending, '10').map((c) => c.id),
    ['a', 'b'],
  );
});

test('EDU-114: gõ vào dòng trống giữa dời ref các dòng sau; xóa chữ một dòng thì bỏ ref tới nó', async () => {
  const { remapContentRefs } = await import('../../src/models/education-plan/classPlan.js');
  const before = contentRowsOf('- Hát\n\n- Vỗ tay', true);
  const cards = [
    { id: 'a', contentRefs: ['10:1', '11:0'] },
    { id: 'b', contentRefs: ['10:0'] },
  ];
  const filled = contentRowsOf(setContentRow(before, 1, 'Múa'), true);
  assert.deepEqual(
    remapContentRefs(cards, '10', before, filled).map((c) => c.contentRefs),
    [['10:2', '11:0'], ['10:0']],
  );
  const cleared = contentRowsOf(setContentRow(before, 0, ''), true);
  assert.deepEqual(
    remapContentRefs(cards, '10', before, cleared).map((c) => c.contentRefs),
    [['10:0', '11:0'], []],
  );
  assert.equal(remapContentRefs(cards, '10', before, contentRowsOf(setContentRow(before, 0, 'Hát to'), true)), cards);
});

test('Kế hoạch tuần (Tiền 08/12/2026): xóa chữ hoạt động trong ô thì bỏ MT của nó; gõ lại thì tự gắn lại', async () => {
  const { emptyWeekPlan, linkTypedActivities, pickOf, rowCell, weekRows, cellKey } = await import(
    '../../src/models/education-plan/classPlan.js'
  );
  const r = weekRows().find((x) => x.key !== 'hoc' && !x.canMerge) || weekRows().find((x) => x.key !== 'hoc');
  const a = { id: 'c1', goalIds: ['5'], text: 'Trò chuyện: Trò chuyện về cây xanh', slots: [r.key] };
  const doc = emptyWeekPlan({ classId: 1, yearPlanId: 1, weekStart: '2026-12-07', weekNo: 1, themeId: 1 });
  const g = (doc.grid[r.key] ||= rowCell(doc, r));
  g.allWeek = false;
  const key = cellKey(r.key, 0);
  g.days[0] = 'Trò chuyện về cây xanh\nHát';
  doc.picks = { [key]: [pickOf(a)] };
  linkTypedActivities(doc, [a]);
  assert.equal(doc.picks[key].length, 1);
  g.days[0] = 'Hát';
  linkTypedActivities(doc, [a]);
  assert.equal(doc.picks[key].length, 0);
  g.days[0] = 'Hát\nTrò chuyện về cây xanh';
  linkTypedActivities(doc, [a]);
  assert.deepEqual(
    doc.picks[key].map((p) => p.id),
    ['c1'],
  );
});
