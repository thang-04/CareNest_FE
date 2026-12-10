import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setupGroupInfo } from '@/utils/menu-planning/nutritionSetup';

const source = await readFile(new URL('../../src/components/menu-planning/NutritionSetupGroup.jsx', import.meta.url), 'utf8');
const imports = `import React from ${JSON.stringify(import.meta.resolve('react'))};
import { AGE_BLOCKS } from ${JSON.stringify(new URL('../../src/models/ageGroupDisplay.js', import.meta.url).href)};
const DAILY_KCAL_NORM = {}, KCAL_NORM = {}, STRUCTURE_NORM_COLUMNS = [];
`;
const { code } = await transformWithOxc(imports + source.replace(/^import [\s\S]*?;\r?\n/gm, ''), 'NutritionSetupGroup.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const { NutritionGroupList } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const row = (key, ageFromMonths, ageToMonths) => {
  const info = setupGroupInfo({ ageGroupId: key, groupName: key, ageFromMonths, ageToMonths });
  return { key, name: key, ...info, status: { tone: 'green', label: 'Đang áp dụng' } };
};

test('danh sách định mức gom đúng khối theo tuổi và giữ nhóm được chọn', () => {
  const html = renderToStaticMarkup(
    createElement(NutritionGroupList, {
      items: [row('MG-be', 37, 49), row('Nha-tre', 25, 37), row('MG-nho', 49, 61)],
      value: 'MG-be',
      onChange: () => {},
    }),
  );
  const nursery = html.indexOf('Khối nhà trẻ');
  const kindergarten = html.indexOf('Khối mẫu giáo');
  assert.ok(nursery >= 0 && kindergarten > nursery);
  assert.ok(html.indexOf('Nha-tre') > nursery && html.indexOf('Nha-tre') < kindergarten);
  assert.ok(html.indexOf('MG-be') > kindergarten);
  assert.ok(html.indexOf('MG-nho') > html.indexOf('MG-be'));
  assert.match(html, /aria-current="true"[^>]*>[\s\S]*?MG-be/);
  assert.match(html, /Từ 25 đến dưới 37 tháng/);
});

test('khối không có nhóm không xuất hiện ở danh sách định mức', () => {
  const html = renderToStaticMarkup(
    createElement(NutritionGroupList, {
      items: [row('MG-be', 37, 49)],
      value: 'MG-be',
      onChange: () => {},
    }),
  );
  assert.doesNotMatch(html, /Khối nhà trẻ/);
  assert.match(html, /Khối mẫu giáo/);
  assert.match(html, /1 nhóm tuổi/);
});
