import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { createSchoolConfigApi } = await import('@/services/school-config/api/schoolConfigApi');
const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('danh sách nhóm tuổi gửi kèm năm học', async () => {
  const calls = [];
  const api = createSchoolConfigApi({ get: async (url, config) => calls.push([url, config.params]) });
  await api.getAgeGroups(7);
  await api.getAgeGroups();
  assert.deepEqual(calls, [
    ['/age-groups', { schoolYearId: 7 }],
    ['/age-groups', { schoolYearId: undefined }],
  ]);
});

test('bộ lọc điểm danh và đánh giá lấy nhóm tuổi của năm đang chọn', () => {
  assert.match(read('hooks/attendance/useAgeGroupOptions.js'), /useAgeGroups\(schoolYear\)/);
  assert.match(read('components/assessment/EvaluationListView.jsx'), /getAgeGroups\(schoolYear\)/);
  assert.doesNotMatch(read('services/assessment/api/assessmentApi.js'), /get\('\/age-groups'\)/);
});

test('thẻ lớp hiện người dạy thay riêng, không chiếm ô giáo viên', () => {
  assert.match(read('components/school-config/ClassListSection.jsx'), /substituteTeacherIds/);
});
