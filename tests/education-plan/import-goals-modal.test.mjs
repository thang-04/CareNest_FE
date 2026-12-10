import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithOxc } from 'vite';

const path = '../../src/components/education-plan/ImportGoalsModal.jsx';
const source = await readFile(new URL(path, import.meta.url), 'utf8');
const stubs = `
import React from ${JSON.stringify(import.meta.resolve('react'))};
import { ageRangeKey } from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/educationPlanConstants.js'))};
export const harness = { states: [], cursor: 0, scope: null };
const useState = (initial) => {
  const index = harness.cursor++;
  if (!(index in harness.states)) harness.states[index] = initial;
  return [harness.states[index], (value) => { harness.states[index] = value; }];
};
const useMemo = (build) => build(), useRef = (value) => ({ current: value }), useEffect = () => {};
const useEducationPlan = () => ({
  schoolYears: ['2025 – 2026', '2024 – 2025'],
  yearOptions: [{ id: 7 }, { id: 8 }],
  user: { id: 'vp', role: 'VICE_PRINCIPAL' },
});
const useGoalImportSources = (scope) => {
  harness.scope = scope;
  const sources = scope.enabled && scope.schoolYearId === 7 && scope.ageRange === '24:36'
    ? [{ id: '52', title: 'Kế hoạch nguồn 24–36 tháng' }]
    : [];
  return { sources, sourceId: sources[0]?.id || '', source: null };
};
const Modal = ({ footer, children }) => <div role="dialog">{children}{footer}</div>;
const EmptyState = ({ title }) => <p>{title}</p>;
const Download = () => null, LoadingState = () => null, ErrorState = () => null, Notice = () => null;
const GoalPicker = () => null, YearPlanStatusBadge = () => null, versionOf = () => 1, getImportGoals = () => [];
`;
const isolated = source.replace(/^import .*;\r?\n/gm, '');
const { code } = await transformWithOxc(stubs + isolated, path, { lang: 'jsx', jsx: { runtime: 'classic' } });
const { default: ImportGoalsModal, harness } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const select = (tree, id) => {
  const fields = tree.props.children[0].props.children;
  return fields.flatMap(({ props }) => props.children).find((element) => element.props.id === id);
};

test('the modal keeps only the destination age and changes eligible sources when the year changes', () => {
  const render = () => {
    harness.cursor = 0;
    return ImportGoalsModal({
      targetAgeGroup: { code: 'ag-2', name: 'Nhà trẻ 24–36 tháng', ageFromMonths: 24, ageToMonths: 36 },
      defaultYear: '2025 – 2026',
    });
  };
  const first = render();
  const age = select(first, 'imp-age');
  assert.equal(age.props.disabled, true);
  assert.equal(age.props.children.props.children, 'Nhà trẻ 24–36 tháng');
  assert.equal(harness.scope.schoolYearId, 7);
  assert.equal(harness.scope.ageRange, '24:36');
  assert.match(renderToStaticMarkup(first), /Kế hoạch nguồn 24–36 tháng/);

  select(first, 'imp-year').props.onChange({ target: { value: '2024 – 2025' } });
  const next = render();
  assert.equal(select(next, 'imp-age').props.value, 'ag-2');
  assert.equal(select(next, 'imp-age').props.disabled, true);
  assert.equal(harness.scope.schoolYearId, 8);
  assert.equal(harness.scope.ageRange, '24:36');
  const content = renderToStaticMarkup(next);
  assert.match(content, /Không có kế hoạch cùng nhóm tuổi/);
  assert.doesNotMatch(content, /Tất cả nhóm tuổi|Kế hoạch nguồn 24–36 tháng/);
});
