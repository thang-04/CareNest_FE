import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { createSchoolConfigApi } = await import('@/services/school-config/api/schoolConfigApi');
const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('hỏi giáo viên không dạy thay được theo lớp và khoảng ngày', async () => {
  const calls = [];
  const api = createSchoolConfigApi({ get: async (url, config) => calls.push([url, config.params]) });
  await api.getUnavailableSubstitutes({ classId: 3, from: '2027-05-04', to: '2027-05-06' });
  assert.deepEqual(calls, [['/classes/3/substitute-unavailable', { from: '2027-05-04', to: '2027-05-06' }]]);
});

test('ô chọn khóa giáo viên bận; mock có hàm tương ứng', () => {
  assert.match(read('components/school-config/SubstituteTeacherModal.jsx'), /disabled=\{!!reasonOf\(t\.id\)\}/);
  assert.match(read('services/school-config/mock/schoolConfigMockRepository.js'), /async getUnavailableSubstitutes\(/);
});

test('màn điểm danh lấy tên điểm trường theo năm đang chọn', () => {
  for (const page of ['AttendanceSummaryPage', 'DailyHealthOverviewPage', 'MealCountPage']) {
    assert.match(read(`pages/attendance/${page}.jsx`), /useMasterData\(schoolYear\)/, page);
  }
});
