import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { renderToStaticMarkup } from 'react-dom/server';
import { missingYearLabels, yearErrorLabels } from '@/models/education-plan/yearPlacement.mjs';

const domains = [{ rows: Array.from({ length: 91 }, (_, i) => ({ kind: 'goal', id: i + 1, text: 'Mục tiêu ' + (i + 1) })) }];
const missing = [51, 61, 71, 81, 91];
const covered = domains[0].rows.map((r) => r.id).filter((id) => !missing.includes(id));
const week = { picks: { 'hoc.0': [{ goalIds: covered }], 'hoc.1': [{ text: 'Gõ tay' }] } };
const start = '2027-01-18';
const input = {
  semesterNo: 2, classId: '6', planId: '66', domains, dayPlans: [],
  rows: [{ type: 'week', theme: { id: 10 }, start }],
  source: { theme: () => null, week: () => week },
};

test('HK2 kiểm toàn bộ MT năm theo thứ tự, HK1 bỏ qua', () => {
  assert.deepEqual(missingYearLabels(input), missing.map((n) => 'MT' + n));
  assert.deepEqual(missingYearLabels({ ...input, semesterNo: 1 }), []);
});

test('chỉ lấy tuần ngày đã có hiệu lực đúng lớp, phiên bản và ngày học', () => {
  const edited = { cards: [{ id: 'a', goalIds: missing }], picks: { ...week.picks, 'hoc.2': [{ cardId: 'a' }] } };
  const day = { classId: 6, yearPlanId: 66, effectiveWeek: 'dossier', weekStart: start, week: edited };
  const check = (d) => missingYearLabels({ ...input, dayPlans: [d] });
  assert.deepEqual(check(day), []);
  const draft = { ...day, themeId: 10, effectiveWeek: 'semester' };
  assert.deepEqual(missingYearLabels({ ...input, draftThemeId: '10', dayPlans: [draft] }), []);
  assert.deepEqual(missingYearLabels({ ...input, draftThemeId: '11', dayPlans: [draft] }), missingYearLabels(input));
  for (const patch of [{ classId: 7 }, { yearPlanId: 2 }, { effectiveWeek: 'semester' }]) {
    assert.deepEqual(check({ ...day, ...patch }), missingYearLabels(input));
  }
  assert.deepEqual(missingYearLabels({ ...input, dayPlans: [day], rows: [{ ...input.rows[0], offDays: [null, null, 'Nghỉ'] }] }), missingYearLabels(input));
});

test('lỗi 7397 giữ nhãn của tổ, không nhận nhầm lỗi 7396', () => {
  const detail = { details: { details: [{ goalId: 3, goalNo: 3 }] } };
  const custom = [{ rows: [{ kind: 'goal', text: 'MT', id: 3, displayLabel: 'TC1.1' }] }];
  assert.deepEqual(yearErrorLabels({ ...detail, errorCode: '7397' }, custom), ['TC1.1']);
  assert.deepEqual(yearErrorLabels({ ...detail, errorCode: 7396 }, custom), []);
});

test('bấm gửi thiếu MT năm trả false trước modal, hiện lỗi tại trang, xếp đủ thì cho mở', async () => {
  const source = await readFile(new URL('../../src/components/education-plan/SemesterProgress.jsx', import.meta.url), 'utf8');
  const isolated = source.replace(/^import .* from '([^']+)';/gm, (line, name) =>
    name.startsWith('@/models/') ? line.replace(name, import.meta.resolve(name)) : '');
  const stubs = [
    'import React from ' + JSON.stringify(import.meta.resolve('react')) + ';',
    'export const ctx = { weekPlans: [], classThemePlans: [], dayPlans: [] };',
    'const useEducationPlan = () => ctx, usePolling = () => {}, docReview = () => ({can:{}});',
    'const PlanErrorSummary = ({children}) => <div role="alert">{children}</div>;',
    'const ReviewActions = () => null, ConfirmationModal = () => null, Notice = ({children}) => <div role="alert">{children}</div>;',
    'let idx=0; const state=[]; export const reset=()=>{idx=0};',
    'const useState = (v) => { const i=idx++; return [state[i] ?? v, next=>{state[i]=next}]; };',
  ].join('\n');
  const { code } = await transformWithOxc(stubs + isolated, 'SemesterProgress.jsx', { lang: 'jsx', jsx: { runtime: 'classic' } });
  const ui = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  ui.ctx.weekPlans = [{ ...week, classId: '6', yearPlanId: '66', weekStart: start }];
  const props = {
    ctx: { yearPlan: { id: '66', domains, themes: [{ id: 10, start, end: '2027-01-22' }] } },
    pkg: { id: 'sp', semesterNo: 2, status: 'DRAFT', themeIds: [] },
    classId: '6', saver: {}, weekStart: start,
  };
  const render = () => { ui.reset(); return ui.useSemesterProgress(props); };
  const actions = () => render().actions.props.children.find((c) => c?.props?.beforeOpen).props;
  const open = () => actions().beforeOpen('submit');
  props.pkg.blockedReason = 'DEADLINE_PASSED';
  assert.doesNotMatch(renderToStaticMarkup(render().progress), /quá hạn/);
  actions().onSendBlocked(actions().sendDisabledReason);
  const blocked = renderToStaticMarkup(render().progress);
  assert.match(blocked, /quá hạn/);
  assert.equal((blocked.match(/role="alert"/g) || []).length, 1);
  props.pkg.blockedReason = null;
  assert.doesNotMatch(renderToStaticMarkup(render().progress), /quá hạn/);
  assert.equal(open(), false);
  assert.match(renderToStaticMarkup(render().progress), /Năm học còn mục tiêu chưa được xếp: MT51, MT61, MT71, MT81, MT91/);
  props.draft = { picks: { ...week.picks, 'hoc.2': [{ goalIds: missing }] } };
  props.saver.unsaved = true;
  assert.equal(open(), true);
  assert.doesNotMatch(renderToStaticMarkup(render().progress), /chưa được xếp/);
});
