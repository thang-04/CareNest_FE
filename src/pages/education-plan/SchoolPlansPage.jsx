import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw } from '@/components/ui/icons';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { useEducationPlan, useGoalDetails } from '@/hooks/education-plan/useEducationPlan';
import { Card, EduStatusBadge, EmptyState, PageHead, YearPlanStatusBadge, fmtDate, fmtDateTime } from '@/components/education-plan/eduUi';
import { Tabs } from '@/components/ui/Tabs';
import {
  AGE_GROUPS,
  EDU_STATUS,
  EDU_STATUS_LABELS,
  allGoalItems,
  ageRangeOptions,
  sameAgeRange,
} from '@/models/education-plan/educationPlanConstants';
import { useYearAgeGroups } from '@/hooks/education-plan/useYearAgeGroups';
import { withSelected } from '@/models/education-plan/yearAgeGroups.mjs';
import { themeNumber, themeWeeksOf, yearWeeks } from '@/models/education-plan/classPlan';
import { StatCard } from '@/components/ui/StatCard';
import { clickableRowProps } from '@/utils/clickableRow';
import { useAsync } from '@/hooks/useAsync';
import { getAllClassDocSummaries } from '@/services/education-plan/educationPlanService';

const ageName = (id) => AGE_GROUPS.find((a) => a.id === id)?.name || '—';

const TABS = [
  { key: 'goals', label: 'Mục tiêu năm học' },
  { key: 'branches', label: 'Chủ đề nhánh' },
  { key: 'themes', label: 'Kế hoạch giáo dục ngày' },
];

const isShared = (status) => status === EDU_STATUS.APPROVED || status === 'REPLACED';
// Lần gửi gần nhất (dòng lịch sử không có tone) và lần cập nhật cuối
const sentEntry = (doc) => [...(doc.history || [])].reverse().find((h) => !h.tone);

/**
 * Hiệu trưởng: xem kế hoạch giáo dục toàn trường (kế hoạch năm theo nhóm tuổi, chủ đề nhánh và kế hoạch giáo dục ngày của các lớp),
 * chỉ xem; duyệt theo chuỗi người ký ở trang Duyệt kế hoạch giáo dục.
 */
export default function SchoolPlansPage() {
  const { goals, classes, schoolYearId, user, yearOption } = useEducationPlan();
  // BE:EDU-98 (Tiền 29/11/2026): chỉ nhóm tuổi đã cấu hình cho năm học đang chọn
  const { groups: yearGroups } = useYearAgeGroups(yearOption?.id);
  // Bản gọn (không nội dung soạn) của chủ đề nhánh + kế hoạch chủ đề toàn trường, thay vì tải cả gói tài liệu lớp
  const docs = useAsync(() => getAllClassDocSummaries(schoolYearId, user, ['branch', 'theme']), [schoolYearId, user.id], {
    enabled: !!schoolYearId,
    refreshOnDataChange: true,
  });
  const branchPlans = useMemo(() => (docs.data || []).filter((d) => d.kind === 'branch'), [docs.data]);
  const classThemePlans = useMemo(() => (docs.data || []).filter((d) => d.kind === 'theme'), [docs.data]);
  // Tên chủ đề, số tuần của tài liệu lớp lấy từ kế hoạch tổ ⇒ tải chi tiết các kế hoạch tổ được tài liệu lớp tham chiếu
  useGoalDetails([...branchPlans, ...classThemePlans].map((d) => d.yearPlanId));
  const navigate = useNavigate();
  const [tab, setTab] = useState('goals');
  const [age, setAge] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');

  const data = useMemo(() => {
    const yearGoals = goals;
    const planOf = (doc) => yearGoals.find((g) => g.id === doc.yearPlanId);
    const classOf = (id) => classes.find((c) => c.id === id);
    const classDoc = (doc) => {
      const cls = classOf(doc.classId);
      const last = doc.history?.at(-1);
      return {
        id: doc.id,
        code: '',
        scope: cls?.name || '—',
        ageGroupId: cls?.ageGroupId,
        by: sentEntry(doc)?.by,
        at: last ? fmtDateTime(last.at) : '—',
        status: doc.status,
        doc,
      };
    };
    return {
      goals: yearGoals
        .filter((g) => isShared(g.status))
        .map((g) => ({
          id: g.id,
          to: `/education/goals/${g.id}`,
          title: g.title,
          code: g.code,
          scope: ageName(g.ageGroupId),
          ageGroupId: g.ageGroupId,
          detail: `${g.summary ? g.goalCount : allGoalItems(g).length} mục tiêu · ${g.summary ? g.themeCount : (g.themes || []).length} chủ đề`,
          by: g.lastAuthor?.name || g.owner?.name || g.createdBy,
          at: fmtDate(g.sentAt),
          status: g.status,
          doc: g,
          year: true,
        })),
      branches: branchPlans
        .filter((d) => planOf(d) && isShared(d.status))
        .map((d) => {
          const weeks = yearWeeks(planOf(d)).filter((w) => w.type === 'week');
          return {
            ...classDoc(d),
            to: `/education/branches/${d.classId}`,
            title: 'Dự kiến chủ đề nhánh cả năm',
            detail: `${weeks.filter((w) => d.names?.[w.start]?.trim()).length}/${weeks.length} tuần có tên`,
          };
        }),
      themes: classThemePlans
        .filter((d) => planOf(d) && isShared(d.status))
        .map((d) => {
          const plan = planOf(d);
          const theme = (plan.themes || []).find((t) => t.id === d.themeId);
          return {
            ...classDoc(d),
            to: `/education/class/${d.classId}/themes/${d.themeId}`,
            title: `Chủ đề ${themeNumber(plan, d.themeId)}: ${theme?.name || '—'}`,
            detail: `${fmtDate(theme?.start)} – ${fmtDate(theme?.end)} · ${themeWeeksOf(plan, d.themeId).length} nhánh`,
          };
        }),
    };
  }, [goals, branchPlans, classThemePlans, classes]);

  const all = data[tab];
  const rows = all.filter(
    (r) =>
      (!age || sameAgeRange(r.ageGroupId, age)) &&
      (!status || r.status === status) &&
      (!q || `${r.title} ${r.code} ${r.by || ''}`.toLowerCase().includes(q.toLowerCase())),
  );
  const statuses = [...new Set(all.map((r) => r.status))];
  const count = (list, s) => list.filter((r) => r.status === s).length;

  const stats = [
    { label: 'Kế hoạch năm đã ban hành', value: count(data.goals, EDU_STATUS.APPROVED), tone: 'blue', tab: 'goals' },
    { label: 'Chủ đề nhánh đã duyệt', value: count(data.branches, EDU_STATUS.APPROVED), tone: 'green', tab: 'branches' },
    { label: 'Kế hoạch giáo dục ngày đã duyệt', value: count(data.themes, EDU_STATUS.APPROVED), tone: 'purple', tab: 'themes' },
  ];

  const switchTab = (key) => {
    setTab(key);
    setStatus('');
  };
  const filtered = !!(age || status || q);
  const resetFilters = () => {
    setAge('');
    setStatus('');
    setQ('');
  };

  return (
    <div className="page ga-page">
      <PageHead crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Kế hoạch toàn trường' }]} title="Kế hoạch giáo dục toàn trường" />
      <div className="stat-grid">
        {stats.map((s) => (
          <StatCard key={s.label} tone={s.tone} label={s.label} value={s.value} active={tab === s.tab} onClick={() => switchTab(s.tab)} />
        ))}
      </div>
      <Card bodyClass={null}>
        <Tabs
          items={TABS.map((t) => ({ key: t.key, label: t.label, count: data[t.key].length }))}
          value={tab}
          onChange={switchTab}
          ariaLabel="Loại kế hoạch"
        />
        <div className="filter-bar">
          <SearchSubmit value={q} placeholder="Tìm tên, mã, người lập" label="Tìm kế hoạch" onSearch={setQ} />
          <select className="select" value={age} onChange={(e) => setAge(e.target.value)} aria-label="Lọc theo nhóm tuổi">
            <option value="">Tất cả nhóm tuổi</option>
            {ageRangeOptions(withSelected(yearGroups, age)).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc theo trạng thái">
            <option value="">Tất cả trạng thái</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {EDU_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <button className="btn" type="button" onClick={resetFilters} disabled={!filtered}>
            <RotateCcw size={15} /> Đặt lại bộ lọc
          </button>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            title={all.length ? 'Không có kết quả phù hợp' : `Chưa có ${TABS.find((t) => t.key === tab).label.toLowerCase()} nào được gửi`}
          />
        ) : (
          <div className="table-wrap">
            <table className="table ga-plan-table ga-list-table">
              <thead>
                <tr>
                  <th>{TABS.find((t) => t.key === tab).label}</th>
                  <th>Phạm vi</th>
                  <th>{tab === 'goals' ? 'Nội dung' : 'Tiến độ'}</th>
                  <th>Người lập</th>
                  <th>{tab === 'goals' ? 'Ngày gửi' : 'Cập nhật'}</th>
                  <th className="center">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="row-click" {...clickableRowProps(() => navigate(r.to))}>
                    <td>
                      <div className="ga-cell-title">{r.title}</div>
                      <div className="ga-cell-sub">{r.code}</div>
                    </td>
                    <td>{r.scope}</td>
                    <td>{r.detail}</td>
                    <td>{r.by || '—'}</td>
                    <td>{r.at}</td>
                    <td className="center">
                      {r.year ? <YearPlanStatusBadge status={r.status} doc={r.doc} /> : <EduStatusBadge status={r.status} doc={r.doc} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
