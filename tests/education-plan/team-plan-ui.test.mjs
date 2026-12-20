import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
globalThis.window = new EventTarget();
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, v),
  removeItem: (k) => storage.delete(k),
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
after(async () => {
  await server.waitForRequestsIdle();
  await server.close();
});
const { GoalTable, ThemeEventTable } = await server.ssrLoadModule('/src/components/education-plan/GoalTables.jsx');
const { FilterableGoalTable } = await server.ssrLoadModule('/src/components/education-plan/FilterableGoalTable.jsx');
const { default: TeamSourceReview } = await server.ssrLoadModule('/src/components/education-plan/TeamSourceReview.jsx');
const { DayWeekPicker, SemesterThemePicker, dayPlanTabPath, initialDayPlanTab, teachingNavigation } = await server.ssrLoadModule('/src/components/education-plan/ClassPlanPicker.jsx');
const { reapplyTeamDraft, inheritAnnual } = await import('../../src/models/education-plan/planLevel.mjs');
const domains = [
  {
    id: 'd',
    name: 'D',
    rows: [
      {
        id: 'g',
        kind: 'goal',
        text: 'Đọc toàn văn mục tiêu',
        contents: [
          { id: 'c1', text: 'Nội dung đã chọn', themes: ['t'] },
          { id: 'c2', text: 'Nội dung không chọn', themes: [] },
        ],
      },
    ],
  },
];
const props = {
  themes: [{ id: 't', name: 'Chủ đề', abbr: 'CD', start: '2026-09-07', end: '2026-09-18' }],
  breaks: [],
  domains,
  numbers: { g: 1 },
  branchTemplates: [{ id: 'b', themeId: 't', name: 'Nhánh kế thừa' }],
  readOnly: true,
};
test('TEAM can edit and add contents while keeping goal structure read only', () => {
  const html = renderToStaticMarkup(React.createElement(GoalTable, {
    ...props, fixedCells: true, canEditContents: true, canAssignContents: true, onChange() {},
  }));
  assert.match(html, /aria-label="Nội dung 1 của mục tiêu 1"/);
  assert.match(html, /aria-label="Nội dung đầu tiên của mục tiêu 1"/);
  assert.doesNotMatch(html, /aria-label="Mục tiêu 1 lĩnh vực/);
  assert.doesNotMatch(html, /aria-label="Xóa nội dung/);
});
// BE:EDU-103: ô tìm và lọc "Chưa thuộc chủ đề nào" chỉ ở bảng tick kế hoạch tổ
test('team tick table shows search and unassigned filter; annual table does not', () => {
  const team = renderToStaticMarkup(React.createElement(FilterableGoalTable, {
    ...props, fixedCells: true, canEditContents: true, canAssignContents: true, onChange() {},
  }));
  assert.match(team, /data-testid="goal-tick-search"/);
  assert.match(team, /Chưa thuộc chủ đề nào/);
  assert.match(team, /Nội dung không chọn/);
  const annual = renderToStaticMarkup(React.createElement(FilterableGoalTable, { ...props, themes: [], readOnly: false, onChange() {} }));
  assert.doesNotMatch(annual, /goal-tick-search/);
});
test('annual goal table identifies required groups, goals and contents for assistive technology', () => {
  const html = renderToStaticMarkup(React.createElement(GoalTable, { ...props, readOnly: false, onChange() {} }));
  assert.equal((html.match(/Bắt buộc khi gửi duyệt/g) || []).length >= 3, true);
});
// BE:EDU-51: ô trùng tên báo đỏ ngay tại ô (aria-invalid + dòng "… đã có") ở cả kế hoạch năm và kế hoạch tổ
const dupDomains = [{
  id: 'd', name: 'D', rows: [
    { id: 's1', kind: 'sub', text: 'Con' },
    { id: 'r1', kind: 'group', text: 'Nhóm' },
    { id: 'g1', kind: 'goal', text: 'MT', contents: [{ id: 'c1', text: 'Hát', themes: [] }, { id: 'c2', text: 'hát', themes: [] }] },
    { id: 'g2', kind: 'goal', text: 'mt', contents: [{ id: 'c3', text: 'Múa', themes: [] }] },
    { id: 'r2', kind: 'group', text: 'nhóm' },
    { id: 's2', kind: 'sub', text: 'con' },
  ],
}];
const invalidOf = (html, id) => new RegExp(`aria-invalid="true"[^>]*aria-describedby="dup-${id}"`).test(html);
test('annual goal table marks duplicate names on every tier cell', () => {
  const html = renderToStaticMarkup(React.createElement(GoalTable, { ...props, domains: dupDomains, numbers: { g1: 1, g2: 2 }, readOnly: false, onChange() {} }));
  for (const id of ['s1', 's2', 'r1', 'r2', 'g1', 'g2', 'c1', 'c2']) assert.ok(invalidOf(html, id), id);
  assert.ok(!invalidOf(html, 'c3'));
  for (const hint of ['Lĩnh vực con đã có', 'Kết quả mong đợi đã có', 'Mục tiêu đã có', 'Nội dung đã có']) assert.match(html, new RegExp(hint));
});
test('team goal table marks duplicate contents on the content cell', () => {
  const html = renderToStaticMarkup(React.createElement(GoalTable, {
    ...props, domains: dupDomains, numbers: { g1: 1, g2: 2 }, fixedCells: true, canEditContents: true, canAssignContents: true, onChange() {},
  }));
  assert.ok(invalidOf(html, 'c1') && invalidOf(html, 'c2'));
  assert.match(html, /id="dup-c1"[^>]*>Nội dung đã có/);
});
test('restoring team draft retains edited and newly added content and ticks', () => {
  const fresh = { themes: [{ id: 't' }], domains: [{ id: 'd', rows: [{ id: 'g', contents: [{ id: 'c', text: 'Nguồn', themes: [] }] }] }] };
  const draft = { title: 'Tổ', themes: fresh.themes, domains: [{ id: 'd', rows: [{ id: 'g', contents: [
    { id: 'c', text: 'Tổ sửa', themes: ['t'] }, { id: 'new', text: 'Tổ thêm', themes: ['t'] },
  ] }] }] };
  const restored = reapplyTeamDraft(fresh, draft).domains[0].rows[0].contents;
  assert.deepEqual(restored.map(({ id, text, themes }) => ({ id, text, themes })), draft.domains[0].rows[0].contents);
});
test('changing year source retains team edited and added contents', () => {
  const makeYear = (text) => ({ id: 'y', themes: [{ id: 't' }], domains: [{ id: 'd', rows: [{ id: 'g', kind: 'goal', contents: [{ id: 'c', text, themes: [] }] }] }] });
  const oldYear = makeYear('Hát A');
  const newYear = makeYear('Hát C');
  const team = makeYear('Hát B');
  team.domains[0].rows[0].contents[0].themes = ['t'];
  team.domains[0].rows[0].contents.push({ id: 'extra', text: 'Tổ thêm', themes: ['t'] });
  const result = inheritAnnual(newYear, team, oldYear).domains[0].rows[0].contents;
  assert.deepEqual(result.map((c) => c.text), ['Hát B', 'Tổ thêm']);
  assert.deepEqual(result.map((c) => c.themes), [['t'], ['t']]);
});
test('TEAM shows inherited branches and one labeled goal select, no MT list or editing controls', () => {
  const html = renderToStaticMarkup(React.createElement(ThemeEventTable, { ...props, fixedFields: true }));
  assert.match(html, /Chủ đề nhánh \/ dự án/);
  assert.match(html, /Nhánh kế thừa/);
  assert.equal((html.match(/<select\b/g) || []).length, 1);
  assert.match(html, /Xem mục tiêu/);
  assert.match(html, /Đọc toàn văn mục tiêu/);
  assert.doesNotMatch(html, />MT ?1[<,]/);
  assert.doesNotMatch(html, /<(?:input|textarea|button)\b/);
});
test('annual source keeps branch layout without TEAM goal select', () => {
  const html = renderToStaticMarkup(React.createElement(ThemeEventTable, { ...props, hideGoals: true }));
  assert.match(html, /Nhánh kế thừa/);
  assert.doesNotMatch(html, /Xem mục tiêu|<select/);
});

test('semester theme picker shows the active subject and limits choices to the open semester and view scope', () => {
  const theme = (id, name, start) => ({ id, name, start, end: start });
  const ctx = {
    canComposeClassDocs: true,
    yearPlan: {
      id: 'plan',
      themes: [
        theme('next', 'Bé đến trường', '2026-10-05'),
        theme('outside', 'Chủ đề học kỳ 2', '2027-01-04'),
        theme('current', 'Bác Hồ', '2026-09-07'),
        theme('saved', 'Ngày của cô giáo', '2026-11-02'),
      ],
    },
  };
  const pickerProps = {
    ctx,
    semester: { semesterNo: 1, themeIds: ['next', 'current', 'saved'] },
    classId: 'class',
    themeId: 'current',
    plans: [
      { classId: 'class', yearPlanId: 'plan', themeId: 'saved' },
      { classId: 'class', yearPlanId: 'older', themeId: 'next' },
    ],
    onGo() {},
  };
  const html = renderToStaticMarkup(React.createElement(SemesterThemePicker, pickerProps));
  // Không ghi chữ trạng thái trên nút: đã có kế hoạch có dấu tích (lớp --saved), đang mở chỉ có aria-current
  assert.match(html, /aria-current="true"[^>]*><span[^>]*>Bác Hồ<\/span><\/button>/);
  assert.match(html, /ga-class-plan-picker__choice--saved"[^>]*aria-label="Ngày của cô giáo: Đã có kế hoạch"/);
  assert.doesNotMatch(html, /class="[^"]*--saved"[^>]*aria-label="Bé đến trường/);
  assert.doesNotMatch(html, /Đang mở/);
  assert.match(html, /<option value="current" selected="">Bác Hồ/);
  assert.match(html, /<option value="next">Bé đến trường · Chưa soạn/);
  assert.match(html, /<option value="saved">Ngày của cô giáo · Đã có kế hoạch/);
  assert.ok(html.indexOf('Bác Hồ') < html.indexOf('Bé đến trường'));
  assert.doesNotMatch(html, /Chủ đề học kỳ 2/);

  const readOnly = renderToStaticMarkup(React.createElement(SemesterThemePicker, {
    ...pickerProps, ctx: { ...ctx, canComposeClassDocs: false },
  }));
  assert.match(readOnly, /Ngày của cô giáo/);
  assert.doesNotMatch(readOnly, /Bé đến trường/);
});

test('EDU-112: lỗi gửi nằm sau tab chủ đề, tuần và ngày, trước nội dung soạn', async () => {
  const page = (name) => readFile(new URL('../../src/pages/education-plan/' + name + '.jsx', import.meta.url), 'utf8');
  const week = await page('WeekPlanPage');
  const theme = await page('ClassThemePlanPage');
  assert.match(theme, /<ThemeBranchTabs[\s\S]*?<\/div>\s*\{semesterProgress.progress\}[\s\S]*?<ThemePlanBody/);
  assert.match(week, /dayFilter\(weekHead\)[\s\S]*?themeWeekTabs[\s\S]*?<\/div>\s*\{semesterProgress.progress\}[\s\S]*?\{missingLocation &&[\s\S]*?<DayTab/);
  assert.doesNotMatch(week.slice(week.indexOf('const weekHead ='), week.indexOf('{semesterProgress.progress}')), /<PlanErrorSummary/);
});

test('day detail reuses the review error summary below its tabs', async () => {
  const { WeekPlanInner } = await server.ssrLoadModule('/src/pages/education-plan/WeekPlanPage.jsx');
  const { PlanErrorSummary } = await server.ssrLoadModule('/src/components/education-plan/reviewUi.jsx');
  assert.equal(typeof WeekPlanInner, 'function');
  const html = renderToStaticMarkup(React.createElement(PlanErrorSummary, null, 'Thứ 2 · Hoạt động góc'));
  assert.match(html, /ga-plan-error-summary field__error/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Thứ 2 · Hoạt động góc/);
});

test('day activity errors mark only empty sections and show no duplicate summary', async () => {
  const { DayTab } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
  const { emptyWeekPlan } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const draft = emptyWeekPlan({ classId: 'c', yearPlanId: 'p', weekStart: '2026-12-28', themeId: 't' });
  const render = (emptySections) => renderToStaticMarkup(React.createElement(DayTab, {
    index: 0, draft, emptySections, editable: false,
  }));
  const html = render(['goc', 'chieu']);
  // Sau khi đã cuộn tới lỗi và xóa yêu cầu chuyển mục, tiêu đề vẫn phải giữ được focus.
  assert.equal((html.match(/<th[^>]*scope="colgroup"[^>]*tabindex="-1"/gi) || []).length, 4);
  assert.doesNotMatch(html, /ga-day-section--empty/);
  assert.equal((html.match(/Chưa có nội dung/g) || []).length, 2);
  assert.doesNotMatch(render([]), /ga-day-section--empty|Chưa có nội dung/);
});

test('day coverage links only open weeks within the viewer scope', async () => {
  const { CoverageTab } = await server.ssrLoadModule('/src/components/education-plan/CoverageTab.jsx');
  const { emptyWeekPlan } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const weeks = ['2026-09-07', '2026-09-14'].map((start, index) => ({
    start, no: index + 1, offDays: [],
    doc: { ...emptyWeekPlan({ classId: 'c', yearPlanId: 'p', weekStart: start, themeId: 't' }),
      picks: { 'hoc.0': [{ cardId: 'a' }] } },
  }));
  const html = renderToStaticMarkup(React.createElement(CoverageTab, {
    blocks: [{ domain: 'physical', goals: [{ id: '3', no: 3, text: 'Bật xa', contents: [] }] }],
    cards: [{ id: 'a', name: 'Bật xa', goalIds: ['3'] }], weeks, contentsOf: () => '',
    canOpen: (start) => start === weeks[0].start,
  }));
  assert.match(html, /Bảng phủ mục tiêu/);
  const links = html.match(/<button[^>]*aria-label="Mở tuần [12],[^>]*>/g);
  assert.equal(links.length, 2);
  assert.doesNotMatch(links[0], /disabled/);
  assert.match(links[1], /disabled/);
});

test('day coverage filters separate missing goals from unlinked activities and leave empty results blank', async () => {
  const { CoverageTab } = await server.ssrLoadModule('/src/components/education-plan/CoverageTab.jsx');
  const { emptyWeekPlan } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const start = '2026-09-07';
  const doc = emptyWeekPlan({ classId: 'c', yearPlanId: 'p', weekStart: start, themeId: 't' });
  doc.picks = { 'hoc.0': [{ cardId: 'a' }], 'hoc.1': [{ text: 'Vẽ nhà' }] };
  doc.grid.chieu.days[2] = 'Tập hát';
  const goals = [{ id: '1', no: 1, text: 'Bật xa', contents: [] }, { id: '2', no: 2, text: 'Nhảy dây', contents: [] }];
  const render = (initialFilter) => renderToStaticMarkup(React.createElement(CoverageTab, {
    blocks: [{ domain: 'physical', goals }], initialFilter, weeks: [{ start, no: 1, doc }],
    cards: [{ id: 'a', name: 'Bật', goalIds: ['1'] }], contentsOf: () => '',
  })).split('<tbody>')[1];
  assert.match(render('missing'), /Nhảy dây/);
  assert.doesNotMatch(render('missing'), /Bật xa|Vẽ nhà|Tập hát|Hoạt động không gắn/);
  assert.match(render('unlinked'), /Vẽ nhà/);
  assert.match(render('unlinked'), /Tập hát/);
  assert.doesNotMatch(render('unlinked'), /Nhảy dây|Bật xa/);
  goals.pop();
  assert.match(render('missing'), /^\s*<\/tbody>/);
  delete doc.picks['hoc.1'];
  doc.grid.chieu.days[2] = '';
  assert.match(render('unlinked'), /^\s*<\/tbody>/);
});

test('day plan picker switches among weeks of the current theme and retains the viewed version', () => {
  const week = (themeId, start, end) => ({ theme: { id: themeId }, start, end });
  const current = week('current', '2026-09-07', '2026-09-11');
  const destinations = [];
  const dayProps = {
    ctx: { yearPlan: { id: 'plan' }, canComposeClassDocs: true },
    classId: 'class',
    week: current,
    weeks: [
      current,
      week('current', '2026-09-14', '2026-09-18'),
      week('current', '2026-09-21', '2026-09-25'),
      week('other', '2026-10-05', '2026-10-09'),
    ],
    plans: [{ classId: 'class', yearPlanId: 'plan', weekStart: '2026-09-21' }],
    onGo: (to) => destinations.push(to),
  };
  const day = renderToStaticMarkup(React.createElement(DayWeekPicker, dayProps));
  assert.match(day, /Chuyển tuần/);
  assert.match(day, /aria-current="true"[^>]*><span[^>]*>Tuần 1<\/span><\/button>/);
  assert.match(day, /--saved"[^>]*aria-label="Tuần 3: Đã có kế hoạch"/);
  assert.match(day, /Tuần 2 · Chưa soạn/);
  assert.match(day, /Tuần 3 · Đã có kế hoạch/);
  assert.doesNotMatch(day, /Chuyển chủ đề|\d{2}\/\d{2}|→/);

  assert.ok(day.indexOf('Bảng phủ MT') > day.indexOf('Tuần 3'));
  assert.doesNotMatch(day, /Bảng phủ MT:|Bảng phủ MT ·|undefined/);
  assert.doesNotMatch(day, /ga-missing-count|thiếu \d+ mục/i);
  const historical = { ...dayProps, ctx: { ...dayProps.ctx, superseded: true } };
  const readOnly = renderToStaticMarkup(React.createElement(DayWeekPicker, historical));
  assert.match(readOnly, /Tuần 3 · Đã có kế hoạch/);
  assert.doesNotMatch(readOnly, /Tuần 2/);
  DayWeekPicker(dayProps).props.onSelect('2026-09-14');
  DayWeekPicker(historical).props.onSelect('2026-09-21');
  DayWeekPicker(historical).props.onSelect('coverage');
  const params = new URLSearchParams('week=2026-09-07&tab=coverage&plan=plan&review=1');
  const single = { ...historical, params, weeks: [current] };
  const coverage = renderToStaticMarkup(React.createElement(DayWeekPicker, single));
  assert.match(coverage, /aria-current="true" aria-label="Bảng phủ MT, đang mở"/);
  assert.match(coverage, /Tuần 1/);
  DayWeekPicker(single).props.onSelect(current.start);
  assert.equal(dayPlanTabPath('class', '2026-09-21', params, 'plan', 'week', 0),
    '/education/day-plans/class?week=2026-09-21&tab=week&plan=plan&review=1#cov-day-0');
  assert.equal(params.get('tab'), 'coverage');
  assert.deepEqual(destinations, [
    '/education/day-plans/class?week=2026-09-14',
    '/education/day-plans/class?week=2026-09-21&plan=plan',
    '/education/day-plans/class?week=2026-09-07&tab=coverage&plan=plan',
    '/education/day-plans/class?week=2026-09-07&plan=plan&review=1',
  ]);
});

test('team plan review highlights the content and theme cells and uses the normal save action', () => {
  const plan = { domains, themes: props.themes,
    reviewItems: [{ reviewItemId: 'review-901', itemKind: 'CONTENT', itemId: 'c1', sourcePlanId: 'annual-2', reason: 'SOURCE_CHANGED', resolved: false },
      { reviewItemId: 'review-902', itemKind: 'GOAL', itemId: 'g', reason: 'SOURCE_REMOVED', resolved: true }],
    newItems: [{ itemKind: 'CONTENT', itemId: 'c2' }] };
  const html = renderToStaticMarkup(React.createElement(TeamSourceReview, { plan }));
  assert.match(html, /Có bản kế hoạch năm học mới đã ban hành\. Các dòng tô đỏ là những dòng bị ảnh hưởng bởi thay đổi\. Vui lòng kiểm tra mục tiêu, nội dung và dấu tích chủ đề trước khi gửi duyệt\./);
  assert.doesNotMatch(html, /Còn 1 mục cần rà soát|Giữ dấu tích hiện tại|lưu ngay ô vừa đổi/);
  assert.doesNotMatch(html, /SOURCE_CHANGED|SOURCE_REMOVED/);
  assert.match(html, /Mới: Nội dung không chọn/);
  assert.doesNotMatch(html, /<button|Đã sửa liên kết/);
  assert.match(html, /class="field__error" role="alert"><strong>Có bản kế hoạch năm học mới/);
  assert.match(html, /class="text-success text-sm" role="status"><strong>Mục mới/);
  const tableProps = {
    domains, themes: props.themes, numbers: { g: 1 }, readOnly: true, fixedCells: true,
    reviewItems: plan.reviewItems, newItems: plan.newItems,
  };
  for (const editing of [false, true]) {
    const table = renderToStaticMarkup(React.createElement(GoalTable, {
      ...tableProps, canEditContents: editing, canAssignContents: editing, onChange() {},
      onKeepSourceTicks: editing ? () => {} : undefined,
    }));
    const row = table.match(/<tr>(?:(?!<\/tr>).)*Cần kiểm tra dấu tích chủ đề.*?<\/tr>/s)?.[0] || '';
    assert.equal((row.match(/ga-source-review-cell/g) || []).length, 2);
    assert.equal((table.match(/ga-source-review-cell/g) || []).length, 2);
    assert.equal((table.match(/title="Giữ dấu tích hiện tại"/g) || []).length, editing ? 1 : 0);
    if (editing) assert.match(row, /<button[^>]*ga-ai-keep[^>]*aria-label="Giữ dấu tích hiện tại – Nội dung đã chọn"/);
    assert.match(table, /text-success text-xs[^>]*role="note">Mới từ nguồn năm học/);
  }
  const resolved = plan.reviewItems.map((item) => ({ ...item, resolved: true }));
  const refreshed = renderToStaticMarkup(React.createElement(TeamSourceReview, { plan: { ...plan, reviewItems: resolved } }));
  assert.doesNotMatch(refreshed, /Có bản kế hoạch năm học mới|<button/);
  assert.match(refreshed, /class="text-success text-sm" role="status"><strong>Đã rà soát các thay đổi/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(GoalTable, { ...tableProps, reviewItems: resolved })), /ga-source-review-cell/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(GoalTable, {
    ...tableProps, reviewItems: resolved, canEditContents: true, canAssignContents: true, onKeepSourceTicks() {},
  })), /Giữ dấu tích hiện tại/);
});

test('AI ngày chỉ hiện khi sửa ngày học, không đặt nút dùng lại bài ở đầu trang', async () => {
  const { DayTools } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
  const { emptyWeekPlan, dayDraftFromWeek } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const draft = emptyWeekPlan({ classId: 'c', yearPlanId: 'p', weekStart: '2026-12-28', themeId: 't' });
  const render = (editable, offLabel) => renderToStaticMarkup(React.createElement(DayTools, {
    draft, index: 0, editable, offLabel, fromWeek: dayDraftFromWeek(draft, 0), reuse: [{ date: '2026-12-21', rows: [] }],
  }));
  const empty = render(true);
  assert.doesNotMatch(empty, /AI soạn giáo án/);
  assert.doesNotMatch(empty, /Dùng lại/);
  draft.grid.hoc.days[0].topic = 'Phân loại lá';
  const html = render(true);
  assert.match(html, /AI soạn giáo án/);
  assert.doesNotMatch(html, /Dùng lại/);
  assert.doesNotMatch(html, /Lấy từ kế hoạch tuần|AI gợi ý/);
  assert.doesNotMatch(render(false), /AI soạn giáo án/);
  assert.doesNotMatch(render(true, 'Nghỉ lễ'), /AI soạn giáo án/);
});

test('EDU-81: Dạy học hiển thị ngày và quay lại đúng thứ, lớp, tuần, phiên bản', () => {
  const days = [21, 22, 23, 24, 25].map((d) => ({ date: '2026-12-' + d }));
  days.forEach(({ date }, index) => {
    const { title, back } = teachingNavigation('c1', '2026-12-21', date, days, 'old');
    assert.equal(title, 'Dạy học ngày ' + (21 + index) + '/12/2026');
    assert.equal(back, '/education/day-plans/c1?week=2026-12-21&tab=' + index + '&plan=old');
    assert.equal(initialDayPlanTab(new URLSearchParams(back.split('?')[1]).get('tab')), String(index));
  });
  assert.equal(teachingNavigation('c1', '2026-12-21', days[1].date, days, 'old', 13).back,
    '/education/day-plans/c1?release=13&week=2026-12-21&tab=1&plan=old');
  assert.deepEqual(teachingNavigation('c1', null, null, undefined, null), { title: 'Dạy học', back: '/education/day-plans/c1' });
  assert.equal(teachingNavigation('c1', '2026-12-21', '2026-12-31', days, null).back, '/education/day-plans/c1?week=2026-12-21');
  assert.equal(initialDayPlanTab('week'), 'week');
  assert.equal(initialDayPlanTab('5'), '0');
});

test('EDU-81: trình chiếu YouTube không tự phát, giữ liên kết mở ở kho và cửa sổ kế hoạch riêng', async () => {
  await server.ssrLoadModule('/src/pages/education-plan/TeachingPresentationPage.jsx');
  const { LearningResourceViewer } = await server.ssrLoadModule('/src/components/education-plan/LearningResourceViewer.jsx');
  const { TeachingNotes } = await server.ssrLoadModule('/src/components/education-plan/TeachingNotes.jsx');
  const resource = { id: 1, kind: 'LINK', url: 'https://www.youtube.com/watch?v=CnQA1320003', title: 'Bài hát' };
  const html = presentation => renderToStaticMarkup(React.createElement(LearningResourceViewer, { resource, presentation }));
  assert.match(html(true), /youtube-nocookie.com\/embed\/CnQA1320003/);
  assert.doesNotMatch(html(true), /autoplay=1|Mở trên YouTube/);
  assert.match(html(false), /Mở trên YouTube/);
  const notes = renderToStaticMarkup(React.createElement(TeachingNotes, { section: {rows: [{teacher:'Lời riêng'}]} }));
  assert.match(notes, /Xem kế hoạch dạy học/);
  assert.doesNotMatch(notes, /Lời riêng/);
});

test('EDU-81: cửa sổ giáo viên đồng bộ ngày, trang, học liệu và mở sẵn tiến hành', async () => {
  const { TeacherPanel } = await server.ssrLoadModule('/src/components/education-plan/TeachingNotes.jsx');
  const activity = {key:'chieu',label:'Hoạt động chiều',start:3,media:[{id:1,title:'Bảng màu'}]};
  const render = (section, index=4) => renderToStaticMarkup(React.createElement(TeacherPanel, {
    activity,activities:[activity],section,index,total:5,date:'2026-12-21',classLabel:'Chồi 1',themeName:'Gia đình'
  }));
  const html = render({aims:'Nhận biết màu',prep:'Cốc nước',rows:[{teacher:'Pha màu',child:'Quan sát',note:'Lưu ý riêng'}]});
  for(const text of ['Chồi 1 · Gia đình · 21/12/2026','5 / 5','Hoạt động chiều','Nhận biết màu','Cốc nước','Pha màu','Quan sát','Lưu ý riêng','Bảng màu','Danh sách hoạt động','Đóng']) assert.ok(html.includes(text),text);
  assert.match(html, /<details open=""><summary>Tiến hành/);
  assert.equal(html.match(/<details open/g).length,1);
  assert.match(html,/aria-current="step"/);
  assert.doesNotMatch(render({aims:' ',prep:'đã gỡ',off:['prep'],rows:[{title:'Bước mẫu',teacher:' '}]},3),/aria-current|đã gỡ|Chuẩn bị|Mục đích|Tiến hành|Bước mẫu/);
});

test('EDU-81: trang riêng không có nội dung kế hoạch khi mở trực tiếp', async () => {
  const { default: TeachingNotesPage } = await server.ssrLoadModule('/src/pages/education-plan/TeachingNotesPage.jsx');
  const shell = renderToStaticMarkup(React.createElement(TeachingNotesPage));
  assert.match(shell, /id="teaching-notes"/);
  assert.match(shell, /từ trang Dạy học/);
});

test('EDU-86: trình xem tài liệu có nút tải gốc và điều khiển riêng từng loại', async () => {
  const { ResourceDocument, DocumentControls } = await server.ssrLoadModule('/src/components/education-plan/ResourceDocument.jsx');
  const controls = (format) => renderToStaticMarkup(React.createElement(DocumentControls, { format, page: 1, count: 3, zoom: 100 }));
  assert.match(controls('pdf'), /Trang 1 \/ 3/);
  assert.match(controls('pdf'), /Phóng to/);
  assert.match(controls('pptx'), /Slide 1 \/ 3/);
  assert.doesNotMatch(controls('pptx'), /Phóng to/);
  assert.equal(controls('docx'), '');
  for (const format of ['docx', 'pdf', 'pptx']) {
    const html = renderToStaticMarkup(React.createElement(ResourceDocument, { format, url: '/sample', name: 'Mẫu.' + format }));
    assert.match(html, /Tải bản gốc/);
    assert.match(html, /href="\/sample"/);
    assert.doesNotMatch(html, /<iframe|(?:src|href)="https?:\/\//);
  }
});

test('EDU-106: một nút AI ở dòng nhập nội dung cuối mỗi mục tiêu năm được sửa', () => {
  const render = (overrides = {}) => renderToStaticMarkup(React.createElement(GoalTable, {
    ...props, readOnly: false, onChange() {}, onAskAiGoal() {}, ...overrides,
  }));
  const title = 'title="Gợi ý nội dung bằng AI"';
  const goal = domains[0].rows[0];
  const withGoal = (row) => [{ ...domains[0], rows: [row] }];
  for (const contents of [[], goal.contents]) {
    const html = render({ domains: withGoal({ ...goal, contents }) });
    const cells = html.match(/<td\b[^>]*>[\s\S]*?<\/td>/g);
    assert.equal(html.split(title).length - 1, 1);
    const cell = cells.find((td) => td.includes(title));
    assert.match(cell, /aria-label="Nội dung đầu tiên của mục tiêu 1"/);
    assert.ok(cell.indexOf('placeholder="Nhập nội dung"') < cell.indexOf(title));
    assert.match(cell, /aria-label="Gợi ý nội dung bằng AI cho /);
  }
  assert.ok(!render({ domains: withGoal({ ...goal, text: '  ' }) }).includes(title));
  assert.ok(!render({ readOnly: true }).includes(title));
  assert.ok(!render({ fixedCells: true, canEditContents: true }).includes(title));
  assert.ok(!render({ onAskAiGoal: undefined }).includes(title));
  assert.match(render({ aiBusyGoalId: 'g' }), /<button[^>]*aria-busy="true"[^>]*title="Gợi ý nội dung bằng AI"/);
});
