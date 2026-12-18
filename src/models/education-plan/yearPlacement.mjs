import { cardsOf, dayGoalsOf } from '@/models/education-plan/classPlan';
import { goalLabelsById, labelOfGoal } from '@/models/education-plan/goalTable';
import { EDU_ERROR_CODE } from '@/models/education-plan/educationPlanConstants';

// EDU-79/80: chỉ tuần trong hồ sơ ngày đã có hiệu lực mới thay tuần của học kỳ.
export function missingYearLabels({ semesterNo, domains, rows, source, dayPlans, classId, planId }) {
  if (Number(semesterNo) !== 2) return [];
  const remaining = goalLabelsById(domains);
  const effective = new Map(dayPlans
    .filter((d) => String(d.classId) === String(classId) && String(d.yearPlanId) === String(planId)
      && d.effectiveWeek === 'dossier' && d.week)
    .map((d) => [d.weekStart, d.week]));
  for (const row of rows) {
    if (row.type !== 'week') continue;
    const dayWeek = effective.get(row.start);
    const week = dayWeek || source.week(row.start);
    if (!week) continue;
    const cards = cardsOf(source.theme(row.theme.id), dayWeek);
    dayGoalsOf(week, cards).forEach((ids, day) => {
      if (!row.offDays?.[day]) ids.forEach((id) => remaining.delete(String(id)));
    });
  }
  return [...remaining.values()];
}

export function yearErrorLabels(error, domains) {
  if (Number(error.errorCode) !== EDU_ERROR_CODE.YEAR_GOALS_NOT_COVERED) return [];
  const details = error.details?.details;
  if (!Array.isArray(details)) return [];
  const labels = goalLabelsById(domains);
  return details.filter((g) => g?.goalId != null).map((g) => g.label || labelOfGoal(labels, g.goalId, g.goalNo));
}
