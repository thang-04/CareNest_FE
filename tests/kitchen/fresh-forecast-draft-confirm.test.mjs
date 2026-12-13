import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const react = `import React, { useState, useEffect, useMemo, useRef, useCallback, forwardRef } from ${JSON.stringify(import.meta.resolve('react'))};`;
async function load(file, bindings) {
  const source = await readFile(new URL(`../../src/${file}`, import.meta.url), 'utf8');
  const { code } = await transformWithOxc(`${react}\n${bindings}\n${source.replace(/^import [\s\S]*?;\r?\n/gm, '')}`, file, {
    lang: 'jsx',
    jsx: { runtime: 'classic' },
  });
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return { url, exports: await import(url) };
}

// Thành phần UI chung được thay bằng bản HTML tối giản để đọc được chữ và nút trên màn
const ui = `
const Button = ({children, disabledReason, disabled}) => <button disabled={disabled || !!disabledReason} title={disabledReason}>{children}</button>;
const DataTable = ({columns, rows}) => <table><thead><tr>{columns.map((c) => <th key={c.key}>{c.header}</th>)}</tr></thead>
  <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>)}</tbody></table>;
const TextField = ({value, 'aria-label': label}) => <input aria-label={label} value={value} readOnly />;
const SelectField = ({value, children}) => <select value={value} onChange={() => {}}>{children}</select>;
const EmptyState = ({title}) => <p>{title}</p>;
const ErrorState = () => <p>Lỗi</p>, LoadingState = () => <p>Đang tải</p>;
const Breadcrumb = () => null, PageHeader = () => null, Modal = ({open, children, footer}) => open ? <div>{children}{footer}</div> : null;
const ConfirmationModal = () => null, PrintPaperFit = () => null, PrintToolbar = () => null, Spinner = () => null, StatCard = () => null;
const Tabs = ({items}) => <div role="tablist">{items.map((t) => <button key={t.key}>{t.label} {t.count}</button>)}</div>;
const WeekPicker = () => null, DateInput = () => null, FormField = ({children}) => <div>{children}</div>;
const Link = ({children, to}) => <a href={to}>{children}</a>;
const ForecastStatusBadge = ({status}) => <span className="badge">{({DRAFT: 'Nháp', CONFIRMED: 'Đã chốt'})[status]}</span>;
const ForecastDayPlanBadge = () => null, dayShort = String, fmtQty = (v) => String(Number(v));
const formatDate = (v) => v.split('-').reverse().join('/'), formatDateTime = String, formatWeekdayDate = String;
const todayInput = () => '2026-12-10', isIsoDate = (v) => /^\\d{4}-\\d{2}-\\d{2}$/.test(v || '');
const ArrowLeft = () => null, Trash2 = () => null, Save = () => null, Plus = () => null;
const CheckCircle2 = () => null, AlertTriangle = () => null, Lock = () => null;
const Checkbox = ({checked}) => <input type="checkbox" checked={checked} readOnly />;
const Printer = forwardRef(() => null);
const RowMenu = ({icon, text}) => <button>{icon} {text}</button>, useSuppliers = () => ({ data: [] });
const useToast = () => ({success() {}, error() {}});
const useNavigate = () => () => {}, useSearchParams = () => [new URLSearchParams()], useParams = () => ({id: '7'});
const kitchenCrumbs = () => [], KITCHEN_PAGES = {}, personName = (v) => v || '';
const freshGoodsApi = {}, NOTE_MAX = 500, FORECAST_STATUS_LABELS = {DRAFT: 'Nháp', CONFIRMED: 'Đã chốt'};
`;

const diffsUtil = await load('utils/kitchen/forecastDiffs.js', '');
const tables = await load('components/kitchen/FreshForecastTables.jsx', ui);
const freshSection = await load(
  'components/kitchen/ForecastFreshSection.jsx',
  `${ui}
const ForecastAdjustmentPrint = () => null;
import { ${Object.keys(tables.exports).join(', ')} } from ${JSON.stringify(tables.url)};
import { ${Object.keys(diffsUtil.exports).join(', ')} } from ${JSON.stringify(diffsUtil.url)};`,
);
const print = await load(
  'components/kitchen/FreshForecastPrint.jsx',
  `${ui}\nconst PrintHeader = () => null;\nconst PrintSignRow = ({signers}) => <div>{signers.map((s) => <span key={s.title}>{s.title}</span>)}</div>;`,
);

const food = (id, name, unit = 'kg') => ({ id, name, purchaseUnit: unit });
const base = {
  id: 7,
  campusId: 1,
  periodFrom: '2026-12-14',
  periodTo: '2026-12-18',
  note: '',
  createdAt: '2026-12-10T08:30',
  createdBy: 'Cô Lan',
  canManage: true,
  deletable: true,
  counts: [],
  days: [{ date: '2026-12-14' }, { date: '2026-12-15' }],
  lines: [{ food: food(1, 'Thịt lợn'), purchaseTotal: 12, byDate: [], supplierName: 'NCC A' }],
  dryLines: [],
  dryOrder: [{ food: food(2, 'Gạo'), purchaseQuantity: 10 }],
  supplierDiffs: [],
};
const draft = { ...base, status: 'DRAFT' };
const confirmed = {
  ...base,
  status: 'CONFIRMED',
  deletable: false,
  confirmedAt: '2026-12-11T09:00',
  confirmedBy: 'Cô Hoa',
  supplierDiffs: [
    { date: '2026-12-16', food: food(1, 'Thịt lợn'), purchaseOrdered: 12, purchaseNeeded: 14, purchaseDiff: 2 },
    { date: '2026-12-17', food: food(3, 'Rau cải'), purchaseOrdered: 5, purchaseNeeded: 4, purchaseDiff: -1 },
  ],
};

const confirmedWithDiffs = {
  ...confirmed,
  lines: [
    {
      food: food(5, 'Cá basa'),
      purchaseTotal: 6,
      byDate: [{ date: '2026-12-16', purchaseQuantity: 6 }],
      supplierId: 1,
      supplierName: 'NCC A',
    },
    {
      food: food(6, 'Cải ngọt'),
      purchaseTotal: 5.5,
      byDate: [{ date: '2026-12-16', purchaseQuantity: 5.5 }],
      supplierId: 2,
      supplierName: 'NCC B',
    },
  ],
  days: [{ date: '2026-12-16' }],
  supplierDiffs: [
    { date: '2026-12-16', food: food(5, 'Cá basa'), purchaseOrdered: 6, purchaseNeeded: 6.6, purchaseDiff: 0.6 },
    { date: '2026-12-16', food: food(6, 'Cải ngọt'), purchaseOrdered: 5.5, purchaseNeeded: 5.2, purchaseDiff: -0.3 },
  ],
};

const detailFor = async (forecast) => {
  const tableNames = Object.keys(tables.exports).join(', ');
  const detail = await load(
    'components/kitchen/FreshForecastDetail.jsx',
    `${ui}
import { ${tableNames} } from ${JSON.stringify(tables.url)};
const FreshForecastPrint = () => null;
import { ForecastFreshSection } from ${JSON.stringify(freshSection.url)};
const useFreshForecast = () => ({ data: ${JSON.stringify(forecast)}, setData() {}, reload() {} });`,
  );
  return renderToStaticMarkup(createElement(detail.exports.FreshForecastDetail, { campus: { campusId: '1', campuses: [] } }));
};

test('forecast list drops the version column and filters by draft or confirmed', async () => {
  const list = await load(
    'components/kitchen/FreshForecastList.jsx',
    `${ui}
const useFilterParams = (d) => [d, () => {}, () => {}, []], clampPage = (p) => p, DEFAULT_PAGE_SIZE = 8;
const filterForecasts = (rows) => rows;
const useAuth = () => ({user: {id: 'vp'}}), usePageReadOnly = () => ({}), canManageForecastAt = () => true;
const useFreshForecasts = () => ({data: [{id: 1, periodFrom: '2026-12-21', periodTo: '2026-12-25', status: 'DRAFT', foodCount: 18},
  {id: 2, periodFrom: '2026-12-14', periodTo: '2026-12-18', status: 'CONFIRMED', foodCount: 17}]});
const KbCampusFilter = () => null, KbOptionalDateFilter = () => null, FreshForecastCreateModal = () => null;
const forecastScopePath = () => '/kitchen/forecast';`,
  );
  const html = renderToStaticMarkup(createElement(list.exports.FreshForecastList, { campus: { campusId: '1', campuses: [] } }));
  assert.doesNotMatch(html, /<th>Bản<\/th>/);
  assert.match(html, /<span class="badge">Nháp<\/span>/);
  assert.match(html, /<span class="badge">Đã chốt<\/span>/);
  assert.match(html, /<option value="DRAFT">Nháp<\/option>/);
  assert.match(html, /<option value="CONFIRMED">Đã chốt<\/option>/);
  assert.doesNotMatch(html, /value="current"|value="replaced"/);
});

test('draft detail offers save, confirm and delete but no outdated refresh', async () => {
  const html = await detailFor(draft);
  assert.match(html, /Bản nháp: số tự cập nhật theo cân đối lần 1\. Soát xong bấm Chốt rồi gửi NCC\./);
  assert.match(html, /<button[^>]*>Chốt bản dự trù<\/button>/);
  assert.match(html, /<button[^>]*>Lưu<\/button>/);
  assert.match(html, /Xóa bản dự trù/);
  assert.match(html, /aria-label="Lượng đặt Gạo"/);
  assert.match(html, /aria-label="Ghi chú bản dự trù"/);
  assert.doesNotMatch(html, /Cập nhật bản dự trù/);
});

test('draft note field sits inside the padded card body', async () => {
  const html = await detailFor({ ...draft, note: 'Tuần 3' });
  assert.match(html, /<div class="card__body"><input aria-label="Ghi chú bản dự trù"/);
});

test('dry order quantity uses a decimal comma and keeps 3,5 as 3.5 in any browser language', () => {
  const changes = [];
  const lines = [{ food: food(2, 'Gạo'), purchaseQuantity: 27.54 }];
  const table = tables.exports.ForecastDryOrderTable({ lines, editable: true, onChange: (...args) => changes.push(args) });
  const field = table.props.columns.find((c) => c.key === 'qty').render(lines[0]).props.children[0];
  // type="number" đổi dấu thập phân theo ngôn ngữ trình duyệt: Chrome tiếng Anh nhận "3,5" thành 35
  assert.notEqual(field.props.type, 'number');
  assert.equal(field.props.inputMode, 'decimal');
  assert.equal(field.props.value, '27,54');
  for (const typed of ['3,5', '3.5', '3,', '']) field.props.onChange({ target: { value: typed } });
  assert.deepEqual(changes, [
    [0, '3.5'],
    [0, '3.5'],
    [0, '3.'],
    [0, ''],
  ]);
});

test('draft with a day missing balance round 1 cannot be confirmed and lists that day', async () => {
  const html = await detailFor({ ...draft, days: [{ date: '2026-12-14' }, { date: '2026-12-15', balanceMissing: true }] });
  assert.match(html, /<button disabled="" title="Cân đối lần 1 các ngày: 15\/12\/2026">Chốt bản dự trù<\/button>/);
});

test('draft whose period has passed cannot be confirmed', async () => {
  const html = await detailFor({ ...draft, periodFrom: '2026-12-01', periodTo: '2026-12-05' });
  assert.match(html, /<button disabled="" title="Kỳ đã qua, không chốt được">Chốt bản dự trù<\/button>/);
});

test('detail renders without throwing while the forecast is still loading', async () => {
  const html = await detailFor(undefined);
  assert.doesNotMatch(html, /Chốt bản dự trù/);
});

test('draft without manage right shows no edit or confirm controls', async () => {
  const html = await detailFor({ ...draft, canManage: false, deletable: false });
  assert.doesNotMatch(html, /Chốt bản dự trù|<button[^>]*>Lưu<\/button>|Xóa bản dự trù|aria-label="Lượng đặt/);
});

test('confirmed detail shows who confirmed, without edit or delete', async () => {
  const html = await detailFor(confirmed);
  assert.match(html, /Đã chốt bởi Cô Hoa lúc 2026-12-11T09:00/);
  assert.doesNotMatch(html, /Xóa bản dự trù|Chốt bản dự trù|aria-label="Lượng đặt/);
});

test('confirmed detail shows differences inline in the fresh goods table with summary, filter and print menu', async () => {
  const html = await detailFor(confirmedWithDiffs);
  assert.match(html, /Cân đối đổi sau khi chốt<\/span><span><b>2<\/b> thực phẩm · <b>2<\/b> nhà cung cấp cần báo/);
  assert.match(html, /<button>Có thay đổi 2<\/button>/);
  assert.match(html, /In phiếu điều chỉnh/);
  assert.match(html, /<span class="kb-delta kb-delta--up" title="Cần 6\.6 kg · đã đặt 6 kg">▲ 0\.6<\/span>/);
  assert.match(html, /<span class="kb-delta kb-delta--down" title="Cần 5\.2 kg · đã đặt 5\.5 kg">▼ 0\.3<\/span>/);
  assert.doesNotMatch(html, /[▲▼] [+−]/);
  assert.match(html, /kb-delta-row/);
  assert.doesNotMatch(html, /cần báo NCC/);
});

test('draft and unchanged confirmed forecasts show no difference summary, print menu or diff cells', async () => {
  for (const forecast of [
    { ...draft, supplierDiffs: [] },
    { ...confirmedWithDiffs, status: 'DRAFT', supplierDiffs: [] },
    { ...confirmed, supplierDiffs: [] },
  ]) {
    const html = await detailFor(forecast);
    assert.doesNotMatch(html, /Cân đối đổi sau khi chốt|In phiếu điều chỉnh|kb-delta/);
  }
});

test('draft print carries a large NHÁP band; confirmed print does not', () => {
  const draftHtml = renderToStaticMarkup(createElement(print.exports.FreshForecastPrint, { forecast: draft }));
  assert.match(draftHtml, /class="[^"]*kb-print-draft[^"]*">NHÁP</);
  const confirmedHtml = renderToStaticMarkup(createElement(print.exports.FreshForecastPrint, { forecast: confirmed }));
  assert.doesNotMatch(confirmedHtml, /NHÁP/);
});

test('create modal saves as draft and blocks a period overlapping an existing forecast', async () => {
  const modal = await load(
    'components/kitchen/FreshForecastCreateModal.jsx',
    `${ui}
const PERIOD_FROM_PAST = '', countsToForm = (c) => c, forecastInputKey = () => '', validateForecastForm = () => ({});
const emptyForecastForm = ({campusId}) => ({campusId, note: '', counts: [], dryOrder: []});
const weekPeriod = () => ({periodFrom: '2026-12-14', periodTo: '2026-12-18'});
const addDays = () => '2026-12-14', schoolWeekStart = (x) => x, weekShortLabel = String;
const overlapsRange = (fromA, toA, from, to) => fromA <= to && toA >= from;`,
  );
  const render = (existing) =>
    renderToStaticMarkup(createElement(modal.exports.FreshForecastCreateModal, { campusId: '1', existing, onClose() {}, onSaved() {} }));
  const free = render([{ id: 3, periodFrom: '2026-12-21', periodTo: '2026-12-25', status: 'DRAFT' }]);
  assert.match(free, /<button[^>]*>Lưu nháp<\/button>/);
  assert.doesNotMatch(free, /đã có bản dự trù/);
  const taken = render([{ id: 9, periodFrom: '2026-12-16', periodTo: '2026-12-20', status: 'CONFIRMED' }]);
  assert.match(taken, /Kỳ 16\/12\/2026 – 20\/12\/2026 đã có bản dự trù \(Đã chốt\)/);
  assert.match(taken, /Mở bản dự trù đang có/);
  assert.match(taken, /<button disabled="">Lưu nháp<\/button>/);
});

test('note-only save keeps a dry order saved earlier and leaves an untouched suggestion to BE', async () => {
  const tableNames = Object.keys(tables.exports).join(', ');
  const { draftEditValues, draftUpdateBody } = (
    await load(
      'components/kitchen/FreshForecastDetail.jsx',
      `${ui}
import { ${tableNames} } from ${JSON.stringify(tables.url)};
const FreshForecastPrint = () => null, useFreshForecast = () => ({});`,
    )
  ).exports;
  const edited = { ...draftEditValues({ ...draft, dryOrderEdited: true }), note: 'Đổi ghi chú' };
  assert.deepEqual(draftUpdateBody(edited), { note: 'Đổi ghi chú', dryOrder: draft.dryOrder });
  const suggested = { ...draftEditValues({ ...draft, dryOrderEdited: false }), note: 'Đổi ghi chú' };
  assert.deepEqual(draftUpdateBody(suggested), { note: 'Đổi ghi chú', dryOrder: null });
});

test('confirmed table shows a food that only exists in the balance as a dash cell with the rise', async () => {
  const html = await detailFor({
    ...confirmedWithDiffs,
    supplierDiffs: [
      ...confirmedWithDiffs.supplierDiffs,
      { date: '2026-12-16', food: food(9, 'Tôm'), purchaseOrdered: 0, purchaseNeeded: 2, purchaseDiff: 2 },
    ],
  });
  assert.match(html, /Tôm/);
  assert.match(html, /<span class="kb-qty__value"><span class="muted">—<\/span><\/span><span class="kb-delta kb-delta--up" title="[^"]*">▲ 2<\/span>/);
});

test('adjustment print gives one page per supplier with the new quantity, not an accumulated one', () => {
  const groups = [
    { key: 'id:1', name: 'Thủy sản Minh Thu', rows: [confirmedWithDiffs.supplierDiffs[0]] },
    { key: 'id:2', name: 'HTX Rau', rows: [confirmedWithDiffs.supplierDiffs[1]] },
  ];
  const html = renderToStaticMarkup(
    createElement(print.exports.ForecastAdjustmentPrint, {
      forecast: { ...confirmedWithDiffs, confirmedAt: '2026-12-11T08:20:00Z' },
      campusName: 'Cơ sở 2',
      groups,
    }),
  );
  assert.equal(html.match(/PHIẾU ĐIỀU CHỈNH ĐẶT HÀNG/g).length, 2);
  assert.equal(html.match(/kb-adjust-page/g).length, 2);
  assert.match(html, /Gửi: Thủy sản Minh Thu/);
  assert.match(html, /Cơ sở 2/);
  assert.match(html, /GIAO THEO SỐ MỚI/);
  assert.match(html, />6\.6</);
  assert.doesNotMatch(html, />0\.6</);
  assert.match(html, />▲ 0\.6</);
  assert.match(html, />▼ 0\.3</);
  assert.match(html, /Các mặt hàng và ngày khác giữ nguyên như đơn đã gửi\./);
  assert.match(html, /Người lập/);
  assert.match(html, /Nhà cung cấp xác nhận/);
});
