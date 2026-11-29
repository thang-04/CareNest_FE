import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';

const source = await readFile(new URL('../../src/components/menu-planning/MenuStatistics.jsx', import.meta.url), 'utf8');
const stubs = `import React from 'react';\nconst formatMoney=(v)=>String(v);\n`;
const { code } = await transformWithOxc(stubs + source.replace(/^import .*;\r?\n/gm, ''), 'MenuStatistics.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const resolved = code.replace('from "react"', `from ${JSON.stringify(import.meta.resolve('react'))}`);
const { StatisticsNutrition } = await import(`data:text/javascript;base64,${Buffer.from(resolved).toString('base64')}`);

// Dòng P:L:G như BE MealPlanResponse.NormRow: min/max = khoảng chuẩn % năng lượng, applied = cơ cấu áp dụng
const plg = (key, percent, min, max, applied, status) => ({ key, percent, min, max, applied, status });
const stats = (rows) => ({ evaluation: { totals: {}, rows }, ingredients: [true], costPerChild: 0, mealPrice: null });
const rowOf = (html, label) => html.split('<tr>').find((tr) => tr.includes(label)) || '';

test('NUT-24, NUT-33: bảng hiện khoảng chuẩn P:L:G mà BE dùng để tô màu tỷ lệ thực tế', () => {
  const html = renderToStaticMarkup(
    StatisticsNutrition({
      stats: stats([
        plg('protein', 17.4, 13, 20, 15, 'OK'),
        plg('lipid', 31.6, 30, 40, 35, 'OK'),
        plg('glucid', 51.1, 47, 50, 50, 'HIGH'),
      ]),
    }),
  );
  const range = rowOf(html, 'Khoảng chuẩn P : L : G');
  assert.match(range, /13–20/);
  assert.match(range, /30–40/);
  assert.match(range, /47–50/);
  // Khoảng chuẩn nằm ngay trên tỷ lệ thực tế để đọc được căn cứ màu
  assert.ok(html.indexOf('Khoảng chuẩn P : L : G') < html.indexOf('Tỷ lệ P : L : G thực tế'));
  assert.ok(html.indexOf('Cơ cấu áp dụng P : L : G') < html.indexOf('Khoảng chuẩn P : L : G'));
});

test('Định mức chưa có khoảng P:L:G thì dòng khoảng chuẩn ghi Chưa đặt', () => {
  const html = renderToStaticMarkup(StatisticsNutrition({ stats: stats([plg('protein', 17.4, null, null, null, 'NA')]) }));
  assert.match(rowOf(html, 'Khoảng chuẩn P : L : G'), /Chưa đặt/);
});
