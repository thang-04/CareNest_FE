import { durationRangeIssue, isWholeWeekTheme, overlappingThemes } from '@/models/education-plan/goalTable';

const rangeOf = (t) => ({ ...t, start: t.startDate, end: t.endDate });
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

/** Tên nhánh trong câu báo: chưa đặt tên thì ghi "chưa đặt tên" kèm ngày để tìm đúng dòng, không để ngoặc kép rỗng. */
export const branchLabel = (b) => {
  const name = b?.name?.trim();
  if (name) return `nhánh "${name}"`;
  const dates = [b?.startDate ?? b?.start, b?.endDate ?? b?.end].filter(Boolean).map(ddmm).join(' – ');
  return `nhánh chưa đặt tên${dates ? ` (${dates})` : ''}`;
};
export const BranchLabel = (b) => `N${branchLabel(b).slice(1)}`;

export const branchDateIssues = (template, templates, breaks = [], limits = null) => {
  const range = rangeOf(template);
  if (!range.start || !range.end) return [];
  if (range.end < range.start) return ['Ngày kết thúc trước ngày bắt đầu.'];
  const issues = [];
  if (!isWholeWeekTheme(range)) issues.push('Bắt đầu Thứ 2, kết thúc Thứ 6.');
  const duration = durationRangeIssue(range, breaks, limits, 'Nhánh');
  if (duration) issues.push(duration);
  const siblings = templates.filter((t) => String(t.themeId) === String(template.themeId)).map(rangeOf);
  const overlaps = overlappingThemes(range, siblings);
  if (overlaps.length) issues.push(`Trùng thời gian với ${overlaps.map(branchLabel).join(', ')}.`);
  return issues;
};

export const branchScheduleIssue = (templates = [], breaks = [], limits = null) => {
  for (const template of templates) {
    const issues = branchDateIssues(template, templates, breaks, limits);
    if (issues.length) return `${BranchLabel(template)}: ${issues[0]}`;
  }
  return null;
};
