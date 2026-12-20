import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Cân đối lần 2: bảng tổng hợp hiện lượng lần 1 và lệch đúng số BE trả (DayBalanceResponse.SummaryRow/CampusShare)
const read = (file) => readFile(new URL(`../../src/components/menu-planning/balance/${file}`, import.meta.url), 'utf8');
const strip = (source) => source.replace(/^import [\s\S]*?;\r?\n/gm, '').replace(/^export (?=function|const)/gm, '');
const stubs = `import React from 'react';
const Link=({children})=>React.createElement('a',null,children);
const ArrowUp=()=>React.createElement('i',null,'up');
const ArrowDown=()=>React.createElement('i',null,'down');
const DataTable=({columns,rows})=>React.createElement('table',null,React.createElement('tbody',null,rows.map((r)=>React.createElement('tr',{key:r.foodId},columns.map((c)=>React.createElement('td',{key:c.key},c.render?c.render(r):r[c.key]))))));
const formatMoney=(v)=>String(v);
const baseUnitLabels=()=>({small:'g',big:'kg'});
const formatAmount=(v)=>String(Number(v));
const withStorageOrder=(rows)=>rows;
const storageGroupLabel=String;
`;
const source = `${stubs}${strip(await read('BalanceDiff.jsx'))}\n${(await read('BalanceSummaryTable.jsx')).replace(/^import [\s\S]*?;\r?\n/gm, '')}`;
const { code } = await transformWithOxc(source, 'BalanceSummaryTable.jsx', { lang: 'jsx', jsx: { runtime: 'classic' } });
const resolved = code.replace(/from "react"/g, `from ${JSON.stringify(import.meta.resolve('react'))}`);
const { BalanceSummaryTable } = await import(`data:text/javascript;base64,${Buffer.from(resolved).toString('base64')}`);

const view = (row) => ({
  campuses: [{ campusId: 1, name: 'Cơ sở 1' }],
  foods: [{ foodId: 7, name: 'Thịt lợn', purchaseUnit: 'kg', storage: 'FRESH' }],
  summary: [row],
});

test('lần 2 hiện mũi tên lệch cạnh tổng trường và phần cơ sở, số lần 1 ở chú thích', () => {
  const html = renderToStaticMarkup(
    createElement(BalanceSummaryTable, {
      view: view({
        foodId: 7,
        purchaseQuantity: 1.9,
        round1PurchaseQuantity: 2.1,
        purchaseDiff: -0.2,
        cost: 0,
        campuses: [{ campusId: 1, purchaseQuantity: 1.9, round1PurchaseQuantity: 1.6, purchaseDiff: 0.3 }],
      }),
    }),
  );
  assert.match(html, /class="td-bal-diff td-bal-diff--down" title="Giảm 0\.2 so với lần 1 \(2\.1\)"[^>]*><i>down<\/i>0\.2<\/span>/);
  assert.match(html, /class="td-bal-diff td-bal-diff--up" title="Tăng 0\.3 so với lần 1 \(1\.6\)"[^>]*><i>up<\/i>0\.3<\/span>/);
  assert.match(html, /cần báo nhà cung cấp/);
});

test('lần 1 (không có số lần 1) và dòng không lệch không hiện dòng phụ', () => {
  for (const row of [
    { foodId: 7, purchaseQuantity: 2, round1PurchaseQuantity: null, purchaseDiff: null, cost: 0, campuses: [] },
    { foodId: 7, purchaseQuantity: 2, round1PurchaseQuantity: 2, purchaseDiff: 0, cost: 0, campuses: [] },
  ]) {
    const html = renderToStaticMarkup(createElement(BalanceSummaryTable, { view: view(row) }));
    assert.doesNotMatch(html, /td-bal-diff |so với lần 1/);
  }
});
