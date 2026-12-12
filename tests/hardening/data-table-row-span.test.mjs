import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';

// Render DataTable thật, thay các phụ thuộc giao diện bằng bản rút gọn
const source = await readFile(new URL('../../src/components/ui/DataTable.jsx', import.meta.url), 'utf8');
const stubs = `import React from 'react';
const clickableRowProps=()=>({});
const Pagination=()=>null;
const paginate=(rows)=>rows;
const EmptyState=({title})=>React.createElement('div',null,title);
const ErrorState=()=>React.createElement('div',null,'lỗi');
const SkeletonRows=()=>null;
`;
const { code } = await transformWithOxc(stubs + source.replace(/^import .*;\r?\n/gm, ''), 'DataTable.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const { DataTable } = await import(
  `data:text/javascript;base64,${Buffer.from(code.replace('from "react"', `from ${JSON.stringify(import.meta.resolve('react'))}`)).toString('base64')}`
);
const React = await import('react');
const render = (props) => renderToStaticMarkup(React.createElement(DataTable, props));
const cellsPerRow = (html) => [...html.matchAll(/<tr>(.*?)<\/tr>/g)].slice(1).map(([, row]) => (row.match(/<td/g) || []).length);

const rows = [
  { id: 'a1', group: 'A', part: 'Tổng', span: 3 },
  { id: 'a2', group: 'A', part: 'Động vật', span: 0 },
  { id: 'a3', group: 'A', part: 'Thực vật', span: 0 },
  { id: 'b1', group: 'B', part: 'Tổng', span: 1 },
];

test('rowSpan gộp ô theo chiều dọc: ô đầu trải xuống, các dòng bị gộp bỏ ô đó', () => {
  const html = render({
    rows,
    columns: [
      { key: 'group', header: 'Nhóm', rowSpan: (r) => r.span },
      { key: 'part', header: 'Phần' },
    ],
  });
  assert.match(html, /<td rowspan="3">A<\/td>/);
  assert.equal((html.match(/rowspan=/g) || []).length, 1, 'dòng chỉ một ô (span 1) không gắn rowSpan');
  assert.deepEqual(cellsPerRow(html), [2, 1, 1, 2]);
});

test('không truyền rowSpan thì mỗi dòng đủ ô như cũ', () => {
  const html = render({
    rows,
    columns: [
      { key: 'group', header: 'Nhóm' },
      { key: 'part', header: 'Phần' },
    ],
  });
  assert.doesNotMatch(html, /rowspan=/);
  assert.deepEqual(cellsPerRow(html), [2, 2, 2, 2]);
});
