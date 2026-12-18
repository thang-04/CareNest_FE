import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck, CalendarCheck, CheckCircle2, HeartPulse, School, Star } from '@/components/ui/icons';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useWidget, useLunchToday } from '@/hooks/dashboard/useDashboard';
import { SelectField } from '@/components/form/Field';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';
import { Spinner } from '@/components/ui/States';
import { Widget, ShortList, TaskCount } from '@/components/dashboard/DashboardWidgets';
import { DayProgress } from '@/components/dashboard/DayProgress';
import { AttentionWidget, LunchWidget } from '@/components/dashboard/TodayWidgets';
import { buildClassDay } from '@/services/dashboard/dashboardSummaryService';
import { getAttendanceClasses, getClassAttendance } from '@/services/attendance/attendanceService';
import { isClassTeacher } from '@/utils/attendance/attendancePermissions';
import { getPickupBoard } from '@/services/pickup/pickupService';
import { getAllClassDocSummaries, getClassDocContext } from '@/services/education-plan/educationPlanService';
import { DeadlineBadge } from '@/components/education-plan/DeadlineWidgets';
import { EduStatusBadge } from '@/components/education-plan/eduUi';
import { ALERT_KIND_LABEL, eduAlertRows } from '@/models/education-plan/dashboardAlerts.mjs';
import { getDailyAssessment, getEvaluations } from '@/services/assessment/assessmentService';
import { EDU_STATUS } from '@/models/education-plan/educationPlanConstants';
import { EVAL_KIND, EVAL_STATUS, PERIOD_TYPE } from '@/models/assessment/assessmentConstants';
import { todayInput } from '@/utils/format';

const endOf = (q, count) =>
  q.loading && q.data == null ? <Spinner small deferred /> : q.error ? <span className="muted">—</span> : <TaskCount value={count} />;
const metaOf = (q, text) => (q.error ? 'Không tải được – mở chức năng để xem' : text);

/** "Lớp X hôm nay": số có mặt, thanh chia, bên phải danh sách việc trong ngày (đánh dấu bước đã xong). */
function ClassTodayCard({ day, loading, error, onRetry }) {
  const att = day?.attendance;
  return (
    <Widget
      title={`${day?.className || 'Lớp'} hôm nay`}
      icon={CalendarCheck}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={!att?.total}
      emptyTitle="Lớp chưa có trẻ"
      emptyText="Trẻ được xếp vào lớp sẽ hiện ở đây."
    >
      {att?.total > 0 && (
        <div className="db-today db-today--class">
          <div className="db-today__main">
            <p className="db-today__value">
              {att.present}
              <span className="db-today__unit"> / {att.total} trẻ có mặt</span>
            </p>
            <SegmentedProgress
              label="Điểm danh của lớp hôm nay"
              total={att.total}
              segments={[
                { key: 'present', label: 'Có mặt', value: att.present, tone: 'green' },
                { key: 'excused', label: 'Nghỉ có phép', value: att.excused, tone: 'orange' },
                { key: 'unexcused', label: 'Nghỉ không phép', value: att.unexcused, tone: 'red' },
                { key: 'missing', label: 'Chưa điểm danh', value: att.missing, tone: 'gray' },
              ]}
            />
            {day.allergic > 0 && <p className="db-today__campus-meta">{day.allergic} trẻ dị ứng thực phẩm</p>}
          </div>
          <div className="db-today__tasks">
            <b>Việc của bạn hôm nay</b>
            <ul>
              {day.steps.map((s) => (
                <li key={s.key} className={s.status === 'done' ? 'is-done' : ''}>
                  <Link to={s.to}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{s.label}</span>
                    <span className="sr-only">{s.status === 'done' ? ' (đã xong)' : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Widget>
  );
}

const ALERT_LIMIT = 5;
const ALERT_ROUTE = { semester: '/education/theme-plans', dossier: '/education/day-plans' };

/**
 * Kế hoạch giáo dục chủ đề / ngày còn Nháp (kể cả bị trả lại), gần đến hạn hoặc quá hạn (EDU-05, EDU-109).
 * Phạm vi tài liệu do BE lọc theo người xem; `ageGroupId` thu hẹp thêm cho Tổ trưởng.
 */
export function EduPlanAlertsWidget({
  ageGroupId = null,
  deadlineOnly = false,
  title = 'Kế hoạch giáo dục cần hoàn thiện',
  to = '/education/class',
}) {
  const { schoolYear } = useSchoolYear();
  const q = useWidget(
    async (u) => {
      const [docs, context] = await Promise.all([
        getAllClassDocSummaries(schoolYear, u, ['semester', 'dossier'], {
          statuses: [EDU_STATUS.DRAFT, EDU_STATUS.REVIEW],
          currentOnly: true,
        }),
        getClassDocContext(schoolYear, u),
      ]);
      const names = new Map(
        (context.classes || [])
          .filter((c) => !ageGroupId || String(c.ageGroupId) === String(ageGroupId))
          .map((c) => [String(c.id), c.name]),
      );
      return eduAlertRows(
        docs.filter((d) => names.has(String(d.classId))),
        (id) => names.get(String(id)),
        { deadlineOnly },
      );
    },
    [schoolYear, ageGroupId, deadlineOnly],
  );
  const rows = q.data || [];
  return (
    <Widget
      title={title}
      icon={BookOpenCheck}
      to={to}
      loading={q.loading && !q.data}
      error={q.error}
      onRetry={q.reload}
      empty={!rows.length}
      emptyTitle={deadlineOnly ? 'Không có kế hoạch gần đến hạn hoặc quá hạn' : 'Không có kế hoạch cần hoàn thiện'}
      emptyText={
        deadlineOnly
          ? 'Kế hoạch chưa ban hành sắp tới hạn hoặc đã quá hạn sẽ hiện ở đây.'
          : 'Kế hoạch nháp, bị trả lại, gần đến hạn hoặc quá hạn sẽ hiện ở đây.'
      }
    >
      <ShortList
        rows={rows.slice(0, ALERT_LIMIT).map((r) => ({
          key: r.key,
          to: ALERT_ROUTE[r.kind],
          icon: BookOpenCheck,
          code: r.className,
          title: `${ALERT_KIND_LABEL[r.kind]} · ${r.title}`,
          // Badge ở dòng phụ: cột phải hẹp, badge cuối dòng làm vỡ tiêu đề
          meta: (
            <>
              <EduStatusBadge status={r.doc.status} doc={r.doc} /> <DeadlineBadge doc={r.doc} />
            </>
          ),
        }))}
      />
      {rows.length > ALERT_LIMIT && <p className="muted">Còn {rows.length - ALERT_LIMIT} kế hoạch khác.</p>}
    </Widget>
  );
}

/**
 * Trang chủ theo lớp (phương án A) của Giáo viên (#12) và phần lớp của Tổ trưởng (#13): lớp hôm nay → tiến độ 5 bước
 * → cần chú ý + việc khác của lớp · cột phải (`aside` của trang gọi) + bữa trưa + kế hoạch tuần.
 * Chỉ lớp được phân công (SRS 4.4 chú thích ²); số tính ở service buildClassDay, mỗi nguồn một lần gọi.
 */
export function ClassTodayPanel({ aside = null, ageGroupId = null }) {
  const date = todayInput();
  const { schoolYear } = useSchoolYear();
  // Lớp được phân công lấy từ module điểm danh (BE: GET /attendance/classes, cờ teaches) — cùng nguồn màn Điểm danh
  const classesQ = useWidget(
    (u) => getAttendanceClasses(u, schoolYear).then((list) => list.filter((c) => isClassTeacher(c, u))),
    [schoolYear],
  );
  const classes = classesQ.data || [];
  const [picked, setPicked] = useState('');
  const classId = picked || classes[0]?.id || '';
  const enabled = { enabled: !!classId };
  const attendanceQ = useWidget((u) => getClassAttendance(classId, date, u), [classId, date], enabled);
  const pickupQ = useWidget((u) => getPickupBoard({ classId, date }, u).catch(() => null), [classId, date], enabled);
  // Đánh giá hằng ngày chỉ gọi khi phiếu điểm danh báo hôm nay là ngày học, tránh lỗi 7302 ngày nghỉ
  const schoolDay = !!attendanceQ.data?.schoolDay;
  const dailyQ = useWidget((u) => getDailyAssessment({ classId, date, schoolYear }, u).catch(() => null), [classId, date, schoolYear], {
    enabled: !!classId && schoolDay,
  });
  // BE chỉ có Nháp / Chờ duyệt / Đã ban hành; hồ sơ bị trả lại về Nháp (EDU-05)
  const lessonsQ = useWidget(
    (u) =>
      getAllClassDocSummaries(schoolYear, u, ['dossier'], {
        classIds: [classId],
        statuses: [EDU_STATUS.DRAFT, EDU_STATUS.REVIEW],
        currentOnly: true,
      }),
    [classId, schoolYear],
    enabled,
  );
  const evaluationsQ = useWidget(
    (u) =>
      Promise.all([getEvaluations(EVAL_KIND.SEMESTER, { classId }, u), getEvaluations(EVAL_KIND.YEAR_END, { classId }, u)]).then((lists) =>
        lists.flat(),
      ),
    [classId],
    enabled,
  );
  const lunchQ = useLunchToday();

  if (classesQ.loading && !classesQ.data) return <Widget title="Lớp của bạn hôm nay" icon={School} loading />;
  if (classesQ.error) return <Widget title="Lớp của bạn hôm nay" icon={School} error={classesQ.error} onRetry={classesQ.reload} />;
  if (!classes.length) {
    return (
      <>
        <Widget
          title="Lớp của bạn hôm nay"
          icon={School}
          empty
          emptyTitle="Bạn chưa được phân công lớp"
          emptyText="Phó hiệu trưởng phân công lớp cho giáo viên. Khi có lớp, việc hằng ngày của lớp sẽ hiện ở đây."
        />
        <div className="db-board mt-16">
          {aside}
          <EduPlanAlertsWidget ageGroupId={ageGroupId} />
        </div>
      </>
    );
  }

  const day = buildClassDay({ sheet: attendanceQ.data, pickup: pickupQ.data, daily: dailyQ.data });
  const loading = attendanceQ.loading && attendanceQ.data == null;
  const reload = () => {
    attendanceQ.reload();
    pickupQ.reload();
    dailyQ.reload();
  };
  const progressQ = {
    steps: day?.steps || [],
    loading: loading || (pickupQ.loading && pickupQ.data === undefined) || (dailyQ.loading && dailyQ.data === undefined),
    error: attendanceQ.error,
    reload,
  };
  const lessons = lessonsQ.data || [];
  const lessonsToFix = lessons.filter((l) => l.status === EDU_STATUS.DRAFT).length;
  const lessonsWaiting = lessons.filter((l) => l.status === EDU_STATUS.REVIEW).length;
  const pendingEvaluations = (evaluationsQ.data || []).filter((e) => e.status !== EVAL_STATUS.CONFIRMED);
  const evaluationPath = pendingEvaluations.some((e) => e.periodType === PERIOD_TYPE.YEAR) ? 'year-end' : 'semester';
  const lesson = day?.lesson;

  return (
    <>
      {classes.length > 1 && (
        <div className="db-class-pick">
          <SelectField
            label="Lớp"
            value={classId}
            onChange={(e) => setPicked(e.target.value)}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
      )}
      <div className="db-day">
        <ClassTodayCard day={day} loading={loading} error={attendanceQ.error} onRetry={reload} />
        <DayProgress q={progressQ} />
      </div>
      <div className="db-board">
        <div className="db-board__main">
          <AttentionWidget q={{ data: day, loading, error: attendanceQ.error, reload }} />
          <Widget title="Việc khác của lớp" icon={BookOpenCheck}>
            <ShortList
              rows={[
                {
                  key: 'lessons',
                  to: '/education/theme-plans',
                  icon: BookOpenCheck,
                  title: 'Kế hoạch giáo dục ngày của lớp',
                  meta: metaOf(lessonsQ, `Nháp hoặc bị từ chối cần hoàn thiện · ${lessonsWaiting} kế hoạch giáo dục ngày đang chờ duyệt`),
                  end: endOf(lessonsQ, lessonsToFix),
                },
                {
                  key: 'evaluations',
                  to: `/assessment/${evaluationPath}`,
                  icon: Star,
                  title: 'Đánh giá học kỳ / cuối năm',
                  meta: metaOf(evaluationsQ, 'Bản nháp AI chờ giáo viên duyệt hoặc chưa có bản nháp'),
                  end: endOf(evaluationsQ, pendingEvaluations.length),
                },
                {
                  key: 'health',
                  to: '/children/health-trends',
                  icon: HeartPulse,
                  title: 'Sức khỏe của trẻ',
                  meta: 'Ghi số đo, theo dõi xu hướng cân nặng – chiều cao',
                },
              ]}
            />
          </Widget>
        </div>
        <div className="db-board__aside">
          {aside}
          <EduPlanAlertsWidget ageGroupId={ageGroupId} />
          {/* Thực đơn đã công bố chỉ mở cho BGH (route /kitchen/published-menu): vai trò khác không đọc được thì ẩn khối */}
          {lunchQ.lunch?.menuLoaded && <LunchWidget q={lunchQ} />}
          <Widget
            title="Kế hoạch tuần này"
            icon={BookOpenCheck}
            loading={dailyQ.loading && dailyQ.data === undefined}
            empty={!lesson}
            emptyTitle="Chưa có kế hoạch tuần cho hôm nay"
            emptyText="Kế hoạch tuần đã duyệt của lớp sẽ hiện ở đây."
          >
            {lesson && (
              <ShortList
                rows={[
                  {
                    key: lesson.classDocId,
                    to: '/education/theme-plans',
                    icon: BookOpenCheck,
                    title: lesson.weekLabel,
                    meta: `${(lesson.activities || []).length} hoạt động hôm nay`,
                  },
                ]}
              />
            )}
          </Widget>
        </div>
      </div>
    </>
  );
}
