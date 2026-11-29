import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('dạy thay chọn được giáo viên mọi điểm trường, tên kèm điểm trường', () => {
  const page = read('pages/school-config/TeacherAssignmentPage.jsx');
  assert.match(page, /teachers=\{data\?\.substituteCandidates \|\| teachers\}/);
  assert.doesNotMatch(page, /t\.campusId === substituting\.campusId/);
  assert.match(read('components/school-config/SubstituteTeacherModal.jsx'), /'Chưa có lớp'/);
});
