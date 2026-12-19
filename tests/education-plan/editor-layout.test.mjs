import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithOxc } from 'vite';

const read = (file) => readFile(new URL('../../src/' + file, import.meta.url), 'utf8');
const header = await read('layouts/Header.jsx');
const stubs = `
  import React from ${JSON.stringify(import.meta.resolve('react'))};
  let ctx;
  export const setYear = value => { ctx = value; };
  const useSchoolYear = () => ctx;
  const useGuardedNavigate = () => ({});
  const CalendarDays = () => null, ChevronDown = CalendarDays, HeaderSearch = CalendarDays, NotificationBell = CalendarDays;
`;
const { code } = await transformWithOxc(stubs + header.slice(header.indexOf('export function Header')), 'Header.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const { Header, setYear } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('Header shows the selected year and preserves its complete status in the native picker', () => {
  setYear({
    schoolYear: '2',
    schoolYears: [
      { id: 1, label: '2025 - 2026' },
      { id: 2, label: '2026 - 2027', statusLabel: 'Đang hoạt động' },
    ],
  });
  const html = renderToStaticMarkup(React.createElement(Header));
  assert.match(html, /class="header__year-label"[^>]*>2026 - 2027</);
  assert.match(html, /<option value="2" selected="">2026 - 2027 · Đang hoạt động<\/option>/);
});

test('Header displays an empty year consistently', () => {
  setYear({ schoolYear: '', schoolYears: [] });
  const html = renderToStaticMarkup(React.createElement(Header));
  assert.match(html, /class="header__year-label"[^>]*>Chưa có năm học</);
  assert.match(html, /<option[^>]*>Chưa có năm học<\/option>/);
});

test('Day activity columns use dedicated sizes independent from the goal table', async () => {
  const body = await read('components/education-plan/WeekPlanBody.jsx');
  const css = await read('styles/modules/education-plan.css');
  for (const name of ['ga-day-step', 'ga-day-note', 'ga-day-actions']) {
    assert.ok(body.includes('<col className="' + name + '"'));
    assert.ok(css.includes('.ga-day-activity-tables .' + name + ' {'));
  }
});

test('SortableList places the accessible instructions and live region outside table rows', async () => {
  const sortable = await read('components/ui/Sortable.jsx');
  assert.match(sortable, /accessibility=\{\{[^}]*container: document\.body[^}]*screenReaderInstructions/);
});

test('Day activity titles wrap while resource buttons stay together on laptops', async () => {
  const body = await read('components/education-plan/WeekPlanBody.jsx');
  const css = await read('styles/modules/education-plan.css');
  assert.match(body, /className="ga-day-activity-header">\s*<span className="ga-day-activity-title">[^<]+<\/span>\s*\{resourceActions/);
  assert.match(css, /\.ga-day-activity-title \{[^}]*overflow-wrap: anywhere/);
  assert.match(css, /@media \(min-width: 768px\) \{\s*\.ga-day-activity-header \{[^}]*minmax\(0, 1fr\) max-content/);
  assert.match(css, /\.ga-day-activity-header \.ga-resource-actions \{[^}]*flex-wrap: nowrap/);
  assert.match(css, /\.ga-day-activity-header \.ga-resource-actions \.ga-resource-action \{[^}]*white-space: nowrap/);
});
