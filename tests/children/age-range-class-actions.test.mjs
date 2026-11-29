import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { ageRangeLabel } = await import('@/models/school-config/schoolConfigConstants');
const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('độ tuổi ghi rõ mốc trên là dưới', () => {
  assert.equal(ageRangeLabel({ ageFromMonths: 3, ageToMonths: 13 }), 'Từ 3 đến dưới 13 tháng');
  assert.equal(ageRangeLabel(null), '—');
});

test('nút sao chép và thêm lớp nằm ở hàng Lớp năm học', () => {
  const section = read('components/school-config/ClassListSection.jsx');
  assert.match(section, /Lớp năm học[\s\S]*Sao chép từ năm khác[\s\S]*Thêm lớp/);
  assert.doesNotMatch(read('pages/school-config/AgeGroupsClassesPage.jsx'), /btn--lg/);
});
