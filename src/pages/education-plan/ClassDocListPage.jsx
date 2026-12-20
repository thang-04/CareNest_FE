import { RowMenu } from '@/components/ui/RowMenu';
import { Trash2 } from '@/components/ui/icons';
import { canDiscardRevision, discardRevisionMessage } from '@/models/education-plan/classDocSummary.mjs';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, EduStatusBadge, EmptyState, PageHead, YearPlanStatusBadge, fmtDate } from '@/components/education-plan/eduUi';
import { FilterSelect, FilterText } from '@/components/education-plan/planUi';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { useAsync } from '@/hooks/useAsync';
import { clearDocEditing } from '@/hooks/education-plan/useDocEditMode';
import { getClassDocSummaries } from '@/services/education-plan/educationPlanService';
import { AGE_GROUPS, ageRangeOptions, sameAgeRange } from '@/models/education-plan/educationPlanConstants';
import { useYearAgeGroups } from '@/hooks/education-plan/useYearAgeGroups';
import { withSelected } from '@/models/education-plan/yearAgeGroups.mjs';
import { fixedAgeScope } from '@/models/education-plan/fixedAgeScope.mjs';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Pagination } from '@/components/ui/Pagination';
import {
  DEFAULT_VERSION_VIEW,
  OLD_FETCH_SIZE,
  VERSION_VIEW,
  VERSION_VIEW_OPTIONS,
  currentOnlyOf,
  pageSlice,
  workingVersionOf,
} from '@/models/education-plan/versionView.mjs';
import { DataTable } from '@/components/ui/DataTable';
import { submitEntryOf } from '@/models/education-plan/reviewHistory.mjs';

const PAGE_SIZE = 10;
const isOldVersion = (doc) => doc.status === 'REPLACED' || doc.superseded;

// BE EDU-112 (4)–(5): danh sách trước rồi mới vào chi tiết; mỗi dòng một hồ sơ (bản đang hiệu lực hoặc bản cũ của
// kế hoạch tổ trước), kèm các lần ban hành. Người xem thấy gì do BE quyết định.
const KINDS = {
  semester: {
    title: 'Kế hoạch giáo dục chủ đề',
    what: (d) => `Học kỳ ${d.semesterNo} · ${(d.themeIds || []).length} chủ đề`,
    to: (d) => `/education/theme-plans/${d.classId}?hk=${d.semesterNo}&plan=${encodeURIComponent(d.yearPlanId)}`,
  },
  dossier: {
    title: 'Kế hoạch giáo dục ngày',
    what: (d) => `Chủ đề ${d.themeNo || ''}: ${d.themeName || '—'}`,
    to: (d) => `/education/day-plans/${d.classId}?theme=${d.themeId}&plan=${encodeURIComponent(d.yearPlanId)}`,
  },
};

function VersionLine({ kind, doc }) {
  const semester = kind === 'semester';
  const release = doc.release ?? (doc.status === 'APPROVED' ? doc.releases?.at(-1) : null);
  const version = doc.release?.version ?? doc.versionNo;
  const sourceVersion = semester ? doc.yearPlanVersion : (release?.semesterVersion ?? doc.semesterVersion);
  const sourceLabel = semester ? 'KHT' : 'KHCD';
  const source = sourceVersion != null ? `${sourceLabel} phiên bản ${sourceVersion}` : `Chưa xác định được ${sourceLabel}`;
  return (
    <div className="text-xs text-primary nowrap">
      {source} · {semester ? 'KHCD' : 'KH ngày'} phiên bản {version}
    </div>
  );
}

export default function ClassDocListPage({ kind }) {
  const meta = KINDS[kind];
  const { user, schoolYearId, classes, actOnClassDoc } = useEducationPlan();
  // BE:EDU-98 (Tiền 29/11/2026): chỉ nhóm tuổi đã cấu hình cho năm học đang chọn
  const { groups: yearGroups } = useYearAgeGroups(schoolYearId);
  const navigate = useNavigate();
  const [ageGroupId, setAgeGroupId] = useState('');
  const [classId, setClassId] = useState('');
  const [page, setPage] = useState(1);
  const [view, setView] = useState(DEFAULT_VERSION_VIEW);
  const oldView = view === VERSION_VIEW.OLD;
  // Mở hồ sơ từ danh sách luôn bắt đầu ở chế độ xem
  useEffect(clearDocEditing, []);
  // BE:EDU-98 ngoại lệ Tổ trưởng / Giáo viên (Tiền 29/11/2026): nhóm tuổi cố định, chỉ đọc (như trang duyệt)
  const fixed = fixedAgeScope(user, classes);
  const age = fixed ? null : ageGroupId;
  const groupClasses = fixed ? fixed.classes : classes.filter((c) => !age || sameAgeRange(c.ageGroupId, age));
  const scopedClassId = groupClasses.some((c) => c.id === classId) ? classId : '';
  const classIds = scopedClassId ? [scopedClassId] : fixed || age ? groupClasses.map((c) => c.id) : [];
  // Cả "Tất cả" và nhóm không có lớp đều có classIds rỗng, nhưng không dùng chung kết quả.
  const emptyGroup = Boolean(fixed || age) && classIds.length === 0;
  const docs = useAsync(
    () =>
      getClassDocSummaries(schoolYearId, user, {
        kinds: [kind],
        classIds,
        currentOnly: currentOnlyOf(view),
        page: oldView ? 0 : page - 1,
        size: oldView ? OLD_FETCH_SIZE : PAGE_SIZE,
      }),
    [user.id, schoolYearId, kind, page, view, emptyGroup, classIds.join(',')],
    { enabled: !!schoolYearId && !emptyGroup, refreshOnDataChange: true },
  );
  // Như danh sách kế hoạch năm: đang có phiên bản điều chỉnh (chưa ban hành) thì vẫn thấy một dòng bản đã ban hành còn hiệu lực;
  // bản mới ban hành rồi thì các bản trước là "Đã được thay thế" (hiện khi chọn Tất cả hoặc Bản cũ). Dữ liệu `releases` do BE trả.
  const allItems = (docs.data?.items || []).flatMap((d) => {
    const releases = d.releases || [];
    const issued = d.status === 'APPROVED';
    const row = (r, status) => ({ ...d, rowKey: `${d.id}-r${r.id}`, release: r, status, history: [], approvals: undefined });
    const out = [{ ...d, rowKey: String(d.id), versionNo: workingVersionOf(releases, issued) }];
    if (!issued && releases.length) out.push(row(releases.at(-1), 'APPROVED'));
    if (view !== VERSION_VIEW.CURRENT) out.push(...releases.slice(0, -1).map((r) => row(r, 'REPLACED')));
    return out;
  });
  // Bản cũ: dòng đã thay thế và hồ sơ của kế hoạch tổ đã bị thay thế; lọc ở FE rồi tự cắt trang
  const oldItems = oldView ? allItems.filter(isOldVersion) : [];
  const items = oldView ? pageSlice(oldItems, page, PAGE_SIZE) : allItems;
  const total = oldView ? oldItems.length : docs.data?.totalElements || 0;
  const classOf = (id) => classes.find((c) => c.id === id);
  const actionColumn = {
    key: 'actions',
    header: 'Thao tác',
    className: 'center cell--actions',
    render: (doc) => {
      if (!canDiscardRevision(doc)) return null;
      const target = [classOf(doc.classId)?.name, meta.what(doc), 'phiên bản ' + doc.versionNo].filter(Boolean).join(' · ');
      return (
        <RowMenu
          label={`Thao tác với ${target}`}
          items={[
            {
              label: 'Xóa phiên bản điều chỉnh',
              icon: Trash2,
              danger: true,
              confirm: {
                title: `Xóa phiên bản điều chỉnh ${target}?`,
                message: discardRevisionMessage,
                confirmLabel: 'Xóa phiên bản',
              },
              onClick: async () => {
                await actOnClassDoc(kind, doc.id, { action: 'discard_revision' }, user, { version: doc.version });
                await docs.reload({ silent: true });
              },
            },
          ]}
        />
      );
    },
  };
  const pick = (set) => (value) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="page ga-page">
      <div className="ga-sticky-head">
        <PageHead crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: meta.title }]} title={meta.title} />
        <div className="card mb-16">
          <div className="filter-bar">
            {fixed ? (
              <FilterText
                label="Nhóm tuổi"
                // Tiền 30/11/2026: đã chọn lớp ⇒ chỉ nhóm tuổi của lớp đó
                value={(scopedClassId && classOf(scopedClassId)?.ageGroupId != null ? [classOf(scopedClassId).ageGroupId] : fixed.ageGroups)
                  .map((id) => AGE_GROUPS.find((g) => String(g.id) === String(id))?.name || id)
                  .join(', ')}
              />
            ) : (
              <FilterSelect
                label="Nhóm tuổi"
                value={ageGroupId}
                onChange={pick(setAgeGroupId)}
                options={[
                  { value: '', label: 'Tất cả' },
                  ...ageRangeOptions(withSelected(yearGroups, ageGroupId)).map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
            )}
            <FilterSelect
              label="Lớp"
              value={scopedClassId}
              onChange={pick(setClassId)}
              options={[{ value: '', label: 'Tất cả' }, ...groupClasses.map((c) => ({ value: c.id, label: c.name }))]}
            />
            <FilterSelect label="Phiên bản" value={view} onChange={pick(setView)} options={VERSION_VIEW_OPTIONS} />
          </div>
        </div>
      </div>
      <Card bodyClass={null}>
        {docs.loading ? (
          <LoadingState />
        ) : docs.error ? (
          <ErrorState error={docs.error} onRetry={() => docs.reload()} />
        ) : !items.length ? (
          <EmptyState title={`Chưa có ${meta.title.toLowerCase()}`} />
        ) : (
          <DataTable
            className="ga-plan-table ga-list-table"
            rows={items}
            rowKey="rowKey"
            onRowClick={(d) => navigate(d.release && kind === 'semester' ? `${meta.to(d)}&release=${d.release.id}` : meta.to(d))}
            // Cùng bộ cột với danh sách kế hoạch năm học/tổ (Tiền 07/12/2026); số mục tiêu BE chưa trả ở danh sách gọn nên chưa có cột
            columns={[
              {
                key: 'what',
                header: `Tên ${meta.title.toLowerCase()}`,
                render: (d) => (
                  <>
                    <div className="ga-cell-title">
                      {classOf(d.classId)?.name || '—'} · {meta.what(d)}
                    </div>
                    <VersionLine kind={kind} doc={d} />
                  </>
                ),
              },
              {
                key: 'age',
                header: 'Nhóm tuổi áp dụng',
                className: 'nowrap',
                render: (d) => AGE_GROUPS.find((g) => String(g.id) === String(classOf(d.classId)?.ageGroupId))?.name || '—',
              },
              {
                key: 'sent',
                header: 'Ngày gửi',
                className: 'nowrap',
                render: (d) => fmtDate(d.release ? d.release.releasedAt : submitEntryOf(d)?.at),
              },
              {
                key: 'author',
                header: 'Người soạn',
                className: 'min-w-150',
                render: (d) => d.lastAuthorName || submitEntryOf(d)?.by || '—',
              },
              {
                key: 'status',
                header: 'Trạng thái',
                className: 'center nowrap',
                render: (d) =>
                  d.release ? <YearPlanStatusBadge status={d.status} doc={{}} /> : <EduStatusBadge status={d.status} doc={d} />,
              },
              ...(items.some(canDiscardRevision) ? [actionColumn] : []),
            ]}
          />
        )}
        {total > PAGE_SIZE && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} unit="hồ sơ" />}
      </Card>
    </div>
  );
}
