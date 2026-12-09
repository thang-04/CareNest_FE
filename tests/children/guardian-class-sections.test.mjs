import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_CLASS, sectionClassesByAgeGroup } from '../../src/utils/account/guardianCoverage.js';

const ageGroups = [
  { id: 1, name: 'Nhà trẻ (24–36 tháng)', shortName: 'Nhà trẻ' },
  { id: 2, name: 'Mẫu giáo bé', shortName: '' },
];
const classrooms = [
  { id: 10, ageGroupId: 2 },
  { id: 11, ageGroupId: 1 },
  { id: 12, ageGroupId: 1 },
];
const g = (id, missing) => ({ id: String(id), name: `Lớp ${id}`, missing });

test('gom lớp theo nhóm tuổi, lớp còn thiếu tài khoản lên đầu, phần còn lại vào "Khác"', () => {
  const sections = sectionClassesByAgeGroup([g(10, 0), g(11, 0), g(12, 3), g(NO_CLASS, 1)], classrooms, ageGroups);
  assert.deepEqual(
    sections.map((s) => [s.name, s.classes.map((c) => c.id), s.missing]),
    [
      ['Nhà trẻ', ['12', '11'], 3],
      ['Mẫu giáo bé', ['10'], 0],
      ['Khác', [NO_CLASS], 1],
    ],
  );
});

test('nhóm tuổi không có lớp thì không hiện', () => {
  assert.deepEqual(
    sectionClassesByAgeGroup([g(11, 0)], classrooms, ageGroups).map((s) => s.name),
    ['Nhà trẻ'],
  );
});
