import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const react = `import React, { useState, useEffect, useMemo, useRef } from ${JSON.stringify(import.meta.resolve('react'))};`;
async function load(file, bindings) {
  const source = await readFile(new URL(`../../src/${file}`, import.meta.url), 'utf8');
  const { code } = await transformWithOxc(`${react}\n${bindings}\n${source.replace(/^import [\s\S]*?;\r?\n/gm, '')}`, file, {
    lang: 'jsx',
    jsx: { runtime: 'classic' },
  });
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return { url, exports: await import(url) };
}
const fixture = `const campuses = [{id:'1', name:'Cơ sở 1'}, {id:'2', name:'Cơ sở 2'}];
const campus = {campusId:'1', canPick:true, campuses};`;
const filters = await load(
  'components/kitchen/KitchenFilters.jsx',
  `${fixture}
const useMasterData = () => ({campuses});
const ALL_CAMPUSES = 'all', ALL_MEAL_SESSIONS = [], MEAL_SESSION_LABELS = {};
const SelectField = ({value, children, onChange}) => <select value={value} onChange={onChange}>{children}</select>;
const DateInput = ({value}) => <input aria-label="Ngày" value={value} readOnly />;
const formatQty = String, isIsoDate = () => true;`,
);
const bindings = `${fixture}
import {KbCampusFilter, KbDateFilter, KbOptionalDateFilter} from ${JSON.stringify(filters.url)};
const SelectField = ({value, children, onChange}) => <select value={value} onChange={onChange}>{children}</select>;
const useFilterParams = (d) => [d, () => {}, () => {}, []], clampPage = (p) => p, filterForecasts = (rows) => rows || [], DEFAULT_PAGE_SIZE = 8;
const useNavigate = () => () => {}, useSearchParams = () => [new URLSearchParams()];
const useAuth = () => ({user:{id:'vp'}}), useStockCampus = () => campus;
const usePageReadOnly = () => ({}), canManageForecastAt = () => true;
const useFreshForecasts = () => ({data:[],loading:false});
const Button = ({children}) => <button>{children}</button>;
const Link = ({children,to}) => <a href={to}>{children}</a>;
const EmptyState = ({title}) => <p>{title}</p>;
const LoadingState = () => <p>Đang tải</p>;
const PageHeader = () => null, Breadcrumb = () => null, ConfirmationModal = () => null, Modal = () => null;
const WeekPicker = ({value}) => <span>{value}</span>;
const kitchenCrumbs = () => [], KITCHEN_PAGES = {}, ALL_CAMPUSES = 'all';
const freshGoodsApi = {}, createMissingSchoolForecasts = () => {};
const formatDate = String, formatDateTime = String, todayInput = () => '2026-11-30';
const addDays = () => '2026-12-04', schoolWeekStart = x => x, forecastScopePath = () => '/kitchen/forecast';
const Plus = () => null, Printer = () => null;
const ForecastStatusBadge = () => null, FORECAST_STATUS_LABELS = {DRAFT: 'Nháp', CONFIRMED: 'Đã chốt'};
const PrintPaperFit = () => null, PrintToolbar = () => null, FreshForecastPrint = () => null, SchoolForecastPrint = () => null;
const useFoodGroupMap = () => undefined, groupRoundLines = () => [], FOOD_GROUP_LABELS = {}, fmtQty = String;`;
const list = (await load('components/kitchen/FreshForecastList.jsx', bindings)).exports;
const school = (await load('components/kitchen/SchoolForecastWorkspace.jsx', bindings)).exports;

test('campus forecast list actually renders the whole-school filter option', () => {
  const html = renderToStaticMarkup(
    createElement(list.FreshForecastList, {
      campus: {
        campusId: '1',
        canPick: true,
        campuses: [
          { id: '1', name: 'Cơ sở 1' },
          { id: '2', name: 'Cơ sở 2' },
        ],
      },
    }),
  );
  assert.match(html, /<option value="all">Cả trường<\/option>/);
  assert.match(html, /<option value="1" selected="">Cơ sở 1<\/option>/);
  assert.match(html, /<option value="DRAFT">Nháp<\/option>/);
  assert.match(html, /<option value="CONFIRMED">Đã chốt<\/option>/);
  // Không còn lập dự trù riêng một cơ sở: nút trên danh sách cơ sở mở màn Cả trường
  assert.match(html, /<button>Lập dự trù cả trường<\/button>/);
  assert.doesNotMatch(html, /Lập bản dự trù</);
});

test('whole-school page renders all selected and both campus options even while loading forecasts', () => {
  const html = renderToStaticMarkup(createElement(school.SchoolForecastWorkspace, { date: '2026-12-02', week: '2026-11-30' }));
  assert.match(html, /<option value="all" selected="">Cả trường<\/option>/);
  assert.match(html, /<option value="2">Cơ sở 2<\/option>/);
  assert.match(html, /value="2026-12-02"/);
});

test('whole-school page opened with a campus selects that campus in the filter', () => {
  const html = renderToStaticMarkup(
    createElement(school.SchoolForecastWorkspace, { date: '2026-12-02', week: '2026-11-30', campusId: '2' }),
  );
  assert.match(html, /<option value="2" selected="">/);
  assert.doesNotMatch(html, /<option value="all" selected="">/);
});
