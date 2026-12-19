import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Circle } from '@/components/ui/icons';
import { DataTable } from '@/components/ui/DataTable';
import { Card } from '@/components/education-plan/eduUi';
import { useClassPlanContext } from '@/components/education-plan/planUi';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { ddmm, draftedDayCount, yearWeeks } from '@/models/education-plan/classPlan';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';

// Lỗi thiếu cả tuần hoặc tên nhánh. Mục hoạt động trống được báo trực tiếp trong giáo án.
export function DossierProgress({ classId, themeId, weekStart, missingWeeks, missingWeekLabel }) {
  const { dayPlans } = useEducationPlan();
  const ctx = useClassPlanContext(classId);
  const { yearPlan } = ctx;
  if (!yearPlan || !missingWeeks.length) return null;
  const path = (to) => classPlanVersionPath(to, ctx.superseded ? yearPlan.id : null);
  const weeks = yearWeeks(yearPlan).filter((w) => w.type === 'week' && w.theme.id === themeId);
  if (!weeks.length) return null;
  const linkOf = (start) => path(`/education/day-plans/${classId}?week=${start}`);
  const rows = weeks.map((w, i) => ({
    key: w.start,
    no: i + 1,
    week: w,
    here: w.start === weekStart,
    missingWeek: missingWeeks.includes(w.start),
    drafted: draftedDayCount(
      dayPlans.find((d) => d.classId === classId && d.yearPlanId === yearPlan.id && d.weekStart === w.start),
      w.offDays,
    ),
  }));

  return (
    <Card title={`Tiến độ chủ đề: ${weeks[0].theme.name}`} className="mb-16">
      <div className="stack">
        {missingWeeks.length > 0 && (
          <p className="ga-plan-error-summary field__error" role="alert">
            Chưa gửi duyệt được. Kiểm tra {missingWeeks.length} tuần còn thiếu trong bảng bên dưới.
          </p>
        )}
        <DataTable
          className="ga-plan-table ga-class-plan-table"
          rowKey="key"
          rows={rows}
          columns={[
            {
              key: 'week',
              header: 'Tuần',
              render: (r) => (
                <div className="fw-600" aria-current={r.here ? 'page' : undefined}>
                  <Link to={linkOf(r.week.start)}>Tuần {r.no}</Link>
                </div>
              ),
            },
            { key: 'time', header: 'Thời gian', className: 'nowrap', render: (r) => `${ddmm(r.week.start)} → ${ddmm(r.week.end)}` },
            {
              key: 'status',
              header: 'Tình trạng',
              render: (r) =>
                r.missingWeek ? (
                  <span className="field__error">
                    <AlertTriangle size={14} aria-hidden /> {missingWeekLabel}
                  </span>
                ) : r.drafted > 0 ? (
                  <span className="text-success text-sm nowrap">
                    <CheckCircle2 size={14} aria-hidden /> {r.drafted} ngày đã soạn
                  </span>
                ) : (
                  <span className="muted text-sm nowrap">
                    <Circle size={14} aria-hidden /> 0 ngày đã soạn
                  </span>
                ),
            },
          ]}
        />
      </div>
    </Card>
  );
}
