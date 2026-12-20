import { EDU_STATUS, isEduReviewPending } from './educationPlanConstants.js';
import { DAY_SECTIONS } from './dayTemplate.js';
import { resourcesOf } from './learningResources.mjs';

// Giữ phần tiến hành riêng để không đưa nội dung của cô lên màn hình của trẻ.
export function teachingSlides(day, week, items) {
  const activities = [];
  const slides = [];
  for (const { key, label } of DAY_SECTIONS) {
    const source = week?.[key];
    const text = (key === 'hoc' ? source?.main?.trim() || source?.name : source?.name)?.trim() || '';
    const combined = key === 'hoc' ? source?.combined?.trim() : '';
    const rows = day.sections?.[key]?.rows || [];
    const media = resourcesOf(items, day.date, key);
    if (!text && !combined && !media.length && !rows.some((r) => r.teacher?.trim() || r.child?.trim())) continue;
    const activity = { key, label: label.replace(/^\d+\.\s*/, ''), text, combined, start: slides.length, media };
    activities.push(activity);
    slides.push({ activity, resource: null }, ...media.map((resource) => ({ activity, resource })));
  }
  return { activities, slides };
}

// EDU-81: quyền soạn ngày độc lập với quyền soạn lịch nhánh. Bản đang duyệt không còn quyền sửa.
export function teachingAccess(doc, date, legacyDayAuthor = false) {
  // Tôn trọng cả giá trị false từ BE khi đã đổi phân công. Không suy ra quyền từ trạng thái sửa của hồ sơ.
  const canTeach = doc?.isDayAuthor ?? legacyDayAuthor;
  const day = date && doc?.id && doc.days?.find((d) => d.date === date);
  const issued = doc?.status === EDU_STATUS.APPROVED;
  const preview = [EDU_STATUS.DRAFT, EDU_STATUS.REJECTED].includes(doc?.status) || isEduReviewPending(doc?.status);
  const visible = !!day && (issued || (preview && !!canTeach));
  return { visible, allowed: visible && !!canTeach, preview: visible && preview };
}

export function teachingWeek(doc, weekPlans) {
  const week = weekPlans.find(
    (w) => w.classId === doc.classId && w.yearPlanId === doc.yearPlanId && w.weekStart === doc.weekStart && w.grid,
  );
  return doc.week?.grid ? { ...week, ...doc.week } : week;
}
