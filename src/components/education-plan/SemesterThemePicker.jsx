import { SelectField } from '@/components/form/Field';
import { Button } from '@/components/ui/Button';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';

export function SemesterThemePicker({ ctx, semester, classId, themeId, plans, dayWeeks, onGo }) {
  if (!semester || (semester.unreleased && !dayWeeks)) return null;

  const { yearPlan, canComposeClassDocs, superseded } = ctx;
  const semesterThemeIds = new Set((semester.themeIds || []).map(String));
  const classPlans = plans.filter((doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id);
  const canOpenUnstarted = canComposeClassDocs && !superseded;
  const savedThemeIds = new Set(classPlans.map((doc) => String(doc.themeId)));
  const firstDayWeek = new Map();
  if (dayWeeks) {
    const savedWeeks = new Set(classPlans.map((doc) => doc.weekStart));
    for (const week of dayWeeks) {
      const id = String(week.theme.id);
      if (savedWeeks.has(week.start)) savedThemeIds.add(id);
      if (!firstDayWeek.has(id) && (canOpenUnstarted || savedWeeks.has(week.start))) firstDayWeek.set(id, week.start);
    }
  }
  const currentId = String(themeId);
  const themes = yearPlan.themes
    .filter((theme) => {
      const id = String(theme.id);
      return (
        theme.start && theme.end && semesterThemeIds.has(id) &&
        (id === currentId || (dayWeeks ? firstDayWeek.has(id) : savedThemeIds.has(id) || canOpenUnstarted))
      );
    })
    .sort((a, b) => a.start.localeCompare(b.start));
  if (themes.length < 2) return null;

  const statusOf = (id) => (savedThemeIds.has(String(id)) ? 'Đã có kế hoạch' : 'Chưa soạn');
  const go = (id) => {
    if (String(id) === currentId) return;
    const to = dayWeeks
      ? `/education/day-plans/${classId}?week=${firstDayWeek.get(String(id))}`
      : `/education/class/${classId}/themes/${id}`;
    onGo(classPlanVersionPath(to, superseded ? yearPlan.id : null));
  };

  return (
    <nav className="card ga-semester-theme-picker mb-16" aria-label={`Chuyển chủ đề học kỳ ${semester.semesterNo}`}>
      <div className="ga-semester-theme-picker__title fw-600">Học kỳ {semester.semesterNo} · Chuyển chủ đề</div>
      <div className="ga-semester-theme-picker__choices">
        {themes.map((theme) => {
          const active = String(theme.id) === currentId;
          return (
            <Button
              key={theme.id}
              variant={active ? 'outline-primary' : undefined}
              className="ga-semester-theme-picker__choice"
              aria-current={active ? 'true' : undefined}
              onClick={() => go(theme.id)}
            >
              <span className="fw-600">{theme.name}</span>
              <span className="text-xs ga-semester-theme-picker__status">{active ? 'Đang mở' : statusOf(theme.id)}</span>
            </Button>
          );
        })}
      </div>
      <div className="ga-semester-theme-picker__select">
        <SelectField
          label="Chọn chủ đề"
          value={currentId}
          options={themes.map((theme) => ({ value: String(theme.id), label: `${theme.name} · ${statusOf(theme.id)}` }))}
          onChange={(event) => go(event.target.value)}
        />
      </div>
    </nav>
  );
}
