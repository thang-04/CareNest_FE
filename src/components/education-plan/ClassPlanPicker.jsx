import { SelectField } from '@/components/form/Field';
import { Button } from '@/components/ui/Button';
import { CircleCheck } from '@/components/ui/icons';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';

const savedKeys = (plans, classId, yearPlanId, key) =>
  new Set(plans.filter((doc) => doc.classId === classId && doc.yearPlanId === yearPlanId).map((doc) => String(doc[key])));
const statusOf = (saved) => (saved ? 'Đã có kế hoạch' : 'Chưa soạn');

export function SemesterThemePicker({ ctx, semester, classId, themeId, plans, onGo }) {
  if (!semester || semester.unreleased) return null;

  const { yearPlan, canComposeClassDocs, superseded } = ctx;
  const semesterThemeIds = new Set((semester.themeIds || []).map(String));
  const canOpenUnstarted = canComposeClassDocs && !superseded;
  const savedThemeIds = savedKeys(plans, classId, yearPlan.id, 'themeId');
  const currentId = String(themeId);
  const themes = yearPlan.themes
    .filter((theme) => {
      const id = String(theme.id);
      return theme.start && theme.end && semesterThemeIds.has(id) && (id === currentId || savedThemeIds.has(id) || canOpenUnstarted);
    })
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <ClassPlanPicker
      title={`Học kỳ ${semester.semesterNo} · Chuyển chủ đề`}
      label="Chọn chủ đề"
      currentId={currentId}
      options={themes.map((theme) => ({
        id: String(theme.id),
        label: theme.name,
        status: statusOf(savedThemeIds.has(String(theme.id))),
        saved: savedThemeIds.has(String(theme.id)),
      }))}
      onSelect={(id) => onGo(classPlanVersionPath(`/education/class/${classId}/themes/${id}`, superseded ? yearPlan.id : null))}
    />
  );
}

export function DayWeekPicker({ ctx, classId, week, weeks, plans, onGo }) {
  const { yearPlan, canComposeClassDocs, superseded } = ctx;
  const canOpenUnstarted = canComposeClassDocs && !superseded;
  const savedWeeks = savedKeys(plans, classId, yearPlan.id, 'weekStart');
  const options = weeks
    .filter((item) => String(item.theme.id) === String(week.theme.id))
    .map((item, index) => ({
      id: item.start,
      label: `Tuần ${index + 1}`,
      status: statusOf(savedWeeks.has(item.start)),
      saved: savedWeeks.has(item.start),
    }))
    .filter(({ id }) => id === week.start || savedWeeks.has(id) || canOpenUnstarted);

  return (
    <ClassPlanPicker
      title="Chuyển tuần"
      label="Chọn tuần"
      currentId={week.start}
      options={options}
      onSelect={(start) => onGo(classPlanVersionPath(`/education/day-plans/${classId}?week=${start}`, superseded ? yearPlan.id : null))}
    />
  );
}

function ClassPlanPicker({ title, label, currentId, options, onSelect }) {
  if (options.length < 2) return null;
  const go = (id) => {
    if (id !== currentId) onSelect(id);
  };

  return (
    <nav className="card ga-class-plan-picker mb-16" aria-label={title}>
      <div className="ga-class-plan-picker__title fw-600">{title}</div>
      <div className="ga-class-plan-picker__choices">
        {options.map((item) => {
          const active = item.id === currentId;
          return (
            <Button
              key={item.id}
              // Tiền 07/12/2026: không ghi chữ trạng thái; đã có kế hoạch có dấu tích xanh, chưa soạn không dấu, đang mở nền xanh dương nhạt
              className={`ga-class-plan-picker__choice${item.saved ? ' ga-class-plan-picker__choice--saved' : ''}`}
              aria-current={active ? 'true' : undefined}
              aria-label={`${item.label}: ${item.status}${active ? ', đang mở' : ''}`}
              title={`${item.label} · ${item.status}`}
              onClick={() => go(item.id)}
            >
              {item.saved && <CircleCheck size={16} className="ga-class-plan-picker__check" aria-hidden />}
              <span className="fw-600 ga-class-plan-picker__label">{item.label}</span>
            </Button>
          );
        })}
      </div>
      <div className="ga-class-plan-picker__select">
        <SelectField
          label={label}
          value={currentId}
          options={options.map((item) => ({ value: item.id, label: `${item.label} · ${item.status}` }))}
          onChange={(event) => go(event.target.value)}
        />
      </div>
    </nav>
  );
}
