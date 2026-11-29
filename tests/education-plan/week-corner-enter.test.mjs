import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// BE:EDU-119 (Tiền 30/11/2026): bỏ bảng góc chi tiết của kế hoạch tuần ⇒ bỏ các test Enter của bảng góc; giữ test lọc học kỳ

test('semester filter uses BE theme IDs in both layouts and preserves annual data', async () => {
  const page = await readFile(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  const { semesterChoices } = await import('@/models/education-plan/classPlan');
  const themes = [
    { id: 11, start: '2026-09-07' },
    { id: 22, start: '2027-01-11' },
  ];
  const year = { semester1Start: '2026-09-05', semester1End: '2026-12-31', semester2Start: '2027-01-04', semester2End: '2027-05-31' };
  // Kế hoạch giáo dục chủ đề của BE thắng ngày; id chủ đề so theo chuỗi
  const packages = [{ semesterNo: 2, themeIds: [11, '22'], deadline: '2026-12-20' }];
  const before = JSON.stringify({ themes, packages });
  const choices = semesterChoices(year, themes, packages);
  assert.deepEqual(
    choices.map((c) => [c.semesterNo, c.themeIds, c.deadline]),
    [
      [1, ['11'], '2026-09-05'],
      [2, ['11', '22'], '2026-12-20'],
    ],
  );
  // Chưa cấu hình ngày học kỳ: chỉ các học kỳ có gói
  assert.deepEqual(
    semesterChoices({}, themes, packages).map((c) => c.semesterNo),
    [2],
  );
  assert.deepEqual(semesterChoices(undefined, themes, []), []);
  assert.equal(JSON.stringify({ themes, packages }), before);
  assert.match(page, /const inSemester = \(row\) => !visibleThemeIds \|\| visibleThemeIds\.has\(String\(row\.theme\.id\)\)/);
  assert.match(page, /const displayRows = allRows\.filter\(inSemester\)/);
  assert.match(page, /rows=\{teachingWeeks\(yearPlan, draft\)\.filter\(inSemester\)\}/);
});
