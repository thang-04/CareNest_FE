import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daySectionProgress, dayDraftFromWeek, emptyWeekPlan, emptyRow, normalizeDay, removePart } from '@/models/education-plan/classPlan';
import {
  alreadyApplied, applyLessonChanges, applyLessonSelection, availableLessonKeys, draftActivity, generateLessons,
  mergeLessonResult, lessonChanges, lessonInput, prepareDayWeeks, savePreparedWeeks, seedDayFromWeek, seedTeachingDays, weeklyLessons,
} from '../../src/models/education-plan/dayLessonDraft.mjs';

function fixture() {
  const draft = emptyWeekPlan({ classId: '12', yearPlanId: 'y', weekStart: '2026-12-28', themeId: 't' });
  const goals = [{ id: '3', no: 3, text: 'Trẻ bật xa', contents: ['Bật qua suối'] }];
  const cards = [{ id: 'a', name: 'Bật xa', goalIds: ['3'] }];
  draft.picks = { 'hoc.0': [{ cardId: 'a' }] };
  draft.grid.hoc.days[0] = { subject: 'Vận động', topic: 'Bật xa' };
  draft.grid.hoc.days[1].topic = 'Chạy';
  draft.grid.hoc.days[2].topic = 'Ngày nghỉ';
  const context = { ageGroup: '4 tuổi', theme: 'Bé', branch: 'Cơ thể', offDays: [null, null, 'Nghỉ'],
    contentsOf: (g) => g.contents.join(' ') };
  return { draft, goals, cards, context, index: 0, key: 'hoc', detail: 'short', fillOnly: true };
}

test('AI ngày chỉ chọn mục có nội dung tuần, kể cả khi chưa gắn mục tiêu', () => {
  const input = fixture();
  const { draft, goals, cards } = input;
  const available = () => availableLessonKeys(dayDraftFromWeek(draft, 0, goals, cards));
  draft.grid.ngoai_troi.days[0] = 'Quan sát cây xanh';
  assert.deepEqual(available(), ['hoc', 'ngoai_troi']);
  const request = lessonInput({ ...input, key: 'ngoai_troi' });
  assert.deepEqual(request.goals, []);
  assert.deepEqual(request.topics, ['Quan sát cây xanh']);
  draft.grid.hoc.days[0].topic = '  ';
  draft.grid.ngoai_troi.days[0] = '';
  assert.deepEqual(available(), []);
  draft.grid.ngoai_troi.extra = 'Chơi tự do';
  assert.deepEqual(available(), ['ngoai_troi']);
});

function sharedFixture() {
  const { draft, goals, cards, context } = fixture();
  draft.grid.goc.common = 'Góc xây dựng: Xây nhà\nGóc nghệ thuật: Vẽ';
  draft.grid.ngoai_troi.extra = 'Chơi tự do';
  const source = dayDraftFromWeek(draft, 3, goals, cards);
  draft.days[3] = seedDayFromWeek(draft.days[3], source);
  const shared = weeklyLessons(draft, source);
  const result = {
    aims: 'Phối hợp cùng bạn', prep: 'Khối gỗ',
    rows: [{ teacher: 'Cô hướng dẫn xây nhà', child: 'Trẻ xếp khối' }, { child: 'Trẻ vẽ' }],
  };
  return { draft, result, options: { goals, cards, shared, offDays: context.offDays, fillOnly: false } };
}

test('EDU-95: giữ giữa tuần áp dụng cả trước và sau, bỏ ngày nghỉ, sửa độc lập và chỉ chuyển ô đã giữ', () => {
  const { draft, result, options } = sharedFixture();
  const { days } = draft;
  const holiday = structuredClone(days[2]);
  const originalHoc = structuredClone(days[0].sections.hoc);
  assert.deepEqual(Object.keys(options.shared), ['goc']);
  const changes = lessonChanges(days[3], 'goc', result, false).filter((item) => item.row !== 1);
  changes.push(...lessonChanges(days[3], 'hoc', { prep: 'Bóng' }, false));
  applyLessonSelection(draft, 3, changes, options);
  assert.deepEqual(days[2], holiday);
  assert.deepEqual(days[0].sections.hoc, originalHoc);
  assert.equal(days[3].sections.hoc.prep, 'Bóng');
  for (const i of [0, 1, 3, 4]) {
    const section = days[i].sections.goc;
    assert.equal(section.aims, result.aims);
    assert.equal(section.prep, result.prep);
    assert.equal(section.rows[0].teacher, result.rows[0].teacher);
    assert.equal(section.rows[0].child, result.rows[0].child);
    assert.equal(section.rows[1].child, '');
    assert.ok(alreadyApplied(days[i], 'goc', options.shared));
  }
  assert.notEqual(days[0].sections.goc.rows[0].id, days[3].sections.goc.rows[0].id);
  days[0].sections.goc.rows[0].child = 'Sửa riêng';
  assert.equal(days[1].sections.goc.rows[0].child, result.rows[0].child);
  draft.grid.goc.common = 'Góc mới';
  const next = weeklyLessons(draft, dayDraftFromWeek(draft, 0, options.goals, options.cards));
  assert.equal(alreadyApplied(days[0], 'goc', next), false);
});

test('EDU-95: đổi tên bước trong ngày đang soạn vẫn chuyển đúng dòng tuần và bảo vệ ngày đã sửa riêng', () => {
  const { draft, result, options } = sharedFixture();
  const { days } = draft;
  result.rows[0].title = 'Xếp nhà theo nhóm';
  days[1].sections.goc.rows[0].title = 'Góc tạo hình riêng';
  days[1].sections.goc.rows[0].teacher = 'Cô hướng dẫn tô màu';
  const changes = lessonChanges(days[3], 'goc', result, false);
  applyLessonSelection(draft, 3, changes, options);
  for (const i of [0, 3, 4]) {
    assert.equal(days[i].sections.goc.rows[0].title, result.rows[0].title);
    assert.equal(days[i].sections.goc.rows[0].child, result.rows[0].child);
  }
  assert.equal(days[1].sections.goc.rows[0].title, 'Góc tạo hình riêng');
  assert.equal(days[1].sections.goc.rows[0].teacher, 'Cô hướng dẫn tô màu');
  assert.equal(days[1].sections.goc.rows[0].child, '');
});

test('EDU-95: giữ chữ nhập tay, phần tắt và bước đã đổi tên khi áp dụng cả tuần', () => {
  const { draft, result, options } = sharedFixture();
  const { days } = draft;
  days[0].sections.goc.prep = 'Cô đã chuẩn bị';
  days[1].sections.goc = removePart(days[1].sections.goc, 'rows');
  days[4].sections.goc.rows[0].title = 'Góc riêng';
  const changes = lessonChanges(days[3], 'goc', result, false);
  applyLessonSelection(draft, 3, changes, options);
  assert.equal(days[0].sections.goc.prep, 'Cô đã chuẩn bị');
  assert.equal(days[1].sections.goc.rows.length, 0);
  assert.equal(days[4].sections.goc.rows[0].child, '');
  assert.equal(days[4].sections.goc.aims, result.aims);
});

test('EDU-95: nội dung trùng nhưng không gộp thì chỉ áp dụng ngày đang mở', () => {
  const { draft, result, options } = sharedFixture();
  draft.grid.goc.allWeek = false;
  draft.grid.goc.days.fill(draft.grid.goc.common);
  options.shared = weeklyLessons(draft, dayDraftFromWeek(draft, 3, options.goals, options.cards));
  assert.deepEqual(options.shared, {});
  applyLessonSelection(draft, 3, lessonChanges(draft.days[3], 'goc', result, false), options);
  assert.equal(draft.days[3].sections.goc.prep, result.prep);
  assert.equal(draft.days[0].sections.goc.prep, '');
});

test('AI ngày lấy đúng ngữ cảnh, bỏ ngày nghỉ và giới hạn 10 bước', () => {
  const input = fixture();
  const sec = input.draft.days[0].sections.hoc;
  sec.rows = Array.from({ length: 12 }, () => emptyRow());
  sec.prep = 'Bóng';
  const req = lessonInput({ ...input, request: 'a'.repeat(600) });
  assert.equal(req.classId, '12');
  assert.equal(req.request.length, 500);
  assert.deepEqual(req.goals, ['Trẻ bật xa']);
  assert.equal(req.steps.length, 10);
  assert.equal(req.day.contents, 'Bật qua suối');
  assert.equal(req.day.otherActivities, 'Chạy');
  assert.equal(req.day.existing, 'Bóng');
  assert.equal('situation' in req.day, false);
  assert.equal(req.day.fillOnly, true);
  assert.equal(lessonChanges(input.draft.days[0], 'hoc', { rows: Array(12).fill({ child: 'Bật' }) }, true).length, 10);
});

test('AI ngày gửi tình hình lớp và yêu cầu soạn chung một ô tùy chọn', () => {
  const input = fixture();
  const request = 'Trẻ còn ngại phát biểu. Hãy chia nhóm nhỏ.';
  assert.equal(lessonInput({ ...input, request }).request, request);
  assert.equal(lessonInput(input).request, '');
});

test('AI ngày chỉ lấy một lần, không đổi bản sạch, ngày khác hoặc phần đã xóa', () => {
  const { draft, cards, goals } = fixture();
  const original = structuredClone(draft);
  const source = dayDraftFromWeek(draft, 0, goals, cards);
  const day = seedDayFromWeek(draft.days[0], source);
  assert.deepEqual(draft, original);
  assert.match(day.sections.hoc.aims, /Trẻ bật xa/);
  assert.match(day.sections.hoc.rows[1].teacher, /Bật xa/);
  day.sections.hoc.aims = '';
  day.sections.hoc.rows[1].teacher = '';
  assert.equal(seedDayFromWeek(day, source), null);
  day.sections.hoc = removePart(removePart(day.sections.hoc, 'rows'), 'prep');
  assert.deepEqual(lessonChanges(day, 'hoc', { prep: 'Bóng', rows: [{ teacher: 'Cô' }] }, false), []);
  assert.equal(seedDayFromWeek(day, source), null);
});

test('AI ngày chỉ bổ sung ô trống, giữ từng ô và bảo vệ nội dung nhập tay', () => {
  const { draft, goals, cards } = fixture();
  const day = seedDayFromWeek(draft.days[0], dayDraftFromWeek(draft, 0, goals, cards));
  const sec = day.sections.hoc;
  sec.prep = 'Cô nhập';
  const result = { aims: 'Mới', prep: 'Khác', rows: [{ teacher: '**Cô**', child: 'Trẻ' }, { teacher: 'Chi tiết' }] };
  const changes = lessonChanges(day, 'hoc', result, true);
  assert.deepEqual(changes.map((c) => c.field), ['teacher', 'child']);
  const proposals = lessonChanges(day, 'hoc', result, false);
  assert.deepEqual(proposals.map((c) => c.field), ['aims', 'prep', 'teacher', 'child', 'teacher']);
  const prep = proposals.find((c) => c.field === 'prep');
  assert.equal(prep.current, 'Cô nhập');
  applyLessonChanges(day, changes.slice(0, 1));
  assert.equal(sec.rows[0].teacher, 'Cô');
  assert.equal(sec.rows[0].child, '');
  assert.equal(sec.prep, 'Cô nhập');
  applyLessonChanges(day, [prep]);
  assert.equal(sec.prep, 'Khác');
});

test('AI ngày bỏ phản hồi cho dòng bị đổi chỗ và ô vừa sửa khi chờ', () => {
  const { draft } = fixture();
  const day = draft.days[0];
  const sec = day.sections.hoc;
  const changes = lessonChanges(day, 'hoc', { aims: 'AI', rows: [{ teacher: 'AI' }] }, false);
  sec.aims = 'Tự soạn';
  sec.rows.reverse();
  const before = structuredClone(draft);
  applyLessonChanges(day, changes);
  assert.deepEqual(draft, before);
});

test('AI ngày dừng thì bỏ phản hồi muộn và không gọi hoạt động tiếp theo', async () => {
  let live = true;
  let finish;
  const calls = [];
  const pending = generateLessons(['hoc', 'goc'], {
    live: () => live, progress: () => {}, receive: () => assert.fail('Không nhận phản hồi muộn'),
    suggest: (key) => {
      calls.push(key);
      return new Promise((resolve) => { finish = resolve; });
    },
  });
  live = false;
  finish({ changes: [] });
  await pending;
  assert.deepEqual(calls, ['hoc']);
});

test('AI ngày tiếp tục sau lỗi và viết lại riêng một hoạt động', async () => {
  let results = {};
  const progress = [];
  const options = {
    live: () => true, progress: (state) => progress.push(state?.key),
    suggest: async (key) => {
      if (key === 'hoc') throw new Error('Hết lượt');
      return { changes: ['Góc'] };
    },
    receive: (key, result) => { results = mergeLessonResult(results, key, result); },
  };
  await generateLessons(['hoc', 'goc'], options);
  assert.deepEqual(progress, ['hoc', 'goc', undefined]);
  assert.equal(results.hoc.error, 'Hết lượt');
  await generateLessons(['hoc'], { ...options, suggest: async () => ({ changes: ['Mới'] }) });
  assert.deepEqual(results, { hoc: { changes: ['Mới'] }, goc: { changes: ['Góc'] } });
  await generateLessons(['hoc'], options);
  assert.deepEqual(results.hoc.changes, ['Mới']);
});

test('EDU-83: chỉ lưu gợi ý cho mục được áp dụng, giữ đúng ngày sau khi mở lại', () => {
  const { draft, result, options } = sharedFixture();
  const hints = { imageQuery: 'Giỏ lá', videoQuery: 'Nhặt lá', imagePrompt: 'Vẽ lá xanh' };
  options.results = {
    goc: { mediaHints: { ...hints, extra: 'không lưu' } },
    hoc: { mediaHints: { videoQuery: 'Đã bỏ' } },
  };
  const changes = lessonChanges(draft.days[3], 'goc', result, false);
  applyLessonSelection(draft, 3, changes, options);
  const reopened = JSON.parse(JSON.stringify(draft)).days.map(normalizeDay);
  for (const i of [0, 1, 3, 4]) assert.deepEqual(reopened[i].mediaHints, { goc: hints });
  assert.equal(reopened[2].mediaHints, undefined);
  assert.notEqual(draft.days[0].mediaHints.goc, draft.days[3].mediaHints.goc);
});

test('EDU-83: bỏ qua ô đã thay đổi, không thay gợi ý cũ khi không áp dụng', () => {
  const { draft, options } = sharedFixture();
  const day = draft.days[3];
  day.mediaHints = { hoc: { imageQuery: 'Cũ' } };
  const changes = lessonChanges(day, 'hoc', { prep: 'Đề xuất mới' }, false);
  day.sections.hoc.prep = 'Tự sửa';
  applyLessonSelection(draft, 3, changes, { ...options, results: { hoc: { mediaHints: { imageQuery: 'Mới' } } } });
  assert.deepEqual(day.mediaHints, { hoc: { imageQuery: 'Cũ' } });
  applyLessonSelection(draft, 3, lessonChanges(day, 'hoc', { prep: 'Khác' }, false), options);
  assert.equal(day.mediaHints, undefined);
});

test('EDU-112: tự điền theo nội dung tuần mới nhất, giữ phần giáo viên đã sửa', () => {
  const { draft, goals, cards, context } = fixture();
  const week = { offDays: context.offDays };
  draft.grid.hoc.days[0].topic = 'B';
  const first = seedTeachingDays(draft, week, goals, cards);
  assert.notEqual(first, draft);
  draft.grid.hoc.days[0].topic = 'Bật xa';
  const next = seedTeachingDays(draft, week, goals, cards);
  assert.match(next.days[0].sections.hoc.rows[1].teacher, /Bật xa/);
  next.days[0].sections.hoc.rows[1].teacher = 'Bài cô soạn';
  next.grid.hoc.days[4].topic = 'Nhảy';
  const edited = seedTeachingDays(next, week, goals, cards);
  assert.equal(edited.days[0].sections.hoc.rows[1].teacher, 'Bài cô soạn');
  assert.match(edited.days[4].sections.hoc.rows[1].teacher, /Nhảy/);
});

test('EDU-112: kiểm tra toàn chủ đề trước khi mở từng ngày và giữ bản tuần của hồ sơ ngày', () => {
  const { draft, goals, cards, context } = fixture();
  draft.grid.hoc.days.forEach((cell) => { cell.topic = 'Chạy'; });
  draft.grid.ngoai_troi.extra = 'Chơi tự do';
  draft.grid.goc.allWeek = true;
  draft.grid.goc.common = 'Góc xây dựng: Xây nhà';
  draft.grid.chieu.extra = 'Đọc truyện';
  const starts = ['2026-12-28', '2027-01-04'];
  const weeks = starts.map((start) => ({ start, theme: { id: 't' }, offDays: context.offDays }));
  const weekPlans = starts.map((weekStart) => ({ ...draft, weekStart }));
  const week = { grid: structuredClone(draft.grid) };
  week.grid.hoc.days[4].topic = 'Bật cao';
  const day = { ...draft, id: 'dd_12_2026-12-28', version: 7, week };
  day.days[0].sections.hoc.prep = 'Giữ nguyên';
  const args = { weeks, weekPlans, dayPlans: [day], classId: '12', yearPlan: { id: 'y' }, themeDoc: { activities: cards }, goals };
  const pending = prepareDayWeeks(args);
  assert.equal(pending.length, 2);
  assert.equal(pending[0].version, 7);
  assert.equal(pending[0].week, week);
  assert.equal(pending[0].days[0].sections.hoc.prep, 'Giữ nguyên');
  assert.match(pending[0].days[0].sections.hoc.aims, /Trẻ bật xa/);
  assert.match(pending[0].days[4].sections.hoc.rows[1].teacher, /Bật cao/);
  assert.equal(pending[1].days[0].date, starts[1]);
  assert.equal(pending[1].days[2].sections.hoc.rows[1].teacher, '');
  assert.equal(daySectionProgress(weeks, pending).total, 0);
  assert.equal(prepareDayWeeks({ ...args, dayPlans: pending }).length, 0);
  const rest = prepareDayWeeks({ ...args, currentStart: starts[0] });
  assert.equal(rest.length, 1);
  const current = seedTeachingDays(draft, weeks[0], goals, cards);
  assert.equal(daySectionProgress(weeks, rest, current).total, 0);
  current.days[1].sections.hoc.rows = [];
  assert.equal(seedTeachingDays(current, weeks[0], goals, cards), current);
  assert.deepEqual(daySectionProgress(weeks, rest, current).first, { date: '2026-12-29', section: 'hoc' });
  assert.equal(draft.days[4].sections.hoc.rows[1].teacher, '');
});

test('EDU-112: lưu tuần theo phiên bản hồ sơ mới nhất và dừng ngay khi lỗi', async () => {
  const versions = [];
  const save = async (kind, doc) => {
    assert.equal(kind, 'day');
    versions.push(doc.dossierVersion);
    return doc.fail ? null : { dossierVersion: doc.dossierVersion + 1 };
  };
  assert.deepEqual(await savePreparedWeeks([{}, {}], save, 3), { dossierVersion: 5 });
  assert.equal(await savePreparedWeeks([{}, { fail: true }, {}], save, 5), false);
  assert.deepEqual(versions, [3, 4, 5, 6]);
});

test('EDU-119: chỉ gắn MT2 cho Góc theo ngày hoặc cả tuần là đủ nội dung, giữ phần cô sửa và xóa', () => {
  const { draft, context } = fixture();
  const week = { start: draft.weekStart, offDays: context.offDays };
  const goals = [{ id: '2', no: 2, text: 'Bước đi trên vạch thẳng duy trì thăng bằng' }];
  const cards = [{ id: 'g', goalIds: ['2'] }];
  const missing = (doc, index) => daySectionProgress([week], [], doc).byDate[doc.days[index].date]?.includes('goc') ?? false;
  for (const allWeek of [false, true]) {
    draft.grid.goc.allWeek = allWeek;
    draft.picks = { [allWeek ? 'goc.all' : 'goc.0']: [{ cardId: 'g' }] };
    const seeded = seedTeachingDays(draft, week, goals, cards);
    assert.equal(seeded.days[0].sections.goc.aims, '- MT2: ' + goals[0].text);
    assert.equal(missing(seeded, 0), false);
    assert.equal(missing(seeded, 1), !allWeek);
    assert.equal(seeded.days[2].sections.goc.aims, '');
    seeded.days[0].sections.goc.aims = 'Cô đã sửa';
    assert.equal(seedTeachingDays(seeded, week, goals, cards).days[0].sections.goc.aims, 'Cô đã sửa');
    seeded.days[0].sections.goc.aims = '';
    assert.equal(missing(seedTeachingDays(seeded, week, goals, cards), 0), true);
  }
});

test('EDU-95: thứ Hai soạn cả tuần, thứ Tư chọn riêng ngày hoặc ghi đè cả tuần', () => {
  const { draft, result, options } = sharedFixture();
  options.offDays = [null, null, null, 'Nghỉ'];
  const { days } = draft;
  days[0] = seedDayFromWeek(days[0], dayDraftFromWeek(draft, 0, options.goals, options.cards));
  const apply = (i, values, scope) => applyLessonSelection(draft, i, lessonChanges(days[i], 'goc', values, false),
    { ...options, scopes: { goc: scope } });
  apply(0, result);
  const before = structuredClone(days);
  apply(2, { prep: 'Riêng thứ Tư' }, 'day');
  assert.equal(days[2].sections.goc.prep, 'Riêng thứ Tư');
  for (const i of [0, 1, 3, 4]) assert.deepEqual(days[i], before[i]);
  days[1].sections.goc.rows[0].title = 'Tên riêng';
  days[1].sections.goc.rows[0].child = 'Đã sửa';
  days[4].sections.goc = removePart(days[4].sections.goc, 'prep');
  apply(2, { prep: 'Hộp giấy', rows: [{ child: 'Cùng xây nhà' }] }, 'week');
  for (const i of [0, 1, 2, 4]) {
    const section = days[i].sections.goc;
    if (i !== 4) assert.equal(section.prep, 'Hộp giấy');
    assert.equal(section.rows[0].child, 'Cùng xây nhà');
    assert.equal(section.aims, result.aims);
  }
  assert.equal(days[1].sections.goc.rows[0].title, 'Tên riêng');
  assert.notEqual(days[4].sections.goc.prep, 'Hộp giấy');
  assert.deepEqual(days[3], before[3]);
  days[2].sections.goc.prep = '';
  options.fillOnly = true;
  apply(2, { prep: 'Bổ sung' }, 'week');
  assert.equal(days[0].sections.goc.prep, 'Hộp giấy');
  assert.equal(days[2].sections.goc.prep, 'Bổ sung');
});


const lessonAnswer = { aims: 'Biết bật', prep: 'Vòng', rows: [{ title: 'Bật', teacher: 'Cô làm mẫu', child: 'Trẻ bật' }] };
function activityOptions(overrides = {}) {
  return {
    day: { sections: { hoc: { aims: '', prep: '', rows: [emptyRow('Bật')] } } },
    key: 'hoc', fillOnly: false, live: () => true, retry: () => {}, ...overrides,
  };
}

test('EDU-95: chỉ thử lại hoạt động trống hoặc thiếu hành động, theo đúng tiến độ', async () => {
  const calls = [], progress = [], results = {};
  const answers = [null, { ...lessonAnswer, rows: [{ teacher: 'Cô làm mẫu', child: '...' }] }, lessonAnswer, lessonAnswer];
  await generateLessons(['hoc', 'goc'], {
    live: () => true, progress: (p) => progress.push(p?.attempt),
    suggest: (key, retry) => {
      const options = activityOptions({ key, retry, suggest: async () => { calls.push(key); return answers.shift(); } });
      options.day.sections.goc = options.day.sections.hoc;
      return draftActivity(options);
    },
    receive: (key, result) => { results[key] = result; },
  });
  assert.deepEqual(calls, ['hoc', 'hoc', 'hoc', 'goc']);
  assert.deepEqual(progress, [undefined, 1, 2, undefined, undefined]);
  for (const key of ['hoc', 'goc']) assert.deepEqual(results[key].changes.map(c => c.field), ['aims', 'prep', 'teacher', 'child']);
});

test('EDU-95: viết lại rỗng ba lần không làm mất đề xuất, nguồn và học liệu cũ', async () => {
  let calls = 0;
  const old = { changes: [{ id: 'hoc:0:teacher', next: 'Bản trước' }], refs: ['mẫu'], mediaHints: { imageQuery: 'Vòng' } };
  const result = await draftActivity(activityOptions({ previous: true, suggest: async () => { calls++; return { rows: [{ title: 'Tên mới' }] }; } }));
  assert.equal(calls, 3);
  assert.match(result.error, /giữ bản nháp/);
  const merged = mergeLessonResult({ hoc: old }, 'hoc', result).hoc;
  assert.equal(merged.changes, old.changes);
  assert.equal(merged.refs, old.refs);
  assert.equal(merged.mediaHints, old.mediaHints);
});

test('EDU-95: hết lượt thử thì báo thiếu và giữ một kết quả tốt nhất, không ghép các lần soạn', async () => {
  const answers = [{ aims: 'A' }, { prep: 'B', rows: [{ child: 'C' }] }, {}];
  const result = await draftActivity(activityOptions({ suggest: async () => answers.shift() }));
  assert.match(result.notice, /chưa soạn đủ/);
  assert.deepEqual(result.changes.map(c => c.next), ['B', 'C']);
  const empty = await draftActivity(activityOptions({ suggest: async () => ({ rows: [] }) }));
  assert.match(empty.error, /chưa trả về nội dung/);
});

test('EDU-95: chỉ bổ sung ô trống, bỏ phần đã tắt, đủ nội dung thì không tốn lượt', async () => {
  let calls = 0;
  const options = activityOptions({ fillOnly: true, suggest: async () => { calls++; return lessonAnswer; } });
  const section = options.day.sections.hoc;
  section.aims = 'Nhập tay';
  section.off = ['prep'];
  section.rows[0].teacher = 'Đã soạn';
  const result = await draftActivity(options);
  assert.deepEqual(result.changes.map(c => c.field), ['child']);
  applyLessonChanges(options.day, result.changes);
  assert.deepEqual((await draftActivity(options)).changes, []);
  assert.equal(calls, 1);
  assert.equal(section.aims, 'Nhập tay');
  assert.equal(section.prep, '');
});

test('EDU-95: không gọi lại khi nội dung giống bản lưu, hết lượt hoặc đã hủy', async () => {
  let calls = 0;
  const options = activityOptions({ previous: true, suggest: async () => { calls++; return lessonAnswer; } });
  options.day.sections.hoc = structuredClone(lessonAnswer);
  const same = await draftActivity(options);
  assert.match(same.notice, /giữ bản nháp/);
  assert.equal(calls, 1);
  await assert.rejects(draftActivity(activityOptions({ suggest: async () => { calls++; throw new Error('Hết lượt'); } })), /Hết lượt/);
  assert.equal(calls, 2);
  let live = true;
  const stopped = await draftActivity(activityOptions({ live: () => live, suggest: async () => { calls++; live = false; return {}; } }));
  assert.equal(stopped, undefined);
  assert.equal(calls, 3);
});
