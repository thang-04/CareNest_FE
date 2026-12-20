import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { classFilterPath, ClassPageEmpty, docReview, useClassPlanContext } from '@/components/education-plan/planUi';
import { fixedAgeScope, fixedAgeHomePath } from '@/models/education-plan/fixedAgeScope.mjs';
import { Card, DocAvailabilityBadge, EduStatusBadge, EmptyCard, FoldAllButton, PageHead } from '@/components/education-plan/eduUi';
import { ReviewActions } from '@/components/education-plan/reviewUi';
import { DeadlineBadge, RequestExtensionAction } from '@/components/education-plan/DeadlineWidgets';
import { LoadingState } from '@/components/ui/States';
import { Eye, Pencil, Plus } from '@/components/ui/icons';
import { DocTable } from '@/components/ui/DocTable';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { usePolling } from '@/hooks/usePolling';
import { EDU_ERROR_CODE, EDU_STATUS } from '@/models/education-plan/educationPlanConstants';
import {
  firstMissingActivity,
  daySectionProgress,
  themeGoalBlocks,
  ddmm,
  isEditableStatus,
  draftedDayCount,
  semesterChoices,
  themeBranchGroups,
  todayIso,
  yearWeeks,
} from '@/models/education-plan/classPlan';
import { BLOCKED_TEXT, dayComposeText } from '@/models/education-plan/deadline.mjs';
import { Button } from '@/components/ui/Button';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';
import { goalLabelsById, labelOfGoal, numberGoals } from '@/models/education-plan/goalTable';
import { prepareDayWeeks, savePreparedWeeks } from '@/models/education-plan/dayLessonDraft.mjs';
import { WeekPlanInner } from '@/pages/education-plan/WeekPlanPage';

/** Đường dẫn cũ /education/class/:classId/weeks/:weekStart/days ⇒ trang Kế hoạch giáo dục ngày của tuần đó. */
export function DayPlansLegacyRedirect() {
  const { classId, weekStart } = useParams();
  const [params] = useSearchParams();
  const review = params.get('review') === '1' ? '&review=1' : '';
  return <Navigate to={classPlanVersionPath(`/education/day-plans/${classId}?week=${weekStart}${review}`, params.get('plan'))} replace />;
}

/**
 * Kế hoạch giáo dục ngày (spec 004): chưa chọn tuần ⇒ trang ngoài (danh sách chủ đề theo học kỳ); có ?week= hoặc ?theme= ⇒ giáo án
 * ngày của tuần đó; gửi/duyệt theo kế hoạch giáo dục ngày.
 */
export default function DayPlansPage() {
  const { classId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [issue, setIssue] = useState(null);
  const reportIssue = (error, yearPlan, themeId, { openActivity = false } = {}) => {
    const dossierKey = `${classId}/${yearPlan.id}/${themeId}`;
    const target =
      openActivity && Number(error?.errorCode) === EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY
        ? firstMissingActivity(
            yearWeeks(yearPlan).filter((w) => w.type === 'week' && w.theme.id === themeId),
            error.details?.details,
          )
        : null;
    setIssue(error ? { dossierKey, error, target } : null);
    if (!target) return false;
    const next = new URLSearchParams(params);
    next.set('week', target.weekStart);
    next.delete('tab');
    if (params.toString() !== next.toString()) navigate({ search: next.toString() });
    return true; // Đã báo tại mục trống, không lặp danh sách lỗi trong toast.
  };
  if (!params.get('week') && !params.get('theme')) return <DayPlansList key={classId} classId={classId} reportIssue={reportIssue} />;
  return (
    <DayPlansWeek
      classId={classId}
      params={params}
      issue={issue}
      reportIssue={reportIssue}
      onFocused={() => setIssue((prev) => (prev?.target ? { ...prev, target: null } : prev))}
    />
  );
}

function DayPlansWeek({ classId, params, issue, reportIssue, onFocused }) {
  const navigate = useNavigate();
  const { user, dayPlans } = useEducationPlan();
  const ctx = useClassPlanContext(classId);
  if (ctx.loading) return <LoadingState />;
  const weeks =
    ctx.cls && ctx.yearPlan
      ? yearWeeks(ctx.yearPlan).filter((w) => w.type === 'week' && (!ctx.releaseId || dayPlans.some((d) => d.weekStart === w.start)))
      : [];
  const leader = ctx.cls ? null : fixedAgeScope(user, ctx.classes);
  if (leader?.home) return <Navigate to={fixedAgeHomePath('/education/day-plans', leader.home, params)} replace />;
  if (!weeks.length)
    return (
      <ClassPageEmpty
        showAllAges={!leader}
        fixedAgeGroups={leader?.ageGroups}
        crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Kế hoạch giáo dục ngày' }]}
        title="Kế hoạch giáo dục ngày"
        classes={leader?.classes || ctx.classes}
        classId={classId}
        onPick={(id, age) => navigate(classFilterPath('/education/day-plans', id, age))}
        emptyTitle={ctx.cls ? 'Chưa có tuần học' : 'Không tìm thấy lớp'}
      />
    );
  const today = todayIso();
  const asked = params.get('week');
  const week =
    weeks.find((w) => w.start === asked) ||
    weeks.find((w) => String(w.theme.id) === params.get('theme')) ||
    weeks.find((w) => w.start <= today && today <= w.end) ||
    weeks[0];
  const dossierKey = `${classId}/${ctx.yearPlan.id}/${week.theme.id}`;
  return (
    <WeekPlanInner
      key={`${classId}/${ctx.yearPlan.id}/${week.start}/${params.get('tab') || ''}`}
      dayParams={params}
      mode="days"
      classId={classId}
      weekStart={week.start}
      dayPage
      submissionIssue={issue?.dossierKey === dossierKey ? issue.error : null}
      focusTarget={issue?.dossierKey === dossierKey ? issue.target : null}
      onFocused={onFocused}
      onSubmissionIssue={(error, options) => reportIssue(error, ctx.yearPlan, week.theme.id, options)}
    />
  );
}

/**
 * Trang ngoài Kế hoạch giáo dục ngày (Tiền 12/11/2026): như trang Kế hoạch giáo dục chủ đề nhưng chỉ có giáo án ngày — tab Học kỳ
 * 1 / 2, mỗi chủ đề một thẻ có trạng thái kế hoạch giáo dục ngày (ban hành theo chủ đề) và nút gửi duyệt riêng; mỗi dòng một tuần "Nhánh n: tên".
 * Không có dòng kế hoạch chủ đề, không có trạng thái / gửi duyệt chung của học kỳ. Quyền và điều kiện gửi do BE trả.
 */
function DayPlansList({ classId, reportIssue }) {
  const [params] = useSearchParams();
  const {
    user,
    dayPlans,
    weekPlans,
    saveClassDoc,
    themeDossiers,
    semesterPackages,
    classThemePlans,
    actOnClassDoc,
    requestExtension,
    eduConfig,
    pollClassDocs,
    yearOption,
  } = useEducationPlan();
  const [folded, setFolded] = useState(() => new Set());
  // Lỗi BE trả khi gửi kế hoạch giáo dục ngày (7390 mục trống, 7396/7397 MT chưa dạy), theo từng chủ đề
  const [sendErr, setSendErr] = useState({});
  const ctx = useClassPlanContext(classId);
  const { cls, yearPlan, canComposeClassDocs } = ctx;
  // Người khác gửi/duyệt/trả lại kế hoạch giáo dục ngày thì trang tự cập nhật
  usePolling(() => pollClassDocs?.().catch(() => {}));
  if (ctx.loading) return <LoadingState />;
  const leader = cls ? null : fixedAgeScope(user, ctx.classes);
  if (leader?.home) return <Navigate to={fixedAgeHomePath('/education/day-plans', leader.home, params)} replace />;
  const head = (extra = null) => (
    <div className="ga-sticky-head">
      <PageHead
        crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Kế hoạch giáo dục ngày' }]}
        title={`Kế hoạch giáo dục ngày ${cls?.name || ''}`}
      />
      {extra && (
        <ResponsiveToolbar className="ga-year-toolbar" role="group" aria-label="Thao tác">
          <div className="ga-year-toolbar__group">{extra}</div>
        </ResponsiveToolbar>
      )}
    </div>
  );
  if (!cls || !yearPlan)
    return (
      <div className="page ga-page">
        {head()}
        <EmptyCard title={cls ? 'Kế hoạch giáo dục tổ của nhóm tuổi này chưa được ban hành' : 'Không tìm thấy lớp'} />
      </div>
    );
  const packages = semesterPackages
    .filter((p) => p.classId === classId && p.yearPlanId === yearPlan.id)
    .sort((a, b) => a.semesterNo - b.semesterNo);
  // Mặc định học kỳ đang diễn ra, chưa vào năm học thì học kỳ 1 (như trang Kế hoạch giáo dục chủ đề)
  const today = todayIso();
  const allThemesForHk = [...yearPlan.themes].filter((t) => t.start && t.end);
  const choices = semesterChoices(yearOption, allThemesForHk, packages);
  const current = [...choices].reverse().find((c) => c.deadline && c.deadline <= today) || choices[0];
  const hk = params.get('hk') || (current ? String(current.semesterNo) : '');
  const choice = choices.find((c) => String(c.semesterNo) === hk) || null;
  const rows = yearWeeks(yearPlan);
  const branch = ctx.branchPlan;
  const allThemes = [...yearPlan.themes].filter((t) => t.start && t.end).sort((a, b) => a.start.localeCompare(b.start));
  const themeIds = choice ? choice.themeIds : null;
  const viewer = !canComposeClassDocs;
  const visibleThemes = themeIds ? allThemes.filter((t) => themeIds.includes(String(t.id))) : allThemes;
  const themes = viewer
    ? visibleThemes.filter((theme) =>
        themeDossiers.some((d) => d.classId === classId && d.yearPlanId === yearPlan.id && String(d.themeId) === String(theme.id)),
      )
    : visibleThemes;
  const dayUrl = (ws) =>
    classPlanVersionPath(
      `/education/day-plans/${classId}?week=${ws}${params.get('review') === '1' ? '&review=1' : ''}`,
      ctx.superseded ? yearPlan.id : null,
    );
  const toggle = (id) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Thu gọn tất cả / Mở rộng tất cả: bên trái hàng nút, dùng chung mọi trang (Tiền 12/11/2026)
  const foldAll = themes.length > 0 && <FoldAllButton />;
  return (
    <div className="page ga-page">
      {head(foldAll)}
      {themes.length === 0 && <EmptyCard title="Chưa có chủ đề trong học kỳ" />}
      {themes.map((t) => {
        const ti = allThemes.indexOf(t);
        const dossier = themeDossiers.find((d) => d.yearPlanId === yearPlan.id && d.id === `ds_${classId}_${t.id}`) || null;
        const groups = themeBranchGroups(yearPlan, branch, t.id);
        const branchOf = (ws) => groups.find((g) => g.weeks.some((w) => w.start === ws));
        const themeRows = rows.filter((r) => r.theme.id === t.id);
        const review = dossier ? docReview('theme', dossier, ctx, user, eduConfig) : null;
        const teachingWeeks = themeRows.filter((r) => r.type === 'week');
        const samePlan = (doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id;
        const themeDoc = classThemePlans.find((doc) => samePlan(doc) && doc.themeId === t.id);
        const pending =
          canComposeClassDocs && (review?.can.send || review?.principalPublish) && !ctx.superseded
            ? prepareDayWeeks({
                weeks: teachingWeeks,
                weekPlans,
                dayPlans,
                classId,
                yearPlan,
                themeDoc,
                goals: themeGoalBlocks(yearPlan.domains, numberGoals(yearPlan.domains), t.id, themeDoc?.customTicks).flatMap(
                  (block) => block.goals,
                ),
              })
            : [];
        const beforeOpen = (action) => {
          if (action !== 'submit' && !(action === 'approve' && review.principalPublish)) return true;
          const { first } = daySectionProgress(teachingWeeks, [...dayPlans.filter(samePlan), ...pending]);
          if (!first) return true;
          reportIssue({ errorCode: EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY, details: { details: [first] } }, yearPlan, t.id, {
            openActivity: true,
          });
          return false;
        };
        const act = async (action, note, saved, extra) => {
          const out = await actOnClassDoc('dossier', dossier.id, { action, note, ...extra }, user, {
            version: saved?.dossierVersion ?? dossier.version,
            onError: (err) => {
              if (
                Number(err.errorCode) === EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY &&
                reportIssue(err, yearPlan, t.id, { openActivity: true })
              )
                return true;
              setSendErr((m) => ({ ...m, [t.id]: (err.details?.details || []).filter(Boolean) }));
            },
          });
          if (out) setSendErr((m) => ({ ...m, [t.id]: [] }));
          return out;
        };
        const errs = sendErr[t.id] || [];
        const goalErrs = errs.filter((x) => x.goalNo != null);
        const goalLabels = goalLabelsById(yearPlan.domains);
        const dayDoc = (ws) => dayPlans.find((d) => d.classId === classId && d.yearPlanId === yearPlan.id && d.weekStart === ws) || null;
        const savedWeek = (ws) => !!dayDoc(ws);
        // Người chỉ xem mà chủ đề chưa có kế hoạch ngày nào: ẩn cột Thao tác trống (Tiền 12/11/2026)
        const showActions = !viewer || themeRows.some((r) => r.type !== 'break' && savedWeek(r.start));
        // BE:EDU-118: gói học kỳ chưa ban hành ⇒ khóa Soạn giáo án ngày mới, bản đã lưu vẫn mở
        // EDU-13: chưa lưu kế hoạch giáo dục chủ đề thì chưa soạn được giáo án tuần/ngày của chủ đề
        const themeSaved = classThemePlans.some((p) => p.classId === classId && p.yearPlanId === yearPlan.id && p.themeId === t.id);
        const composeBlocked = viewer
          ? null
          : themeSaved
            ? dayComposeText(dossier, choices.find((c) => c.themeIds.includes(String(t.id)))?.semesterNo)
            : 'Bấm Soạn ở kế hoạch giáo dục chủ đề, nhập rồi Lưu trước khi soạn kế hoạch ngày.';
        return (
          <Card
            key={t.id}
            title={`Chủ đề ${ti + 1}: ${t.name}`}
            bodyClass={null}
            className="mt-16"
            collapsed={folded.has(t.id)}
            onToggle={() => toggle(t.id)}
            actions={
              <div className="row row--wrap row--middle gap-2">
                {/* Trạng thái riêng từng chủ đề: kế hoạch giáo dục ngày (giáo án ngày) đã ban hành chưa */}
                {dossier ? (
                  <>
                    <EduStatusBadge status={dossier.status} doc={dossier} />
                    <DeadlineBadge doc={dossier} />
                    {dossier.canRequestExtension && (
                      <RequestExtensionAction
                        title={`Đề nghị mở hạn: Kế hoạch giáo dục ngày ${t.name}`}
                        onRequest={(note, options) =>
                          requestExtension({ kind: 'dossier', docKey: dossier.id, version: dossier.version }, note, options)
                        }
                      />
                    )}
                  </>
                ) : (
                  !viewer && <DocAvailabilityBadge status="NOT_DRAFTED" />
                )}
                {/* Thẻ chủ đề chỉ để GV phụ trách chính gửi duyệt; duyệt/trả lại ở trang xem giáo án ngày, nơi thấy nội dung (EDU-93) */}
                {review && (review.can.send || (canComposeClassDocs && dossier.status === EDU_STATUS.DRAFT)) && (
                  <ReviewActions
                    name={`kế hoạch giáo dục ngày ${t.name}`}
                    sendTo={review.sendTo}
                    sendLabel="Gửi duyệt"
                    can={{ ...review.can, approve: review.principalPublish, reject: false }}
                    approveLabel={review.approveLabel}
                    approveAction={review.approveAction}
                    showSend={!review.principalPublish && canComposeClassDocs && dossier.status === EDU_STATUS.DRAFT}
                    // Kế hoạch giáo dục chủ đề chưa ban hành: không hiện dòng nhắc trên trang, bấm Gửi duyệt mới cảnh báo (Tiền 14/11/2026)
                    sendDisabledReason={BLOCKED_TEXT[dossier.blockedReason] || 'Chưa gửi được kế hoạch giáo dục ngày này'}
                    beforeOpen={beforeOpen}
                    unsaved={pending.length > 0}
                    onSave={() => savePreparedWeeks(pending, saveClassDoc, dossier.version)}
                    onAct={act}
                    variant="btn--outline-primary"
                    menu={{}}
                  />
                )}
              </div>
            }
          >
            <div className="card__body">
              {composeBlocked && themeRows.some((r) => r.type !== 'break' && !savedWeek(r.start)) && (
                <p className="muted text-sm" role="status">
                  {composeBlocked}
                </p>
              )}
              {goalErrs.length > 0 && (
                <p className="field__error" role="alert">
                  MT chưa được xếp vào ngày nào: {goalErrs.map((g) => labelOfGoal(goalLabels, g.goalId, g.goalNo)).join(', ')}
                </p>
              )}
              <DocTable className="ga-plan-table ga-goal-table ga-class-plan-table">
                <colgroup>
                  <col className="ga-col-main" />
                  <col className="ga-col-theme-time" />
                  {showActions && <col className="ga-col-theme-actions" />}
                </colgroup>
                <thead>
                  <tr>
                    <th>Nội dung</th>
                    <th>Thời gian</th>
                    {showActions && <th className="cell--actions ga-col-theme-actions">Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {themeRows.map((r) => {
                    if (r.type === 'break')
                      return (
                        <tr key={`b-${r.start}`}>
                          <td colSpan={showActions ? 3 : 2}>
                            <div className="ga-goal-table__pad muted">
                              Nghỉ: {r.label || 'Đợt nghỉ'} ({ddmm(r.start)} → {ddmm(r.end)})
                            </div>
                          </td>
                        </tr>
                      );
                    const g = branchOf(r.start);
                    const name = g?.name?.trim();
                    const saved = dayDoc(r.start);
                    // Chữ thống nhất với trang chủ đề: chưa có ⇒ Soạn, sửa được ⇒ Chỉnh sửa, chỉ xem ⇒ Xem (Tiền 14/11/2026)
                    const canEdit = saved
                      ? saved.permissions
                        ? saved.permissions.canEdit
                        : canComposeClassDocs && isEditableStatus(dossier?.status || 'DRAFT')
                      : !viewer;
                    const [Icon, label] = !saved ? [Plus, 'Soạn'] : canEdit ? [Pencil, 'Chỉnh sửa'] : [Eye, 'Xem'];
                    return (
                      <tr key={r.start}>
                        <td>
                          <div className={`ga-goal-table__pad ${name ? 'fw-600' : 'muted'}`}>
                            Nhánh {g?.no || '—'}: {name || 'chưa đặt tên'}
                          </div>
                        </td>
                        <td className="cell--fixed">
                          <div className="ga-goal-table__pad">
                            Tuần {r.no}: {ddmm(r.start)} → {ddmm(r.end)}
                            {saved && <div className="muted text-sm">{draftedDayCount(saved, r.offDays)} ngày đã soạn</div>}
                          </div>
                        </td>
                        {showActions && (
                          <td className="center cell--actions">
                            <div className="ga-goal-table__pad">
                              {!saved && composeBlocked ? (
                                <Button variant="outline-primary" size="sm" icon={Plus} disabledReason={composeBlocked}>
                                  Soạn
                                </Button>
                              ) : (
                                (saved || !viewer) && (
                                  <Link className="btn btn--outline-primary btn--sm" to={dayUrl(r.start)}>
                                    <Icon size={16} aria-hidden /> {label}
                                  </Link>
                                )
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </DocTable>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
