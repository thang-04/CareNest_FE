import assert from 'node:assert/strict';
import test from 'node:test';
import { lessonEditContext, lessonEditPreview, lessonSelection } from '../../src/models/education-plan/dayLessonEdit.mjs';

test('Sửa đúng lần bôi đen, giữ chữ ngoài vùng chọn và xuống dòng gốc', () => {
  const text = 'Cô hỏi\r\nCô hỏi trẻ.\r\nTrẻ trả lời.';
  const selection = lessonSelection(text, 7, 13);
  assert.equal(text.slice(selection.start, selection.end), 'Cô hỏi');
  assert.equal(lessonEditPreview(selection, text, 'Cô mời', 4000).next, 'Cô hỏi\r\nCô mời trẻ.\r\nTrẻ trả lời.');
});

test('Không bôi đen thì gợi ý cho cả ô, kể cả dòng mới', () => {
  for (const value of ['Nội dung cũ', '']) {
    const pos = Math.min(2, value.length);
    const selection = lessonSelection(value, pos, pos);
    assert.equal(lessonEditPreview(selection, value, 'Mới', 200).next, 'Mới');
  }
});

test('Không áp dụng nếu ô đã đổi, kết quả rỗng hoặc tổng độ dài vượt giới hạn', () => {
  const selection = lessonSelection('abc', 1, 2);
  assert.ok(lessonEditPreview(selection, 'abc!', 'mới', 100).error);
  assert.ok(lessonEditPreview(selection, 'abc', ' ', 100).error);
  assert.ok(lessonEditPreview(selection, 'abc', 'mới', 4).error);
});

test('Ngữ cảnh chỉ gồm hoạt động đang sửa, bỏ phần tắt và dữ liệu riêng của ngày khác', () => {
  const content = lessonEditContext({
    context: { ageGroup: '4 tuổi', branch: 'Nhà em', theme: 'Gia đình', contentsOf: () => 'Xếp hình' },
    activity: 'Hoạt động góc', source: { name: 'Xây nhà', goals: [{ text: 'Phối hợp' }] },
    section: { aims: 'Mục đích', prep: 'Không gửi', off: ['prep'], rows: [
      { title: 'Làm mẫu', teacher: 'Cô xếp', child: 'Trẻ xem', note: 'Theo nhóm', id: 'Không gửi' },
    ] },
    rowIndex: 0, label: 'Hoạt động của cô',
  });
  for (const text of ['4 tuổi', 'Nhà em', 'Gia đình', 'Phối hợp', 'Xếp hình', 'Xây nhà', 'Làm mẫu', 'Cô xếp', 'Trẻ xem', 'Theo nhóm']) {
    assert.ok(content.includes(text));
  }
  assert.ok(!content.includes('Không gửi'));
});
