import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('ô ngày học kỳ đã bắt đầu hoặc đã kết thúc bị khóa', () => {
  const page = read('components/school-config/SemesterSetting.jsx');
  assert.match(page, /end < today \|\| \(key\.endsWith\('Start'\) && start <= today\)/);
  assert.match(page, /passed\(key\) \|\|/);
});

test('lớp không còn trẻ: Hiệu trưởng gỡ hết giáo viên được', () => {
  assert.match(read('components/school-config/RemoveTeachersModal.jsx'), /isPrincipal\(user\) && cls\.childCount === 0/);
});

test('hộp xóa lớp nêu phân công sẽ bị xóa', () => {
  assert.match(read('pages/school-config/AgeGroupsClassesPage.jsx'), /ở lớp này cũng bị xóa/);
});

test('nhãn khóa học kỳ nêu đúng lý do', () => {
  const source = readFileSync(new URL('../../src/components/school-config/SemesterSetting.jsx', import.meta.url), 'utf8');
  for (const note of ['Đã có đánh giá, khóa ngày', 'Đã kết thúc, khóa ngày', 'Đã bắt đầu, khóa ngày bắt đầu'])
    assert.ok(source.includes(note));
});
