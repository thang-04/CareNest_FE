import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// EDU-98: hộp lấy mục tiêu Bộ phải tra theo nhóm tuổi của năm học như trang Nguồn, không theo danh mục chung
test('CurriculumGoalsModal tra Chương trình Bộ theo năm học của kế hoạch', () => {
  const modal = read('../../src/components/education-plan/CurriculumGoalsModal.jsx');
  assert.match(modal, /useCurriculum\(ageGroupId, \{ schoolYearId \}\)/);
  const form = read('../../src/pages/education-plan/GoalFormPage.jsx');
  assert.match(form, /<CurriculumGoalsModal[\s\S]*?schoolYearId=\{form\.schoolYearId\}/);
});
