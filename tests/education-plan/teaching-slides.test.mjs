import test from 'node:test';
import assert from 'node:assert/strict';
import { teachingSlides } from '../../src/models/education-plan/teachingSlides.mjs';

const date = '2026-12-21';
const item = (id, key = 'hoc') => ({ id, activityKey: date + '#' + key, active: true });

test('EDU-81: mỗi hoạt động bắt đầu bằng bìa, giữ thứ tự học liệu đúng ngày', () => {
  const { slides, activities } = teachingSlides({ date }, { hoc: { main: 'Gia đình', combined: 'Âm nhạc' }, goc: { name: 'Góc sách' } }, [
    item(5),
    item(1, 'goc'),
    item(3),
    { ...item(2), active: false },
    { ...item(7), activityKey: '2026-12-22#hoc' },
  ]);
  assert.deepEqual(
    slides.map((s) => s.resource?.id ?? null),
    [null, 5, 3, null, 1],
  );
  assert.deepEqual(
    activities.map((a) => [a.text, a.start]),
    [
      ['Gia đình', 0],
      ['Góc sách', 3],
    ],
  );
  assert.equal(slides[0].activity.combined, 'Âm nhạc');
});

test('EDU-81: bỏ qua mẫu trống, vẫn mở được mục chỉ có học liệu', () => {
  const day = { date, sections: { hoc: { rows: [{ title: 'Kết thúc', teacher: ' ' }] } } };
  assert.deepEqual(teachingSlides(day, null, []), { slides: [], activities: [] });
  assert.deepEqual(
    teachingSlides(day, null, [item(2, 'chieu')]).slides.map((s) => s.activity.key),
    ['chieu', 'chieu'],
  );
});

test('EDU-81: giữ hoạt động không có tệp, không đưa hướng dẫn của cô hoặc ghi chú lên slide', () => {
  const day = { date, sections: { hoc: { rows: [{ teacher: 'riêng cô', child: 'riêng trẻ', note: 'riêng tư' }] } } };
  const { slides } = teachingSlides(day, { chieu: { name: 'Kể chuyện' } }, []);
  assert.equal(slides.length, 2);
  assert.doesNotMatch(JSON.stringify(slides), /riêng/);
});
