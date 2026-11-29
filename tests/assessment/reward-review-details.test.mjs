import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (path) => readFile(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('danh sách ngày chưa điểm danh thu gọn, bấm mới xem', async () => {
  const page = await read('pages/assessment/RewardClassPage.jsx');
  assert.match(page, /<details className="dg-unrecorded">/);
  assert.match(page, /bấm để xem ngày/);
});

test('bấm tên trẻ mở hồ sơ phát triển, còn thay đổi chưa lưu thì hỏi trước', async () => {
  const page = await read('pages/assessment/RewardClassPage.jsx');
  assert.match(page, /to=\{`\/assessment\/children\/\$\{c\.childId\}`\}/);
  assert.match(page, /guard\.leave\(`\/assessment\/children\/\$\{c\.childId\}`\)/);
});

test('cột điểm trường của đánh giá và cấu hình trường dùng tên ngắn', async () => {
  for (const file of [
    'components/assessment/EvaluationListView.jsx',
    'components/assessment/TicketOverview.jsx',
    'pages/assessment/QualityReportPage.jsx',
    'components/school-config/StaffQuickPanel.jsx',
    'pages/school-config/NewYearClassPage.jsx',
  ])
    assert.match(await read(file), /shortName \|\|/, file);
  assert.doesNotMatch(await read('services/assessment/api/assessmentApi.js'), /campusName: campusFull/);
});
