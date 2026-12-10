import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Bảng thực phẩm cân đối render với component chung giả: chỉ kiểm cột tên có nút xem thực phẩm
const source = await readFile(new URL('../../src/components/menu-planning/balance/BalanceFoodTable.jsx', import.meta.url), 'utf8');
const stubs = `import React, { useState } from 'react';
const Button=({icon,variant,...p})=>React.createElement('button',p);
const Checkbox=(p)=>React.createElement('input',{type:'checkbox',...p});
const DataTable=({columns,rows})=>React.createElement('table',null,React.createElement('tbody',null,rows.map((r)=>React.createElement('tr',{key:r.foodId},columns.map((c)=>React.createElement('td',{key:c.key},c.render?c.render(r):r[c.key]))))));
const Info=()=>null;
const FoodInfoModal=()=>React.createElement('div',null,'modal');
const NumberCell=()=>null;
const MEAL_SESSION_LABELS={};
const formatMoney=(v)=>String(v);
const baseUnitLabels=()=>({small:'g',big:'kg'});
const formatAmount=(v)=>String(v);
const foodRowsOf=(view)=>view.rows;
const withStorageOrder=(rows)=>rows;
const storageGroupLabel=String;
`;
const { code } = await transformWithOxc(stubs + source.replace(/^import [\s\S]*?;\r?\n/gm, ''), 'BalanceFoodTable.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const resolved = code.replace(/from "react"/g, `from ${JSON.stringify(import.meta.resolve('react'))}`);
const { BalanceFoodTable } = await import(`data:text/javascript;base64,${Buffer.from(resolved).toString('base64')}`);

test('Cân đối khẩu phần: mỗi thực phẩm có nút xem thông tin, kể cả khi chỉ xem', () => {
  const view = {
    groups: [{ ageGroupId: 1, children: 12 }],
    rows: [
      { foodId: 7, code: 'VDD4007', name: 'Cà rốt', meals: [], storage: 'FRESH' },
      { foodId: 9, code: 'VDD1004', name: 'Gạo tẻ', meals: [], storage: 'DRY' },
    ],
  };
  const html = renderToStaticMarkup(createElement(BalanceFoodTable, { view, group: { ageGroupId: 1, name: 'Nhà trẻ' } }));
  assert.match(html, /aria-label="Thông tin Cà rốt"/);
  assert.match(html, /aria-label="Thông tin Gạo tẻ"/);
});
