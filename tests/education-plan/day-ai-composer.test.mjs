import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

globalThis.window = new EventTarget();
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const server = await createServer({
  server: { middlewareMode: true }, appType: 'custom',
  // Không cần lớp kéo thả gắn vào document.body khi render các ô giáo án trên Node.
  plugins: [{
    name: 'lesson-static-rows',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/hooks/education-plan/useEducationPlan.jsx'))
        return 'export const useEducationPlan = () => ({}); export const useGoalDetails = () => [];';
      if (id.endsWith('/components/ui/Modal.jsx')) return `
        export const Modal = ({ open, title, children, footer }) => open ?
          <div role="dialog"><h2>{title}</h2>{children}<footer>{footer}</footer></div> : null;
      `;
      if (id.endsWith('/components/ui/Sortable.jsx')) return `
        export const SortableList = ({children}) => children;
        export const SortableRow = ({children}) => <tr>{children}</tr>;
        export const SortHandle = () => null;
      `;
    },
  }],
});
after(async () => {
  await server.waitForRequestsIdle();
  await server.close();
});
const { ActivityScope, ActivityPreview, DayAiDialog } = await server.ssrLoadModule('/src/components/education-plan/DayAiComposer.jsx');
const { LessonEditForm } = await server.ssrLoadModule('/src/components/education-plan/DayCellAi.jsx');
const { ThemeAiReview } = await server.ssrLoadModule('/src/components/education-plan/ThemeAiReview.jsx');
const { ThemePlanBody } = await server.ssrLoadModule('/src/components/education-plan/ThemePlanBody.jsx');
const { ThemeTickComparison } = await server.ssrLoadModule('/src/components/education-plan/AiThemeContentModal.jsx');
const { ResourcePickerModal } = await server.ssrLoadModule('/src/components/education-plan/ResourcePickerModal.jsx');
const { DayResources, ActivityResourcesModal } = await server.ssrLoadModule('/src/components/education-plan/DayResources.jsx');
const { LessonComparison } = await server.ssrLoadModule('/src/components/education-plan/LessonReuse.jsx');
const { DayTab, WeekTab, focusEmptyDayCell } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
const { emptyWeekPlan, dayDraftFromWeek } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');

test('AI ngày chỉ có một ô yêu cầu tùy chọn, để trống vẫn soạn được', () => {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.grid.hoc.days[0].topic = 'Vẽ nhà';
  const html = renderToStaticMarkup(createElement(DayAiDialog, {
    draft, index: 0, context: {}, fromWeek: dayDraftFromWeek(draft, 0), available: ['hoc'],
  }));
  assert.equal(html.match(/<textarea/g).length, 1);
  assert.match(html, /Yêu cầu cho AI \(không bắt buộc\)/);
  assert.doesNotMatch(html, /btn--primary[^>]*disabled/);
});
const { AiClassContentModal } = await server.ssrLoadModule('/src/components/education-plan/AiClassContentModal.jsx');

const editForm = (props = {}) => renderToStaticMarkup(createElement(LessonEditForm, {
  label: '1. Hoạt động học – hoạt động của cô dòng 1', topic: 'Vẽ nhà',
  selection: { text: 'Cô hỏi trẻ', start: 3, end: 6 }, prompt: '', onClose() {}, ...props,
}));

test('Sửa bằng AI chỉ nêu phạm vi và cho tạo khi bỏ trống yêu cầu', () => {
  const html = editForm();
  assert.match(html, /AI viết lại nội dung/);
  assert.match(html, /Phạm vi: Hoạt động học – hoạt động của cô dòng 1, đoạn đã chọn/);
  assert.doesNotMatch(html, /hỏi|Vẽ nhà/);
  assert.match(html, /Yêu cầu cho AI \(không bắt buộc\)/);
  assert.match(html, /rows="4"/);
  assert.doesNotMatch(html, /btn--primary[^>]*disabled/);
  assert.doesNotMatch(editForm({ prompt: '   ' }), /btn--primary[^>]*disabled/);
  assert.match(editForm({ cooling: true }), /btn--primary[^>]*disabled/);
  const whole = editForm({ prompt: 'Gọn', selection: { text: 'Cô hỏi trẻ', start: 0, end: 10 } });
  assert.match(whole, /cả ô/);
  assert.doesNotMatch(whole, /Cô hỏi trẻ/);
  assert.doesNotMatch(whole, /btn--primary[^>]*disabled/);
});

test('Kế hoạch chủ đề vẫn cho tạo nội dung mà không cần nhập yêu cầu', () => {
  const html = renderToStaticMarkup(createElement(AiClassContentModal, { scopeLabel: 'MT1' }));
  assert.match(html, /Yêu cầu cho AI \(không bắt buộc\)/);
  assert.match(html, /Tạo nội dung/);
  assert.doesNotMatch(html, /btn--primary[^>]*disabled/);
});

test('Xem trước gợi ý có một nút chính và chặn áp dụng khi ô đã đổi', () => {
  const props = { prompt: 'Thêm câu hỏi', replacement: 'đặt câu hỏi cho' };
  const html = editForm(props);
  assert.match(html, /Nội dung cũ.*hỏi.*>AI<.*đặt câu hỏi cho/s);
  assert.doesNotMatch(html, /Cô hỏi trẻ|<del|<ins|Chỉ hiện phần thay đổi/);
  assert.match(editForm({ replacement: 'hỏi' }), /btn--primary[^>]*disabled/s);
  const retry = editForm({ previous: 'mời', replacement: 'gọi' });
  assert.match(retry, /Nội dung cũ.*hỏi.*>AI<.*gọi/s);
  assert.doesNotMatch(retry, /Gợi ý lần trước|mời/);
  assert.match(html, /Bỏ.*Thử lại.*Áp dụng/s);
  assert.equal(html.match(/btn--primary/g).length, 1);
  assert.match(editForm({ ...props, error: 'Ô đã thay đổi' }), /btn--primary[^>]*disabled/);
});

test('Giáo án ngày chỉ mở rộng vùng bấm khi ô trống, không chặn chọn chữ hay bấm AI', () => {
  function click(area, value, props = {}) {
    const calls = [];
    const input = { value, focus: () => calls.push('focus'), ...props };
    const target = {
      matches: (selectors) => selectors.split(', ').includes(area),
      closest: () => ({ querySelector: () => input }),
    };
    focusEmptyDayCell({ target, button: 0, preventDefault: () => calls.push('prevent') });
    return calls;
  }
  for (const area of ['td.ga-cell-editable', '.ga-act-cell', '.ga-act-cell__foot']) {
    assert.deepEqual(click(area, ''), ['prevent', 'focus']);
    assert.deepEqual(click(area, '  '), ['prevent', 'focus']);
    assert.deepEqual(click(area, 'Cô kể chuyện'), []);
    assert.deepEqual(click(area, '', { readOnly: true }), []);
  }
  for (const area of ['textarea.ga-cell-input', 'button', 'svg', 'path']) {
    assert.deepEqual(click(area, ''), []);
    assert.deepEqual(click(area, 'Cô kể chuyện'), []);
  }
});

test('EDU-95: vẫn nhập Kiến thức tuần bằng tay khi đã xếp MT', () => {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.picks = { 'hoc.0': [{ cardId: 'a' }] };
  const html = renderToStaticMarkup(createElement(WeekTab, {
    draft, editable: true, week: { start: draft.weekStart }, contentsOf: () => '',
    goals: [{ id: '2', text: 'Bật xa' }], cards: [{ id: 'a', goalIds: ['2'], name: 'Bật xa' }],
  }));
  assert.match(html, /Kiến thức/);
  assert.doesNotMatch(html, /Gợi ý Kiến thức/);
});

test('Sửa bằng AI chỉ có trong hoạt động có nội dung, ngày học và có quyền sửa', () => {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.grid.hoc.days[0].topic = 'Vẽ nhà';
  const render = (props) => renderToStaticMarkup(createElement(DayTab, { draft, index: 0, editable: true, ...props }));
  const html = render({});
  assert.match(html, /ga-act-cell__foot"><button[^>]*class="icon-btn"[^>]*aria-label="Sửa bằng AI/);
  assert.match(html, /Sửa bằng AI – 1. Hoạt động học – hoạt động của cô dòng 1/);
  assert.match(html, /Sửa bằng AI – 1. Hoạt động học – hoạt động của trẻ dòng 1/);
  assert.match(html, /tên bước 1/);
  assert.doesNotMatch(html, /Sửa bằng AI[^"]*tên bước/);
  assert.match(html, /ghi chú dòng 1/);
  assert.doesNotMatch(html, /Sửa bằng AI[^"]*ghi chú/);
  assert.doesNotMatch(html, /Sửa bằng AI – 2. Hoạt động ngoài trời/);
  assert.doesNotMatch(render({ offLabel: 'Nghỉ' }), /Sửa bằng AI/);
  assert.doesNotMatch(render({ editable: false }), /Sửa bằng AI/);
});

test('AI ngày hiển thị đủ bốn thẻ, số đã chọn, mục khóa và nhãn cả tuần', () => {
  const html = renderToStaticMarkup(createElement(ActivityScope, {
    day: {}, shared: { goc: 'week' }, available: ['hoc', 'goc'], selected: ['goc'],
    fromWeek: { hoc: { main: 'Vẽ ngôi nhà' }, goc: { name: 'Góc xây dựng' } },
  }));
  assert.match(html, /Đã chọn 1\/4/);
  assert.equal(html.match(/type="checkbox"/g).length, 4);
  assert.equal(html.match(/disabled=""/g).length, 2);
  assert.equal(html.match(/Chưa có nội dung/g).length, 2);
  assert.match(html, /Soạn một lần, áp dụng cả tuần/);
  assert.match(html, /Vẽ ngôi nhà/);
});

test('EDU-95: gợi ý chỉ hiện trong Thêm học liệu, không hiện trong bảng, xem học liệu hay xem trước AI', () => {
  const hints = { videoQuery: 'Bé phân loại lá', imageQuery: 'Lá xanh', imagePrompt: 'Vẽ hai giỏ lá' };
  const preview = renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'hoc', skipped: new Set(), result: { changes: [], mediaHints: hints },
  }));
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.days[0].mediaHints = { hoc: hints };
  const table = renderToStaticMarkup(createElement(DayTab, { draft, index: 0, editable: true }));
  const list = renderToStaticMarkup(createElement(ActivityResourcesModal, {
    section: { key: 'hoc', label: '1. Hoạt động học' }, date: draft.days[0].date, items: [], editable: true, loaded: true, error: {},
  }));
  for (const html of [table, preview, list]) assert.doesNotMatch(html, /ga-day-ai__media|Bé phân loại lá/);
  const render = (value) => renderToStaticMarkup(createElement(ResourcePickerModal, {
    sectionLabel: 'Hoạt động học', hints: value, room: 20, context: { docKey: 'day' },
  }));
  const unsaved = renderToStaticMarkup(createElement(ResourcePickerModal, {
    sectionLabel: 'Hoạt động học', hints, context: {},
  }));
  assert.match(unsaved, /Prompt tạo ảnh.*Lưu kế hoạch giáo dục ngày trước khi gắn/s);
  assert.doesNotMatch(unsaved, /Gắn vào mục này|Tải lên/);
  const html = render(hints);
  assert.match(html, /Gợi ý học liệu – Hoạt động học.*Từ khóa tìm video.*Từ khóa tìm ảnh.*Prompt tạo ảnh/s);
  assert.match(html, /Kho học liệu.*Tải lên.*Dán link.*Gợi ý từ kho của tôi/s);
  assert.equal(html.match(/\bga-resource-source\b/g).length, 3);
  assert.equal(html.match(/\bga-resource-action\b/g).length, 3);
  assert.doesNotMatch(render(), /ga-day-ai__media/);
  assert.doesNotMatch(render({ imagePrompt: 'Vẽ lá', videoQuery: ' ' }), /Từ khóa tìm/);
});

test('AI ngày nhóm phần xem trước theo hoạt động và đếm riêng phần giữ', () => {
  const html = renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'goc', shared: true, skipped: new Set(['prep']),
    result: { changes: [
      { id: 'prep', field: 'prep', label: 'Chuẩn bị', next: 'Khối gỗ' },
      { id: 'child', field: 'child', row: 0, label: 'Hoạt động của trẻ', next: 'Trẻ xếp khối' },
    ] },
  }));
  assert.match(html, /<summary/);
  assert.match(html, /Giữ 1\/2/);
  assert.equal(html.match(/checked=""/g).length, 1);
  assert.match(html, /Viết lại Hoạt động góc/);
  assert.match(html, /Áp dụng cả tuần/);
});

test('Kế hoạch chủ đề chỉ mở đối chiếu khi có gợi ý chờ duyệt', () => {
  const html = renderToStaticMarkup(createElement(ThemePlanBody, {
    yearPlan: { domains: [] }, draft: { activities: [] }, editable: true,
  }));
  assert.match(html, /Mục tiêu, nội dung và hoạt động giáo dục/);
  assert.doesNotMatch(html, /Đối chiếu gợi ý AI|Giữ tất cả gợi ý AI/);
});

test('Đối chiếu kế hoạch chủ đề hiện hai cột, hoạt động bị gỡ và cách giữ nháp', () => {
  const html = renderToStaticMarkup(createElement(ThemeAiReview, {
    goals: [{ id: 1, label: 'MT1' }], rowOf: () => ({ contents: '- Vẽ hoa' }),
    contentPending: { 1: { before: '- Vẽ lá', removed: [{ id: 'x', name: 'In lá' }] } },
    cards: [{ id: 'y', name: 'Chấm màu', goalIds: [1], contentRefs: ['1:0'] }],
    aiPending: { y: null },
  }));
  assert.match(html, /Nội dung cũ.*Vẽ lá.*>AI<.*Vẽ hoa/s);
  assert.match(html, /sẽ bị gỡ.*In lá.*>AI<.*—.*Chấm màu/s);
  assert.doesNotMatch(html, /<del|<ins|ga-compare-tag|Chỉ hiện phần thay đổi/);
  assert.match(html, /bấm Lưu.*gợi ý còn chờ/s);
  assert.match(html, /Bỏ tất cả.*Giữ tất cả/s);
});

test('Đối chiếu kế hoạch tổ hiện dấu chọn cũ đúng chủ đề bên cạnh gợi ý', () => {
  const contents = [{ text: 'Đã chọn', themes: [1] }, { text: 'Khác', themes: ['2'] }, { text: 'Chưa chọn' }];
  const plan = { domains: [{ rows: [{ contents }] }] };
  const html = renderToStaticMarkup(createElement(ThemeTickComparison, {
    plan, group: { themeId: '1' }, children: 'Đề xuất mới',
  }));
  assert.match(html, /Nội dung cũ.*Đã chọn.*>AI<.*Đề xuất mới/s);
  assert.doesNotMatch(html, /Khác|Chưa chọn|ga-compare-tag/);
});

test('AI ngày hiển thị đầy đủ bản cũ và đề xuất mới nhất', () => {
  const props = {
    activity: 'hoc', skipped: new Set(),
    result: { changes: [
      { id: 'prep', field: 'prep', label: 'Chuẩn bị', current: 'Giỏ lá xanh', next: 'Giỏ lá vàng', previous: 'Giỏ lá đỏ' },
    ] },
  };
  const html = renderToStaticMarkup(createElement(ActivityPreview, props));
  assert.match(html, /Nội dung cũ.*Giỏ lá xanh.*>AI<.*Giỏ lá vàng/s);
  assert.doesNotMatch(html, /<del|<ins|ga-compare-tag|Giỏ lá đỏ|Gợi ý lần trước/);
});

test('EDU-81/86: quản lý tại đầu từng hoạt động không cần AI, người xem chỉ có Xem học liệu', () => {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  const render = (editable) => renderToStaticMarkup(createElement(DayResources, {
    enabled: true, date: draft.days[0].date, editable, docKey: 'day',
    children: (resourceActions) => createElement(DayTab, { draft, index: 0, editable, resourceActions }),
  }));
  const html = render(true);
  assert.match(html, /Xem học liệu cho mục Hoạt động học.*Thêm học liệu cho mục Hoạt động học.*Mục đích/s);
  assert.equal(html.match(/\bga-resource-action\b/g).length, 2 * Object.keys(draft.days[0].sections).length);
  assert.equal(html.match(/aria-label="Thêm học liệu cho mục/g).length, Object.keys(draft.days[0].sections).length);
  assert.doesNotMatch(html, /Học liệu theo mục hoạt động|Gợi ý học liệu|ga-media-unbound/);
  assert.match(render(false), /Xem học liệu cho mục Hoạt động học/);
  assert.doesNotMatch(render(false), /Thêm học liệu/);
});

test('EDU-82: hộp học liệu chỉ hiển thị đúng ngày, mục và quyền', () => {
  const date = '2026-12-28';
  const items = [date + '#hoc', date + '#goc', '2026-12-29#hoc'].map((activityKey, id) => ({
    id: id + 1, title: 'Tranh số ' + id, active: true, activityKey, kind: 'LINK',
  }));
  const render = (editable, key = 'hoc') => renderToStaticMarkup(createElement(ActivityResourcesModal, {
    section: { key, label: '1. Hoạt động học' }, date, items, editable, loaded: true, error: {},
  }));
  assert.match(render(false), /role="dialog".*Học liệu · Hoạt động học.*Xem Tranh số 0/s);
  assert.doesNotMatch(render(false), /Tranh số [12]|Thao tác với|Thêm học liệu/);
  assert.match(render(true), /Xem Tranh số 0.*Thao tác với Tranh số 0/s);
  assert.match(render(false, 'empty'), /Chưa có học liệu/);
});

test('EDU-95: nhóm tên bước, cô rồi trẻ, giữ số gốc và lựa chọn khi thiếu bước', () => {
  const changes = [0, 1, 2].flatMap((row) =>
    ['title', 'teacher', 'child'].filter((field) => field !== 'child' || row !== 1).map((field) => ({
      id: 'hoc:' + row + ':' + field, field, row, label: field + row, next: field + (row + 1),
    })),
  );
  const original = structuredClone(changes);
  const html = renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'hoc', result: { changes }, skipped: new Set(['hoc:2:child']),
  }));
  assert.match(html, /Tên các bước.*>title1<.*>title2<.*>title3<.*Hoạt động của cô.*>teacher1<.*>teacher2<.*>teacher3<.*Hoạt động của trẻ.*>Bước 1<.*>child1<.*>Bước 3<.*>child3</s);
  assert.doesNotMatch(html.split('Hoạt động của trẻ').at(-1), /Bước 2/);
  assert.match(html, /aria-label="teacher2"[^>]*checked/);
  assert.doesNotMatch(html, /aria-label="child2"[^>]*checked/);
  assert.deepEqual(changes, original);
});

test('EDU-95: ô yêu cầu riêng chỉ mở ở hoạt động được chọn và cho phép viết lại khi trống', () => {
  const render = (editingRetry) => renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'hoc', result: { changes: [] }, skipped: new Set(), editingRetry,
  }));
  assert.doesNotMatch(render(false), /textarea|Viết lại bằng AI/);
  const html = render(true);
  assert.match(html, /Yêu cầu cho AI \(không bắt buộc\).*<textarea[^>]*maxLength="500"/is);
  assert.match(html, /Hủy.*Viết lại bằng AI/s);
  assert.doesNotMatch(html, /<textarea[^>]*required|<button[^>]*disabled|Tùy chỉnh khi viết lại/);
});

test('FR-006: chỉ hiện nút dùng lại tiến trình ở hoạt động học và cảnh báo khi khác mục tiêu', async () => {
  const draft = emptyWeekPlan({ classId: 'c', yearPlanId: 'p', weekStart: '2026-12-28', themeId: 't' });
  draft.grid.hoc.days[0] = { subject: 'Thể dục', topic: 'Bật xa' };
  draft.picks = { 'hoc.0': [{ goalIds: ['2', '1'] }] };
  const match = {
    doc: { id: 'source', classId: 'c', yearPlanId: 'p', themeId: 's' }, date: '2026-12-21',
    subject: 'Thể dục', topic: 'Bật xa', picks: [{ goalId: '2' }],
    rows: [{ title: 'Khởi động', teacher: 'Cô làm mẫu', child: 'Trẻ bật', note: 'Nhẹ nhàng' }],
  };
  const day = (props) => renderToStaticMarkup(createElement(DayTab, {
    draft, index: 0, editable: true, reuse: [match], ...props,
  }));
  const html = day({});
  assert.ok(html.indexOf('c) Tiến hành') < html.indexOf('Dùng lại tiến trình'));
  assert.equal((html.match(/Dùng lại tiến trình/g) || []).length, 1);
  assert.match(html, /Dùng lại tiến trình.*21\/12/);
  assert.doesNotMatch(day({ editable: false }), /Dùng lại tiến trình/);
  assert.doesNotMatch(day({ offLabel: 'Nghỉ' }), /Dùng lại tiến trình/);
  assert.doesNotMatch(day({ reuse: [] }), /Dùng lại tiến trình/);
  const context = { plans: [{ id: 'p', themes: [{ id: 's', name: 'Gia đình' }, { id: 't', name: 'Lớp em' }],
    domains: [{ rows: ['1', '2'].map((id) => ({ kind: 'goal', id, text: 'Bật' })) }] }] };
  const compare = () => renderToStaticMarkup(createElement(LessonComparison, {
    draft, index: 0, context, match, nearest: true, cards: [],
  }));
  assert.match(compare(), /gần nhất.*Thể dục.*Bật xa.*MT1, MT2.*Lớp em.*Gia đình.*khác nhau.*Khởi động.*Cô làm mẫu.*Trẻ bật.*Nhẹ nhàng/s);
  match.picks = [{ goalIds: ['1', '2'] }];
  assert.doesNotMatch(compare(), /khác nhau/);
});

test('EDU-78: ô tuần giữ MT18 ở từng hoạt động, không lặp cuối ô khi thêm, sửa, xóa và chọn lại', () => {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  const first = { id: 'a', text: 'Trò chuyện: Gọi người giúp đỡ', goalIds: ['18'] };
  const second = { id: 'b', text: 'Trò chuyện: Nhận biết nguy hiểm', goalIds: ['18'] };
  const duplicate = { ...first, id: 'c' };
  const other = { id: 'd', text: 'Môn: Khám phá', goalIds: ['18', '36'] };
  const render = (lines, picks, editable = true, flagOf) => {
    draft.grid.hoc.days[0].topic = lines.join('\n');
    draft.picks = { 'hoc.0': picks };
    const before = JSON.stringify(draft.picks);
    const html = renderToStaticMarkup(createElement(WeekTab, {
      draft, editable, week: { start: draft.weekStart }, contentsOf: () => '', flagOf,
      goals: [{ id: '18', no: 18 }, { id: '36', no: 36 }],
    }));
    assert.equal(JSON.stringify(draft.picks), before);
    return html;
  };
  for (const editable of [true, false]) {
    const html = render(['Gọi người giúp đỡ'], [first, duplicate], editable);
    assert.equal(html.match(/>MT18</g)?.length, 1);
    assert.doesNotMatch(html, /ga-act-cell__foot/);
    const both = render(['Gọi người giúp đỡ', 'Nhận biết nguy hiểm'], [first, second, duplicate, other], editable);
    assert.equal(both.match(/>MT18</g)?.length, 2);
    assert.equal(both.match(/>MT36</g)?.length, 1);
  }
  const edited = render(['Đã sửa'], [other, other]);
  assert.match(edited, /ga-act-cell__foot/);
  assert.equal(edited.match(/>MT18</g)?.length, 1);
  assert.equal(edited.match(/>MT36</g)?.length, 1);
  const flagged = render(['Gọi người giúp đỡ'], [{ ...first, goalIds: ['18', '36'] }, duplicate], true,
    id => id === '36' ? { label: 'MT36', message: 'Đã thay đổi' } : null);
  assert.match(flagged, /MT36 !/);
  assert.match(flagged, />MT18</);
  assert.doesNotMatch(render([], []), />MT18</);
  assert.equal(render(['Gọi người giúp đỡ'], [duplicate, first]).match(/>MT18</g)?.length, 1);
  assert.match(render(['Gọi người giúp đỡ'], [first, other], true, id => id === '36' ? { label: 'MT36', message: 'Đã thay đổi' } : null), /MT36 !/);
});

test('EDU-95: xem trước soạn lại có hai phạm vi và cảnh báo thay nội dung riêng', () => {
  const render = (scope) => renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'goc', shared: true, scope, skipped: new Set(),
    result: { changes: [{ id: 'prep', field: 'prep', label: 'Chuẩn bị', current: 'A', next: 'B' }] },
  }));
  assert.match(render('day'), /Chỉ áp dụng cho ngày này/);
  assert.match(render('day'), /Áp dụng cho cả tuần/);
  assert.doesNotMatch(render('day'), /thay thế cả nội dung/);
  assert.match(render('week'), /thay thế cả nội dung/);
  assert.doesNotMatch(render(undefined), /Chỉ áp dụng cho ngày này/);
});


test('EDU-95: bản xem trước giữ ô bỏ chọn khi viết lại lỗi và báo phần thiếu', () => {
  const render = (result) => renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'hoc', skipped: new Set(['prep']), result,
  }));
  const html = render({ error: 'Đã giữ bản nháp trước.', changes: [{ id: 'prep', field: 'prep', label: 'Chuẩn bị', next: 'Vòng' }] });
  assert.match(html, /Giữ 0\/1/);
  assert.match(html, /Đã giữ bản nháp trước/);
  assert.match(html, /Vòng/);
  assert.doesNotMatch(html, /checked=""/);
  assert.match(render({ notice: 'AI chưa soạn đủ nội dung.' }), /AI chưa soạn đủ nội dung/);
});
