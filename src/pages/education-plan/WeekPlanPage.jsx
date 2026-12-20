import { teachingAccess } from '@/models/education-plan/teachingSlides.mjs';
import { adaptCalendar } from '@/models/education-plan/branchCalendar.mjs';
import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import ActivityCardEditor from '@/components/education-plan/ActivityCardEditor';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ClassFilterBar, docReview, ThemeBranchTabs, ThemeTitle } from '@/components/education-plan/planUi';
import { useSemesterProgress } from '@/components/education-plan/SemesterProgress';
import { CoverageTab } from '@/components/education-plan/CoverageTab';
import { DayWeekPicker, SemesterThemePicker, dayPlanTabPath, initialDayPlanTab } from '@/components/education-plan/ClassPlanPicker';
import { DossierProgress } from '@/components/education-plan/DossierProgress';
import { BlockedNotice, DeadlineBadge, RequestExtensionAction } from '@/components/education-plan/DeadlineWidgets';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { ChalkboardTeacher, Copy, FileDown, Save, X, Pencil, Trash2 } from '@/components/ui/icons';
import { EmptyCard, fmtDate, FoldAllButton, Notice, PageHead, EduStatusBadge } from '@/components/education-plan/eduUi';
import { beforePlanReview } from '@/models/education-plan/semesterPlacement.mjs';
import { missingYearLabels } from '@/models/education-plan/yearPlacement.mjs';
import { GoalLinks } from '@/components/education-plan/GoalLinks';
import { VersionHistory } from '@/components/education-plan/VersionHistory';
import { docLines } from '@/models/education-plan/planHistory.mjs';
import { useClassPlanContext } from '@/components/education-plan/planUi';
import { ActionsMenu, PlanErrorSummary, RejectedNotice, ReviewActions, ReviewHistory } from '@/components/education-plan/reviewUi';
import { themeRowOf } from '@/components/education-plan/ThemePlanBody';
import { goalLabelsById, labelOfGoal, numberGoals } from '@/models/education-plan/goalTable';
import { LoadingState } from '@/components/ui/States';
import { StatusPage } from '@/components/ui/StatusPage';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { useDocEditMode } from '@/hooks/education-plan/useDocEditMode';
import { prepareDayWeeks, savePreparedWeeks, seedTeachingDays } from '@/models/education-plan/dayLessonDraft.mjs';
import { useManualSave } from '@/hooks/education-plan/useManualSave';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { AGE_GROUPS, EDU_ERROR_CODE, EDU_STATUS, publishedDomainLabels } from '@/models/education-plan/educationPlanConstants';
import {
  DAY_SECTIONS,
  daySectionProgress,
  firstMissingActivity,
  WEEKDAY_LABELS,
  branchNumber,
  cardText,
  cardsOf,
  assignLine,
  cellKey,
  coverageOf,
  createBlocker,
  dayDraftFromWeek,
  dayGoalsOf,
  ddmm,
  emptyWeekPlan,
  isEditableStatus,
  lessonReuseFor,
  normalizeDay,
  normalizeTheme,
  themeCoverage,
  normalizeWeek,
  rowCell,
  semesterChoices,
  themeActivities,
  themeGoalBlocks,
  weekBaseOf,
  weekDiff,
  yearWeeks,
} from '@/models/education-plan/classPlan';
import { dayPlansFile, leaderNameOf } from '@/utils/education-plan/classPlanDoc';
import { DayTab, WeekTab } from '@/components/education-plan/WeekPlanBody';
import { DayResources } from '@/components/education-plan/DayResources';
import { FinishedThemeNote, SupersededNote, VersionCopyOffer, VersionFlagsPanel } from '@/components/education-plan/VersionWidgets';
import { useDocVersion } from '@/hooks/education-plan/useDocVersion';
import { checkFlag, classPlanVersionPath, dropReference, versionOf } from '@/models/education-plan/planVersions.mjs';
import DocPreviewModal from '@/components/education-plan/DocPreviewModal';
import { BLOCKED_TEXT, canEditDossierWeek, dayComposeText, dayKeyOf, deadlineToday } from '@/models/education-plan/deadline.mjs';
import { Button } from '@/components';

const DAY_FIELDS = ['days', 'dayGoals', 'dossierCards'];
// Phần kế hoạch tuần sửa được theo kế hoạch giáo dục ngày, lưu ở day.content.week (BE:EDU-79, research R1)
const WEEK_FIELDS = ['aims', 'prep', 'grid', 'picks', 'unlinked', 'corners'];
const without = (doc, keys) => Object.fromEntries(Object.entries(doc).filter(([k]) => !keys.includes(k)));
const only = (doc, keys) => Object.fromEntries(keys.filter((k) => doc?.[k] !== undefined).map((k) => [k, doc[k]]));

/**
 * Spec 003 (Q9): hai trang của một tuần — mode 'week' = Kế hoạch tuần (mục đích, chuẩn bị, bảng hoạt động Thứ 2–6),
 * mode 'days' = Giáo án ngày (5 kế hoạch ngày, mỗi ngày 4 mục + đánh giá trẻ trên ngày — spec 005). Mỗi phần theo trạng thái gói/hồ sơ chứa nó; gửi và
 * duyệt ở kế hoạch giáo dục chủ đề hoặc kế hoạch giáo dục ngày. review = đường dẫn duyệt cũ, chuyển sang trang tuần.
 */
export default function WeekPlanPage({ review = false, mode = 'week' }) {
  const { classId, weekStart } = useParams();
  const [query] = useSearchParams();
  if (review) return <WeekReviewRedirect />;
  return <WeekPlanInner key={`${classId}/${weekStart}/${mode}/${query.get('plan') || ''}`} mode={mode} />;
}

function WeekReviewRedirect() {
  const { classId, weekStart } = useParams();
  const ctx = useClassPlanContext(classId);
  if (ctx.loading) return <LoadingState />;
  const week = ctx.yearPlan ? yearWeeks(ctx.yearPlan).find((w) => w.type === 'week' && w.start === weekStart) : null;
  if (!week) return <StatusPage kind="404" title="Không tìm thấy tuần học này trong kế hoạch năm của lớp" />;
  return (
    <Navigate
      to={classPlanVersionPath(`/education/class/${classId}/weeks/${weekStart}`, ctx.superseded ? ctx.yearPlan.id : null)}
      replace
    />
  );
}

/**
 * dayPage (spec 004): trang Kế hoạch giáo dục ngày — chọn lớp/chủ đề/tuần trên trang, sửa tuần theo EDU-79,
 * gửi/duyệt kế hoạch giáo dục ngày (giáo án ngày) ngay trên trang.
 */
export function WeekPlanInner({
  mode,
  classId: classIdProp,
  weekStart: weekStartProp,
  dayPage = false,
  dayParams,
  submissionIssue,
  onSubmissionIssue,
  focusTarget,
  onFocused,
}) {
  const tabId = useId();
  const params = useParams();
  const classId = classIdProp ?? params.classId;
  const weekStart = weekStartProp ?? params.weekStart;
  const {
    user,
    overdueView,
    weekPlans,
    dayPlans,
    branchPlans,
    classThemePlans,
    themeDossiers,
    semesterPackages,
    yearOption,
    saveClassDoc,
    actOnClassDoc,
    requestExtension,
    toast,
    staff,
    eduConfig,
  } = useEducationPlan();
  const [confirmRevise, setConfirmRevise] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [preview, setPreview] = useState(null);
  // BE:EDU-96: khung Kiểm tra tiêu chí gửi duyệt
  const [cardFor, setCardFor] = useState(null);
  const [cardEdit, setCardEdit] = useState(null);
  // Tab tuần ở trang ngày đang sửa được theo kế hoạch giáo dục ngày (tính khi render, đọc lúc lưu)
  const weekEditableRef = useRef({ editable: false }).current;
  const ctx = useClassPlanContext(classId);
  const { cls, yearPlan, canComposeClassDocs } = ctx;
  const savedWeek = weekPlans.find((w) => w.classId === classId && w.yearPlanId === yearPlan?.id && w.weekStart === weekStart) || null;
  const savedDay = dayPlans.find((w) => w.classId === classId && w.yearPlanId === yearPlan?.id && w.weekStart === weekStart) || null;
  // Bản mock cũ chưa tách giáo án ngày: mọi thứ vẫn nằm ở giáo án tuần
  const split = dayPage || semesterPackages.length > 0 || dayPlans.length > 0 || themeDossiers.length > 0;
  const days = mode === 'days';
  const saved = split && days ? savedDay : savedWeek;
  const [editMode, setEditMode] = useDocEditMode(`${user?.id}:${dayPage ? 'day' : 'theme'}:${classId}`);
  const [input, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState(() => (days ? initialDayPlanTab(dayParams?.get('tab')) : 'week'));

  const weeks = useMemo(() => (yearPlan ? yearWeeks(yearPlan).filter((w) => w.type === 'week') : []), [yearPlan]);
  const idx = weeks.findIndex((w) => w.start === weekStart);
  const week = weeks[idx];
  const semester = semesterPackages.find(
    (p) => p.classId === classId && p.yearPlanId === yearPlan?.id && (p.themeIds || []).map(String).includes(String(week?.theme.id)),
  );
  const jump = focusTarget?.weekStart === weekStart ? focusTarget : null;
  useEffect(() => {
    if (jump) setTab(String(jump.index));
  }, [jump]);
  const [copying, setCopying] = useState(false);
  const version = useDocVersion('week', saved, ctx, weekPlans, { themeId: week?.theme.id, weekStart, weekNo: week?.no });
  // Nội dung sửa khi Nháp / Bị trả lại trên phiên bản hiện hành
  const coverageTab = dayPage && dayParams?.get('tab') === 'coverage';
  const canEditContent =
    !overdueView &&
    !ctx.superseded &&
    (saved?.permissions
      ? saved.permissions.canEdit
      : saved
        ? canComposeClassDocs && isEditableStatus(saved.status)
        : ctx.canCreate('week'));
  const contentEditable = canEditContent && !coverageTab;

  const themeDocOf = () =>
    classThemePlans.find((t) => t.classId === classId && t.yearPlanId === yearPlan?.id && t.themeId === week?.theme.id) || null;

  const themeDoc = themeDocOf();
  const blocks = useMemo(
    () => (week ? themeGoalBlocks(yearPlan.domains, numberGoals(yearPlan.domains), week.theme.id, themeDoc?.customTicks) : []),
    [yearPlan, week, themeDoc],
  );
  const goals = useMemo(() => blocks.flatMap((b) => b.goals), [blocks]);
  const showMissing = dayPage && canComposeClassDocs && !overdueView && canEditContent;
  const pending = useMemo(() => {
    if (!showMissing || !week || coverageTab) return [];
    return prepareDayWeeks({
      weeks: weeks.filter((item) => String(item.theme.id) === String(week.theme.id)),
      weekPlans,
      dayPlans,
      classId,
      yearPlan,
      themeDoc,
      goals,
      currentStart: weekStart,
    });
  }, [showMissing, week, coverageTab, weeks, weekPlans, dayPlans, classId, yearPlan, themeDoc, goals, weekStart]);

  // Khi đang gõ lịch tuần, luôn lấy nội dung mới nhất. Chỉ đưa phần tự điền vào
  // bản nhập khi giáo viên sửa ngày, tránh giữ lại chữ đầu tiên của tên hoạt động.
  const draft = useMemo(() => {
    if (!days || !contentEditable || !input || !week || input.weekStart !== week.start) return input;
    const cards = cardsOf(
      themeDoc,
      { cards: input.dossierCards },
      goals.map((g) => g.id),
    );
    return seedTeachingDays(input, week, goals, cards);
  }, [days, contentEditable, input, week, themeDoc, goals]);

  // Lưu tay (nút Lưu, Ctrl+S); rời trang khi chưa lưu thì hỏi
  const saver = useManualSave({
    doc: draft,
    enabled: contentEditable,
    save: async (doc) => {
      if (!split) return saveClassDoc('week', { ...doc, dayGoals: dayGoalsOf(doc) });
      if (!days) {
        const out = await saveClassDoc('week', without(doc, DAY_FIELDS));
        return out && { ...doc, ...out };
      }
      // EDU-79 (FR-016): kế hoạch tuần đi vào kế hoạch giáo dục ngày chỉ khi đã sửa so với bản theo kỳ
      const schedule = only(doc, WEEK_FIELDS);
      const edited =
        weekEditableRef.editable &&
        (JSON.stringify(schedule) !== JSON.stringify(only(semesterView(), WEEK_FIELDS)) || (doc.dossierCards || []).length > 0);
      const week = weekEditableRef.editable
        ? edited && { ...schedule, cards: doc.dossierCards || [], base: savedDay?.week?.base || weekBaseOf(savedWeek) }
        : savedDay?.week;
      const dayDoc = {
        id: savedDay?.id || dayKeyOf(doc.id),
        classId: doc.classId,
        yearPlanId: doc.yearPlanId,
        themeId: doc.themeId,
        weekStart: doc.weekStart,
        days: doc.days,
        dayGoals: dayGoalsOf(doc, cardsOf(themeDocOf(), { cards: doc.dossierCards })),
        ...(week ? { week } : {}),
        version: savedDay?.version,
      };
      const out = await saveClassDoc('day', dayDoc);
      return out && { ...doc, ...out };
    },
    onSaved: (same) => same && setDirty(false),
    backup: { userId: user?.id, key: `week:${classId}:${weekStart}${versionOf(yearPlan) > 1 ? `:${yearPlan.id}` : ''}` },
    onRestore: (doc) => {
      setDraft(doc);
      setDirty(true);
    },
  });

  const semesterProgress = useSemesterProgress({
    ctx,
    draft: saver.unsaved ? draft : null,
    pkg: dayPage ? null : semester,
    classId,
    themeId: week?.theme.id,
    weekStart,
    saver,
    editMode,
    onRevised: () => {
      setDirty(false);
      setEditMode(false);
    },
  });
  const guard = useLeaveGuard({
    when: contentEditable && saver.unsaved && (!dayPage || dirty),
    onSave: saver.save,
  });

  // Bản theo kỳ của tuần (để so phần sửa theo kế hoạch giáo dục ngày)
  const semesterView = () =>
    normalizeWeek({
      ...emptyWeekPlan({
        classId,
        yearPlanId: yearPlan?.id,
        weekStart,
        weekNo: week?.no,
        themeId: week?.theme.id,
        versionNo: versionOf(yearPlan),
      }),
      ...savedWeek,
    });
  useEffect(() => {
    if (dirty || !week) return;
    const blank = emptyWeekPlan({
      classId,
      yearPlanId: yearPlan.id,
      weekStart,
      weekNo: week.no,
      themeId: week.theme.id,
      versionNo: versionOf(yearPlan),
    });
    // Ghép kế hoạch tuần + giáo án ngày để bảng hoạt động và từng ngày cùng nối MT (EDU-16)
    const doc = split
      ? {
          // Bản BE thiếu trường (tài liệu soạn ngoài màn này) vẫn đủ khung từ bản trống
          ...blank,
          ...savedWeek,
          // Trang ngày: bản tuần đã sửa theo kế hoạch giáo dục ngày thay cho bản theo kỳ (EDU-79)
          ...(days && savedDay?.week ? only(savedDay.week, WEEK_FIELDS) : {}),
          ...(savedDay
            ? {
                days: savedDay.days?.length ? savedDay.days : blank.days,
                dayGoals: savedDay.dayGoals,
                dossierCards: savedDay.week?.cards || [],
              }
            : {}),
        }
      : { ...blank, ...saved };
    // Bản soạn theo bố cục cũ hiện đúng ở mẫu mới, không mất chữ (FR-007, FR-013)
    const normalized = normalizeWeek(doc);
    normalized.days = (normalized.days || []).map(normalizeDay);
    // FR-011, FR-025: bản xem phải khớp dữ liệu gửi duyệt. MT tự điền khi soạn là thay đổi cần lưu.
    saver.markClean(normalized);
    setDraft(normalized);
    // dirty: lưu xong phải nạp lại bản đã lưu để mang số phiên bản mới, nếu không lần lưu kế tiếp bị từ chối (409)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    saved?.id,
    saved?.version,
    saved?.dossierVersion,
    saved?.status,
    saved?.history?.length,
    savedWeek?.version,
    contentEditable,
    themeDoc?.version,
    week?.start,
    classId,
    dirty,
  ]);

  if (ctx.loading) return <LoadingState />;
  if (!cls || !yearPlan || !week) return <StatusPage kind="404" title="Không tìm thấy tuần học này trong kế hoạch năm của lớp" />;
  if (!canComposeClassDocs && !saved) return <StatusPage kind="404" title="Kế hoạch chưa được ban hành hoặc không thuộc phạm vi xem" />;
  if (!draft) return <LoadingState />;

  const editable = contentEditable && editMode;
  // Quyền sửa do BE quyết định (bản chưa ban hành sửa được cả tuần đã tới sau khi mở hạn); FE không tự khóa theo ngày
  const sharedEditable = editable;
  const dayEditable = () => editable;
  // Chép giáo án tuần cũ sang phiên bản mới (BE:EDU-26), lưu ngay thành Nháp để sửa ô đỏ
  const copyOld = async () => {
    setCopying(true);
    const doc = await saveClassDoc('week', version.copy());
    setCopying(false);
    if (doc) toast('Đã chép kế hoạch tuần cũ. Sửa các ô đỏ trước khi gửi duyệt kế hoạch giáo dục ngày.');
  };
  const fromTemplate = () => setDirty(true);
  // Bỏ cờ đang sửa thì trang nạp lại bản đã lưu (bỏ thay đổi khi chọn "Không lưu")
  const stopEditing = () => {
    setDirty(false);
    setEditMode(false);
  };
  const flagEdit = (fn) => update((d) => fn(d));
  const containerKey = saved?.containerKey || savedWeek?.containerKey;
  const container =
    [...semesterPackages, ...themeDossiers].find((d) => d.id === (days ? `ds_${classId}_${week.theme.id}` : containerKey)) || null;
  // BE:EDU-14 (Tiền 30/11/2026): lớp chưa lưu lịch nhánh thì tên nhánh lấy từ kế hoạch tổ (ctx.branchPlan đã dựng sẵn)
  const branch = branchPlans.find((b) => b.classId === classId && b.yearPlanId === yearPlan.id) || ctx.branchPlan;
  const branchName = branch?.names?.[weekStart] || '';
  // BE EDU-111 (9): ghi chú tuần nhập ở trang Dự kiến, chỉ đọc ở đây, không vào bản in
  const weekNote = (branch ? adaptCalendar(branch, yearPlan).notes?.[weekStart] : '')?.trim() || '';
  const pageTitle = dayPage
    ? `Kế hoạch giáo dục ngày ${cls.name}`
    : days
      ? `Kế hoạch giáo dục ngày tuần ${week.no}`
      : `Kế hoạch tuần ${week.no}`;
  const planPath = (path) => classPlanVersionPath(path, ctx.superseded ? yearPlan.id : null);
  const crumbs = dayPage
    ? [{ label: 'Kế hoạch giáo dục' }, { label: 'Kế hoạch giáo dục ngày', to: planPath(`/education/day-plans/${classId}`) }]
    : [{ label: 'Kế hoạch giáo dục' }, { label: 'Kế hoạch giáo dục chủ đề' }, { label: pageTitle }];
  // Spec 004: kế hoạch giáo dục ngày = giáo án ngày; kế hoạch tuần thuộc kế hoạch giáo dục chủ đề
  const dossier = themeDossiers.find((d) => d.yearPlanId === yearPlan.id && d.id === `ds_${classId}_${week.theme.id}`) || null;
  // EDU-79: bản tuần trong hồ sơ ngày dùng hạn của chính hồ sơ đó.
  weekEditableRef.editable = dayPage && editable && canEditDossierWeek(dossier, week.theme.start, deadlineToday());
  const weekApproved = savedWeek?.status === EDU_STATUS.APPROVED;
  const headDoc = dayPage ? dossier : semester;
  const dayDocs = dayPage ? dayPlans.filter((doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id) : [];
  const themeWeeks = weeks.filter((item) => String(item.theme.id) === String(week.theme.id));
  const progress = showMissing ? daySectionProgress(themeWeeks, [...dayDocs, ...pending], coverageTab ? null : draft) : null;
  const planPicker = dayPage ? (
    <DayWeekPicker ctx={ctx} classId={classId} week={week} weeks={weeks} plans={dayPlans} params={dayParams} onGo={guard.leave} />
  ) : (
    <SemesterThemePicker
      ctx={ctx}
      semester={semester}
      classId={classId}
      themeId={week.theme.id}
      plans={classThemePlans}
      onGo={guard.leave}
    />
  );
  if (coverageTab) {
    const canOpen = (start) =>
      (canComposeClassDocs && !ctx.superseded) ||
      dayPlans.some((doc) => doc.classId === classId && doc.yearPlanId === yearPlan.id && doc.weekStart === start);
    return (
      <div className="page ga-page ga-class-editor">
        <div className="ga-sticky-head">
          <PageHead crumbs={crumbs} title={pageTitle} />
          {planPicker}
          <ThemeTitle yearPlan={yearPlan} theme={week.theme} />
        </div>
        <CoverageTab
          {...themeCoverage({
            weeks: themeWeeks.map((item, index) => ({ ...item, no: index + 1 })),
            weekPlans,
            dayPlans,
            classId,
            yearPlanId: yearPlan.id,
            canComposeClassDocs,
            themeDoc,
            blocks,
          })}
          blocks={blocks}
          domainLabels={publishedDomainLabels(themeDoc)}
          contentsOf={(g) => themeRowOf(themeDoc, g).contents}
          canOpen={canOpen}
          onOpen={(start, day) => guard.leave(dayPlanTabPath(classId, start, dayParams, ctx.superseded ? yearPlan.id : null, 'week', day))}
        />
      </div>
    );
  }
  const dossierAct = async (action, note, savedDoc, extra) => {
    const out = await actOnClassDoc('dossier', dossier.id, { action, note, ...extra }, user, {
      version: savedDoc?.dossierVersion ?? dossier.version,
      onError: (err) => {
        if (action === 'submit' || action === 'principal_publish') {
          const code = Number(err.errorCode);
          if (code === EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY) {
            // Máy chủ có thể phát hiện mục thiếu sau bước kiểm tra tại trang.
            const serverMissing = err.details?.details?.find?.((item) => firstMissingActivity(themeWeeks, [item]));
            onSubmissionIssue?.({ errorCode: code, serverMissing, version: savedDoc?.dossierVersion ?? dossier.version });
            return !!(progress?.first || serverMissing);
          }
          onSubmissionIssue?.(err);
          if (code === EDU_ERROR_CODE.WEEKLY_LESSONS_MISSING)
            return themeWeeks.some((w) => !dayDocs.some((doc) => doc.weekStart === w.start));
          return Array.isArray(err.details?.details) && err.details.details.some((item) => item?.goalNo != null);
        }
      },
    });
    if (out) onSubmissionIssue?.(null);
    return out;
  };
  // EDU-93: người đúng lượt duyệt kế hoạch giáo dục ngày ngay tại trang xem giáo án ngày (thấy nội dung mới duyệt); quyền do BE trả
  const dossierPerm = dayPage && dossier?.status === EDU_STATUS.REVIEW ? dossier.permissions : null;
  const dossierCan = dossierPerm && {
    approve: !!(dossierPerm.canApprove ?? dossierPerm.canIssue),
    reject: !!(dossierPerm.canReject ?? dossierPerm.canReturn),
  };
  const reviewTurn = !!dossierCan && (dossierCan.approve || dossierCan.reject);
  // Gửi duyệt kế hoạch giáo dục ngày của cả chủ đề (cùng đơn vị với trang danh sách); BE trả quyền và lỗi mục thiếu
  const dossierReview = dayPage && dossier ? docReview('theme', dossier, ctx, user, eduConfig) : null;
  const canSendDossier = !!dossierReview && (dossierReview.can.send || (canComposeClassDocs && dossier.status === EDU_STATUS.DRAFT));
  const lastReviewStep = dossier?.review?.roles?.at(-1) === dossier?.review?.waitingRole;
  const details = Array.isArray(submissionIssue?.details?.details) ? submissionIssue.details.details : [];
  const goalErr = details.filter((item) => item?.goalNo != null);
  const serverMissing = !saver.unsaved && submissionIssue?.version === dossier?.version && submissionIssue?.serverMissing;
  const firstEmpty = Number(submissionIssue?.errorCode) === EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY && (progress?.first || serverMissing);
  const missingLocation = firstEmpty && firstMissingActivity(themeWeeks, [firstEmpty]);
  const missingWeekReason = {
    [EDU_ERROR_CODE.BRANCH_WEEKS_UNNAMED]: { label: 'Thiếu tên chủ đề nhánh', missing: (start) => !branch?.names?.[start]?.trim() },
    [EDU_ERROR_CODE.WEEKLY_LESSONS_MISSING]: {
      label: 'Thiếu kế hoạch giáo dục ngày',
      missing: (start) => !dayDocs.some((doc) => doc.weekStart === start),
    },
  }[Number(submissionIssue?.errorCode)];
  const missingWeeks = missingWeekReason
    ? weeks.filter((item) => item.theme.id === week.theme.id && missingWeekReason.missing(item.start)).map((item) => item.start)
    : [];
  // Trang chi tiết không có hàng lọc (chỉ trang danh sách có); chỉ giữ thẻ tên chủ đề và tab nếu có
  const dayFilter = (footer = null) => <ClassFilterBar filters={false} footer={footer} />;
  const dayPicker = dayFilter();
  // Hàng tab của chủ đề: Kế hoạch chủ đề rồi các chủ đề nhánh (qua guard để hỏi khi còn thay đổi chưa lưu)
  const themeWeekTabs = (
    <ThemeBranchTabs
      yearPlan={yearPlan}
      branchDoc={branch}
      themeId={week.theme.id}
      classId={classId}
      current={weekStart}
      onGo={guard.leave}
    />
  );
  // Mở thẳng đường dẫn khi chưa tới bước này: không hiện biểu mẫu, chỉ ra bước còn thiếu
  const namedBranches = branch ? [branch] : branchPlans;
  const composeBlocked =
    dayPage && !saved
      ? dayComposeText(
          dossier,
          semester?.semesterNo ??
            semesterChoices(yearOption, [week.theme], []).find((s) => s.themeIds.includes(String(week.theme.id)))?.semesterNo,
        )
      : null;
  const lock =
    !saved &&
    (createBlocker(
      'week',
      { classId, yearPlanId: yearPlan.id, themeId: week.theme.id, weekStart: week.start },
      { branchPlans: namedBranches, classThemePlans, yearPlan },
    ) ||
      (composeBlocked && { need: 'semester', message: composeBlocked }));
  if (lock) {
    return (
      <div className="page ga-page ga-class-editor">
        <div className="ga-sticky-head">
          <PageHead crumbs={crumbs} title={pageTitle} />
          {planPicker}
          {/* Trang tuần trống vẫn giữ hàng tab của chủ đề để sang tab khác (Tiền 06/12/2026) */}
          {dayPage
            ? dayPicker
            : dayFilter(
                <>
                  <ThemeTitle yearPlan={yearPlan} theme={week.theme} />
                  {themeWeekTabs}
                </>,
              )}
        </div>
        <EmptyCard
          title={dayPage ? 'Chưa có kế hoạch giáo dục ngày của tuần này' : 'Chưa có kế hoạch tuần này'}
          desc={lock.message}
          action={
            lock.need === 'branch' ? (
              <Link className="btn btn--outline-primary btn--sm" to={`/education/branches/${classId}`}>
                Đặt tên nhánh
              </Link>
            ) : (
              lock.need === 'theme' && (
                <Link className="btn btn--outline-primary btn--sm" to={`/education/class/${classId}/themes/${week.theme.id}`}>
                  Mở kế hoạch chủ đề
                </Link>
              )
            )
          }
        />
      </div>
    );
  }
  const update = (fn) => {
    setDraft((previous) => {
      const source = days && tab !== 'week' && previous === input ? draft : previous;
      return fn(structuredClone(source));
    });
    setDirty(true);
  };
  // Gợi ý hoạt động = thẻ của kế hoạch chủ đề (+ thẻ bổ sung theo kế hoạch giáo dục ngày); MT của từng ngày giải theo thẻ (EDU-78)
  const dossierWeek = { cards: draft.dossierCards || [] };
  const activities = themeActivities(blocks, themeDoc, dossierWeek);
  const cards = cardsOf(
    themeDoc,
    dossierWeek,
    goals.map((g) => g.id),
  );
  // FR-022: dòng tổng (tuần này + cả chủ đề); tuần khác: bản sửa theo hồ sơ (người soạn) hoặc bản hiệu lực
  const docOfWeek = (w) => {
    if (w.start === weekStart) return draft;
    const wp = weekPlans.find((x) => x.classId === classId && x.yearPlanId === yearPlan.id && x.weekStart === w.start) || null;
    const dp = dayPlans.find((x) => x.classId === classId && x.yearPlanId === yearPlan.id && x.weekStart === w.start) || null;
    return dp?.week && (canComposeClassDocs || dp.effectiveWeek === 'dossier') ? { ...wp, ...dp.week } : wp;
  };
  const summary = {
    week: coverageOf(goals, cards, [{ start: week.start, offDays: week.offDays, doc: draft }]),
    theme: coverageOf(
      goals,
      [
        ...cards,
        ...dayDocs
          .filter((d) => d.weekStart !== weekStart && d.themeId === week.theme.id && (canComposeClassDocs || d.effectiveWeek === 'dossier'))
          .flatMap((d) => d.week?.cards || []),
      ],
      weeks.filter((w) => w.theme.id === week.theme.id).map((w) => ({ start: w.start, offDays: w.offDays, doc: docOfWeek(w) })),
    ),
  };
  // FR-014: "Tạo thẻ từ hoạt động này" — kế hoạch chủ đề còn sửa được thì thêm thẻ vào đó (lưu chủ đề trước); đang sửa tuần
  // theo kế hoạch giáo dục ngày thì thẻ lưu kèm bản tuần của hồ sơ, nhãn "bổ sung theo kế hoạch giáo dục ngày"
  const dossierMode = dayPage && weekEditableRef.editable;
  // Thẻ mới gán cho đúng dòng vừa bấm (Tiền 08/12/2026), giữ chữ cô viết và các dòng khác của ô; replace = lượt xếp cũ (thẻ đã mất)
  const placeCard = (r, day, card, line, replace = null) =>
    update((d) => {
      const key = cellKey(r.key, day);
      if (dossierMode) d.dossierCards = [...(d.dossierCards || []), card];
      const pick = { id: card.id, cardId: card.id, goalIds: card.goalIds, text: cardText(card) };
      const kept = (d.picks?.[key] || []).filter((p) => (p.cardId ?? p.id) !== replace);
      d.picks = { ...(d.picks || {}), [key]: assignLine(kept, line, pick) };
      d.grid[r.key] ||= rowCell(d, r);
      return d;
    });
  const createCard = async (card) => {
    const { r, day, text, replace } = cardFor;
    setCardFor(null);
    if (dossierMode) return placeCard(r, day, card, text, replace);
    if (!themeDoc?.permissions?.canEdit) return toast('Kế hoạch chủ đề đã khóa, chưa thêm được hoạt động', 'warn');
    const out = await saveClassDoc('theme', {
      ...themeDoc,
      activities: [
        ...normalizeTheme(
          themeDoc,
          goals.map((g) => g.id),
        ),
        card,
      ],
    });
    if (out) placeCard(r, day, card, text, replace);
  };
  // Gắn MT cho thẻ đang chọn ở một dòng (Tiền 08/12/2026): thẻ bổ sung của hồ sơ sửa trong bản tuần, thẻ chủ đề lưu vào kế hoạch
  // chủ đề; thẻ không còn ⇒ tạo thẻ mới từ chữ của dòng, thay lượt xếp cũ
  const editCard = (r, day, pick, line) => {
    const id = pick.cardId ?? pick.id;
    const card = cards.find((c) => c.id === id);
    if (card) setCardEdit(card);
    else setCardFor({ r, day, text: line, replace: id });
  };
  const saveCardEdit = async (card) => {
    setCardEdit(null);
    if ((draft.dossierCards || []).some((c) => c.id === card.id))
      return update((d) => ((d.dossierCards = d.dossierCards.map((c) => (c.id === card.id ? card : c))), d));
    if (!themeDoc?.permissions?.canEdit) return toast('Kế hoạch chủ đề đã khóa, chưa gán được mục tiêu', 'warn');
    const list = normalizeTheme(
      themeDoc,
      goals.map((g) => g.id),
    );
    await saveClassDoc('theme', { ...themeDoc, activities: list.map((c) => (c.id === card.id ? card : c)) });
  };
  // FR-017: người duyệt và người soạn đều thấy từng ô khác bản theo kỳ.
  const dayWeekNow = dayPage && savedDay?.week ? savedDay.week : null;
  const changedCells = dayPage && (dayWeekNow || weekEditableRef.editable) ? new Set(weekDiff(semesterView(), draft)) : null;
  const prevWeekDoc = weeks[idx - 1]
    ? weekPlans.find((w) => w.classId === classId && w.yearPlanId === yearPlan.id && w.weekStart === weeks[idx - 1].start) || null
    : null;
  const day = tab === 'week' ? -1 : Number(tab);
  // Tab Kế hoạch tuần: bản cũ chưa tách giáo án ngày, hoặc trang Kế hoạch giáo dục ngày (chỉ xem, làm căn cứ soạn ngày)
  const showWeekTab = !split || dayPage;
  const branchNo = branchNumber(yearPlan, weekStart, branch);
  const exportArgs = {
    doc: draft,
    issuedDoc: saved,
    week,
    cls,
    branchNo,
    branchName,
    leaderName: leaderNameOf(staff, cls.ageGroupId, yearPlan?.schoolYear),
  };

  // Mục của nút "Thao tác" ở trang ngày; Xuất file là nút riêng ở góc phải ngoài cùng (Tiền 18/11/2026)
  const teaching = teachingAccess(savedDay, day >= 0 ? draft.days[day]?.date : null, ctx.legacyDayAuthor);
  const pageTools = dayPage
    ? [
        // Dạy học / trình chiếu chỉ theo từng ngày (Tiền 12/11/2026), dùng học liệu của kế hoạch giáo dục ngày (BE:EDU-81)
        ...(teaching.visible
          ? [
              {
                label: teaching.allowed ? 'Dạy học ngày này' : 'Dạy học ngày này (chỉ người soạn)',
                icon: ChalkboardTeacher,
                disabled: !teaching.allowed,
                onClick: () =>
                  guard.leave(
                    planPath(
                      `/education/class/${classId}/themes/${week.theme.id}/teach?week=${encodeURIComponent(weekStart)}&date=${encodeURIComponent(draft.days[day].date)}`,
                    ),
                  ),
              },
            ]
          : []),
        ...(dossier?.canRevise ? [{ label: 'Tạo phiên bản điều chỉnh', icon: Copy, onClick: () => setConfirmRevise(true) }] : []),
      ]
    : [];

  const moveTab = (event) => {
    const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]')];
    const current = tabs.indexOf(event.target);
    if (current < 0) return;
    const nextTab = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (nextTab === undefined) return;
    event.preventDefault();
    setTab(!showWeekTab ? String(nextTab) : nextTab === 0 ? 'week' : String(nextTab - 1));
    tabs[nextTab].focus({ preventScroll: true });
  };

  // EDU-80: chỉ hồ sơ của chủ đề bắt đầu muộn nhất kiểm độ phủ cả năm.
  const checkYear = () => {
    if (yearPlan.themes.some((t) => t.start > week.theme.start)) return [];
    const inPlan = (x) => x.classId === classId && x.yearPlanId === yearPlan.id;
    return missingYearLabels({
      domains: yearPlan.domains,
      rows: weeks,
      classId,
      planId: yearPlan.id,
      draftThemeId: week.theme.id,
      dayPlans: [
        ...dayDocs.filter((d) => d.weekStart !== weekStart),
        {
          classId,
          yearPlanId: yearPlan.id,
          themeId: week.theme.id,
          weekStart,
          week: { ...draft, cards: draft.dossierCards || [] },
        },
      ],
      source: {
        theme: (id) => classThemePlans.find((d) => inPlan(d) && d.themeId === id),
        week: (start) => weekPlans.find((d) => inPlan(d) && d.weekStart === start),
      },
    });
  };
  const beforeSend = (action) =>
    beforePlanReview(action, dossierReview.principalPublish, {
      missing: progress?.first,
      unplaced: summary.theme.missing,
      checkYear,
      report: (kind) => {
        if (kind === 'missing') onSubmissionIssue({ errorCode: EDU_ERROR_CODE.DAY_PLAN_SECTION_EMPTY });
        else onSubmissionIssue({ placement: kind });
      },
    });
  const yearIssues = submissionIssue?.placement === 'year' ? checkYear() : [];
  const openMissing = () => {
    const focus = () =>
      onSubmissionIssue(
        {
          ...submissionIssue,
          details: { details: [firstEmpty] },
        },
        { openActivity: true },
      );
    if (missingLocation.weekStart === weekStart) focus();
    else guard.leave(focus);
  };
  const weekHead = (
    <>
      {/* Tên chủ đề nhánh nằm chung thẻ với tab tuần / ngày (Tiền 04/11) */}
      <div className="card__body">
        <div>
          <div className="ga-week-hero__label">
            Chủ đề nhánh {branchNo} · Tuần {week.no} của năm học
          </div>
          <div className={`ga-week-hero__name ${branchName ? '' : 'muted'}`}>{branchName || 'Chưa đặt tên chủ đề nhánh'}</div>
          <div className="ga-week-hero__meta">
            Chủ đề: {week.theme.name} · {fmtDate(week.start)} → {fmtDate(week.end)}
          </div>
          {weekNote && <div className="ga-week-hero__meta">Ghi chú tuần: {weekNote}</div>}
        </div>
      </div>
      {(days || !split) && (
        <div className="tabs ga-class-tabs" role="tablist" aria-label="Kế hoạch tuần và ngày" onKeyDown={moveTab}>
          {showWeekTab && (
            <button
              type="button"
              role="tab"
              id={`${tabId}-week`}
              aria-controls={`${tabId}-panel-week`}
              tabIndex={tab === 'week' ? 0 : -1}
              aria-selected={tab === 'week'}
              className={`tab ${tab === 'week' ? 'tab--active' : ''}`}
              onClick={() => setTab('week')}
            >
              Kế hoạch tuần
            </button>
          )}
          {draft.days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              role="tab"
              id={`${tabId}-${i}`}
              aria-controls={`${tabId}-panel-${i}`}
              tabIndex={tab === String(i) ? 0 : -1}
              aria-selected={tab === String(i)}
              className={`tab ${tab === String(i) ? 'tab--active' : ''}`}
              onClick={() => setTab(String(i))}
            >
              {WEEKDAY_LABELS[i]}
              <span className="ga-class-tab__sep"> · </span>
              <span className="ga-class-tab__date">
                {ddmm(d.date)}
                {week?.offDays?.[i] ? ' · Nghỉ' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className="page ga-page ga-class-editor">
      <div className="ga-sticky-head">
        <PageHead crumbs={crumbs} title={pageTitle} />
        <ResponsiveToolbar className="ga-year-toolbar" role="group" aria-label="Thao tác kế hoạch tuần">
          <div className="ga-year-toolbar__group">
            {/* Trạng thái, hạn ở đầu trang: trang ngày theo hồ sơ chủ đề, trang tuần theo học kỳ (Tiền 28/11/2026) */}
            {headDoc && !headDoc.unreleased && (
              <>
                <EduStatusBadge status={headDoc.status} doc={headDoc} />
                <DeadlineBadge doc={headDoc} />
              </>
            )}
            {!overdueView && <FoldAllButton />}
            {/* Lấy / gợi ý của ngày nằm trong card I của ngày (Tiền 18/11/2026) */}
            {/* Trả lại ở trái; Duyệt/Ban hành ở phải, luôn là nút riêng (Tiền 18/11/2026) */}
            {!overdueView && dayPage && reviewTurn && (
              <ReviewActions name={`kế hoạch giáo dục ngày ${week.theme.name}`} can={{ reject: dossierCan.reject }} onAct={dossierAct} />
            )}
          </div>
          {!overdueView && (
            <div className="ga-year-toolbar__group ga-year-toolbar__group--end">
              {dayPage && (
                <>
                  {/* BE:EDU-116 — chỉ người tạo phiên bản điều chỉnh, quyền do BE trả; cùng kiểu nút với kế hoạch năm học */}
                  {dossier?.canDiscardRevision && (
                    <Button variant="outline-danger" size="sm" icon={Trash2} onClick={() => setConfirmDiscard(true)}>
                      Xóa phiên bản điều chỉnh
                    </Button>
                  )}
                  <ActionsMenu items={pageTools} />
                  {reviewTurn && (
                    <ReviewActions
                      name={`kế hoạch giáo dục ngày ${week.theme.name}`}
                      approveLabel={lastReviewStep ? 'Ban hành' : 'Duyệt'}
                      can={{ approve: dossierCan.approve }}
                      onAct={dossierAct}
                      variant="btn--outline-primary"
                    />
                  )}
                </>
              )}
              {contentEditable && !editMode && (
                <Button variant="outline-primary" size="sm" icon={Pencil} data-close-toolbar onClick={() => setEditMode(true)}>
                  {saved ? 'Chỉnh sửa' : 'Soạn'}
                </Button>
              )}
              {editable && (
                <>
                  <p className="muted text-sm ga-year-save-status" aria-live="polite">
                    {saver.label}
                  </p>
                  <VersionHistory
                    drafts={saver.drafts}
                    saved={saver.cleanDoc()}
                    current={draft}
                    unsaved={saver.unsaved}
                    linesOf={docLines}
                    onUse={(entry) => (entry ? saver.restoreDraft(entry) : saver.restoreSaved())}
                  />
                  {/* Hủy về chế độ xem, còn thay đổi chưa lưu thì hỏi (Tiền 28/11/2026) */}
                  <Button variant="outline-primary" size="sm" disabled={saver.saving} onClick={() => guard.leave(stopEditing)}>
                    <X size={16} aria-hidden /> Hủy
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={saver.save}
                    disabled={saver.saving || (!saver.unsaved && !saver.error)}
                    title="Lưu (Ctrl+S)"
                  >
                    <Save size={16} aria-hidden /> Lưu
                  </Button>
                </>
              )}
              {dayPage && !dossier?.unreleased && dossier?.canRequestExtension && (
                <RequestExtensionAction
                  key={dossier.id}
                  title={`Đề nghị mở hạn: Kế hoạch giáo dục ngày ${week.theme.name}`}
                  onRequest={(note, options) =>
                    requestExtension({ kind: 'dossier', docKey: dossier.id, version: dossier.version }, note, options)
                  }
                />
              )}
              {canSendDossier && (
                <ReviewActions
                  name={`kế hoạch giáo dục ngày ${week.theme.name}`}
                  sendTo={dossierReview.sendTo}
                  beforeOpen={beforeSend}
                  onSendBlocked={(blocked) => onSubmissionIssue({ blocked, reason: dossier.blockedReason })}
                  sendLabel="Gửi duyệt"
                  can={{ ...dossierReview.can, approve: dossierReview.principalPublish, reject: false }}
                  approveLabel={dossierReview.approveLabel}
                  approveAction={dossierReview.approveAction}
                  showSend={!dossierReview.principalPublish && canComposeClassDocs && dossier.status === EDU_STATUS.DRAFT}
                  sendDisabledReason={BLOCKED_TEXT[dossier.blockedReason] || 'Chưa gửi được kế hoạch giáo dục ngày này'}
                  unsaved={saver.unsaved || pending.length > 0}
                  onSave={async () => {
                    const current = saver.unsaved ? await saver.save() : true;
                    if (!current) return false;
                    return savePreparedWeeks(pending, saveClassDoc, current.dossierVersion ?? dossier.version);
                  }}
                  onAct={dossierAct}
                  variant="btn--outline-primary"
                  menu={{}}
                />
              )}
              {semesterProgress.actions}
              {/* EDU-90: xuất file theo vai trò người tạo, BE trả cờ; luôn ở góc phải ngoài cùng (Tiền 18/11/2026) */}
              {dayPage && saved?.permissions?.canExport !== false && (
                <Button variant="outline-primary" size="sm" icon={FileDown} onClick={() => setPreview(dayPlansFile(exportArgs))}>
                  Xuất file
                </Button>
              )}
              {preview && <DocPreviewModal file={preview} onClose={() => setPreview(null)} />}
            </div>
          )}
        </ResponsiveToolbar>
        {planPicker}
        {dayPage && dayFilter(weekHead)}
        {/* Trang Kế hoạch tuần (Kế hoạch giáo dục chủ đề): thẻ tên chủ đề nhánh ở đầu trang như trang ngày, tab sang các tuần
            khác của cùng chủ đề (Tiền 12/11/2026) */}
        {!dayPage &&
          dayFilter(
            <>
              {weekHead}
              {split && !days && themeWeekTabs}
            </>,
          )}
        {/* Thanh thao tác như màn Kế hoạch năm học: nút cỡ nhỏ viền xanh, nhóm lưu/xuất bên phải (Tiền 05/11) */}
      </div>
      {semesterProgress.progress}
      {missingLocation && (
        <PlanErrorSummary>
          Chưa gửi duyệt được.{' '}
          <Button variant="link" onClick={openMissing}>
            Tuần {themeWeeks.findIndex((w) => w.start === missingLocation.weekStart) + 1} · {WEEKDAY_LABELS[missingLocation.index]}{' '}
            {ddmm(firstEmpty.date)} · {DAY_SECTIONS.find((s) => s.key === firstEmpty.section).label.replace(/^\d+\. /, '')}
          </Button>{' '}
          chưa có nội dung.
        </PlanErrorSummary>
      )}
      {submissionIssue?.blocked && canSendDossier && !dossierReview.can.send && submissionIssue.reason === dossier.blockedReason && (
        <PlanErrorSummary>{submissionIssue.blocked}</PlanErrorSummary>
      )}
      {yearIssues.length > 0 && <PlanErrorSummary>Năm học còn mục tiêu chưa được xếp: {yearIssues.join(', ')}.</PlanErrorSummary>}
      {((submissionIssue?.placement === 'theme' && summary.theme.missing.length > 0) || goalErr.length > 0) && (
        <PlanErrorSummary>
          MT chưa được xếp vào ngày nào:{' '}
          <GoalLinks
            goals={
              goalErr.length
                ? goalErr.map(
                    (g) =>
                      goals.find((x) => String(x.id) === String(g.goalId)) || {
                        id: g.goalId,
                        label: labelOfGoal(goalLabelsById(yearPlan.domains), g.goalId, g.goalNo),
                      },
                  )
                : summary.theme.missing
            }
          />
        </PlanErrorSummary>
      )}
      {dayPage && missingWeeks.length > 0 && (
        <DossierProgress
          classId={classId}
          themeId={week.theme.id}
          weekStart={weekStart}
          missingWeeks={missingWeeks}
          missingWeekLabel={missingWeekReason?.label}
        />
      )}
      {canComposeClassDocs && (
        <SupersededNote doc={saved || (ctx.superseded ? { superseded: true, yearPlanVersion: versionOf(yearPlan) } : null)} />
      )}
      {canComposeClassDocs && !saved && version.finished && <FinishedThemeNote />}
      {!saved && !version.finished && version.prevDoc && !dirty && (
        <VersionCopyOffer
          plan={yearPlan}
          previous={ctx.previousPlan}
          prevDoc={version.prevDoc}
          canCreate={sharedEditable}
          busy={copying}
          onTemplate={fromTemplate}
          onCopy={copyOld}
        />
      )}
      <VersionFlagsPanel
        flags={version.flags}
        doc={draft}
        editable={editable}
        onCheck={(f) => flagEdit((d) => checkFlag(d, f))}
        onDrop={(f) => flagEdit((d) => dropReference('week', d, f))}
      />
      <RejectedNotice
        status={(dayPage ? dossier : container || themeDoc)?.status}
        history={(dayPage ? dossier : container || themeDoc)?.history}
      />
      {/* Kế hoạch giáo dục chủ đề chưa ban hành: không hiện dòng nhắc, bấm Gửi duyệt ở trang danh sách mới cảnh báo (Tiền 14/11/2026) */}
      {dayPage && dossier && dossier.blockedReason !== 'SEMESTER_NOT_RELEASED' && (
        <BlockedNotice doc={dossier} author={canComposeClassDocs} />
      )}
      {/* Mỗi phần lớn là một thẻ thu gọn được, như các trang khác của kế hoạch giáo dục (Tiền 11/11/2026) */}
      <div className="stack mt-16" role="tabpanel" id={`${tabId}-panel-${tab}`} aria-labelledby={`${tabId}-${tab}`}>
        {day < 0 && dayPage ? (
          // Bản tuần trong hồ sơ ngày tách khỏi bản đã ban hành theo kỳ (EDU-79).
          <>
            {/* Trạng thái duyệt của hồ sơ đã ở thanh thao tác; tab tuần chỉ báo bằng chữ khi kế hoạch tuần chưa duyệt / chưa soạn */}
            {!savedWeek && <p className="muted text-sm">Chưa soạn kế hoạch tuần.</p>}
            {/* Đã báo kế hoạch giáo dục chủ đề chưa ban hành (hồ sơ bị chặn vì kế hoạch giáo dục chủ đề chưa ban hành) thì không nhắc lại kế hoạch tuần (Tiền 12/11/2026) */}
            {canComposeClassDocs &&
              savedWeek &&
              !weekApproved &&
              !(dossier?.status === EDU_STATUS.DRAFT && dossier?.blockedReason === 'SEMESTER_NOT_RELEASED') && (
                <Notice tone="info">Kế hoạch tuần chưa được duyệt.</Notice>
              )}
            {(draft.dossierCards || []).length > 0 && (
              <p className="text-sm">Bổ sung theo kế hoạch giáo dục ngày: {draft.dossierCards.map((c) => cardText(c)).join('; ')}</p>
            )}
            {savedWeek && (
              <WeekTab
                draft={draft}
                week={week}
                editable={weekEditableRef.editable}
                update={weekEditableRef.editable ? update : () => {}}
                activities={activities}
                cards={cards}
                goals={goals}
                contentsOf={(g) => themeRowOf(themeDoc, g).contents}
                summary={summary}
                changedCells={changedCells}
                onCreateCard={weekEditableRef.editable ? (r, d, text) => setCardFor({ r, day: d, text }) : null}
                onEditCard={weekEditableRef.editable ? editCard : null}
              />
            )}
          </>
        ) : day < 0 ? (
          <WeekTab
            draft={draft}
            week={week}
            editable={sharedEditable}
            dayEditable={dayEditable}
            update={update}
            activities={activities}
            cards={cards}
            prevWeek={prevWeekDoc}
            summary={summary}
            goals={goals}
            contentsOf={(g) => themeRowOf(themeDoc, g).contents}
            onCreateCard={sharedEditable ? (r, d, text) => setCardFor({ r, day: d, text }) : null}
            onEditCard={sharedEditable ? editCard : null}
            flagOf={(id) => version.unresolved.find((f) => f.goalId === String(id)) || null}
          />
        ) : (
          <DayResources
            enabled={split}
            mediaHints={draft.days[day].mediaHints}
            key={draft.days[day].date}
            user={user}
            docKey={savedDay?.id || null}
            date={draft.days[day].date}
            editable={dayEditable(day)}
            ageGroupId={cls.ageGroupId}
            // BE:EDU-87 — nhãn học liệu = chủ đề của tuần + MT của các hoạt động đã xếp vào mục của ngày
            tagsOf={(key) => ({
              themeId: week.theme.id,
              themeName: week.theme.name,
              goalIds: (dayDraftFromWeek(draft, day, goals, cards)[key]?.goals || []).map((g) => g.id),
            })}
          >
            {(resourceActions) => (
              <DayTab
                resourceActions={resourceActions}
                context={{
                  ageGroup: AGE_GROUPS.find((g) => String(g.id) === String(cls.ageGroupId))?.name || '',
                  theme: week.theme.name,
                  branch: branchName,
                  offDays: week.offDays,
                  contentsOf: (g) => themeRowOf(themeDoc, g).contents,
                }}
                draft={draft}
                index={day}
                editable={dayEditable(day)}
                update={update}
                goals={goals}
                cards={cards}
                reuseContext={{ plans: [yearPlan, ctx.previousPlan].filter(Boolean), classThemePlans, classes: ctx.classes }}
                reuse={lessonReuseFor(split ? dayPlans : weekPlans, draft, day, split ? weekPlans : [])}
                emptySections={progress?.byDate[draft.days[day].date]}
                focusSection={jump?.index === day ? jump.section : null}
                onFocused={onFocused}
                flagOf={(id) => version.unresolved.find((f) => f.goalId === String(id)) || null}
                offLabel={week?.offDays?.[day] || null}
              />
            )}
          </DayResources>
        )}
      </div>
      {cardEdit && (
        <ActivityCardEditor
          card={cardEdit}
          goals={goals}
          contentsOf={(g) => themeRowOf(themeDoc, g).contents}
          onSave={saveCardEdit}
          onClose={() => setCardEdit(null)}
        />
      )}
      {cardFor && (
        <ActivityCardEditor
          goals={goals}
          contentsOf={(g) => themeRowOf(themeDoc, g).contents}
          defaultName={cardFor.text}
          defaultSlot={cardFor.r.key}
          origin={dossierMode ? 'dossier' : undefined}
          onSave={createCard}
          onClose={() => setCardFor(null)}
        />
      )}
      <ConfirmationModal
        open={confirmDiscard}
        danger
        title={`Xóa phiên bản điều chỉnh kế hoạch giáo dục ngày "${week.theme.name}"?`}
        message="Mọi thay đổi trong phiên bản điều chỉnh sẽ mất, nội dung trở về bản đã ban hành. Học liệu đính kèm và lịch chủ đề nhánh không đổi lại."
        confirmLabel="Xóa phiên bản"
        onConfirm={async () => {
          setConfirmDiscard(false);
          // Bỏ luôn phần đang soạn dở của phiên bản bị xóa rồi nạp lại bản đã ban hành
          saver.discardBackup();
          if (await dossierAct('discard_revision')) stopEditing();
        }}
        onClose={() => setConfirmDiscard(false)}
      />
      <ConfirmationModal
        open={confirmRevise}
        title={`Tạo phiên bản điều chỉnh kế hoạch giáo dục ngày "${week.theme.name}"?`}
        message="Bản đã ban hành vẫn hiệu lực tới khi phiên bản mới được duyệt."
        confirmLabel="Tạo phiên bản"
        onConfirm={async () => {
          setConfirmRevise(false);
          // Tạo phiên bản xong vẫn ở chế độ xem; phải bấm Chỉnh sửa mới sửa được
          if (await dossierAct('revise')) stopEditing();
        }}
        onClose={() => setConfirmRevise(false)}
      />
      {(dayPage ? dossier : container || themeDoc)?.history?.length > 0 && (
        <ReviewHistory items={(dayPage ? dossier : container || themeDoc).history} />
      )}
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
