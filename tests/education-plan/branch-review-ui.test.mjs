import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const source = await readFile(new URL('../../src/components/education-plan/reviewUi.jsx', import.meta.url), 'utf8');
const isolated = source.replace(/^import .*;\r?\n/gm, '');
const stubs = `import React, {useState} from 'react'; const RowMenu=({label,items})=>React.createElement('button',{'aria-label':label},items.map(i=>i.label).join('|')); const Check = () => null, Send = () => null, Undo2 = () => null; const Card=()=>null, Field=()=>null, History=()=>null, Modal=()=>null, Notice=()=>null, fmtDateTime=()=>'';\n`;
const { code } = await transformWithOxc(stubs + isolated, 'reviewUi.jsx', { lang: 'jsx', jsx: { runtime: 'classic' } });
const { ReviewActions } = await import(
  `data:text/javascript;base64,${Buffer.from(code.replace('from "react"', `from ${JSON.stringify(import.meta.resolve('react'))}`)).toString('base64')}`
);
const render = (props) => renderToStaticMarkup(React.createElement(ReviewActions, { name: 'nhánh', sendTo: 'Tổ trưởng', ...props }));
test('showSend mặc định false giữ caller cũ; nhánh luôn hiện và giải thích quyền thiếu', () => {
  assert.equal(render({ can: {} }), '');
  const html = render({ can: {}, showSend: true, sendDisabledReason: 'Chỉ được xem' });
  // Tiền 05/11: nút gửi không bao giờ mờ; bấm thì báo lý do
  assert.doesNotMatch(html, /disabled/);
  assert.match(html, /aria-description="Chỉ được xem"/);
  assert.match(html, /> Gửi duyệt<\/button>/);
  assert.doesNotMatch(html, /Gửi Tổ trưởng duyệt/);
});
test('send thống nhất Gửi duyệt, giữ giải thích và nút duyệt trả lại', () => {
  assert.doesNotMatch(render({ can: { send: true } }), /disabled/);
  const html = render({ can: { send: true, approve: true, reject: true }, sendBlocked: 'Còn 2 tuần chưa đặt tên' });
  assert.match(html, /title="Còn 2 tuần chưa đặt tên"/);
  assert.doesNotMatch(html, /disabled/);
  assert.match(html, /Trả lại/);
  assert.match(html, /Duyệt/);
});

test('review action cho phép đồng bộ kiểu viền ở màn năm học, caller cũ giữ primary', () => {
  assert.match(render({ can: { approve: true } }), /btn--primary/);
  const html = render({ can: { approve: true, send: true }, variant: 'btn--outline-primary' });
  assert.equal((html.match(/btn--outline-primary/g) || []).length, 2);
  assert.doesNotMatch(html, /btn--primary/);
});

test('approveLabel tùy biến cho phép hiển thị Ban hành hoặc Duyệt theo vòng', () => {
  const html = render({ can: { approve: true }, approveLabel: 'Ban hành' });
  assert.match(html, /Ban hành/);
});

test('EDU-93: menu trên dòng chỉ chứa các thao tác được phép theo lượt', () => {
  const menu = (can, approveLabel) => render({ reviewMenu: true, can, approveLabel });
  assert.equal(menu({}), '');
  assert.equal(menu({ approve: true, reject: true }), '<button aria-label="Thao tác với nhánh">Duyệt|Trả lại</button>');
  assert.equal(menu({ approve: true }, 'Ban hành'), '<button aria-label="Thao tác với nhánh">Ban hành</button>');
  assert.equal(menu({ reject: true }), '<button aria-label="Thao tác với nhánh">Trả lại</button>');
});
