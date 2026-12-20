import { dayKeyOf } from './deadline.mjs';
import {
  DAY_SECTIONS, HOC_SUGGESTED_ROWS, NGOAI_TROI_SUGGESTED_ROWS, NAME_MAX, TEXT_MAX,
  cardsOf, dayDraftFromWeek, dayGoalsOf, emptyRow, emptyWeekPlan, normalizeDay, markDayBasis, partsOff, prefillDayAims, rowsFromDraft, rowsSig, weekRows,
} from './classPlan.js';

const defaults = { hoc: HOC_SUGGESTED_ROWS, ngoai_troi: NGOAI_TROI_SUGGESTED_ROWS };
const text = (value, max = TEXT_MAX) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const joined = (values, max) => text(values.filter(Boolean).join('\n'), max);

// Chỉ khởi tạo khung trống. Không khôi phục dòng cô đã xóa hoặc thay chữ sau lần lấy trước.
export function seedDayFromWeek(day, source, onlyKey) {
  const next = structuredClone(day);
  let changed = prefillDayAims(next, onlyKey ? { [onlyKey]: source[onlyKey] } : source);
  for (const { key } of DAY_SECTIONS) {
    if (onlyKey && key !== onlyKey) continue;
    const section = next.sections[key];
    const rows = source[key]?.rows;
    if (!rows?.length || !section?.rows?.length || partsOff(section).includes('rows')) continue;
    if (next.pulled?.[key + '.rows'] != null) continue;
    const titles = defaults[key] || [''];
    if (section.rows.length !== titles.length || section.rows.some((r, i) =>
      r.teacher?.trim() || r.child?.trim() || r.note?.trim() || (r.title || '') !== titles[i])) continue;
    if (rowsSig(section.rows) === rowsSig(rows)) continue;
    section.rows = rowsFromDraft(rows);
    next.pulled = { ...next.pulled, [key + '.rows']: rowsSig(section.rows) };
    changed = true;
  }
  if (!changed) return null;
  if (!next.basis) markDayBasis(next, source);
  return next;
}

// EDU-112: khởi tạo theo lịch dạy, không phụ thuộc tab ngày đã mở.
export function seedTeachingDays(doc, week, goals, cards) {
  let changed = false;
  const days = doc.days.map((day, index) => {
    if (!day || week.offDays?.[index]) return day;
    const next = seedDayFromWeek(day, dayDraftFromWeek(doc, index, goals, cards));
    if (next) changed = true;
    return next || day;
  });
  return changed ? { ...doc, days } : doc;
}

// Chỉ chuẩn bị tuần chưa mở. Tuần đang soạn dùng bản trên màn hình và luồng Lưu hiện có.
export function prepareDayWeeks({ weeks, weekPlans, dayPlans, classId, yearPlan, themeDoc, goals, currentStart }) {
  const inPlan = (doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id;
  const schedules = new Map(weekPlans.filter(inPlan).map((doc) => [doc.weekStart, doc]));
  const saved = new Map(dayPlans.filter(inPlan).map((doc) => [doc.weekStart, doc]));
  const pending = [];
  for (const week of weeks) {
    const start = week.start;
    if (start === currentStart || week.type === 'break') continue;
    const day = saved.get(start);
    const schedule = schedules.get(start);
    if ((!schedule && !day?.week) || day?.permissions?.canEdit === false) continue;
    const themeId = week.theme.id;
    const blank = emptyWeekPlan({ classId, yearPlanId: yearPlan.id, themeId, weekStart: start, versionNo: yearPlan.versionNo });
    const doc = { ...blank, ...schedule, ...day?.week, days: day?.days?.length ? day.days.map(normalizeDay) : blank.days };
    const cards = cardsOf(themeDoc, day?.week, goals.map((g) => g.id));
    const seeded = seedTeachingDays(doc, week, goals, cards);
    if (seeded === doc) continue;
    pending.push({
      id: day?.id || dayKeyOf(blank.id), classId, yearPlanId: yearPlan.id, themeId, weekStart: start,
      days: seeded.days, dayGoals: dayGoalsOf(seeded, cards), version: day?.version,
      ...(day?.week ? { week: day.week } : {}),
    });
  }
  return pending;
}

// Phiên bản khóa của hồ sơ thay đổi sau mỗi lần lưu. Không gửi nếu bất kỳ tuần nào lưu lỗi.
export async function savePreparedWeeks(pending, saveClassDoc, dossierVersion) {
  for (const doc of pending) {
    const saved = await saveClassDoc('day', { ...doc, dossierVersion });
    if (saved?.dossierVersion == null) return false;
    dossierVersion = saved.dossierVersion;
  }
  return { dossierVersion };
}

// Dòng lấy từ tuần đã loại dòng trắng và gồm cả phần chung. Tên môn riêng lẻ không tạo dòng.
export function availableLessonKeys(fromWeek) {
  return DAY_SECTIONS.filter(({ key }) => fromWeek[key].rows.length > 0).map(({ key }) => key);
}

// Chỉ dòng được gộp, không tính phần bổ sung chung của một dòng chia theo ngày.
export function weeklyLessons(draft, fromWeek) {
  const shared = {};
  for (const { key, canMerge } of weekRows()) {
    const cell = draft.grid[key];
    if (canMerge && cell?.allWeek && fromWeek[key]?.rows.length) {
      shared[key] = JSON.stringify([cell.common, fromWeek[key].goals.map((g) => [g.id, g.text])]);
    }
  }
  return shared;
}

export function alreadyApplied(day, key, shared) {
  return !!shared[key] && day.pulled?.[key + '.weeklyAi'] === shared[key];
}

export function lessonInput({ draft, index, goals, cards, context, key, detail, request, fillOnly }) {
  const section = draft.days[index].sections[key];
  const source = dayDraftFromWeek(draft, index, goals, cards)[key];
  const rows = section.rows || [];
  const other = draft.days.flatMap((_, i) => {
    if (i === index || context.offDays?.[i]) return [];
    const activity = dayDraftFromWeek(draft, i, goals, cards)[key];
    return [activity.main || activity.name, activity.combined];
  });
  const steps = rows.map((r, i) => text(r.title, NAME_MAX) || 'Bước ' + (i + 1));
  const topic = [source.main || source.name, source.combined].filter(Boolean);
  return {
    classId: draft.classId,
    activity: DAY_SECTIONS.find((s) => s.key === key).label.replace(/^\d+\. /, ''),
    subject: key === 'hoc' ? text(draft.grid.hoc?.days?.[index]?.subject, 200) : '',
    topics: topic.flatMap((v) => v.split('\n')).slice(0, 10).map((v) => text(v, 500)),
    goals: source.goals.slice(0, 30).map((g) => text(g.text, 500)),
    steps: steps.length ? steps.slice(0, 10) : ['Mở đầu', 'Hoạt động chính', 'Kết thúc'],
    request: text(request, 500),
    day: {
      ageGroup: text(context.ageGroup, 100), theme: text(context.theme, 200), branch: text(context.branch, 200),
      detail, fillOnly,
      contents: joined(source.goals.map(context.contentsOf), 2000),
      otherActivities: joined(other, 1500),
      existing: joined([section.aims, section.prep, ...rows.map((r) =>
        joined([r.title, r.teacher, r.child], 600))], 3000),
    },
  };
}

const lessonText = (value, limit) => {
  const clean = text(value, limit).replace(/\*\*/g, '').trim();
  return /^[.…•*–—-]+$/.test(clean) ? '' : clean;
};

const labels = { aims: 'Mục đích, yêu cầu', prep: 'Chuẩn bị', title: 'Tên bước', teacher: 'Hoạt động của cô', child: 'Hoạt động của trẻ' };

// Giữ phần đã chỉnh riêng ở ngày khác, trừ khi giáo viên chọn ghi đè cả tuần.
export function lessonChanges(day, key, result, fillOnly, { otherDay = false } = {}) {
  const section = day.sections[key];
  const off = partsOff(section);
  const changes = [];
  const propose = (field, value, row, auto) => {
    const current = (row == null ? section : section.rows[row])?.[field] || '';
    const next = lessonText(value, field === 'title' ? NAME_MAX : TEXT_MAX);
    if (!next || next === current || (current.trim() && (fillOnly || (otherDay && !auto)))) return;
    changes.push({
      id: [key, row, field].join(':'), key, row, field, current, next,
      rowId: row == null ? null : section.rows[row]?.id,
      label: (row == null ? '' : 'Bước ' + (row + 1) + ' · ') + labels[field],
    });
  };
  for (const field of ['aims', 'prep']) {
    if (!off.includes(field)) propose(field, result[field], null, section[field] === day.pulled?.[key + '.' + field]);
  }
  if (!off.includes('rows')) {
    const autoRows = day.pulled?.[key + '.rows'] === rowsSig(section.rows);
    (Array.isArray(result.rows) ? result.rows : []).slice(0, Math.min(10, section.rows.length || 3)).forEach((step, i) => {
      if (!step) return;
      propose('title', step.title, i, autoRows);
      propose('teacher', step.teacher, i, autoRows);
      propose('child', step.child, i, false);
    });
  }
  return changes;
}

// Kiểm tra lại ô đích lúc áp dụng, kể cả khi có thay đổi trong khi chờ phản hồi.
export function applyLessonChanges(day, changes) {
  const applied = [];
  const originalRows = new Map();
  for (const change of changes) {
    const { key, field, row, rowId, current, next } = change;
    const section = day.sections[key];
    if (partsOff(section).includes(row == null ? field : 'rows')) continue;
    if (row != null) {
      if (!originalRows.has(key)) originalRows.set(key, section.rows.map((r) => r.id));
      const ids = originalRows.get(key);
      if (rowId ? ids[row] !== rowId : ids.length > 0) continue;
    }
    if (row != null) while (section.rows.length <= row) section.rows.push(emptyRow());
    const target = row == null ? section : section.rows[row];
    if ((target[field] || '') === current) {
      target[field] = next;
      applied.push(change);
    }
  }
  return applied;
}

export function applyLessonSelection(doc, index, items, { goals, cards, offDays, fillOnly, shared, results = {}, scopes = {} }) {
  const day = doc.days[index];
  if (offDays?.[index]) return;
  const source = dayDraftFromWeek(doc, index, goals, cards);
  const current = weeklyLessons(doc, source);
  const oldTitles = Object.fromEntries(Object.keys(shared).map((key) => [key, day.sections[key].rows.map((r) => r.title)]));
  // EDU-95/83: gợi ý thuộc ngày và hoạt động thực sự nhận nội dung, không lưu cả phản hồi AI.
  const saveHints = (target, key) => {
    const hints = results[key]?.mediaHints;
    const values = {};
    for (const field of ['videoQuery', 'imageQuery', 'imagePrompt']) {
      const text = hints?.[field];
      if (typeof text === 'string' && text.trim()) values[field] = text.trim();
    }
    if (Object.keys(values).length) target.mediaHints = { ...target.mediaHints, [key]: values };
    else if (target.mediaHints?.[key]) {
      delete target.mediaHints[key];
      if (!Object.keys(target.mediaHints).length) delete target.mediaHints;
    }
  };
  const applied = applyLessonChanges(day, items);
  for (const key of new Set(applied.map((item) => item.key))) saveHints(day, key);
  for (const [key, signature] of Object.entries(shared)) {
    if (current[key] !== signature) continue;
    const scope = scopes[key];
    if (scope === 'day') continue;
    const overwrite = scope === 'week' && !fillOnly;
    // Chỉ chuyển các ô đã Giữ, không sao chép chữ cô nhập hoặc id dòng của ngày gốc.
    const result = { rows: [] };
    const kept = applied.filter((item) => item.key === key);
    if (!kept.length) continue;
    for (const { field, row, next } of kept) {
      if (row == null) result[field] = next;
      else (result.rows[row] ??= {})[field] = next;
    }
    doc.days.forEach((other, i) => {
      if (offDays?.[i]) return;
      if (i !== index) {
        const seeded = !overwrite && seedDayFromWeek(other, dayDraftFromWeek(doc, i, goals, cards), key);
        const target = seeded || other;
        const changes = lessonChanges(target, key, result, fillOnly, { otherDay: !overwrite }).filter(({ row }) => {
          if (row == null || overwrite) return true;
          const dest = target.sections[key].rows[row];
          return dest && (dest.title === oldTitles[key][row] || (!dest.title && result.rows[row]?.title));
        });
        if (!applyLessonChanges(target, changes).length) return;
        saveHints(target, key);
        doc.days[i] = target;
      }
      const saved = doc.days[i];
      saved.pulled = { ...saved.pulled, [key + '.weeklyAi']: signature };
    });
  }
}

// Chỉ kiểm tra các ô đang bật. Tên bước và gợi ý học liệu không thay cho nội dung bài dạy.
function lessonCells(section) {
  const off = partsOff(section);
  const cells = ['aims', 'prep'].filter((field) => !off.includes(field)).map((field) => ({ field, row: null }));
  if (!off.includes('rows')) {
    for (let row = 0; row < Math.min(10, section.rows.length || 3); row++) {
      for (const field of ['teacher', 'child']) cells.push({ field, row });
    }
  }
  return cells;
}

export async function draftActivity({ day, key, fillOnly, suggest, live, retry, previous }) {
  const section = day.sections[key];
  const cells = lessonCells(section);
  const gaps = cells.filter(({ field, row }) => !text((row == null ? section : section.rows[row])?.[field]));
  const noChange = { changes: [], notice: 'Không có nội dung mới để bổ sung.' };
  const missingTitle = !partsOff(section).includes('rows') && section.rows.slice(0, 10).some((r) => !text(r.title));
  if (!cells.length || (fillOnly && !gaps.length && !missingTitle)) return noChange;
  let best;
  const missing = 'AI chưa soạn đủ nội dung. Bạn có thể viết lại hoạt động này hoặc bổ sung bằng tay.';
  for (let attempt = 0; attempt <= 2 && live(); attempt++) {
    if (attempt) retry(attempt);
    let result;
    try {
      result = (await suggest()) ?? {};
    } catch (err) {
      if (!best || previous) throw err;
      return { ...best, notice: err?.message || missing };
    }
    if (!live()) return;
    const changes = lessonChanges(day, key, result, fillOnly);
    const draft = { changes, refs: result.refs, mediaHints: result.mediaHints };
    const remaining = gaps.filter(({ field, row }) => !changes.some((c) => c.field === field && c.row === row));
    const answered = changes.length > 0 || cells.some(({ field, row }) =>
      lessonText((row == null ? result : result.rows?.[row])?.[field]),
    );
    if (!remaining.length && answered) {
      if (changes.length) return draft;
      return previous ? { notice: 'AI không đề xuất thay đổi. Đã giữ bản nháp trước.' } : noChange;
    }
    if (changes.some((c) => c.field !== 'title') && (!best || remaining.length < best.remaining)) {
      best = { ...draft, remaining: remaining.length };
    }
  }
  if (previous) return { error: 'AI chưa soạn đủ nội dung. Đã giữ bản nháp trước. Bạn có thể thử viết lại.' };
  return best ? { ...best, notice: missing } : { error: 'AI chưa trả về nội dung. Hãy thử viết lại hoạt động này.' };
}

// Mỗi hoạt động là một lượt riêng. Dừng thì bỏ phản hồi đang chờ và không gửi lượt kế tiếp.
export async function generateLessons(keys, { live, progress, suggest, receive }) {
  for (const [done, key] of keys.entries()) {
    if (!live()) return;
    progress({ done, total: keys.length, key });
    let result;
    try {
      result = await suggest(key, (attempt) => progress({ done, total: keys.length, key, attempt }));
    } catch (err) {
      result = { error: err?.message || 'Không tạo được gợi ý. Bạn có thể thử lại hoặc tự soạn.' };
    }
    if (!live()) return;
    receive(key, result);
  }
  if (live()) progress(null);
}

export function mergeLessonResult(results, key, result) {
  if (results[key]?.changes?.length && !result.changes?.length) {
    return { ...results, [key]: { ...results[key], error: result.error, notice: result.notice } };
  }
  return { ...results, [key]: result };
}
