import test from 'node:test';
import assert from 'node:assert/strict';
import { goalTemplateFile, yearPlanHtml } from '../../src/utils/education-plan/yearPlanDoc.js';

const plan = {
  schoolYear: '2026 - 2027',
  ageGroupId: 'ag-3',
  title: 'KH',
  themes: [{ id: 't1', name: 'Trường mầm non', abbr: 'MN', start: '2026-09-07', end: '2026-09-25' }],
  breaks: [],
  domains: [
    {
      name: 'Phát triển thể chất',
      rows: [
        { id: 's1', kind: 'sub', text: 'Phát triển vận động', contents: [] },
        { id: 'g1', kind: 'goal', text: 'Trẻ bò', contents: [{ id: 'c1', text: 'Bò thẳng', themes: ['t1'] }] },
      ],
    },
  ],
};
const tableA = (html) => html.slice(html.indexOf('A. MỤC TIÊU'), html.indexOf('B. DỰ KIẾN'));

test('template keeps only the fixed parts of the school layout: header, dotted year/age, both tables, signing place', () => {
  const { html, name } = goalTemplateFile();
  for (const text of [
    'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    'KẾ HOẠCH GIÁO DỤC NĂM HỌC ……',
    'KHỐI ……',
    'B. DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ, SỰ KIỆN NĂM HỌC',
    'Ngày lễ hội',
    'Người xây dựng kế hoạch',
    'I. Giáo dục phát triển thể chất',
  ])
    assert.ok(html.includes(text), text);
  assert.ok(html.includes('landscape'));
  assert.equal(name, 'Mẫu kế hoạch giáo dục năm học');
  // BE:EDU-55 — bảng mục tiêu năm đúng bốn cột, không dấu tích; viết tắt nằm ở bảng chủ đề để BE đọc được
  const heads = (part) => [...part.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(heads(tableA(html)), ['Nhóm kết quả mong đợi', 'STT', 'Mục tiêu giáo dục', 'Nội dung giáo dục']);
  assert.ok(!/class="tick"|Tổng/.test(tableA(html)));
  // Ô ký theo người soạn, người duyệt kế hoạch năm, không phải kế hoạch tổ
  const sign = html.slice(html.indexOf('Người xây dựng kế hoạch'));
  assert.ok(sign.includes('Phó hiệu trưởng') && sign.includes('Hiệu trưởng</b>') && !sign.includes('Tổ trưởng'));
  assert.deepEqual(heads(html.slice(html.indexOf('B. DỰ KIẾN'))), ['STT', 'Tên chủ đề', 'Viết tắt', 'Ngày lễ hội', 'Thời gian', 'Ghi chú']);
  assert.ok(!/\d{4} - \d{4}/.test(html), 'no school year filled in');
});

test('no cell spans columns in the goal table so every vertical line runs to the end (team export)', () => {
  const body = tableA(yearPlanHtml(plan, { g1: 1 })).split('<tbody>')[1];
  assert.ok(!/colspan/.test(body), 'colspan in body');
  assert.match(tableA(yearPlanHtml(plan, { g1: 1 })), /<td class="c"><b>Tổng<\/b><\/td><td><\/td><td><\/td><td class="tick">1<\/td>/);
});

test('template and export have no nested table so the BE file reader (EDU-46) can read them back', () => {
  for (const html of [goalTemplateFile().html, yearPlanHtml(plan, { g1: 1 })]) {
    let depth = 0;
    let max = 0;
    for (const m of html.matchAll(/<(\/?)table\b/g)) {
      depth += m[1] ? -1 : 1;
      max = Math.max(max, depth);
    }
    assert.equal(depth, 0);
    assert.equal(max, 1);
  }
});

test('annual export uses the team goal table without theme tick columns (BE:EDU-55)', () => {
  const part = tableA(yearPlanHtml({ ...plan, planLevel: 'SCHOOL_YEAR' }, { g1: 1 }));
  assert.deepEqual(
    [...part.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map((m) => m[1]),
    ['STT', 'Mục tiêu giáo dục năm', 'Nội dung giáo dục năm'],
  );
  assert.ok(part.includes('*Phát triển vận động') && part.includes('- Bò thẳng'));
  assert.ok(!/class="tick"|Tổng|colspan/.test(part));
});

test('export STT shows MTn like the screen when a goal has no custom label', () => {
  assert.ok(tableA(yearPlanHtml(plan, { g1: 2 })).includes('<td rowspan="1" class="c">MT2</td>'));
});

test('export does not double the dash of a content typed with its own bullet', () => {
  const domains = [{ ...plan.domains[0], rows: [{ id: 'g1', kind: 'goal', text: 'Trẻ bò', contents: [{ id: 'c1', text: '- Bò thẳng', themes: [] }] }] }];
  assert.ok(tableA(yearPlanHtml({ ...plan, domains }, { g1: 1 })).includes('<td>- Bò thẳng</td>'));
});
