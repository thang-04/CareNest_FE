import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import TeamSourceReview from '@/components/education-plan/TeamSourceReview';
import YearPlanSourceCard from '@/components/education-plan/YearPlanSourceCard';
import { planLevel as levelOf, planRoute } from '@/models/education-plan/planLevel.mjs';
import { submissionRequirementsIssue } from '@/models/education-plan/submitRequirements.mjs';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Copy, FileDown, Pencil, Trash2 } from '@/components/ui/icons';
import { ROLES } from '@/models/User';
import { useEducationPlan, useGoalDetails } from '@/hooks/education-plan/useEducationPlan';
import {
  AGE_GROUPS,
  DOMAINS,
  EDU_ERROR_CODE,
  EDU_STATUS,
  SCHOOL_SCOPE,
  publishedDomainLabels,
} from '@/models/education-plan/educationPlanConstants';
import { durationRangeIssue, goalIdsToTicks, numberGoals, themeWithoutDates, toRows } from '@/models/education-plan/goalTable';
import { branchScheduleIssue } from '@/models/education-plan/branchTemplateSchedule.mjs';
import { GoalTable, ThemeEventTable } from '@/components/education-plan/GoalTables';
import { yearPlanFile } from '@/utils/education-plan/yearPlanDoc';
import { Card, fmtDate, FoldAllButton, Modal, Notice, PageHead } from '@/components/education-plan/eduUi';
import { DeadlineBadge, ExtendDeadlineAction, RequestExtensionAction } from '@/components/education-plan/DeadlineWidgets';
import { RejectedNotice, ReviewActions, ReviewHistory } from '@/components/education-plan/reviewUi';
import { StatusPage } from '@/components/ui/StatusPage';
import { LoadingState, Spinner } from '@/components/ui/States';
import { useAsync } from '@/hooks/useAsync';
import { getGoal, getOverdueGoal } from '@/services/education-plan/educationPlanService';
import { submitEntryOf } from '@/models/education-plan/reviewHistory.mjs';
import { ReleasedVersionsPanel, VersionBadge, YearPlanVersionPanel } from '@/components/education-plan/VersionWidgets';
import { chainOf, currentPlanInYear } from '@/models/education-plan/planVersions.mjs';
import { BLOCKED_TEXT } from '@/models/education-plan/deadline.mjs';
import { sameSchoolYearId } from '@/models/education-plan/schoolYearScope.mjs';
import DocPreviewModal from '@/components/education-plan/DocPreviewModal';
import { canPrincipalPublish, isEduVicePrincipal } from '@/utils/education-plan/eduPermissions';
import { todayInput } from '@/utils/format';

const uid = () => Math.random().toString(36).slice(2, 9);
const ISSUE_NOTE =
  'Sau khi ban hành, các lớp trong nhóm tuổi dùng kế hoạch này để lập kế hoạch giáo dục chủ đề và kế hoạch giáo dục ngày. Xuất file để in và ký tay.';
const editable = (s) => s === EDU_STATUS.DRAFT || s === EDU_STATUS.REJECTED || s === EDU_STATUS.EDITING;

/** Kế hoạch giáo dục năm học của một nhóm tuổi: bảng mục tiêu (A), chủ đề, sự kiện (B), người xây dựng và ban hành. */

const VIEW_ONLY = {
  canEdit: false,
  canSubmit: false,
  canApprove: false,
  canIssue: false,
  canReturn: false,
  canDelete: false,
  canCreateVersion: false,
};

export default function GoalDetailPage({ planLevel = 'TEAM' }) {
  const annual = planLevel === 'SCHOOL_YEAR';
  const basePath = planRoute({ planLevel });
  const pageLabel = annual ? 'Kế hoạch năm học' : 'Kế hoạch giáo dục tổ';
  const { id } = useParams();
  // Mở từ Kế hoạch quá hạn: nội dung chỉ đọc, Hiệu trưởng có thể mở hạn nếu BE cho phép
  const overdueView = useSearchParams()[0].get('overdue') === '1';
  const {
    goals: allGoals,
    schoolYearId,
    themes: themePlans,
    user,
    saveGoal,
    deleteGoal,
    createGoalVersion,
    toast,
    staff,
    refreshGoal,
    unlockGoal,
    requestExtension,
    eduConfig,
    yearOption,
  } = useEducationPlan();
  const goals = allGoals.filter((g) => levelOf(g) === planLevel);
  const [preview, setPreview] = useState(null);
  const navigate = useNavigate();
  const [modal, setModal] = useState(null);
  // Thẻ thu gọn được như trang sửa (Tiền 03/11)
  const [folded, setFolded] = useState({});
  const fold = (key) => ({ collapsed: !!folded[key], onToggle: () => setFolded((f) => ({ ...f, [key]: !f[key] })) });
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState('');
  const found = overdueView ? null : goals.find((x) => x.id === id && sameSchoolYearId(x.schoolYearId, schoolYearId));
  // Bản Chờ duyệt (mở từ hàng chờ/thông báo) không có trong danh sách ⇒ hỏi BE theo id; người chỉ xem nhận 403 "chưa ban hành"
  const single = useAsync(
    () => (overdueView ? getOverdueGoal(user, schoolYearId, id) : getGoal(id, user)),
    [id, user.id, schoolYearId, overdueView],
    {
      enabled: schoolYearId != null && !found,
    },
  );
  const requested = single.data;
  const g = found || (levelOf(requested) === planLevel && sameSchoolYearId(requested?.schoolYearId, schoolYearId) ? requested : null);
  // Danh sách chỉ có bản tóm tắt ⇒ tải chi tiết kế hoạch đang xem (và kế hoạch năm học nguồn của kế hoạch tổ)
  const details = useGoalDetails([found ? id : null, g?.curriculumSourcePlanId]);

  if (!g && single.loading) return <LoadingState />;
  if (g?.summary && details.loading) return <LoadingState />;
  if (!g)
    return (
      <div className="page ga-page">
        <PageHead crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: pageLabel, to: basePath }]} title={pageLabel} />
        <StatusPage
          kind={single.error?.status === 403 ? '403' : '404'}
          title={single.error?.status === 403 ? single.error.message : `Không tìm thấy ${pageLabel.toLowerCase()} trong năm học đang chọn`}
          action={
            <Link className="btn" to={basePath}>
              Về danh sách
            </Link>
          }
        />
      </div>
    );

  const isVp = isEduVicePrincipal(user);
  const isLeader = user.role === ROLES.TEAM_LEADER && user.ageGroupId === g.ageGroupId;
  const ageName = AGE_GROUPS.find((a) => a.id === g.ageGroupId)?.name;
  const usedBy = themePlans.filter((t) => t.goalId === g.id);
  const { domains, themes } = goalIdsToTicks(
    DOMAINS.map((name) => g.domains.find((d) => d.name === name) || { name, rows: [] }).map((d) => ({
      id: d.id || d.name,
      name: d.name,
      rows: toRows(d, uid),
    })),
    g.themes || [],
  );
  const numbers = numberGoals(domains);
  const plan = { ...g, domains, themes };
  const history = g.history || [];
  // Ngày theo giờ VN: toISOString() là UTC nên 0h–7h sáng ra ngày hôm qua
  const now = todayInput;
  const log = (action, extra, tone) => [...history, { at: now(), by: user.name, action, note: extra || undefined, tone }];
  const me = { userId: user.id, name: user.name, role: user.role, title: user.title, at: now() };
  // Phó HT và tổ trưởng cùng soạn, mỗi lúc một người (BE:EDU-03, EDU-10); Phó HT duyệt, trả lại hoặc tự sửa khi đang chờ
  const _isOwner = !g.owner || g.owner.userId === user.id;
  const isReview = g.status === 'REVIEW' || g.status === EDU_STATUS.PENDING_VP;
  const pending = isReview;
  const draftLike = editable(g.status) && !isReview;
  // API thật: BE trả quyền của người xem (permissions); mock chưa có thì tự suy
  const perm = overdueView ? VIEW_ONLY : g.permissions;
  const free = draftLike;
  const isReviewerForPlan = isReview && (g.waitingRole ? g.waitingRole === user.role : isVp);
  const canEditNow = perm ? perm.canEdit : free && (isVp || isLeader);
  const overdueDraft = draftLike && g.timeLock?.timeLocked;
  const canSend = !overdueDraft && (perm ? perm.canSubmit : free && isLeader);
  const canIssue = perm ? (perm.canApprove ?? perm.canIssue) : isReviewerForPlan;
  const canReturn = perm ? perm.canReturn : isReviewerForPlan;
  // Thông báo về khóa, hạn, rà soát chỉ dành cho người soạn (Tiền 11/11/2026); người khác thấy là thừa và lộ thông tin
  const isAuthor = g.owner?.userId === user.id || (!annual && isLeader) || !!perm?.canEdit || !!perm?.canSubmit;
  // EDU-110 (8), (10): HT soạn loại này và chuỗi duyệt rỗng ⇒ nút Ban hành thay Gửi duyệt
  const principalPublish =
    !overdueView &&
    !g.timeLock?.reviewDeadline?.locked &&
    canPrincipalPublish({
      user,
      policy: eduConfig?.workflowPolicy?.[annual ? 'schoolYear' : 'year'],
      status: g.status,
      author: canEditNow || canSend,
    });
  // BE:EDU-116 — phiên bản điều chỉnh (năm, tổ) chỉ người tạo xóa được; quyền do BE trả
  const canDelete = perm ? perm.canDelete : annual && isVp && g.status === EDU_STATUS.DRAFT;
  const isRevision = Number(g.versionNo) > 1;
  // BE:EDU-25, EDU-112 (2) — sửa bản đã ban hành = tạo phiên bản mới (năm học và tổ); bản đã ban hành giữ nguyên
  const canCreateVersion =
    perm?.canCreateVersion ??
    (annual &&
      (isVp || isLeader) &&
      currentPlanInYear(goals, g.ageGroupId, schoolYearId, planLevel)?.id === g.id &&
      chainOf(goals, g).every((x) => x.status === EDU_STATUS.APPROVED));
  const closeDelete = () => {
    setModal(null);
    setDeleteError('');
  };
  // Chỉ báo "Đã xóa" và rời màn khi BE đã xóa; lỗi (403/409/5xx) hiện trong hộp, ở lại màn
  const removePlan = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteGoal(g.id);
      navigate(basePath);
      toast(`Đã xóa ${pageLabel.toLowerCase()}`);
    } catch (err) {
      setDeleteError(err.message || `Không xóa được ${pageLabel.toLowerCase()}. Thử lại sau.`);
      setDeleting(false);
    }
  };
  const newVersion = async () => {
    setCreating(true);
    const plan = await createGoalVersion(g.id);
    setCreating(false);
    setModal(null);
    if (plan) {
      toast(`Đã tạo ${plan.code}. Bấm Chỉnh sửa để sửa rồi gửi / ban hành như kế hoạch mới.`);
      // Mở trang xem của bản mới; phải bấm Chỉnh sửa mới vào màn sửa
      navigate(`${basePath}/${plan.id}`, { replace: true, state: { backTo: basePath } });
    }
  };

  // Gửi / trả lại / ban hành theo mẫu chung (reviewUi); service quyết định trạng thái
  const act = async (action, note) => {
    const apiAction = action === 'approve' && principalPublish && !canIssue ? 'publish' : action;
    // HT ban hành thẳng từ Nháp qua cùng kiểm tra như khi gửi (BE publishByPrincipal)
    const sending = action === 'submit' || (apiAction === 'publish' && draftLike);
    if (sending) {
      const issue = submissionRequirementsIssue({ ...g, planLevel });
      if (issue) {
        toast(issue, 'warn');
        return null;
      }
    }
    if (sending && (g.reviewItems || []).some((item) => !item.resolved)) {
      toast('Còn mục cần rà soát theo nguồn mới. Mở chỉnh sửa để xử lý trước khi gửi.', 'warn');
      return null;
    }
    setActionError('');
    // BE:EDU-56 số tuần cố định, BE trả qua cấu hình
    if (sending && eduConfig?.durationPolicy) {
      const limits = eduConfig.durationPolicy;
      const issue =
        (g.themes || []).map((t) => durationRangeIssue(t, g.breaks || [], limits.theme, `Chủ đề "${t.name || t.abbr}"`)).find(Boolean) ||
        branchScheduleIssue(g.branchTemplates || [], g.breaks || [], limits.branch);
      if (issue) {
        toast(issue, 'warn');
        return null;
      }
    }
    const next = {
      submit: { ...g, status: 'REVIEW', sentAt: now(), sentBy: me, history: log('Gửi duyệt', note) },
      reject: { ...g, status: EDU_STATUS.DRAFT, history: log('Trả lại để sửa', note, 'err') },
      approve: { ...g, status: EDU_STATUS.APPROVED, issued: me, history: log('Ban hành', note) },
    }[action];
    let saved;
    try {
      saved = await saveGoal(next, { action: apiAction, silent: true });
    } catch (error) {
      const msg =
        error.errorCode === EDU_ERROR_CODE.PLAN_TIME_LOCKED
          ? BLOCKED_TEXT.DEADLINE_PASSED
          : error.message || 'Không thực hiện được. Tải lại trạng thái trước khi thử lại.';
      setActionError(msg);
      toast(msg, 'err');
      throw error;
    }
    if (saved)
      toast(
        {
          submit: 'Đã gửi kế hoạch để duyệt',
          reject: 'Đã trả lại kế hoạch để sửa',
          approve:
            saved.status === EDU_STATUS.APPROVED
              ? `Đã ban hành ${pageLabel.toLowerCase()}. Xuất file để in và ký.`
              : 'Đã duyệt và chuyển bước tiếp theo.',
        }[action],
      );
    return saved;
  };

  // Như kế hoạch ngày, giữ nút Mở hạn trực tiếp cả khi thanh thao tác hẹp.
  const DetailToolbar = overdueView ? 'div' : ResponsiveToolbar;
  return (
    <div className={`page ga-page ga-goal-detail ga-year-page ga-class-editor${annual ? ' ga-annual-plan' : ' ga-team-plan'}`}>
      <div className="ga-sticky-head">
        <PageHead
          // Tên đọc được thay cho mã kế hoạch; nhãn phiên bản chuyển xuống hàng nút để bớt một dòng (Tiền 12/11/2026)
          crumbs={[
            { label: 'Kế hoạch giáo dục' },
            { label: pageLabel, to: basePath },
            { label: [g.title || g.code, !annual && ageName].filter(Boolean).join(' – ') },
          ]}
          title={g.title}
        />
        <DetailToolbar className="ga-year-toolbar" role="group" aria-label={`Thao tác ${pageLabel.toLowerCase()}`}>
          <div className="ga-year-toolbar__group">
            <VersionBadge plan={g} goals={goals} />
            <DeadlineBadge doc={g.timeLock} />
            {!overdueView && <FoldAllButton />}
            {canDelete && (
              <button className="btn btn--sm btn--outline-danger" onClick={() => setModal('delete')}>
                <Trash2 size={16} aria-hidden /> {isRevision ? 'Xóa phiên bản điều chỉnh' : 'Xóa'}
              </button>
            )}
            {canCreateVersion && (
              <button className="btn btn--sm btn--outline-primary" onClick={() => setModal('version')}>
                <Copy size={16} aria-hidden /> Tạo phiên bản điều chỉnh
              </button>
            )}
          </div>
          <div className="ga-year-toolbar__group ga-year-toolbar__group--end">
            {overdueView && (
              <ExtendDeadlineAction
                key={JSON.stringify([user.id, schoolYearId, g.id])}
                title={`Mở hạn: ${g.title}`}
                canExtend={g.timeLock?.canUnlock}
                extensionBefore={g.timeLock?.extensionBefore}
                onExtend={async (input) => {
                  let failure;
                  const saved = await unlockGoal(g.id, input, { onError: (err) => (failure = err) });
                  if (!saved) throw failure || new Error('Không mở hạn được');
                  await single.reload({ silent: true });
                }}
              />
            )}
            {/* Chỉnh sửa cùng chỗ với Lưu ở mọi trang (Tiền 12/11/2026) */}
            {canEditNow && (
              <Link className="btn btn--sm btn--outline-primary" to={`${basePath}/${g.id}/edit`} replace state={{ backTo: basePath }}>
                <Pencil size={16} aria-hidden /> {pending ? 'Sửa trước khi duyệt' : 'Chỉnh sửa'}
              </Link>
            )}
            {!overdueView && g.timeLock?.canRequestExtension && (
              <RequestExtensionAction
                title={`Đề nghị mở hạn: ${g.title}`}
                onRequest={(note, options) => requestExtension({ id: g.id }, note, options)}
              />
            )}
            <ReviewActions
              name={pageLabel.toLowerCase()}
              approveLabel={principalPublish || g.review?.roles?.at(-1) === g.review?.waitingRole ? 'Ban hành' : 'Duyệt'}
              variant="btn--outline-primary"
              can={{ send: canSend && !principalPublish, reject: canReturn, approve: canIssue || principalPublish }}
              showSend={canEditNow && !!overdueDraft && !principalPublish}
              sendDisabledReason={overdueDraft ? BLOCKED_TEXT.DEADLINE_PASSED : undefined}
              // EDU-52 (Tiền 10/11/2026): chủ đề chưa chọn ngày thì chưa gửi, chưa ban hành được; sửa ngày ở màn chỉnh sửa
              beforeOpen={(action) => {
                if (overdueDraft && (action === 'submit' || action === 'approve')) {
                  toast(BLOCKED_TEXT.DEADLINE_PASSED, 'warn');
                  return false;
                }
                const undated = (action === 'approve' || action === 'submit') && themeWithoutDates(themes);
                if (undated)
                  toast(
                    action === 'submit'
                      ? `Chủ đề "${undated.name || undated.abbr}" chưa chọn ngày. Sửa kế hoạch để chọn ngày rồi gửi duyệt.`
                      : `Chủ đề "${undated.name || undated.abbr}" chưa chọn ngày. Bấm "Sửa trước khi duyệt" để chọn ngày rồi ban hành.`,
                    'warn',
                  );
                return !undated;
              }}
              notes={{
                submit: 'Kế hoạch sẽ bị khóa cho tới khi được ban hành hoặc trả lại.',
                approve: `Kế hoạch có ${Object.keys(numbers).length} mục tiêu, ${themes.length} chủ đề. ${ISSUE_NOTE}`,
              }}
              onAct={act}
            />
            {/* EDU-90: xuất file theo vai trò người tạo, BE trả cờ */}
            {!overdueView && plan.permissions?.canExport !== false && (
              <button className="btn btn--sm btn--outline-primary" onClick={() => setPreview(yearPlanFile(plan, numbers, staff))}>
                <FileDown size={16} aria-hidden /> Xuất file
              </button>
            )}
          </div>
        </DetailToolbar>
      </div>

      {['DRAFT', 'REJECTED'].includes(g.status) && (
        <div className="mb-16">
          <RejectedNotice status={g.status} history={history} />
        </div>
      )}
      {isReview && submitEntryOf(g)?.note && (
        <div className="mb-16">
          {/* Ghi chú người gửi cho người duyệt (BE spec 002 FR-005) */}
          <Notice tone="info">{`Ghi chú khi gửi (${submitEntryOf(g).by || '—'}, ${fmtDate(submitEntryOf(g).at)}): ${submitEntryOf(g).note}`}</Notice>
        </div>
      )}
      {g.status === 'APPROVED' && (g.versions || []).some((v) => v.current && v.id !== g.id) && (
        <div className="mb-16">
          <Notice tone="info">
            Đã có bản mới hơn được ban hành. <Link to={`${basePath}/${g.versions.find((v) => v.current).id}`}>Xem bản hiện hành</Link>
          </Notice>
        </div>
      )}
      {isAuthor && g.timeLock?.timeLocked && (
        <div className="mb-16">
          <Notice tone={g.status === EDU_STATUS.APPROVED ? 'info' : 'err'}>
            {g.status === EDU_STATUS.APPROVED
              ? 'Năm học đã bắt đầu, kế hoạch đã khóa: không tạo phiên bản điều chỉnh được nữa.'
              : 'Quá hạn — chờ Hiệu trưởng mở hạn.'}
          </Notice>
        </div>
      )}
      {isAuthor && isReview && !canIssue && (
        <div className="mb-16">
          <Notice tone="info">{`Đã gửi duyệt${g.waitingRoleLabel ? ` (${g.waitingRoleLabel})` : ''}. Kế hoạch bị khóa cho tới khi được ban hành hoặc bị trả lại.`}</Notice>
        </div>
      )}

      {actionError && (
        <Notice>
          <span>{actionError}</span>{' '}
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                await refreshGoal(g.id);
                setActionError('');
              } catch (error) {
                setActionError(error.message);
              }
            }}
          >
            Tải trạng thái mới
          </button>
        </Notice>
      )}
      <Card title="1. Thông tin chung" {...fold('info')}>
        <dl className="info-list">
          <dt>Tên kế hoạch</dt>
          <dd className="ga-info-emphasis">{g.title}</dd>
          <dt>Năm học</dt>
          <dd className="ga-info-emphasis">{g.schoolYear}</dd>
          <dt>Nhóm tuổi áp dụng</dt>
          <dd className="ga-info-emphasis">{ageName}</dd>
          <dt>Phạm vi</dt>
          <dd>{SCHOOL_SCOPE}</dd>
          <dt>Số mục tiêu</dt>
          <dd>
            {Object.keys(numbers).length} mục tiêu · {themes.length} chủ đề
          </dd>
          <dt>Ngày lập</dt>
          <dd>{fmtDate(g.createdAt)}</dd>
          <dt>Ngày gửi</dt>
          <dd>{fmtDate(g.sentAt)}</dd>
          <dt>Mô tả</dt>
          <dd>{g.description || '—'}</dd>
        </dl>
      </Card>

      {!annual && <YearPlanSourceCard plan={g} source={allGoals.find((plan) => String(plan.id) === String(g.curriculumSourcePlanId))} />}

      <Card
        title="2. Mục tiêu nội dung giáo dục cuối độ tuổi"
        {...fold('goals')}
        actions={<span className="muted text-xs nowrap">{Object.keys(numbers).length} mục tiêu</span>}
      >
        <GoalTable
          domainLabels={publishedDomainLabels(g)}
          reviewItems={g.reviewItems}
          newItems={g.newItems}
          domains={domains}
          themes={annual ? [] : themes}
          numbers={numbers}
          fixedCells={!annual}
          readOnly
        />
      </Card>
      <Card title={annual ? '3. Dự kiến chủ đề / sự kiện năm học' : '3. Dự kiến chủ đề, sự kiện trong năm'} {...fold('themes')}>
        <ThemeEventTable
          reviewItems={g.reviewItems}
          newItems={g.newItems}
          hideGoals={annual}
          fixedFields={!annual}
          semesters={annual ? yearOption : null}
          branchTemplates={g.branchTemplates || []}
          themes={themes}
          breaks={g.breaks || []}
          domains={domains}
          numbers={numbers}
          readOnly
        />
      </Card>

      {(isAuthor ? g.remapWarnings || [] : []).map((warning, i) => (
        <Notice key={i}>
          {typeof warning === 'string' ? warning : warning.message || 'Kiểm tra liên kết với nguồn mới trước khi gửi.'}
        </Notice>
      ))}
      {!annual && <TeamSourceReview plan={g} />}
      {annual && <YearPlanVersionPanel plan={g} goals={goals} />}
      {!annual && <ReleasedVersionsPanel plan={g} />}

      {/* Lịch sử duyệt: BE chỉ trả cho người soạn và người duyệt (FR-019); luôn mở sẵn, kể cả sau khi ban hành */}
      {history.length > 0 && (
        <div className="mt-16">
          <ReviewHistory items={history} open />
        </div>
      )}
      {preview && <DocPreviewModal file={preview} onClose={() => setPreview(null)} />}

      {modal === 'version' && (
        <Modal
          title="Tạo phiên bản điều chỉnh?"
          onClose={() => setModal(null)}
          footer={
            <>
              <button className="btn" onClick={() => setModal(null)}>
                Hủy
              </button>
              <button className="btn btn--primary" disabled={creating} onClick={newVersion}>
                <Copy size={16} aria-hidden /> Tạo phiên bản
              </button>
            </>
          }
        >
          <p>
            Bản đã ban hành giữ nguyên. Hệ thống chép toàn bộ mục tiêu, nội dung, chủ đề, đợt nghỉ thành một phiên bản mới để sửa, rồi gửi /
            ban hành như kế hoạch mới. Lớp vẫn dùng bản hiện hành tới khi phiên bản mới được ban hành; sau đó các ô liên quan trong tài liệu
            lớp sẽ hiện đỏ để giáo viên sửa.
          </p>
        </Modal>
      )}

      {modal === 'delete' && (
        <Modal
          title={isRevision ? `Xóa phiên bản điều chỉnh “${g.title}”?` : `Xóa “${g.title}”?`}
          onClose={deleting ? undefined : closeDelete}
          footer={
            <>
              <button className="btn" onClick={closeDelete} disabled={deleting}>
                Giữ lại
              </button>
              <button className="btn btn--outline-danger" disabled={usedBy.length > 0 || deleting} onClick={removePlan}>
                {deleting ? <Spinner small /> : <Trash2 size={16} aria-hidden />} {isRevision ? 'Xóa phiên bản' : 'Xóa kế hoạch'}
              </button>
            </>
          }
        >
          {deleteError && <Notice>{deleteError}</Notice>}
          {usedBy.length > 0 ? (
            <Notice>Không xóa được vì đã có kế hoạch chủ đề sử dụng kế hoạch này.</Notice>
          ) : (
            <p>
              {isRevision
                ? 'Mọi thay đổi trong phiên bản điều chỉnh sẽ mất và không khôi phục lại được. Bản đã ban hành vẫn giữ hiệu lực.'
                : 'Bản nháp sẽ bị xóa khỏi hệ thống và không khôi phục lại được.'}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
