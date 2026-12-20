import { Button } from '@/components/ui/Button';
import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import {
  adaptCalendar,
  normalizeBranchCalendar,
  branchDisplayRows,
  branchWeeks,
  calendarDurationIssue,
  removeBranch,
  resizeBranch,
  seedTeamBranchTemplates,
  startedBranchKeys,
  teachingWeeks,
  updateWeek,
} from '@/models/education-plan/branchCalendar.mjs';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Check, Download, FileDown, Pencil, Save, Trash2, X } from '@/components/ui/icons';
import { branchFile, leaderNameOf } from '@/utils/education-plan/classPlanDoc';
import { Card, fmtDate, Notice, PageHead } from '@/components/education-plan/eduUi';
import DatePickerCell from '@/components/education-plan/DatePickerCell';
import { VersionHistory } from '@/components/education-plan/VersionHistory';
import { docLines } from '@/models/education-plan/planHistory.mjs';
import {
  Cell,
  ClassFilterBar,
  classFilterPath,
  ClassPageEmpty,
  FilterSelect,
  enterKey,
  focusCell,
  useCellFocus,
  useClassPlanContext,
} from '@/components/education-plan/planUi';
import { RejectedNotice } from '@/components/education-plan/reviewUi';
import { EmptyState, LoadingState } from '@/components/ui/States';
import { Modal } from '@/components/ui/Modal';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { useManualSave } from '@/hooks/education-plan/useManualSave';
import { deadlineToday, hasOpenDossierExtension } from '@/models/education-plan/deadline.mjs';
import { usePolling } from '@/hooks/usePolling';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { EDU_STATUS } from '@/models/education-plan/educationPlanConstants';
import {
  branchGrid,
  ddmm,
  emptyBranchPlan,
  isEditableStatus,
  monthOf,
  offDaysText,
  semesterChoices,
} from '@/models/education-plan/classPlan';
import { SupersededNote, VersionCopyOffer, VersionFlagsPanel } from '@/components/education-plan/VersionWidgets';
import { useDocVersion } from '@/hooks/education-plan/useDocVersion';
import { checkFlag, dropReference, versionOf } from '@/models/education-plan/planVersions.mjs';
import DocPreviewModal from '@/components/education-plan/DocPreviewModal';
import { ImportBranchFileModal } from '@/components/education-plan/ImportBranchFileModal';
import { applyBranchFile, branchPayload } from '@/models/education-plan/importBranchFile.mjs';
import { DocTable } from '@/components/ui/DocTable';
import { useAuth } from '@/contexts/AuthContext';
import { ROLES } from '@/models/User';
import { fixedAgeScope } from '@/models/education-plan/fixedAgeScope.mjs';

/**
 * "Dự kiến chủ đề - chủ đề nhánh" theo mẫu MN Thái Dương.
 * Tháng | Chủ đề (gộp dòng) | Chủ đề nhánh (giáo viên gõ) | Tuần (đánh số cả năm, dòng nghỉ) | Ghi chú.
 * Lịch nhánh gửi/duyệt theo học kỳ ở trang Kế hoạch giáo dục chủ đề (spec 004); trang này chỉ để sửa, không liên kết sang trang khác.
 */
// EDU-47: Tiền 08/12/2026 tạm ẩn Nhập file chủ đề nhánh trên UI, giữ code để bật lại
const BRANCH_IMPORT_ENABLED = false;

export default function BranchPlanPage() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const ctx = useClassPlanContext(classId);
  const { cls, classes, yearPlan } = ctx;
  const { pollClassDocs, fixedBranchAgeGroups, user: eduUser } = useEducationPlan();
  const { user } = useAuth();
  // BE:EDU-98 ngoại lệ Giáo viên (Tiền 29/11/2026): nhóm tuổi theo lớp đang dạy, chỉ đọc; tổ trưởng theo BE (EDU-111 (5))
  const teacherScope = user?.role === ROLES.TEACHER ? fixedAgeScope(eduUser, classes) : null;
  const fixedAgeGroups = fixedBranchAgeGroups || teacherScope?.ageGroups;
  const classFilters = {
    showAllAges: !fixedAgeGroups,
    fixedAgeGroups,
  };
  // Một chỗ poll cho cả trang; đang sửa thì dừng để giữ bản đang gõ
  const [editing, setEditing] = useState(false);
  usePolling(() => pollClassDocs?.().catch(() => {}), { enabled: !editing });
  if (ctx.loading) return <LoadingState />;
  if (!cls || !yearPlan) {
    return (
      <ClassPageEmpty
        {...classFilters}
        crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Dự kiến chủ đề - chủ đề nhánh' }]}
        title="Dự kiến chủ đề - chủ đề nhánh"
        classes={classes}
        classId={classId}
        onPick={(id, age) => navigate(classFilterPath('/education/branches', id, age))}
        emptyTitle={cls ? 'Kế hoạch giáo dục tổ của nhóm tuổi này chưa được ban hành' : 'Không tìm thấy lớp'}
      />
    );
  }
  // Đổi lớp hoặc nguồn thì dựng lại vùng soạn của lớp mới.
  if (!ctx.canComposeClassDocs) {
    return <PublishedBranches key={`${classId}:${yearPlan.id}`} ctx={ctx} classId={classId} classFilters={classFilters} />;
  }
  return (
    <BranchPlanInner
      key={`${classId}:${yearPlan.id}:${yearPlan.curriculumSourcePlanId || 'legacy'}`}
      classId={classId}
      ctx={ctx}
      classFilters={classFilters}
      onEditingChange={setEditing}
    />
  );
}

function PublishedBranches({ ctx, classId, classFilters }) {
  const title = 'Dự kiến chủ đề - chủ đề nhánh';
  const navigate = useNavigate();
  const { semesterPackages, branchPlans, yearOption } = useEducationPlan();
  const [view, setView] = useState('list');
  const [semester, setSemester] = useState('');
  const packages = semesterPackages
    .filter((pkg) => pkg.classId === classId && pkg.yearPlanId === ctx.yearPlan.id)
    .sort((a, b) => a.semesterNo - b.semesterNo);
  // BE EDU-111 (5): người xem lớp thấy lịch nhánh hiện tại ở mọi trạng thái (bản GV vừa lưu), chỉ xem
  const saved = branchPlans.find((b) => b.classId === classId && b.yearPlanId === ctx.yearPlan.id);
  // GV phụ trách chính chưa lưu ⇒ lịch hiện tại là chủ đề nhánh lấy từ kế hoạch tổ, giống bản người soạn thấy khi mở trang
  const calendar = seedTeamBranchTemplates(
    adaptCalendar(saved || emptyBranchPlan({ classId, yearPlanId: ctx.yearPlan.id }), ctx.yearPlan),
    ctx.yearPlan,
  );
  // Học kỳ theo năm học như chế độ soạn: lớp chưa có gói học kỳ vẫn lọc được (chủ đề chia theo ngày học kỳ)
  const choices = semesterChoices(
    yearOption,
    ctx.yearPlan.themes.filter((t) => t.start && t.end),
    packages,
  );
  const chosen = choices.find((c) => String(c.semesterNo) === semester) || null;
  const inSemester = new Set(chosen ? chosen.themeIds : []);
  const rows = teachingWeeks(ctx.yearPlan, calendar).filter((week) => !chosen || inSemester.has(String(week.theme.id)));
  return (
    <div className="page ga-page">
      <div className="ga-sticky-head">
        <PageHead crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: title }]} title={title} />
        <ClassFilterBar
          {...classFilters}
          classes={ctx.classes}
          classId={classId}
          canPick={ctx.canPickClass}
          onPick={(id, age) => navigate(classFilterPath('/education/branches', id, age))}
        >
          <FilterSelect
            label="Học kỳ"
            value={semester}
            onChange={setSemester}
            options={[
              { value: '', label: 'Tất cả' },
              ...choices.map((c) => ({ value: String(c.semesterNo), label: `Học kỳ ${c.semesterNo}` })),
            ]}
          />
          <FilterSelect
            label="Kiểu hiển thị"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: 'Danh sách' },
              { value: 'grid', label: 'Bảng' },
            ]}
          />
        </ClassFilterBar>
      </div>
      <Card title={title}>
        {!rows.length ? (
          <EmptyState title="Lớp chưa có lịch chủ đề nhánh" />
        ) : view === 'grid' ? (
          <BranchGridTable rows={rows} names={calendar.names} branches={calendar.branches} />
        ) : (
          <DocTable className="ga-plan-table ga-goal-table ga-branch-plan-table ga-branch-readonly" data-testid="published-branch-list">
            <colgroup>
              <col className="ga-col-month" />
              <col className="ga-goal-table__group" />
              <col />
              <col className="ga-branch-plan-table__weeks" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Tháng</th>
                <th scope="col">Chủ đề</th>
                <th scope="col">Chủ đề nhánh</th>
                <th scope="col">Tuần</th>
                <th scope="col">Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.theme.id}:${row.start}`}>
                  <td>
                    <div className="ga-goal-table__pad nowrap">{Number(row.start.slice(5, 7))}</div>
                  </td>
                  <td>
                    <div className="ga-goal-table__pad">{row.theme.name}</div>
                  </td>
                  <td>
                    <div className="ga-goal-table__pad">{calendar.names[row.start] || '—'}</div>
                  </td>
                  <td>
                    <div className="ga-goal-table__pad">
                      Tuần {row.no} · {ddmm(row.start)} – {ddmm(row.end)}
                    </div>
                  </td>
                  <td>
                    <div className="ga-goal-table__pad">{calendar.notes[row.start] || '—'}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DocTable>
        )}
      </Card>
    </div>
  );
}

// Bản gửi đi khi lưu: ô AI chưa ✓ / ✗ vẫn lưu tên trước đó, chỉ lưu khi giáo viên đã giữ
const payloadOf = branchPayload;

/** Đường dẫn cũ /education/class/:classId/branches(/review). */
export function BranchPlanLegacyRedirect() {
  const { classId } = useParams();
  return <Navigate to={`/education/branches/${classId}`} replace />;
}

function BranchPlanInner({ classId, ctx, classFilters, onEditingChange }) {
  const { user, branchPlans, semesterPackages, themeDossiers, semesterConfigMissing, saveClassDoc, toast, eduConfig, staff } =
    useEducationPlan();
  const [preview, setPreview] = useState(null);
  const [importContext, setImportContext] = useState(null);
  const [editing, setEditing] = useState(false);
  const [pendingDates, setPendingDates] = useState({});
  const [today, setToday] = useState(deadlineToday);
  usePolling(() => setToday(deadlineToday()), { interval: 15000 });
  const { cls, classes, yearPlan: sourcePlan, teachers, canComposeClassDocs } = ctx;
  const yearPlan = sourcePlan;
  const saved = yearPlan ? branchPlans.find((b) => b.classId === classId && b.yearPlanId === yearPlan.id) || null : null;
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  // Tên nhập từ file điền thẳng vào ô; tuần còn chờ giáo viên bấm giữ (✓) hoặc bỏ (✗): { [weekStart]: { prev, base } }
  // prev: tên trước khi AI đụng vào (✗ trả về), base: tên dùng để viết lại
  const [pending, setPending] = useState({});
  // AI viết lại tên đã có: tuần đang chờ kết quả và số lần đã viết lại (mỗi lần một cách khác)
  // Hộp xác nhận trước mỗi lần dùng AI: { title, message, confirmLabel, run }
  const [confirm, setConfirm] = useState(null);
  const [dismissed, setDismissed] = useState(null);
  const [copying, setCopying] = useState(false);
  const [view, setView] = useState('list');
  const [semesterNo, setSemesterNo] = useState('');
  const { yearOption } = useEducationPlan();
  const version = useDocVersion('branch', saved, ctx, branchPlans);
  const autoOk =
    !ctx.superseded &&
    (saved?.permissions
      ? saved.permissions.canEdit
      : saved
        ? canComposeClassDocs && isEditableStatus(saved.status)
        : ctx.canCreate('branch'));
  const payload = payloadOf(draft, pending);
  const hasPending = Object.keys(pending).length > 0;
  // Lưu tay (nút Lưu, Ctrl+S); rời trang khi chưa lưu thì hỏi
  const saver = useManualSave({
    doc: payload,
    enabled: autoOk,
    save: (doc) => saveClassDoc('branch', doc),
    // Lưu xong vẫn ở chế độ sửa như các màn kế hoạch khác (thoát bằng Hủy); còn ô AI chờ ✓ / ✗ thì giữ bản đang sửa
    onSaved: (same) => {
      if (same && !hasPending) setDirty(false);
    },
    backup: { userId: user?.id, key: yearPlan && `branch:${classId}:${yearPlan.id}` },
    onRestore: (doc) => {
      setDraft(eduConfig.durationPolicyAvailable === false ? normalizeBranchCalendar(doc) : adaptCalendar(doc, yearPlan));
      setDirty(true);
      setEditing(true);
    },
  });
  const setFocusId = useCellFocus();
  const recoveryKey = JSON.stringify([user?.id, classId, yearPlan?.id]);
  const recovery = !editing && autoOk && dismissed !== recoveryKey && saver.drafts[0];
  const guard = useLeaveGuard({ when: editing && autoOk && saver.unsaved, onSave: saver.save });
  useEffect(() => {
    onEditingChange(editing);
    return () => onEditingChange(false);
  }, [editing, onEditingChange]);

  useEffect(() => {
    setEditing(false);
    setPendingDates({});
  }, [classId, yearPlan?.id]);

  useEffect(() => {
    // Kế hoạch tổ chưa tải xong chi tiết thì chưa dựng bản nháp
    if (dirty || !yearPlan) return;
    const doc = saved || emptyBranchPlan({ classId, yearPlanId: yearPlan.id });
    const adapted =
      doc &&
      (eduConfig.durationPolicyAvailable === false && saved
        ? normalizeBranchCalendar(doc)
        : adaptCalendar(
            {
              ...doc,
              durationPolicySnapshot:
                eduConfig.durationPolicyAvailable === false
                  ? { mode: 'LEGACY_UNBOUNDED' }
                  : { mode: 'BOUNDED', ...eduConfig.durationPolicy },
            },
            yearPlan,
          ));
    const mapped = adapted?.schemaVersion === 2 ? seedTeamBranchTemplates(adapted, yearPlan) : adapted;
    setDraft(mapped);
    saver.markClean(mapped && mapped !== adapted ? adapted : mapped);
    // dirty: lưu xong phải nạp lại bản đã lưu để mang số phiên bản mới, nếu không lần lưu kế tiếp bị từ chối (409)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved?.id, saved?.version, saved?.dossierVersion, saved?.status, saved?.history?.length, yearPlan?.id, classId, dirty]);

  if (!draft) return <LoadingState />;

  const status = saved?.status || EDU_STATUS.DRAFT;
  const packages = semesterPackages.filter((p) => p.classId === classId && p.yearPlanId === yearPlan?.id);
  const choices = semesterChoices(
    yearOption,
    yearPlan.themes.filter((t) => t.start && t.end),
    packages,
  );
  const selectedPackage = choices.find((c) => String(c.semesterNo) === semesterNo) || null;
  const visibleThemeIds = selectedPackage ? new Set(selectedPackage.themeIds) : null;
  const inSemester = (row) => !visibleThemeIds || visibleThemeIds.has(String(row.theme.id));
  const canEdit = autoOk;
  // Chép chủ đề nhánh của phiên bản trước sang phiên bản mới (BE:EDU-26)
  const copyOld = async () => {
    setCopying(true);
    const doc = await saveClassDoc('branch', version.copy());
    setCopying(false);
    if (doc) toast('Đã chép chủ đề nhánh cũ. Sửa các mục đỏ rồi gửi duyệt lại.');
  };
  // Hủy chỉnh sửa: về bản đã lưu, thoát chế độ sửa; còn thay đổi chưa lưu thì hỏi lại
  const cancelEdit = () => {
    const run = () => {
      saver.discardBackup();
      setPending({});
      setPendingDates({});
      const clean = saver.cleanDoc();
      if (clean) setDraft(clean);
      setDirty(false);
      setEditing(false);
    };
    if (saver.unsaved || hasPending)
      setConfirm({ danger: true, title: 'Hủy chỉnh sửa', message: 'Các thay đổi chưa lưu sẽ bị bỏ.', confirmLabel: 'Hủy chỉnh sửa', run });
    else run();
  };
  const flagEdit = (fn) => {
    setDraft((d) => fn(d));
    setDirty(true);
  };
  const editable = editing && canEdit;
  // BE:EDU-111 — khóa theo chủ đề (chỉ ẩn/hiện, BE kiểm lại): gói học kỳ chờ duyệt hoặc hồ sơ chủ đề đã gửi/duyệt ⇒
  // không thêm/sửa/xóa nhánh; còn lại (kể cả học kỳ đã ban hành) sửa và xóa được
  const packageOf = (themeId) => packages.find((p) => (p.themeIds || []).map(String).includes(String(themeId)));
  const dossierOf = (themeId) => themeDossiers.find((d) => d.yearPlanId === yearPlan.id && d.id === `ds_${classId}_${themeId}`);
  const themeLocked = (themeId) => {
    const dossier = dossierOf(themeId);
    return (
      packageOf(themeId)?.status === EDU_STATUS.REVIEW || dossier?.status === EDU_STATUS.REVIEW || dossier?.status === EDU_STATUS.APPROVED
    );
  };
  const confirmRemove = (branch, weekCount) =>
    setConfirm({
      danger: true,
      title: 'Xóa chủ đề nhánh',
      message: `Xóa chủ đề nhánh "${branch.name?.trim() || 'chưa đặt tên'}" (${weekCount} tuần)? Kế hoạch tuần và giáo án ngày đã soạn của ${weekCount > 1 ? 'các tuần' : 'tuần'} này sẽ bị xóa khi bấm Lưu.`,
      confirmLabel: 'Xóa',
      run: () => {
        // Có thể đã sang ngày mới trong lúc hộp xác nhận đang mở.
        if (startedBranchKeys(saved, deadlineToday()).has(branch.key)) {
          toast('Chủ đề nhánh đã bắt đầu, không thể xóa', 'warn');
          return;
        }
        flagEdit((d) => removeBranch(d, yearPlan, branch.key));
      },
    });
  const dateIssue = calendarDurationIssue(draft, yearPlan);
  const branchForWeek = (row) =>
    draft.branches.find(
      (branch) => String(branch.themeId) === String(row.theme.id) && row.start >= branch.startDate && row.start <= branch.endDate,
    );
  const started = startedBranchKeys(saved, today);
  // EDU-111: hạn mở cho sửa tên và ngày, không cho xóa nhánh đã bắt đầu.
  const canChangeBranch = (branch) => !started.has(branch?.key) || hasOpenDossierExtension(dossierOf(branch.themeId), today);
  const allRows = branchDisplayRows(yearPlan, draft);
  const displayRows = allRows.filter(inSemester);
  const set = (field, key, value) => {
    setDraft((d) =>
      d.schemaVersion === 2 ? updateWeek(d, yearPlan, field, key, value) : { ...d, [field]: { ...d[field], [key]: value } },
    );
    setDirty(true);
  };
  const settle = (week) =>
    setPending((p) => {
      const { [week]: _, ...rest } = p;
      return rest;
    });
  // Gợi ý các tuần còn trống: của một chủ đề, hoặc cả năm khi theme = null
  // Giáo viên sửa ô đang chờ: lần viết lại sau dựa trên chữ vừa sửa
  const editName = (week, value) => {
    // Nhập tên trước khi chọn ngày: tuần chưa có nhánh tự thành nhánh 1 tuần, đổi ngày sau
    set('names', week, value);
    setPendingDates((dates) => {
      const { [week]: _, ...rest } = dates;
      return rest;
    });
    setPending((p) => (p[week] ? { ...p, [week]: { ...p[week], base: value } } : p));
  };
  // Enter ở ô tên như bảng kế hoạch năm học / tổ (enterKey, useCellFocus dùng chung):
  // tên chưa có chữ thì đứng yên; có chữ thì xuống ô tên tuần kế tiếp để nhập nhánh khác
  const nameKeys = (i) => (e) => {
    if (!enterKey(e)) return;
    e.preventDefault();
    if (!e.target.value.trim()) return;
    const next = displayRows
      .slice(i + 1)
      .find((row) => row.type === 'week' && !themeLocked(row.theme.id) && canChangeBranch(branchForWeek(row)));
    if (next) setFocusId(`branch-name-${next.start}`);
  };
  const rejectAi = (week) => {
    set('names', week, pending[week].prev);
    settle(week);
  };
  const pendingWeeks = Object.keys(pending);
  const rejectAll = () => {
    pendingWeeks.forEach((w) => set('names', w, pending[w].prev));
    setPending({});
  };
  // Bỏ nhiều gợi ý một lần: hỏi trước như mọi thao tác xóa (quy tắc trang kế hoạch năm)
  const confirmRejectAll = () =>
    setConfirm({
      danger: true,
      title: `Bỏ cả ${pendingWeeks.length} tên nhập từ file?`,
      message: 'Các tuần này trở về tên trước khi nhập (để trống nếu trước đó chưa có tên).',
      confirmLabel: 'Bỏ tất cả',
      run: rejectAll,
    });
  // AI đặt/viết lại tên nhánh đã bỏ (Tiền 25/11/2026); ô chờ ✓/✗ còn dùng cho nhập từ file
  const printArgs = { doc: saved || draft, cls, yearPlan, teachers, leaderName: leaderNameOf(staff, cls.ageGroupId, yearPlan?.schoolYear) };
  const editReason = ctx.superseded
    ? 'Đang xem phiên bản kế hoạch tổ cũ'
    : !canEdit
      ? 'Chỉ GV phụ trách chính của lớp được chỉnh sửa'
      : null;
  const saveReason =
    editReason || dateIssue || (saver.saving ? 'Đang lưu' : !saver.unsaved && !saver.error ? 'Không có thay đổi cần lưu' : null);
  const resize = (branch, field, value) => {
    try {
      const next = resizeBranch(
        draft,
        yearPlan,
        branch.key,
        field === 'startDate' ? value : branch.startDate,
        field === 'endDate' ? value : branch.endDate,
      );
      flagEdit(() => next);
    } catch (error) {
      toast(error.message, 'warn');
    }
  };
  const setUnmappedDate = (row, field, value) => {
    const next = { ...pendingDates[row.start], [field]: value };
    setPendingDates((dates) => ({ ...dates, [row.start]: next }));
    if (!next.startDate || !next.endDate) return;
    const key = crypto.randomUUID();
    try {
      // Giữ tên đã gõ cho tuần này khi chọn/đổi ngày (Tiền 11/11/2026: đổi ngày không làm mất tên nhánh)
      const branch = { key, themeId: row.theme.id, sourceTemplateId: null, name: draft.names?.[row.start] || '', ...next, note: '' };
      const mapped = resizeBranch({ ...draft, branches: [...draft.branches, branch] }, yearPlan, key, next.startDate, next.endDate);
      const issue = calendarDurationIssue(mapped, yearPlan);
      if (issue) return toast(issue, 'warn');
      flagEdit(() => mapped);
      setPendingDates((dates) => {
        const { [row.start]: _, ...rest } = dates;
        return rest;
      });
    } catch (error) {
      toast(error.message, 'warn');
    }
  };
  const importFile = (result, context) => {
    if (!canEdit || saver.saving || context.classId !== classId || context.yearPlanId !== yearPlan.id || draft.yearPlanId !== yearPlan.id) {
      toast('Lớp, kế hoạch năm hoặc quyền sửa đã thay đổi. Hãy mở lại bản xem trước.', 'warn');
      return false;
    }
    const next = applyBranchFile(draft, pending, result);
    setDraft(next.draft);
    setPending(next.pending);
    setDirty(true);
    return true;
  };
  // Ô tháng và ô chủ đề gộp các dòng liên tiếp cùng tháng / cùng chủ đề như bảng của trường
  const spanFrom = (i, same) => {
    let n = 1;
    while (i + n < displayRows.length && same(displayRows[i + n], displayRows[i])) n += 1;
    return n;
  };
  const sameMonth = (a, b) => monthOf(a.start) === monthOf(b.start);
  const sameTheme = (a, b) => a.theme.id === b.theme.id;

  return (
    <div className={`page ga-page ga-class-editor${editing ? ' is-editing' : ' is-viewing'}`}>
      <div className="ga-sticky-head">
        <PageHead
          crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Dự kiến chủ đề - chủ đề nhánh' }, { label: cls.name }]}
          title={`Dự kiến chủ đề - chủ đề nhánh ${cls.name}`}
        />
        <ResponsiveToolbar className="ga-year-toolbar" role="group" aria-label="Thao tác chủ đề nhánh">
          <div className="ga-year-toolbar__group">
            {BRANCH_IMPORT_ENABLED && editable && (
              <button
                type="button"
                className="btn btn--sm btn--outline-primary"
                disabled={saver.saving}
                onClick={() => setImportContext({ classId, yearPlanId: yearPlan.id, draftCalendar: draft })}
              >
                <Download size={16} aria-hidden /> Nhập file
              </button>
            )}
          </div>
          <div className="ga-year-toolbar__group ga-year-toolbar__group--end">
            {editing && (
              <>
                <p className="muted text-sm ga-year-save-status" aria-live="polite">
                  {saver.label}
                </p>
                <VersionHistory
                  drafts={saver.drafts}
                  saved={saver.cleanDoc()}
                  current={payload}
                  unsaved={saver.unsaved}
                  linesOf={docLines}
                  onUse={(entry) => (entry ? saver.restoreDraft(entry) : saver.restoreSaved())}
                />
              </>
            )}
            {/* Chỉnh sửa / Hủy cùng một chỗ, Lưu đứng sau (Tiền 13/11/2026) */}
            {editable ? (
              <button type="button" className="btn btn--sm btn--outline-primary" disabled={saver.saving} onClick={cancelEdit}>
                <X size={16} aria-hidden /> Hủy
              </button>
            ) : (
              !editing &&
              canEdit && (
                <button type="button" className="btn btn--sm btn--outline-primary" onClick={() => setEditing(true)}>
                  <Pencil size={16} aria-hidden /> Chỉnh sửa
                </button>
              )
            )}
            {editing && (
              <>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={saver.save}
                  disabled={!!saveReason}
                  title={saveReason || 'Lưu (Ctrl+S)'}
                  aria-description={saveReason || undefined}
                >
                  <Save size={16} aria-hidden /> Lưu
                </button>
              </>
            )}
            {/* Xuất / in ở mọi bước; đã duyệt thì Phó HT in ra ký, giáo viên in để dùng hằng ngày */}
            {/* EDU-90: xuất file theo vai trò người tạo, BE trả cờ */}
            {saved?.permissions?.canExport !== false && (
              <button type="button" className="btn btn--sm btn--outline-primary" onClick={() => setPreview(branchFile(printArgs))}>
                <FileDown size={16} aria-hidden /> Xuất file
              </button>
            )}
            {preview && <DocPreviewModal file={preview} onClose={() => setPreview(null)} />}
          </div>
        </ResponsiveToolbar>
        <ClassFilterBar
          {...classFilters}
          classes={classes}
          classId={classId}
          canPick={ctx.canPickClass}
          onPick={(id, age) => {
            setEditing(false);
            guard.leave(classFilterPath('/education/branches', id, age));
          }}
        >
          <FilterSelect
            label="Học kỳ"
            value={selectedPackage ? semesterNo : ''}
            onChange={setSemesterNo}
            options={[
              { value: '', label: 'Cả năm' },
              ...choices.map((c) => ({ value: String(c.semesterNo), label: `Học kỳ ${c.semesterNo}` })),
            ]}
          />
          {!editable && (
            <FilterSelect
              label="Kiểu hiển thị"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: 'Danh sách' },
                { value: 'grid', label: 'Bảng' },
              ]}
            />
          )}
        </ClassFilterBar>
        {/* Thanh thao tác như màn Kế hoạch năm học: nút cỡ nhỏ viền xanh, nhóm lưu/gửi/xuất bên phải (Tiền 04/11) */}
      </div>
      {canEdit && <SupersededNote doc={saved || (ctx.superseded ? { superseded: true, yearPlanVersion: versionOf(yearPlan) } : null)} />}
      {!saved && version.prevDoc && !dirty && (
        <VersionCopyOffer
          plan={yearPlan}
          previous={ctx.previousPlan}
          prevDoc={version.prevDoc}
          canCreate={editable}
          busy={copying}
          onTemplate={() => setDirty(true)}
          onCopy={copyOld}
        />
      )}
      <VersionFlagsPanel
        flags={version.flags}
        doc={draft}
        editable={editable}
        onCheck={(f) => flagEdit((d) => checkFlag(d, f))}
        onDrop={(f) => flagEdit((d) => dropReference('branch', d, f))}
      />
      {canEdit && semesterConfigMissing && (
        // Spec 003 US1/AC7: chưa có ngày học kỳ thì kế hoạch giáo dục chủ đề không có hạn
        <Notice>Năm học chưa cấu hình học kỳ.</Notice>
      )}
      {!packages.length && ['DRAFT', 'REJECTED'].includes(status) && (
        <div className="mb-16">
          <RejectedNotice status={status} history={saved?.history} />
        </div>
      )}
      {editable && dateIssue && <Notice>{dateIssue}</Notice>}
      <Card
        title="Dự kiến chủ đề - chủ đề nhánh"
        bodyClass={null}
        actions={
          editable ? (
            <span className="row row--wrap gap-2">
              {pendingWeeks.length > 0 ? (
                <>
                  <button type="button" className="btn btn--sm" onClick={confirmRejectAll}>
                    <X size={16} aria-hidden /> Bỏ tất cả
                  </button>
                  <button type="button" className="btn btn--success btn--sm" onClick={() => setPending({})}>
                    <Check size={16} aria-hidden /> Giữ tất cả ({pendingWeeks.length})
                  </button>
                </>
              ) : null}
            </span>
          ) : null
        }
      >
        <div className="card__body stack">
          {view === 'grid' && !editable ? (
            <BranchGridTable rows={teachingWeeks(yearPlan, draft).filter(inSemester)} names={draft.names} branches={draft.branches} />
          ) : (
            <div className="table-wrap">
              <table
                className={`table ga-plan-table ga-goal-table ga-branch-plan-table${editable ? '' : ' ga-branch-readonly'}`}
                onMouseDown={focusCell}
              >
                <colgroup>
                  <col className="ga-col-month" />
                  <col className="ga-goal-table__group" />
                  <col />
                  <col className="ga-branch-plan-table__weeks" />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th className={editable ? 'cell--fixed' : ''}>Tháng</th>
                    <th className={editable ? 'cell--fixed' : ''}>Chủ đề</th>
                    <th className={editable ? 'ga-th-editable' : ''}>Chủ đề nhánh</th>
                    <th className={editable ? 'ga-th-editable' : ''}>Tuần</th>
                    <th className={editable ? 'ga-th-editable' : ''}>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((r, i) => {
                    const rowEditable = editable && !themeLocked(r.theme.id);
                    // Đang sửa: ô sửa được màu trắng, ô không sửa được màu xám (Tiền 25/11/2026)
                    const lockedCell = editable ? 'cell--fixed' : undefined;
                    const monthCell = (i === 0 || !sameMonth(displayRows[i - 1], r)) && (
                      <td className={editable ? 'cell--fixed' : ''} rowSpan={spanFrom(i, sameMonth)}>
                        <div className="ga-goal-table__pad nowrap">Tháng {monthOf(r.start)}</div>
                      </td>
                    );
                    const themeCell = (i === 0 || !sameTheme(displayRows[i - 1], r)) && (
                      <td className={editable ? 'cell--fixed' : ''} rowSpan={spanFrom(i, sameTheme)}>
                        <div className="ga-goal-table__pad stack">
                          <span className="fw-600">{r.theme.name}</span>
                          <span className="text-xs">
                            {ddmm(r.theme.start)} → {ddmm(r.theme.end)}
                          </span>
                          {version.unresolved.some((f) => f.ref === `theme:${r.theme.id}`) && (
                            <span className="field__error">Chủ đề đổi ở kế hoạch năm mới — kiểm tra tên nhánh</span>
                          )}
                        </div>
                      </td>
                    );
                    const branch = r.type === 'week' && branchForWeek(r);
                    const branchEditable = rowEditable && canChangeBranch(branch);
                    const firstBranchWeek = branch && branchWeeks(branch, yearPlan, draft)[0]?.start === r.start;
                    const schedule = draft.themeSchedules.find((item) => String(item.themeId) === String(r.theme.id));
                    const dateRange = branch || pendingDates[r.start] || {};
                    const takenDates = draft.branches
                      .filter((item) => item.key !== branch?.key && item.startDate)
                      .map((item) => ({ start: item.startDate, end: item.endDate, label: item.name || 'chủ đề nhánh khác' }));
                    if (r.type === 'break')
                      return (
                        <tr key={`b-${r.start}`}>
                          {monthCell}
                          {themeCell}
                          <td colSpan={3} className={editable ? 'cell--fixed' : ''}>
                            <div className="ga-goal-table__pad">
                              Nghỉ: {r.label || 'Đợt nghỉ'} ({ddmm(r.start)} → {ddmm(r.end)})
                            </div>
                          </td>
                        </tr>
                      );
                    return (
                      <tr key={r.start}>
                        {monthCell}
                        {themeCell}
                        <td className={branchEditable ? (pending[r.start] ? 'ga-cell--ai' : 'ga-cell-editable') : lockedCell}>
                          <div className="ga-goal-line__text">
                            <Cell
                              editable={branchEditable}
                              value={draft.names[r.start]}
                              label={`Chủ đề nhánh tuần ${r.no}`}
                              placeholder="Nhập tên chủ đề nhánh"
                              onChange={(v) => editName(r.start, v)}
                              data-focus={`branch-name-${r.start}`}
                              onKeyDown={nameKeys(i)}
                            />
                            {branchEditable && branch && firstBranchWeek && !started.has(branch.key) && (
                              <Button
                                variant="icon"
                                className="icon-btn--danger"
                                icon={Trash2}
                                title="Xóa chủ đề nhánh"
                                aria-label={`Xóa chủ đề nhánh ${branch.name?.trim() || `tuần ${r.no}`}`}
                                onClick={() => confirmRemove(branch, branchWeeks(branch, yearPlan, draft).length)}
                              />
                            )}
                            {/* Tên nhập từ file: giữ (✓) hoặc bỏ (✗) ngay cạnh ô */}
                            {branchEditable && pending[r.start] && (
                              <>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Giữ tên đã nhập"
                                  aria-label={`Giữ tên đã nhập tuần ${r.no}`}
                                  onClick={() => settle(r.start)}
                                >
                                  <Check size={16} aria-hidden />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Bỏ tên đã nhập"
                                  aria-label={`Bỏ tên đã nhập tuần ${r.no}`}
                                  onClick={() => rejectAi(r.start)}
                                >
                                  <X size={16} aria-hidden />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td
                          className={`ga-branch-plan-table__week-cell${branchEditable ? ' ga-cell-editable' : editable ? ' cell--fixed' : ''}`}
                        >
                          <div className="ga-goal-table__pad">
                            {branchEditable && (firstBranchWeek || !branch) ? (
                              <div className="ga-branch-template-dates ga-branch-date-range ga-branch-week-dates">
                                <DatePickerCell
                                  compact
                                  clearable={false}
                                  label={`Từ ngày chủ đề nhánh tuần ${r.no}`}
                                  value={dateRange.startDate || ''}
                                  range={{ start: dateRange.startDate, end: dateRange.endDate }}
                                  taken={takenDates}
                                  openAt={schedule?.startDate}
                                  min={schedule?.startDate}
                                  max={schedule?.endDate}
                                  onChange={(value) =>
                                    branch ? resize(branch, 'startDate', value) : setUnmappedDate(r, 'startDate', value)
                                  }
                                />
                                <span aria-hidden="true">–</span>
                                <DatePickerCell
                                  compact
                                  clearable={false}
                                  label={`Đến ngày chủ đề nhánh tuần ${r.no}`}
                                  value={dateRange.endDate || ''}
                                  range={{ start: dateRange.startDate, end: dateRange.endDate }}
                                  taken={takenDates}
                                  openAt={dateRange.startDate || schedule?.startDate}
                                  min={dateRange.startDate || schedule?.startDate}
                                  max={schedule?.endDate}
                                  onChange={(value) => (branch ? resize(branch, 'endDate', value) : setUnmappedDate(r, 'endDate', value))}
                                />
                              </div>
                            ) : (
                              <span className="nowrap">
                                {branch ? fmtDate(firstBranchWeek ? branch.startDate : r.start) : 'dd/mm/yyyy'}
                                {' – '}
                                {branch ? fmtDate(firstBranchWeek ? branch.endDate : r.end) : 'dd/mm/yyyy'}
                              </span>
                            )}
                            {r.offDays?.some(Boolean) && <div className="text-xs text-warning">Nghỉ {offDaysText(r.offDays)}</div>}
                          </div>
                        </td>
                        <td className={rowEditable && branch ? 'ga-cell-editable' : lockedCell}>
                          {branch ? (
                            <Cell
                              editable={rowEditable}
                              value={branch.note}
                              label={`Ghi chú chủ đề nhánh tuần ${r.no}`}
                              onChange={(value) => set('notes', r.start, value)}
                            />
                          ) : (
                            <Cell editable={false} value="" label="Ghi chú" />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {displayRows.length === 0 && (
                    <tr>
                      <td colSpan={5}>
                        <div className="ga-goal-table__pad muted">
                          {selectedPackage
                            ? 'Học kỳ này chưa có chủ đề nào có lịch.'
                            : 'Kế hoạch năm chưa có chủ đề nào có ngày bắt đầu và kết thúc.'}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
      {BRANCH_IMPORT_ENABLED && importContext && (
        <ImportBranchFileModal
          {...importContext}
          user={user}
          draft={draft}
          templateArgs={printArgs}
          onImport={importFile}
          onClose={() => setImportContext(null)}
        />
      )}
      {recovery && (
        <Modal
          open
          label="Khôi phục thay đổi chưa lưu?"
          size="sm"
          onClose={() => setDismissed(recoveryKey)}
          footer={
            <>
              <Button
                onClick={() => {
                  setDismissed(recoveryKey);
                  saver.removeDraft(recovery);
                }}
              >
                Bỏ
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setDismissed(recoveryKey);
                  saver.restoreDraft(recovery);
                }}
              >
                Khôi phục
              </Button>
            </>
          }
        >
          <div className="confirm__title">Khôi phục thay đổi chưa lưu?</div>
          <p>Máy này có bản chủ đề nhánh chưa lưu. Sau khi khôi phục, bạn cần bấm Lưu để cập nhật lên hệ thống.</p>
        </Modal>
      )}
      <ConfirmationModal
        open={!!confirm}
        danger={!!confirm?.danger}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        onConfirm={() => {
          // Đóng hộp hỏi rồi mới chạy: lúc AI chạy chỉ còn lớp phủ AI, không chồng "Đang gửi…" của hộp xác nhận
          const job = confirm.run;
          setConfirm(null);
          job();
        }}
        onClose={() => setConfirm(null)}
      />
      {/* Ký, gửi, duyệt ngay cuối trang như trang mục tiêu năm; không mở hộp thoại */}
      <LeaveConfirmModal
        {...guard.modal}
        onDiscard={() => {
          saver.discardBackup();
          guard.modal.onDiscard();
        }}
      />
    </div>
  );
}

/** Bảng theo tháng và tuần; tuần của cùng chủ đề nhánh được gộp chung một ô. */
function BranchGridTable({ rows, names, branches }) {
  const { months } = branchGrid(rows, names, branches);
  if (!months.length) return <p className="muted">Kế hoạch năm chưa có chủ đề nào có ngày bắt đầu và kết thúc.</p>;
  return (
    <DocTable className="ga-plan-table ga-goal-table ga-branch-readonly ga-branch-grid-table">
      <thead>
        <tr>
          <th scope="col">Tháng</th>
          {Array.from({ length: 5 }, (_, i) => (
            <th key={i} scope="col">
              Tuần {i + 1}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {months.map(({ month, cells }) => (
          <tr key={month}>
            <th scope="row">{Number(month.slice(5))}</th>
            {cells.map(({ slot, span, week, end, name }) => (
              <td key={slot} colSpan={span}>
                {week && (
                  <div className="ga-goal-table__pad">
                    {span > 1 && <div className="fw-600">Tuần {Array.from({ length: span }, (_, i) => slot + i).join(' + ')}</div>}
                    <div className="text-xs text-primary">
                      {ddmm(week.start)} đến {ddmm(end)}
                    </div>
                    <div className="text-xs muted">{week.theme.name}</div>
                    {name || <span className="muted">Chưa đặt tên</span>}
                  </div>
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </DocTable>
  );
}
