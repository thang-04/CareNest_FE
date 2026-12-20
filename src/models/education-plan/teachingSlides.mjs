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
