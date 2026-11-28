import { SelectField } from '@/components/form/Field';
import { Button } from '@/components/ui/Button';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';

export function SemesterThemePicker({ ctx, semester, classId, themeId, classThemePlans, onGo }) {
  if (!semester || semester.unreleased) return null;

  const { yearPlan, canComposeClassDocs, superseded } = ctx;
  const semesterThemeIds = new Set((semester.themeIds || []).map(String));
  const savedThemeIds = new Set(
    classThemePlans
      .filter((doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id)
      .map((doc) => String(doc.themeId)),
  );
  const currentId = String(themeId);
  const themes = yearPlan.themes
    .filter((theme) => {
      const id = String(theme.id);
      return (
        theme.start && theme.end && semesterThemeIds.has(id) &&
        (id === currentId || savedThemeIds.has(id) || (canComposeClassDocs && !superseded))
      );
    })
    .sort((a, b) => a.start.localeCompare(b.start));
  if (themes.length < 2) return null;

  const statusOf = (id) => (savedThemeIds.has(String(id)) ? 'Đã có kế hoạch' : 'Chưa soạn');
  const go = (id) => {
    if (String(id) === currentId) return;
    onGo(classPlanVersionPath(`/education/class/${classId}/themes/${id}`, superseded ? yearPlan.id : null));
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
