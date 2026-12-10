import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearWeeks } from '../../src/models/education-plan/classPlan.js';

test('yearWeeks: cùng lịch trả lại kết quả cũ, đổi chủ đề/đợt nghỉ thì tính lại', () => {
  const plan = { themes: [{ id: 't1', name: 'A', start: '2026-09-07', end: '2026-09-18' }], breaks: [] };
  const a = yearWeeks(plan);
  assert.equal(a.length, 2);
  assert.equal(yearWeeks({ ...plan }), a);
  const renamed = yearWeeks({ ...plan, themes: [{ ...plan.themes[0], name: 'B' }] });
  assert.equal(renamed[0].theme.name, 'B');
  const off = yearWeeks({ ...plan, breaks: [{ start: '2026-09-14', end: '2026-09-18', label: 'Nghỉ' }] });
  assert.deepEqual(off.map((r) => r.type), ['week', 'break']);
});
