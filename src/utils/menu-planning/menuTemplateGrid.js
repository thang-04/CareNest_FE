import { MEAL_BLOCK_LABELS } from '@/models/menu-planning/menuPlanningConstants';

/*
 * Thực đơn mẫu một ngày (BE NUT-13, user chốt 2026-11-04): mẫu = khối + nhãn mùa + các bữa → món.
 * Ở kế hoạch tuần, người lập chọn mẫu cho từng ngày; món của mẫu được điền vào bản nháp và vẫn sửa được từng món.
 */

/** Thứ trong tuần của ngày yyyy-mm-dd: 1 = Thứ Hai … 7 = Chủ nhật. */
const isoWeekday = (date) => new Date(`${date}T00:00:00`).getDay() || 7;

/**
 * Món của mẫu dùng cho một ngày kế hoạch. Mẫu một ngày: toàn bộ món. Bộ 4 tuần (BE `main`): các món của Tuần 1,
 * cùng thứ với ngày kế hoạch (user chốt 2026-11-06); thứ chưa có món ⇒ mảng rỗng.
 */
export const templateItemsForDate = (template, date, weekNo = 1) => {
  const items = template?.items || [];
  // Mẫu ngày dùng được cho mọi thứ trong tuần; mẫu tuần, tháng lấy đúng thứ của tuần `weekNo` trong bộ (mặc định Tuần 1)
  if (templateKind(items) === TEMPLATE_KIND.DAY) return items;
  return items.filter((item) => item.weekNo === weekNo && item.weekday === isoWeekday(date));
};

/** Món của mẫu → dạng món trong bản nháp kế hoạch tuần (khối của mẫu). */
export const templatePlanItems = (template, date, weekNo = 1) =>
  templateItemsForDate(template, date, weekNo).map((item) => ({
    session: item.session,
    block: template.block,
    dishId: String(item.dishId),
    dishName: item.dishName || '',
    dishType: item.dishType || '',
  }));

/** Ngày đã có món của khối chưa: có thì hỏi trước khi thay bằng mẫu. */
export const dayBlockItemCount = (planDraft, date, block) =>
  (planDraft?.days.find((day) => day.date === date)?.items || []).filter((item) => item.block === block).length;

/** Thay món của khối mẫu trong một ngày bằng món của mẫu; khối khác, ngày nghỉ giữ nguyên. BE kiểm khi lưu. */
export const applyTemplateDay = (planDraft, date, template, weekNo = 1) => ({
  ...planDraft,
  days: planDraft.days.map((day) =>
    day.date !== date || day.off
      ? day
      : { ...day, items: [...day.items.filter((item) => item.block !== template.block), ...templatePlanItems(template, date, weekNo)] },
  ),
});

/** Các tuần có món trong mẫu tuần/tháng, tăng dần: mẫu tuần [1], mẫu tháng [1, 2, 3, 4]. */
export const templateWeekNos = (template) =>
  [...new Set((template?.items || []).map((item) => item.weekNo).filter((n) => n != null))].sort((a, b) => a - b);

/** Ngày không nghỉ mà mẫu có món cho thứ đó (tuần `weekNo` của bộ). */
const templateWeekDays = (planDraft, template, weekNo) =>
  planDraft.days.filter((day) => !day.off && templateItemsForDate(template, day.date, weekNo).length > 0);

/**
 * Điền cả tuần kế hoạch từ mẫu tuần/tháng (tuần `weekNo` của bộ): mỗi ngày không nghỉ lấy món cùng thứ, thay món của khối mẫu.
 * Thứ mà mẫu chưa có món thì giữ nguyên ngày đó, không xóa món đang có. Khối khác và ngày nghỉ giữ nguyên.
 * `keepFilled`: ngày đã có món của khối mẫu (người lập tự thêm) cũng giữ nguyên, chỉ điền ngày còn trống.
 */
export const applyTemplateWeek = (planDraft, template, weekNo = 1, { keepFilled = false } = {}) => {
  const targets = new Set(
    templateWeekDays(planDraft, template, weekNo)
      .filter((day) => !keepFilled || dayBlockItemCount(planDraft, day.date, template.block) === 0)
      .map((day) => day.date),
  );
  return {
    ...planDraft,
    days: planDraft.days.map((day) =>
      targets.has(day.date) ? applyTemplateDay({ days: [day] }, day.date, template, weekNo).days[0] : day,
    ),
  };
};

/**
 * Điền cả tuần sẽ đụng những ngày nào — để hỏi xác nhận: `days` số ngày mẫu điền được, `replaced` tổng món đang có ở các ngày đó,
 * `filled` các ngày đã có món của khối ({ date, count }) — mặc định giữ nguyên, người lập chọn mới thay.
 */
export const templateWeekImpact = (planDraft, template, weekNo, block) => {
  const days = templateWeekDays(planDraft, template, weekNo);
  const filled = days
    .map((day) => ({ date: day.date, count: dayBlockItemCount(planDraft, day.date, block) }))
    .filter((day) => day.count > 0);
  return { days: days.length, replaced: filled.reduce((sum, day) => sum + day.count, 0), filled };
};

/**
 * Món một khối của tuần kế hoạch → món mẫu tuần (Tuần 1, thứ theo ngày). Bỏ ngày nghỉ, Thứ Bảy/Chủ nhật (mẫu chỉ Thứ Hai–Sáu),
 * món không còn trong `activeDishIds` và bữa khối không phục vụ — BE từ chối các món đó khi lưu mẫu. `skipped` = số món bị bỏ
 * (không tính ngày nghỉ, cuối tuần).
 */
export const weekTemplateItems = (planDraft, block, { sessions = [], activeDishIds = [] } = {}) => {
  const active = new Set(activeDishIds.map(String));
  const items = [];
  let skipped = 0;
  (planDraft?.days || []).forEach((day) => {
    const weekday = isoWeekday(day.date);
    if (day.off || weekday > 5) return;
    day.items
      .filter((item) => item.block === block)
      .forEach((item) => {
        if (!active.has(String(item.dishId)) || !sessions.includes(item.session)) skipped += 1;
        else
          items.push({
            weekNo: 1,
            weekday,
            session: item.session,
            dishId: String(item.dishId),
            dishName: item.dishName,
            dishType: item.dishType,
          });
      });
  });
  return { items, skipped };
};

/** Món của mẫu theo bữa: { [session]: items[] }. */
export const itemsBySession = (items = []) =>
  items.reduce((acc, item) => ({ ...acc, [item.session]: [...(acc[item.session] || []), item] }), {});

/** Form mẫu → body POST/PUT `/nutrition/menu-templates`. */
export const toTemplateRequest = (form) => ({
  name: String(form.name || '').trim(),
  seasonLabel: String(form.seasonLabel || '').trim(),
  block: form.block,
  // weekNo / weekday chỉ gửi khi món thuộc một ngày của bộ 4 tuần (BE hiện tại bắt buộc); mẫu một ngày không có
  items: form.items.map(({ session, dishId, weekNo, weekday }) => ({
    ...(weekNo != null ? { weekNo, weekday } : {}),
    session,
    dishId,
  })),
});

export const TEMPLATE_NAME_MAX = 100;
const COPY_SUFFIX = ' (bản sao)';

/** Tên gợi ý cho bản sao của một mẫu; cắt bớt để vừa giới hạn tên. */
export const copyTemplateName = (name) => `${String(name || '').slice(0, TEMPLATE_NAME_MAX - COPY_SUFFIX.length)}${COPY_SUFFIX}`;

/*
 * Bộ mẫu theo ngày: BE trả món kèm `weekNo` (1–4) và `weekday` (1–5). Màn xem / sửa chỉ hiện một ngày của bộ
 * ("Tuần 2 · Thứ Tư"), không gộp mọi ngày vào một danh sách.
 */
export const DEFAULT_DAY = { weekNo: 1, weekday: 1 };
export const TEMPLATE_WEEKS = [1, 2, 3, 4];
export const TEMPLATE_WEEKDAYS = [1, 2, 3, 4, 5];

export const TEMPLATE_KIND = { DAY: 'DAY', WEEK: 'WEEK', MONTH: 'MONTH' };
export const TEMPLATE_KIND_LABELS = { DAY: 'Mẫu ngày', WEEK: 'Mẫu tuần', MONTH: 'Mẫu tháng' };

/** BE chưa lưu loại mẫu nên suy từ các ngày có món: nhiều tuần = tháng, nhiều thứ trong một tuần = tuần, còn lại = ngày. */
export const templateKind = (items = []) => {
  const dated = items.filter((item) => item.weekNo != null);
  if (new Set(dated.map((item) => item.weekNo)).size > 1) return TEMPLATE_KIND.MONTH;
  return new Set(dated.map((item) => item.weekday)).size > 1 ? TEMPLATE_KIND.WEEK : TEMPLATE_KIND.DAY;
};

/** Món có gắn ngày (bộ 4 tuần) hay không; không thì mẫu là một ngày duy nhất. */
export const hasTemplateDays = (items = []) => items.some((item) => item.weekNo != null);

export const sameDay = (item, day) => !day || (item.weekNo === day.weekNo && item.weekday === day.weekday);

/** Món của đúng một ngày trong bộ; không chọn ngày thì giữ nguyên (mẫu một ngày). */
export const dayItems = (items = [], day) => items.filter((item) => sameDay(item, day));

/** Số món của từng ngày: { 'weekNo-weekday': n }, để đánh dấu ngày đã có món. */
export const dayCounts = (items = []) =>
  items.reduce((acc, item) => ({ ...acc, [`${item.weekNo}-${item.weekday}`]: (acc[`${item.weekNo}-${item.weekday}`] || 0) + 1 }), {});

/** Món của mẫu → body món của `POST /nutrition/menu-statistics` (tính dinh dưỡng một ngày cho một nhóm tuổi). */
export const toStatisticsItems = (items = []) => items.map(({ session, dishId }) => ({ session, dishId }));

/** Mẫu chia nhóm theo khối cho tab "Tất cả": thứ tự theo `MEAL_BLOCK_LABELS`, bỏ khối rỗng, khối lạ gom "Khác" cuối. */
export const groupTemplatesByBlock = (rows = []) => {
  const known = Object.entries(MEAL_BLOCK_LABELS).map(([key, label]) => ({
    key,
    label,
    items: rows.filter((t) => t.block === key),
  }));
  const other = { key: 'OTHER', label: 'Khác', items: rows.filter((t) => !MEAL_BLOCK_LABELS[t.block]) };
  return [...known, other].filter((g) => g.items.length);
};
