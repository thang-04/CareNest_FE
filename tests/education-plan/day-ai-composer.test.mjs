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

test('AI ngày chỉ có một ô yêu cầu tùy chọn, để trống vẫn soạn được', async () => {
  const { emptyWeekPlan, dayDraftFromWeek } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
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
  assert.match(html, /Gợi ý của AI/);
  assert.match(html, /Hiện tại.*hỏi.*Đề xuất AI/s);
  assert.doesNotMatch(html, /Cô hỏi trẻ/);
  assert.match(editForm({ replacement: 'hỏi' }), /Không đổi.*btn--primary[^>]*disabled/s);
  const retry = editForm({ previous: 'mời', replacement: 'gọi' });
  assert.match(retry, /Hiện tại.*hỏi.*Đề xuất AI.*gọi.*Gợi ý lần trước.*mời/s);
  assert.match(html, /Bỏ.*Thử lại.*Áp dụng/s);
  assert.equal(html.match(/btn--primary/g).length, 1);
  assert.match(editForm({ ...props, error: 'Ô đã thay đổi' }), /btn--primary[^>]*disabled/);
});

test('Giáo án ngày chỉ mở rộng vùng bấm khi ô trống, không chặn chọn chữ hay bấm AI', async () => {
  const { focusEmptyDayCell } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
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

test('Sửa bằng AI chỉ có trong hoạt động có nội dung, ngày học và có quyền sửa', async () => {
  const { DayTab } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
  const { emptyWeekPlan } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.grid.hoc.days[0].topic = 'Vẽ nhà';
  const render = (props) => renderToStaticMarkup(createElement(DayTab, { draft, index: 0, editable: true, ...props }));
  const html = render({});
  assert.match(html, /ga-act-cell__foot"><button[^>]*class="icon-btn"[^>]*aria-label="Sửa bằng AI/);
  assert.match(html, /Sửa bằng AI – 1. Hoạt động học – hoạt động của cô dòng 1/);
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

test('Gợi ý học liệu chỉ để sao chép, không tính vào phần giữ của hoạt động', () => {
  const render = (mediaHints) => renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'ngoai_troi', skipped: new Set(), result: { changes: [], mediaHints },
  }));
  const html = render({
    videoQuery: 'Bé phân loại lá', imageQuery: 'Lá xanh và lá vàng',
    imagePrompt: 'Vẽ hai giỏ lá đặt cạnh nhau trong sân trường.',
  });
  assert.match(html, /Giữ 0\/0/);
  assert.match(html, /Bé phân loại lá/);
  assert.match(html, /Lá xanh và lá vàng/);
  assert.match(html, /Vẽ hai giỏ lá/);
  assert.equal(html.match(/aria-label="Sao chép/g).length, 3);
  assert.doesNotMatch(html, /type="checkbox"|<img |<a /);
  assert.doesNotMatch(render(), /Gợi ý học liệu/);
  assert.doesNotMatch(render({ imagePrompt: 'Vẽ lá', videoQuery: ' ' }), /Từ khóa tìm/);
});

test('AI ngày nhóm phần xem trước theo hoạt động và đếm riêng phần giữ', () => {
  const html = renderToStaticMarkup(createElement(ActivityPreview, {
    activity: 'goc', shared: true, skipped: new Set(['prep']),
    result: { changes: [
      { id: 'prep', label: 'Chuẩn bị', next: 'Khối gỗ' },
      { id: 'child', label: 'Hoạt động của trẻ', next: 'Trẻ xếp khối' },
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

test('Đối chiếu kế hoạch chủ đề liệt kê đúng thêm, sửa, gỡ và cách giữ nháp', () => {
  const html = renderToStaticMarkup(createElement(ThemeAiReview, {
    goals: [{ id: 1, label: 'MT1' }], rowOf: () => ({ contents: '- Vẽ hoa' }),
    contentPending: { 1: { before: '- Vẽ lá', removed: [{ id: 'x', name: 'In lá' }] } },
    cards: [{ id: 'y', name: 'Chấm màu', goalIds: [1], contentRefs: ['1:0'] }],
    aiPending: { y: null }, replaced: [],
  }));
  assert.match(html, /Thêm 1.*Sửa 1.*Xóa 1/s);
  assert.match(html, /<del[^>]*>lá<\/del>.*<ins[^>]*>hoa<\/ins>/s);
  assert.match(html, /sẽ bị gỡ.*<del[^>]*>In lá<\/del>.*<ins[^>]*>Chấm màu<\/ins>/s);
  assert.match(html, /bấm Lưu.*gợi ý còn chờ/s);
  assert.match(html, /Bỏ tất cả.*Giữ tất cả/s);
});

test('Đối chiếu kế hoạch tổ chỉ hiện dấu chọn cũ đúng chủ đề khi xem đầy đủ', () => {
  const contents = [{ text: 'Đã chọn', themes: [1] }, { text: 'Khác', themes: ['2'] }, { text: 'Chưa chọn' }];
  const plan = { domains: [{ rows: [{ contents }] }] };
  const render = (onlyChanges) => renderToStaticMarkup(createElement(ThemeTickComparison, {
    plan, group: { themeId: '1' }, onlyChanges,
  }));
  assert.match(render(false), /Giữ nguyên 1 dấu chọn hiện tại.*Đã chọn/s);
  assert.doesNotMatch(render(false), /Khác|Chưa chọn/);
  assert.equal(render(true), '');
});

test('AI ngày đánh dấu đúng từ thay, xem riêng khác biệt và phân biệt bản thử lại', () => {
  const props = {
    activity: 'hoc', skipped: new Set(),
    result: { changes: [
      { id: 'prep', label: 'Chuẩn bị', current: 'Giỏ lá xanh', next: 'Giỏ lá vàng', previous: 'Giỏ lá đỏ' },
    ] },
  };
  const render = (onlyChanges) => renderToStaticMarkup(createElement(ActivityPreview, { ...props, onlyChanges }));
  assert.match(render(false), /Giỏ lá <del class="ga-compare-remove">xanh<\/del>/);
  assert.match(render(false), /Giỏ lá <ins class="ga-compare-edit">vàng<\/ins>/);
  assert.match(render(true), /Gợi ý lần trước.*đỏ/s);
  assert.doesNotMatch(render(true), /Giỏ lá/);
});
