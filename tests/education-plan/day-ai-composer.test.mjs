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
const { ActivityScope, ActivityPreview } = await server.ssrLoadModule('/src/components/education-plan/DayAiComposer.jsx');
const { LessonEditForm } = await server.ssrLoadModule('/src/components/education-plan/DayCellAi.jsx');

const editForm = (props = {}) => renderToStaticMarkup(createElement(LessonEditForm, {
  label: '1. Hoạt động học – hoạt động của cô dòng 1', topic: 'Vẽ nhà',
  selection: { text: 'Cô hỏi trẻ', start: 3, end: 6 }, prompt: '', onClose() {}, ...props,
}));

test('Sửa bằng AI phân biệt vùng chọn với cả ô, có bộ đếm và khóa tạo khi thiếu yêu cầu', () => {
  const html = editForm();
  assert.match(html, /Đoạn đã chọn/);
  assert.match(html, />hỏi</);
  assert.doesNotMatch(html, /Cô hỏi trẻ/);
  assert.match(html, /0\/500/);
  assert.match(html, /btn--primary[^>]*disabled/);
  assert.match(html, /aria-label="Đóng"/);
  const whole = editForm({ prompt: 'Gọn', selection: { text: 'Cô hỏi trẻ', start: 0, end: 10 } });
  assert.match(whole, /Nội dung cả ô/);
  assert.match(whole, /3\/500/);
  assert.doesNotMatch(whole, /btn--primary[^>]*disabled/);
});

test('Xem trước gợi ý có một nút chính và chặn áp dụng khi ô đã đổi', () => {
  const props = { prompt: 'Thêm câu hỏi', replacement: 'đặt câu hỏi cho' };
  const html = editForm(props);
  assert.match(html, /Gợi ý của AI/);
  assert.match(html, /Bỏ.*Thử lại.*Áp dụng/s);
  assert.equal(html.match(/btn--primary/g).length, 1);
  assert.match(editForm({ ...props, error: 'Ô đã thay đổi' }), /btn--primary[^>]*disabled/);
});

test('Sửa bằng AI chỉ có trong hoạt động có nội dung, ngày học và có quyền sửa', async () => {
  const { DayTab } = await server.ssrLoadModule('/src/components/education-plan/WeekPlanBody.jsx');
  const { emptyWeekPlan } = await server.ssrLoadModule('/src/models/education-plan/classPlan.js');
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  draft.grid.hoc.days[0].topic = 'Vẽ nhà';
  const render = (props) => renderToStaticMarkup(createElement(DayTab, { draft, index: 0, editable: true, ...props }));
  const html = render({});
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
