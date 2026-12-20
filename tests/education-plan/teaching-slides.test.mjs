import test from 'node:test';
import assert from 'node:assert/strict';
import { teachingAccess, teachingSlides, teachingWeek } from '../../src/models/education-plan/teachingSlides.mjs';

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

const savedDay = { id: 'dd_6_2026-12-21', classId: '6', yearPlanId: 'y', weekStart: date, days: [{ date }], status: 'DRAFT' };

test('EDU-81: người soạn xem thử ngày đã lưu trước ban hành kể cả khi không được sửa', () => {
  for (const status of ['DRAFT', 'REJECTED', 'REVIEW', 'PENDING_TL', 'PENDING_VP', 'PENDING_HT']) {
    const doc = { ...savedDay, status, permissions: { canEdit: false } };
    assert.deepEqual(teachingAccess(doc, date, true), { visible: true, allowed: true, preview: true });
    assert.deepEqual(teachingAccess(doc, date, false), { visible: false, allowed: false, preview: false });
  }
});
test('EDU-81: thiếu bản lưu, sai ngày hoặc không rõ trạng thái thì không cho trình chiếu', () => {
  for (const [doc, day] of [
    [null, date],
    [{ ...savedDay, id: null }, date],
    [savedDay, null],
    [savedDay, '2026-12-22'],
    [{ ...savedDay, status: 'UNKNOWN' }, date],
  ]) {
    assert.deepEqual(teachingAccess(doc, day, true), { visible: false, allowed: false, preview: false });
  }
});
test('EDU-81: đã ban hành vẫn chỉ người soạn mở được, người khác thấy nút mờ', () => {
  const doc = { ...savedDay, status: 'APPROVED' };
  assert.deepEqual(teachingAccess(doc, date, true), { visible: true, allowed: true, preview: false });
  assert.deepEqual(teachingAccess(doc, date, false), { visible: true, allowed: false, preview: false });
});
test('EDU-81: ưu tiên lịch riêng của bản ngày đã lưu, không đổi lịch gốc', () => {
  const schedule = { classId: '6', yearPlanId: 'y', weekStart: date, grid: { hoc: 'gốc' } };
  const weeks = [{ ...schedule, classId: '7' }, schedule];
  const saved = { ...savedDay, week: { grid: { hoc: 'điều chỉnh' } } };
  assert.equal(teachingWeek(saved, weeks).grid.hoc, 'điều chỉnh');
  assert.equal(teachingWeek(savedDay, weeks).grid.hoc, 'gốc');
  assert.equal(teachingWeek(saved, []).grid.hoc, 'điều chỉnh');
});

test('EDU-81: khóa tạo và sửa không chặn người soạn trình chiếu kế hoạch đã lưu', () => {
  for (const status of ['DRAFT', 'REVIEW', 'REJECTED', 'APPROVED']) {
    const doc = { ...savedDay, status, isDayAuthor: true, permissions: { canEdit: false }, deadlineState: 'OVERDUE' };
    assert.equal(teachingAccess(doc, date, false).allowed, true);
    assert.equal(teachingAccess({ ...doc, permissions: {}, releasedView: true }, date, false).allowed, true);
    assert.equal(teachingAccess(doc, '2026-12-22', false).allowed, false);
  }
});
test('EDU-81: cờ người soạn từ BE ưu tiên hơn quyền cũ khi đổi phân công', () => {
  const doc = { ...savedDay, isDayAuthor: false, permissions: { canEdit: true } };
  assert.equal(teachingAccess(doc, date, true).allowed, false);
  assert.equal(teachingAccess({ ...doc, status: 'APPROVED' }, date, true).allowed, false);
  assert.equal(teachingAccess(savedDay, date).allowed, false);
});
