import test from 'node:test';
import assert from 'node:assert/strict';
import { submissionRequirementsIssue } from '../../src/models/education-plan/submitRequirements.mjs';

test('year requires nine topics, dates, and content for every goal', () => {
  const themes = Array.from({ length: 9 }, (_, i) => ({ id: String(i), name: `Chủ đề ${i}`, abbr: `C${i}`, start: '2026-09-07', end: '2026-09-18' }));
  const domains = [{ rows: [{ kind: 'group', text: 'Kết quả' }, { kind: 'goal', text: 'Mục tiêu', contents: [{ text: 'Nội dung', themes: [] }] }] }];
  assert.match(submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes: themes.slice(0, 8), domains }), /^Cần tối thiểu 9 chủ đề\.$/);
  assert.equal(submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes, domains }), null);
  assert.match(submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes, domains: [{ rows: [...domains[0].rows, { kind: 'goal', text: 'Chưa đủ', contents: [] }] }] }), /Chưa đủ/);
  const twoEmpty = [...domains[0].rows, { kind: 'goal', text: 'Thiếu A', contents: [] }, { kind: 'goal', text: 'Thiếu B', contents: [{ text: ' ' }] }];
  assert.match(submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes, domains: [{ rows: twoEmpty }] }), /Còn 2 mục tiêu chưa có nội dung, đầu tiên: "Thiếu A"/);
  const afterDelete = [...domains[0].rows, { kind: 'group', text: 'Nhóm vừa xóa mục tiêu' }, { kind: 'goal', text: '  ' }];
  assert.match(
    submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes, domains: [{ rows: afterDelete }] }),
    /Nhóm kết quả mong đợi "Nhóm vừa xóa mục tiêu" cần ít nhất một mục tiêu/,
  );
});

test('team requires one ticked content for each goal', () => {
  const themes = [{ id: 't', name: 'Chủ đề', abbr: 'C', start: '2026-09-07', end: '2026-09-18' }];
  const goal = { kind: 'goal', text: 'Mục tiêu', contents: [{ text: 'Nội dung', themes: [] }] };
  assert.match(submissionRequirementsIssue({ planLevel: 'TEAM', themes, domains: [{ rows: [goal] }] }), /Mục tiêu/);
  assert.equal(submissionRequirementsIssue({ planLevel: 'TEAM', themes, domains: [{ rows: [{ ...goal, contents: [{ ...goal.contents[0], themes: ['t'] }] }] }] }), null);
});

test('team requires non-blank content in every theme even when each goal has a tick', () => {
  const themes = [
    { id: 'a', name: 'Chủ đề A', start: '2026-09-07', end: '2026-09-18' },
    { id: 'b', name: 'Chủ đề B', start: '2026-09-21', end: '2026-10-02' },
  ];
  const plan = (contents) => ({
    planLevel: 'TEAM',
    themes,
    domains: [{ rows: [{ kind: 'goal', text: 'Mục tiêu', contents }] }],
  });
  const content = { text: 'Nội dung', themes: ['a'] };
  assert.match(
    submissionRequirementsIssue(plan([content, { text: ' ', themes: ['b'] }])),
    /Chủ đề "Chủ đề B" cần được tích ít nhất một nội dung/,
  );
  assert.equal(submissionRequirementsIssue(plan([{ ...content, themes: ['a', 'b'] }])), null);
});

test('year requires continuous theme dates without gaps on weekdays', () => {
  const baseThemes = [
    { id: '1', name: 'Chủ đề 1', abbr: 'C1', start: '2026-09-07', end: '2026-09-18' },
    { id: '2', name: 'Chủ đề 2', abbr: 'C2', start: '2026-09-28', end: '2026-10-09' },
    ...Array.from({ length: 7 }, (_, i) => ({ id: String(i + 3), name: `Chủ đề ${i + 3}`, abbr: `C${i + 3}`, start: '2026-10-12', end: '2026-10-23' })),
  ];
  const domains = [{ rows: [{ kind: 'group', text: 'Kết quả' }, { kind: 'goal', text: 'Mục tiêu', contents: [{ text: 'Nội dung', themes: [] }] }] }];
  const issue = submissionRequirementsIssue({ planLevel: 'SCHOOL_YEAR', themes: baseThemes, domains });
  assert.match(issue, /Bị trống ngày chưa tạo chủ đề/);
  assert.match(issue, /21\/09\/2026/);
});
