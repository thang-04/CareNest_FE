import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';

const source = await readFile(new URL('../../src/components/menu-planning/MenuStatistics.jsx', import.meta.url), 'utf8');
// Tooltip giả in nội dung bóng chữ ra data-tip để kiểm bằng HTML tĩnh
const stubs = `import React from 'react';\nconst formatMoney=(v)=>String(v);\nconst Tooltip=({content,children})=>React.createElement('span',{'data-tip':content},children);\n`;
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

test('NUT-24, NUT-33: khoảng chuẩn và mức trường đặt P:L:G nằm trong bóng chữ của tỷ lệ thực tế, không còn dòng riêng', () => {
  const html = renderToStaticMarkup(
    StatisticsNutrition({
      stats: stats([plg('protein', 17.4, 13, 20, 15, 'OK'), plg('lipid', 31.6, 30, 40, 35, 'OK'), plg('glucid', 51.1, 47, 50, 50, 'HIGH')]),
    }),
  );
  assert.ok(!html.includes('Khoảng chuẩn P : L : G'));
  assert.ok(!html.includes('Cơ cấu áp dụng P : L : G'));
  const actual = rowOf(html, 'Tỷ lệ P : L : G thực tế');
  assert.match(actual, /data-tip="Đạt chuẩn · cần 13–20% calo"/);
  assert.match(actual, /data-tip="Đạt chuẩn · cần 30–40% calo"/);
  assert.match(actual, /data-tip="Cao hơn chuẩn · cần 47–50% calo"/);
});

test('Tỷ lệ đạt theo chất giải thích lượng cần tính theo mức trường đặt', () => {
  const row = { ...plg('protein', 17.4, 13, 20, 15, 'OK'), attainment: 101 };
  const html = renderToStaticMarkup(StatisticsNutrition({ stats: stats([row]) }));
  assert.match(rowOf(html, 'Tỷ lệ đạt theo chất'), /data-tip="Mục tiêu trường đặt: 15% calo"/);
});

test('NUT-37: chuẩn nguồn gốc lấy min/max BE, đạm ĐV chỉ có cận dưới thì ghi ≥', () => {
  const html = renderToStaticMarkup(
    StatisticsNutrition({
      stats: stats([
        { key: 'animalProteinShare', percent: 54.1, min: 60, max: 100, status: 'LOW' },
        { key: 'animalLipidShare', percent: 50.6, min: 60, max: 80, status: 'LOW' },
      ]),
    }),
  );
  const origin = rowOf(html, 'Động vật – thực vật');
  assert.match(origin, /data-tip="Thấp hơn chuẩn · cần ≥ 60% tổng đạm"/);
  assert.match(origin, /data-tip="Thấp hơn chuẩn · cần 60–80% tổng béo"/);
});

test('Định mức chưa có khoảng P:L:G thì bóng chữ ghi chưa đặt', () => {
  const html = renderToStaticMarkup(StatisticsNutrition({ stats: stats([plg('protein', 17.4, null, null, null, 'OK')]) }));
  assert.match(rowOf(html, 'Tỷ lệ P : L : G thực tế'), /data-tip="Đạt chuẩn · chưa có chuẩn"/);
});

test('Trường chưa đặt tỷ lệ calo thì tỷ lệ đạt theo chất nói rõ chỗ cần đặt', () => {
  const row = { ...plg('lipid', 31.6, 30, 40, null, 'OK'), attainment: 93 };
  const html = renderToStaticMarkup(StatisticsNutrition({ stats: stats([row]) }));
  assert.match(rowOf(html, 'Tỷ lệ đạt theo chất'), /data-tip="Trường chưa đặt mục tiêu"/);
  assert.ok(!html.includes('cơ cấu áp dụng'));
});

test('Ô chưa có số liệu (—) không gắn bóng chữ', () => {
  const html = renderToStaticMarkup(
    StatisticsNutrition({
      stats: stats([plg('protein', null, 13, 20, 15, null), { key: 'animalProteinShare', percent: null, min: 60, max: 100, status: null }]),
    }),
  );
  assert.ok(!rowOf(html, 'Tỷ lệ P : L : G thực tế').includes('data-tip'));
  assert.ok(!rowOf(html, 'Động vật – thực vật').includes('data-tip'));
});

test('Bóng chữ ngắn, không quá 45 ký tự', () => {
  const html = renderToStaticMarkup(
    StatisticsNutrition({
      stats: stats([
        { ...plg('glucid', 51.1, 47, 50, 50, 'HIGH'), attainment: 99 },
        { key: 'animalLipidShare', percent: 50.6, min: 60, max: 80, status: 'LOW' },
        { key: 'animalProteinG', attainment: 123, min: 13.17, max: 16.9, status: 'HIGH' },
      ]),
    }),
  );
  const tips = [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(tips.length >= 4);
  for (const tip of tips) assert.ok(tip.length <= 45, tip);
});
