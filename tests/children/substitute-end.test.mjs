import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { createSchoolConfigApi } = await import('@/services/school-config/api/schoolConfigApi');
const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('kết thúc dạy thay gọi đúng API', async () => {
  const calls = [];
  const api = createSchoolConfigApi({ patch: async (url, body) => calls.push([url, body]) });
  await api.endSubstituteTeacher({ assignmentId: 7, validTo: '2027-05-04' });
  assert.deepEqual(calls, [['/staff-assignments/7/end', { validTo: '2027-05-04' }]]);
});

test('dòng dạy thay có nút kết thúc hoặc hủy', () => {
  assert.match(read('pages/school-config/TeacherAssignmentPage.jsx'), /EndSubstituteModal/);
  assert.match(read('components/school-config/EndSubstituteModal.jsx'), /Hủy đợt dạy thay/);
});

test('bản nối BE dựng hàm theo khóa của mock: mock phải có kết thúc dạy thay', () => {
  assert.match(read('services/school-config/mock/schoolConfigMockRepository.js'), /async endSubstituteTeacher\(/);
});
