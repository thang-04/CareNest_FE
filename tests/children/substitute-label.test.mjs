import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('cột giáo viên ghi rõ người dạy thay và khoảng ngày', () => {
  assert.match(read('pages/school-config/TeacherAssignmentPage.jsx'), /\{s\.fullName\} dạy thay \{formatDate\(s\.validFrom\)\}/);
});

test('ô chọn lớp không hiện mã số điểm trường', () => {
  const bar = read('components/attendance/ClassDateBar.jsx');
  assert.match(bar, /c\.campusName \|\|/);
  assert.doesNotMatch(bar, /\|\| c\.campusId\}/);
});
