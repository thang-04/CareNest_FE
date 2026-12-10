import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { ageBlockOf, groupByAgeBlock } = await import('@/models/school-config/schoolConfigConstants');

test('nhà trẻ 3 bữa, mẫu giáo 2 bữa theo độ tuổi', () => {
  assert.deepEqual(ageBlockOf({ ageFromMonths: 25 }).sessions, ['MORNING', 'LUNCH', 'AFTERNOON']);
  assert.deepEqual(ageBlockOf({ ageFromMonths: 36 }).sessions, ['LUNCH', 'AFTERNOON']);
});

test('gom nhóm tuổi theo khối, bỏ khối trống', () => {
  const groups = [
    { id: 'a', ageFromMonths: 3 },
    { id: 'b', ageFromMonths: 48 },
  ];
  assert.deepEqual(
    groupByAgeBlock(groups).map((block) => [block.label, block.groups.map((g) => g.id)]),
    [
      ['Khối nhà trẻ', ['a']],
      ['Khối mẫu giáo', ['b']],
    ],
  );
  assert.equal(groupByAgeBlock(groups.slice(1)).length, 1);
});

test('form khóa ô bữa ăn và chọn sẵn theo khối', () => {
  const form = readFileSync(new URL('../../src/components/school-config/AgeGroupFormModal.jsx', import.meta.url), 'utf8');
  assert.match(form, /mealSessions: ageBlockOf\(standard\)\.sessions/);
  assert.match(form, /disabled readOnly/);
});
