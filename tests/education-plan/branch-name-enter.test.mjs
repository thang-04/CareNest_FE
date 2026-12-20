import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { branchLabel, branchScheduleIssue } from '@/models/education-plan/branchTemplateSchedule.mjs';
import { submissionRequirementsIssue } from '@/models/education-plan/submitRequirements.mjs';

// Enter ở các trang chủ đề nhánh, tuần, ngày dùng chung code của bảng kế hoạch năm học / tổ (Tiền 06/12/2026)
test('branch, week and day pages reuse the year/team plan enterKey and useCellFocus', async () => {
  const page = await readFile(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  const shared = /import \{[^}]*\benterKey\b[^}]*\buseCellFocus\b[^}]*\} from '@\/components\/education-plan\/planUi';/;
  assert.match(page, shared);
  // Bảng kế hoạch năm học / tổ và các bước Tiến hành (tuần, ngày) cùng lấy từ TableCell, không tự viết lại
  const goal = await readFile(new URL('../../src/components/education-plan/GoalTables.jsx', import.meta.url), 'utf8');
  assert.match(goal, /import \{[^}]*enterKey[^}]*useCellFocus[^}]*\} from '@\/components\/ui\/TableCell';/);
  assert.doesNotMatch(goal, /const enterKey =|function useCellFocus/);
  const week = await readFile(new URL('../../src/components/education-plan/WeekPlanBody.jsx', import.meta.url), 'utf8');
  assert.match(week, shared);
  assert.match(week, /if \(!enterKey\(e\)\) return;[\s\S]{0,400}setFocusId\(`step-\$\{row\.id\}`\)/);
  assert.doesNotMatch(week, /focusTitle|e\.key !== 'Enter'/);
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

// EDU-13: câu báo chặn tuần/ngày khi chưa lưu kế hoạch chủ đề chỉ đúng nút "Soạn" trên trang (Tiền 06/12/2026)
test('week and day blockers tell the teacher to press Soạn then Lưu', async () => {
  const read = (f) => readFile(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['models/education-plan/classPlan.js', 'pages/education-plan/DayPlansPage.jsx']) {
    const src = await read(f);
    assert.match(src, /'Bấm Soạn[^']*Lưu trước/);
    assert.doesNotMatch(src, /Cần lưu kế hoạch giáo dục chủ đề/);
  }
});

// Tab tuần luôn mở được; trang tuần/ngày tự hiện trống kèm lý do, không báo nổi ở trang chủ đề (Tiền 06/12/2026)
test('theme page week tabs are never blocked', async () => {
  const read = (f) => readFile(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  const tabs = await read('components/education-plan/planUi.jsx');
  assert.doesNotMatch(tabs, /weeksDisabledReason|onBlocked/);
  assert.doesNotMatch(await read('pages/education-plan/ClassThemePlanPage.jsx'), /weeksDisabledReason|onBlocked/);
});

// Trang tuần trống giữ dòng tên chủ đề như trang chủ đề, dùng chung ThemeTitle (Tiền 06/12/2026)
test('empty week page keeps the shared theme title', async () => {
  const read = (f) => readFile(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  assert.match(await read('components/education-plan/planUi.jsx'), /export function ThemeTitle\(/);
  assert.match(await read('pages/education-plan/ClassThemePlanPage.jsx'), /<ThemeTitle yearPlan=\{yearPlan\} theme=\{theme\} \/>/);
  const week = await read('pages/education-plan/WeekPlanPage.jsx');
  assert.match(week, /<ThemeTitle yearPlan=\{yearPlan\} theme=\{week\.theme\} \/>\s*\{themeWeekTabs\}/);
  assert.doesNotMatch(week, /className="page ga-page">/);
});

test('EDU-111: hạn mở cho sửa tên và ngày nhưng không cho xóa nhánh đã bắt đầu', async () => {
  const page = await readFile(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('const branchEditable = rowEditable && canChangeBranch(branch)'));
  assert.ok(page.includes('hasOpenDossierExtension(dossierOf(branch.themeId), today)'));
  assert.ok(page.includes('canChangeBranch(branchForWeek(row))'));
  assert.ok(page.includes('{branchEditable && branch && firstBranchWeek && !started.has(branch.key) && ('));
  assert.ok(page.includes('startedBranchKeys(saved, deadlineToday()).has(branch.key)'));
  assert.match(page, /editable=\{rowEditable\}\s+value=\{branch\.note\}/);
});
