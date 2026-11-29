import { useState } from 'react';
import { AlertTriangle, Download } from '@/components/ui/icons';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { isLeader } from '@/utils/assessment/assessmentPermissions';
import { useProgramCompletion, useQualityReport } from '@/hooks/assessment/useAssessment';
import { exportWithPreview } from '@/components/ui/ExportPreview';
import { formatDate, todayInput } from '@/utils/format';
import { assessmentCrumbs, SECTIONS } from '@/utils/assessment/breadcrumbs';
import '@/styles/modules/assessment.css';
import { SemesterSelect } from '@/components/form/SemesterSelect';
import { monthInSemester, semestersOf } from '@/utils/semesters';
import { CampusFilter } from '@/components/ui/CampusFilter';
import { useYearCampuses } from '@/hooks/useYearCampuses';
import { PERMISSIONS } from '@/models/bePermissions';

const VIEWS = [
  { key: 'month', label: 'Theo tháng' },
  { key: 'year', label: 'Cả năm' },
  { key: 'program', label: 'Trẻ 5 tuổi HTCT' },
];
const LEVEL_LABELS = { NHA_TRE: 'Tổng nhà trẻ', MAU_GIAO: 'Tổng mẫu giáo' };

const monthLabel = (m) => (m ? `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}` : '');
const shortMonth = (m) => `T${Number(m.slice(5))}`;
const pct = (v) => (v == null ? '—' : `${v}%`);
const num = (v) => (v == null ? '—' : v);
// Các mục tính theo số trẻ: mỗi mục 2 cột Số trẻ | Tỷ lệ như sổ chỉ đạo chuyên môn
const GROUPS = [
  // Trẻ ra lớp (BE OBS-23): trẻ thôi học hoặc chuyển khỏi lớp trong tháng; tỷ lệ trên sĩ số tháng
  ['Trẻ ra lớp', 'leftChildren', 'leftRate'],
  ['Ăn bán trú', 'mealChildren', 'mealRate'],
  ['Bé chăm', 'diligentChildren', 'diligentRate'],
  ['Bé ngoan', 'goodChildren', 'goodRate'],
  ['Bé ngoan toàn diện', 'allRoundChildren', 'allRoundRate'],
];

/**
 * Báo cáo chất lượng tháng theo Biểu sổ chỉ đạo chuyên môn PHT: mục 4.2 (Theo tháng) và 4.1 (Cả năm: trẻ đến lớp bình quân
 * từng tháng). HT, PHT xem mọi điểm trường và lọc điểm trường (AUTH-20); GV xem lớp mình, tổ trưởng thêm lớp nhóm tuổi
 * mình (không có dòng tổng, không có tab HTCT). Chỉ xem, xuất Excel.
 */
export default function QualityReportPage() {
  const { schoolYear, schoolYears } = useSchoolYear();
  const { user } = useAuth();
  // HT, PHT xem mọi điểm trường (AUTH-20); GV, tổ trưởng chỉ lớp trong phạm vi BE trả về
  const leader = isLeader(user);
  const views = leader ? VIEWS : VIEWS.filter((v) => v.key !== 'program');
  const [view, setView] = useState('month');
  // Tháng đã chọn gắn với năm học: đổi năm ở header thì về tháng gần nhất của năm mới
  const [picked, setPicked] = useState({ year: schoolYear, month: '' });
  const month = picked.year === schoolYear ? picked.month : '';
  const setMonth = (value) => setPicked({ year: schoolYear, month: value });
  const [campusId, setCampusId] = useState('');
  const { report, loading, error, reload } = useQualityReport({
    schoolYear,
    month: month || undefined,
    campusId: campusId || undefined,
  });
  const monthError = error?.details?.month;
  const rows = report?.rows || [];
  const totals = report?.totals || [];
  // Tab Cả năm: lọc cột tháng theo học kỳ (Cấu hình thời gian)
  const [semKey, setSemKey] = useState('');
  const sem = semestersOf(schoolYears.find((y) => String(y.id) === String(schoolYear))).find((s) => s.key === semKey) || null;
  const months = (report?.months || []).filter((m) => view !== 'year' || monthInSemester(m, sem));
  // HT: đủ điểm trường của năm đang chọn, kể cả khi báo cáo chỉ có 1 điểm trường; PHT: theo phạm vi quyền được cấp
  const yearCampuses = useYearCampuses(PERMISSIONS.ASSESSMENT_VIEW);
  const campusOptions = (leader && yearCampuses) || (leader && report?.allCampuses?.length ? report.allCampuses : report?.campuses || []);
  const multiCampus = leader && (campusOptions.length > 1 || (!yearCampuses && !!report?.allCampuses?.length));
  const showCampus = multiCampus && !campusId && (report?.campuses?.length || 0) > 1;
  const campusName = (id) => {
    const c = campusOptions.find((x) => String(x.id) === String(id));
    return c?.shortName || c?.name || id;
  };
  const totalLabel = (t) => LEVEL_LABELS[t.level] || (leader && !campusId ? 'Toàn trường' : 'Tổng cộng');

  // Mục 8 sổ chỉ đạo chuyên môn: trẻ lớp 5–6 tuổi hoàn thành chương trình (đánh giá cuối năm đã xác nhận)
  const program = view === 'program';
  const {
    report: programReport,
    loading: programLoading,
    error: programError,
    reload: programReload,
  } = useProgramCompletion({ schoolYear, campusId: campusId || undefined }, { enabled: program });
  const programRows = programReport?.rows || [];

  const exportCsv = () => {
    const campusText = campusId ? ` – ${campusName(campusId)}` : '';
    if (program) {
      const line = (label, campus, x) => [
        label,
        ...(showCampus ? [campus] : []),
        x.children,
        x.completed,
        pct(x.completedRate),
        x.notCompleted,
        x.unmarked,
      ];
      exportWithPreview(
        [
          [`Trẻ 5 tuổi hoàn thành chương trình GDMN${campusText}`],
          ['Lớp', ...(showCampus ? ['Điểm trường'] : []), 'Số trẻ', 'Hoàn thành', 'Tỷ lệ', 'Chưa hoàn thành', 'Chưa đánh giá'],
          ...programRows.map((r) => line(r.className, campusName(r.campusId), r)),
          ...(programReport ? [line(totalLabel({}), '', programReport.totals)] : []),
        ],
        'tre-5-tuoi-hoan-thanh-chuong-trinh.xlsx',
      );
      return;
    }
    if (view === 'year') {
      exportWithPreview(
        [
          [`Trẻ đến lớp hằng tháng${campusText}`],
          ['Lớp', ...(showCampus ? ['Điểm trường'] : []), ...months.map(monthLabel)],
          ...rows.map((r) => [
            r.className,
            ...(showCampus ? [campusName(r.campusId)] : []),
            ...months.map((m) => num(r.avgPresentByMonth?.[m])),
          ]),
          ...totals.map((t) => [totalLabel(t), ...(showCampus ? [''] : []), ...months.map((m) => num(t.avgPresentByMonth?.[m]))]),
        ],
        `tre-den-lop-hang-thang.xlsx`,
      );
      return;
    }
    const line = (label, campus, x) => [
      label,
      ...(showCampus ? [campus] : []),
      x.children,
      x.leftChildren,
      pct(x.leftRate),
      x.mealChildren,
      pct(x.mealRate),
      x.diligentChildren,
      pct(x.diligentRate),
      x.goodChildren,
      pct(x.goodRate),
      x.allRoundChildren,
      pct(x.allRoundRate),
    ];
    exportWithPreview(
      [
        [`Theo dõi chất lượng ${monthLabel(report?.month).toLowerCase()}${campusText}`],
        [
          'Lớp',
          ...(showCampus ? ['Điểm trường'] : []),
          'Sĩ số',
          'Trẻ ra lớp',
          'Tỷ lệ ra lớp',
          'Ăn bán trú',
          'Tỷ lệ bán trú',
          'Bé chăm',
          'Tỷ lệ bé chăm',
          'Bé ngoan',
          'Tỷ lệ bé ngoan',
          'Bé ngoan toàn diện',
          'Tỷ lệ BNTD',
        ],
        ...rows.map((r) => line(r.className, campusName(r.campusId), r)),
        ...totals.map((t) => line(totalLabel(t), '', t)),
      ],
      `chat-luong-thang-${report?.month || ''}.xlsx`,
    );
  };

  // Trạng thái hiện dưới thanh lọc theo đúng nguyên nhân (năm chưa bắt đầu / chưa có lớp / tháng chưa có số liệu)
  const selectedYear = schoolYears.find((y) => String(y.id) === String(schoolYear));
  const notStarted = !!selectedYear?.startDate && todayInput() < selectedYear.startDate;
  const noMonth = !months.length && !report?.month;
  const shownMonth = month || report?.month || '';
  const noData = view === 'month' && rows.length > 0 && rows.every((r) => !r.leftChildren && !r.mealChildren && !r.diligentChildren);
  const stateLine = notStarted
    ? `Năm học chưa bắt đầu, bắt đầu từ ${formatDate(selectedYear.startDate)}`
    : !loading && !error && rows.length === 0
      ? 'Năm học chưa có lớp'
      : noData && shownMonth
        ? `Chưa có số liệu ${monthLabel(shownMonth).toLowerCase()}`
        : '';
  const monthCols = view === 'year' ? months.length : 1 + GROUPS.length * 2;
  const cols = 1 + (showCampus ? 1 : 0) + monthCols;

  return (
    <div className="page">
      <Breadcrumb items={assessmentCrumbs(SECTIONS.quality)} />
      <h1 className="page__title">Chất lượng tháng</h1>
      <div className="card">
        <div className="filter-bar dg-ov-toolbar">
          <Tabs items={views} value={view} onChange={setView} ariaLabel="Kiểu xem" />
          {view === 'year' && (
            <SemesterSelect
              value={semKey}
              emptyLabel="Cả năm học"
              yearOption={false}
              onChange={(key) => {
                setSemKey(key);
              }}
            />
          )}
          {/* Ô tháng cùng hàng với các tab; lỗi và trạng thái hiện dưới thanh lọc để không lệch hàng */}
          {view === 'month' && (
            <select
              className={`select ${monthError ? 'input--error' : ''}`}
              aria-label="Tháng"
              aria-invalid={!!monthError}
              aria-describedby={monthError ? 'qr-month-error' : undefined}
              value={noMonth || notStarted ? '' : shownMonth}
              disabled={noMonth || notStarted}
              onChange={(e) => setMonth(e.target.value)}
            >
              {(noMonth || notStarted) && <option value="">Chưa có tháng khả dụng</option>}
              {!notStarted && months.length === 0 && report?.month && <option value={report.month}>{monthLabel(report.month)}</option>}
              {!notStarted &&
                [...months].reverse().map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
            </select>
          )}
          {multiCampus && <CampusFilter campuses={campusOptions} value={campusId} onChange={(v) => setCampusId(v)} hideLabel />}
          <div className="spacer" />
          {(program ? programRows : rows).length > 0 && (
            <button className="btn" onClick={exportCsv}>
              <Download size={16} /> Xuất Excel
            </button>
          )}
        </div>
        {!program && monthError && !notStarted && (
          <p className="field__error dg-ov-state" id="qr-month-error" role="alert">
            {monthError}
          </p>
        )}
        {!program && (!monthError || notStarted) && stateLine && (
          <p className="muted dg-ov-state" role="status">
            {stateLine}
          </p>
        )}
        {program ? (
          <ProgramTable
            report={programReport}
            loading={programLoading}
            error={programError}
            reload={programReload}
            showCampus={showCampus}
            campusName={campusName}
            totalText={totalLabel({})}
          />
        ) : error && !monthError ? (
          <ErrorState error={error} onRetry={reload} />
        ) : notStarted || (!loading && rows.length === 0) ? null : (
          <>
            {/* Ngày học theo lịch năm học: ngày lớp quên điểm danh vẫn tính (BE OBS-23, Cần chốt 04/11) */}
            {view !== 'year' && rows.some((r) => r.unrecordedDays?.length) && (
              <div className="alert alert--warning dg-alert-inset" role="status">
                <AlertTriangle size={18} />
                <div>
                  {rows.filter((r) => r.unrecordedDays?.length).length} lớp còn ngày chưa điểm danh, các ngày đó vẫn tính là ngày học. Giáo
                  viên bổ sung qua mở lại điểm danh.
                  <details className="mt-8">
                    <summary>Xem từng lớp</summary>
                    <ul className="dg-unrecorded">
                      {rows
                        .filter((r) => r.unrecordedDays?.length)
                        .map((r) => (
                          <li key={r.className}>
                            <b>{r.className}</b> ({r.unrecordedDays.length} ngày):{' '}
                            {r.unrecordedDays.map((d) => formatDate(d).slice(0, 5)).join(', ')}
                          </li>
                        ))}
                    </ul>
                  </details>
                </div>
              </div>
            )}
            <div className="table-wrap dg-roll-wrap">
              <table className="table table--grid dg-qr-table dg-roll">
                <thead>
                  <tr>
                    <th rowSpan={view === 'year' ? 1 : 2}>Lớp</th>
                    {showCampus && <th rowSpan={view === 'year' ? 1 : 2}>Điểm trường</th>}
                    {view === 'year' ? (
                      months.map((m) => (
                        <th key={m} className="num" title={monthLabel(m)}>
                          {shortMonth(m)}
                        </th>
                      ))
                    ) : (
                      <>
                        <th className="num" rowSpan={2}>
                          Sĩ số
                        </th>
                        {GROUPS.map(([label]) => (
                          <th key={label} className="center" colSpan={2}>
                            {label}
                          </th>
                        ))}
                      </>
                    )}
                  </tr>
                  {view !== 'year' && (
                    <tr>
                      {GROUPS.map(([label]) => [
                        <th key={`${label}-n`} className="num">
                          Số trẻ
                        </th>,
                        <th key={`${label}-p`} className="num">
                          Tỷ lệ
                        </th>,
                      ])}
                    </tr>
                  )}
                </thead>
                <tbody>
                  {loading ? (
                    <SkeletonRows rows={6} cols={cols} />
                  ) : (
                    <>
                      {rows.map((r) => (
                        <tr key={r.classId}>
                          <td className="fw-600">{r.className}</td>
                          {showCampus && <td>{campusName(r.campusId)}</td>}
                          <Cells view={view} months={months} x={r} />
                        </tr>
                      ))}
                      {totals.map((t) => (
                        <tr key={t.level} className="dg-qr-total">
                          <td>{totalLabel(t)}</td>
                          {showCampus && <td />}
                          <Cells view={view} months={months} x={t} />
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ProgramTable({ report, loading, error, reload, showCampus, campusName, totalText }) {
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const rows = report?.rows || [];
  if (!loading && report && rows.length === 0)
    return <EmptyState title="Chưa có lớp 5–6 tuổi" description="Năm học này chưa có lớp 5–6 tuổi trong phạm vi bạn xem." />;
  const cells = (x) => (
    <>
      <td className="num">{x.children}</td>
      <td className="num">{x.completed}</td>
      <td className="num">{pct(x.completedRate)}</td>
      <td className="num">{x.notCompleted}</td>
      <td className="num">{x.unmarked}</td>
    </>
  );
  return (
    <div className="table-wrap">
      <table className="table table--grid dg-qr-table">
        <thead>
          <tr>
            <th>Lớp</th>
            {showCampus && <th>Điểm trường</th>}
            <th className="num">Số trẻ</th>
            <th className="num">Hoàn thành</th>
            <th className="num">Tỷ lệ</th>
            <th className="num">Chưa hoàn thành</th>
            <th className="num">Chưa đánh giá</th>
          </tr>
        </thead>
        <tbody>
          {loading || !report ? (
            <SkeletonRows rows={4} cols={showCampus ? 7 : 6} />
          ) : (
            <>
              {rows.map((r) => (
                <tr key={r.classId}>
                  <td>{r.className}</td>
                  {showCampus && <td>{campusName(r.campusId)}</td>}
                  {cells(r)}
                </tr>
              ))}
              <tr className="dg-qr-total">
                <td>{totalText}</td>
                {showCampus && <td />}
                {cells(report.totals)}
              </tr>
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Cells({ view, months, x }) {
  if (view === 'year')
    return months.map((m) => (
      <td key={m} className="num">
        {num(x.avgPresentByMonth?.[m])}
      </td>
    ));
  return (
    <>
      <td className="num">{x.children}</td>
      {GROUPS.map(([label, count, rate]) => [
        <td key={`${label}-n`} className="num">
          {num(x[count])}
        </td>,
        <td key={`${label}-p`} className="num">
          {pct(x[rate])}
        </td>,
      ])}
    </>
  );
}
