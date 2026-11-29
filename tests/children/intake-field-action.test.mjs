import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithOxc } from 'vite';

const stripImports = (source) => source.replace(/^import [\s\S]*? from '[^']+';\r?\n/gm, '');
const sheet = await readFile(new URL('../../src/components/children/IntakeSheet.jsx', import.meta.url), 'utf8');
const field = await readFile(new URL('../../src/components/form/FormField.jsx', import.meta.url), 'utf8');
const portrait = await readFile(new URL('../../src/components/children/PortraitPicker.jsx', import.meta.url), 'utf8');
const { code } = await transformWithOxc(
  `import React, { Children, cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
  const PortraitImage = ({ source, alt, children }) => source ? <img src={source} alt={alt} /> : children;
  const Upload = () => null, Trash2 = () => null, UserRound = () => null;
  const PORTRAIT_ACCEPT = 'image/*';
  ${stripImports(field)}
  ${stripImports(portrait)}
  ${stripImports(sheet)}`,
  'IntakeSheet.jsx',
  { lang: 'jsx', jsx: { runtime: 'classic' } },
);
const { IntakeField, IntakePortraitField } = await import(
  `data:text/javascript;base64,${Buffer.from(code.replace('from "react"', `from ${JSON.stringify(import.meta.resolve('react'))}`)).toString('base64')}`
);

test('ảnh chỉ đọc vẫn hiển thị ảnh đã lưu và bỏ thao tác chọn ảnh', () => {
  const props = { label: 'Ảnh của trẻ', photoUrl: '/portrait.jpg', required: true, changeLabel: 'Đổi ảnh' };
  const readOnly = renderToStaticMarkup(React.createElement(IntakePortraitField, { ...props, readOnly: true, file: 'stale.jpg' }));
  assert.match(readOnly, /<img src="\/portrait\.jpg" alt="Ảnh của trẻ"/);
  assert.doesNotMatch(readOnly, /<input|<button|<label|stale\.jpg|Đổi ảnh/);

  const editable = renderToStaticMarkup(React.createElement(IntakePortraitField, props));
  assert.match(editable, /<input[^>]*type="file"/);
  assert.match(editable, /Đổi ảnh/);
});

for (const sheet of [true, false]) {
  test(`ô điện thoại ${sheet ? 'dạng phiếu' : 'thường'} giữ nhãn đúng input khi có thao tác đổi số`, () => {
    for (const withAction of [true, false]) {
      const html = renderToStaticMarkup(
        React.createElement(
          IntakeField,
          {
            sheet,
            label: 'Số điện thoại',
            error: 'Kiểm thử lỗi',
            action: withAction ? React.createElement('button', { type: 'button' }, 'Đổi số') : null,
          },
          React.createElement('input', { value: '0900000001', readOnly: true }),
        ),
      );
      const labelId = html.match(/<label[^>]*for="([^"]+)"/)[1];
      assert.ok(html.includes(`id="${labelId}"`));
      assert.match(html, /<input[^>]*aria-invalid="true"/);
      assert.ok(html.includes(`aria-describedby="${labelId}-error"`));
      assert.equal(html.includes('Đổi số'), withAction);
    }
  });
}
