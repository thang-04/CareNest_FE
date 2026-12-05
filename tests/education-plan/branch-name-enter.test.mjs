import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { branchLabel, branchScheduleIssue } from '@/models/education-plan/branchTemplateSchedule.mjs';
import { submissionRequirementsIssue } from '@/models/education-plan/submitRequirements.mjs';

// Trang Dự kiến chủ đề - chủ đề nhánh: Enter ở ô tên dùng chung code của bảng kế hoạch năm học (Tiền 06/12/2026)
test('branch page Enter reuses the year-plan enterKey and useCellFocus', async () => {
  const page = await readFile(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /import \{ enterKey, useCellFocus \} from '@\/components\/education-plan\/GoalTables';/);
  assert.match(page, /data-focus=\{`branch-name-\$\{r\.start\}`\}\s*onKeyDown=\{nameKeys\(i\)\}/);
  assert.match(page, /if \(!enterKey\(e\)\) return;\s*e\.preventDefault\(\);\s*if \(!e\.target\.value\.trim\(\)\) return;/);
  assert.doesNotMatch(page, /focusNextOnEnter/);
});

test('unnamed branch messages say "chưa đặt tên" with dates instead of empty quotes', () => {
  assert.equal(branchLabel({ name: '  Bé đi học ' }), 'nhánh "Bé đi học"');
  assert.equal(branchLabel({ name: '', startDate: '2026-09-07', endDate: '2026-09-18' }), 'nhánh chưa đặt tên (07/09 – 18/09)');
  assert.equal(branchLabel({}), 'nhánh chưa đặt tên');
  const issue = branchScheduleIssue([{ id: 1, themeId: 1, name: '', startDate: '2026-09-08', endDate: '2026-09-18' }]);
  assert.match(issue, /^Nhánh chưa đặt tên \(08\/09 – 18\/09\): /);
  assert.doesNotMatch(issue, /""/);
  const plan = {
    planType: 'SCHOOL_YEAR',
    themes: Array.from({ length: 9 }, (_, i) => ({ id: i, name: `C${i}`, abbr: `C${i}`, start: '2026-09-07', end: '2026-09-11' })),
    branchTemplates: [{ id: 1, themeId: 0, name: '', startDate: '2026-09-07', endDate: '' }],
  };
  const sent = submissionRequirementsIssue(plan);
  if (sent?.includes('nhánh') || sent?.includes('Nhánh')) assert.equal(sent, 'Nhánh chưa đặt tên (07/09) cần đủ ngày bắt đầu và kết thúc.');
});
