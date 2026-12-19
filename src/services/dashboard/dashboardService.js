import { ROLES } from '@/models/User';
import { formatDate } from '@/utils/format';
import { classPlanTarget } from '@/models/education-plan/dashboardAlerts.mjs';
import { getAllClassDocSummaries, getClassDocContext, getReviewQueue } from '@/services/education-plan/educationPlanService';
import { planLevel, planRoute } from '@/models/education-plan/planLevel.mjs';
import { submitEntryOf } from '@/models/education-plan/reviewHistory.mjs';
import { getClassAssessmentOverview, getRewardLists } from '@/services/assessment/assessmentService';
import { getMealCounts } from '@/services/attendance/attendanceService';
import { getPublishedMenu } from '@/services/kitchen/kitchenService';
import { OVERVIEW_PERIOD, REWARD_STATUS_LABELS } from '@/models/assessment/assessmentConstants';
import { MEAL_COUNT_STATUS, MEAL_COUNT_STATUS_LABELS } from '@/models/attendance/attendanceConstants';
import { MEAL_SESSION_LABELS, MENU_TYPE } from '@/models/kitchen/kitchenConstants';
import { canConfirmMealCount } from '@/utils/attendance/attendancePermissions';
import { APPROVAL_TYPE, APPROVAL_TYPES_BY_ROLE } from '@/models/dashboard/dashboardConstants';
import { canViewPendingApprovals } from '@/utils/dashboard/dashboardPermissions';
import { sortKey } from '@/utils/dashboard/dashboardFormat';

/*
 * Pending Approval Requests (#126, UC 3.4) aggregated on the client from the facades of the owning
 * modules; every decision still happens on that module's own page. Each source keeps the module's
 * own permission check (canDecide…/canReview…), so a row appears only when the user can really decide.
 * PROPOSED backend: GET /approvals/pending → PendingApprovalGroup[] (one call instead of many).
 */

// Chung một lần đọc cho mỗi hàng chờ, BE quyết định hồ sơ nào đến lượt người xem.
const SOURCES = {
  [APPROVAL_TYPE.YEAR_PLAN]: (_, ctx) => ctx.plans.then((rows) => rows.filter((r) => r.level === 'SCHOOL_YEAR')),
  [APPROVAL_TYPE.TEAM_PLAN]: (_, ctx) => ctx.plans.then((rows) => rows.filter((r) => r.level === 'TEAM')),
  [APPROVAL_TYPE.THEME_PLAN]: (_, ctx) => ctx.docs.then((rows) => rows.filter((r) => r.kind === 'semester')),
  [APPROVAL_TYPE.LESSON_PLAN]: (_, ctx) => ctx.docs.then((rows) => rows.filter((r) => r.kind === 'dossier')),
  // Danh sách khen thưởng của lớp: PHT xem xét bản chờ PHT; HT phê duyệt bản chờ HT (BE cho HT xử lý cả bản chờ PHT)
  [APPROVAL_TYPE.REWARD_REVIEW]: async (user, { schoolYear }) =>
    user?.role === ROLES.VICE_PRINCIPAL
      ? (await getRewardLists({ schoolYear }, user)).filter((r) => r.status === 'PENDING_VP').map(rewardRow)
      : [],
  [APPROVAL_TYPE.REWARD_DECISION]: async (user, { schoolYear }) =>
    user?.role === ROLES.PRINCIPAL
      ? (await getRewardLists({ schoolYear }, user)).filter((r) => r.status === 'PENDING_PRINCIPAL').map(rewardRow)
      : [],
  [APPROVAL_TYPE.MEAL_COUNT]: async (user, { date }) => {
    const { counts } = await getMealCounts(
      {
        date,
      },
      user,
    );
    return counts
      .filter((c) => c.id && canConfirmMealCount(c, user))
      .map((c) => ({
        id: c.id,
        code: `${MEAL_SESSION_LABELS[c.session] || c.session} ${formatDate(c.date)}`,
        title: `${c.totals.normal + c.totals.substitute} suất`,
        by: 'Hệ thống chốt theo giờ điểm danh',
        at: c.aggregatedAt || c.date,
        campusId: c.campusId,
        statusLabel: MEAL_COUNT_STATUS_LABELS.PENDING_CONFIRMATION,
        to: `/attendance/meal-count?date=${c.date}`,
      }));
  },
};
async function classDocRows(user, schoolYear, kinds) {
  const [docs, context] = await Promise.all([
    getAllClassDocSummaries(schoolYear, user, kinds, { review: true, myTurn: true }),
    getClassDocContext(schoolYear, user),
  ]);
  const classes = new Map(context.classes.map((c) => [String(c.id), c]));
  return docs.map((d) => {
    const sent = submitEntryOf(d);
    const cls = classes.get(String(d.classId));
    return {
      id: d.id,
      kind: d.kind,
      code: cls?.name || '',
      title:
        d.kind === 'semester'
          ? `Học kỳ ${d.semesterNo}: kế hoạch chủ đề · ${(d.themeIds || []).length} chủ đề`
          : `Chủ đề ${d.themeNo || ''}: ${d.themeName || '—'} · kế hoạch giáo dục ngày`,
      by: sent?.by || '—',
      at: sent?.at || null,
      campusId: cls?.campusId == null ? null : String(cls.campusId),
      statusLabel: 'Chờ duyệt',
      to: classPlanTarget(d, true),
    };
  });
}

function rewardRow(r) {
  return {
    id: r.listId,
    code: r.className,
    title: `Danh sách khen thưởng lớp ${r.className} (${r.awarded ?? 0}/${r.children} trẻ)`,
    by: '—',
    at: r.submittedAt,
    campusId: r.campusId,
    statusLabel: REWARD_STATUS_LABELS[r.status],
    to: `/assessment/rewards/${r.classId}`,
  };
}

/**
 * Everything waiting for the signed-in user's decision, grouped by type (#126).
 * Sources run in parallel; a failing source returns { error } for its group only.
 * @returns {Promise<import('@/models/dashboard/dashboardConstants').PendingApprovalGroup[]>}
 */
export async function getPendingApprovals(user, { schoolYear, date }) {
  if (!canViewPendingApprovals(user)) return [];
  const types = APPROVAL_TYPES_BY_ROLE[user.role] || [];
  const ctx = {
    plans: getReviewQueue(user, schoolYear).then((plans) =>
      plans.map((g) => ({
        id: g.id,
        level: planLevel(g),
        code: g.code,
        title: g.title,
        by: g.sentBy?.name || submitEntryOf(g)?.by || '—',
        at: g.sentAt ?? g.sentBy?.at ?? null,
        campusId: null,
        statusLabel: 'Chờ duyệt',
        to: planRoute(g) + '/' + g.id,
      })),
    ),
    docs: classDocRows(user, schoolYear, ['semester', 'dossier']),
    schoolYear,
    date,
  };
  const results = await Promise.allSettled(types.map((type) => SOURCES[type](user, ctx)));
  return types.map((type, i) => {
    const r = results[i];
    const items =
      r.status === 'fulfilled'
        ? r.value
            .map((it) => ({
              ...it,
              type,
              key: `${type}:${it.id}`,
            }))
            .sort((a, b) => sortKey(a.at).localeCompare(sortKey(b.at)))
        : [];
    return {
      type,
      items,
      error: r.status === 'rejected' ? r.reason : null,
    };
  });
}

/**
 * Bữa trưa hôm nay của trang chủ: tổng suất (thường + thay thế) theo sổ báo ăn, số điểm trường đã xác nhận, thực đơn đã công bố.
 * counts = getMealCounts().counts, menu = getPublishedMenu({ view: 'day' }); null = nguồn đó không tải được.
 */
export function buildLunch({ counts, menu, campusId = '', campusName = (id) => id }) {
  const lunches = counts ? counts.filter((c) => c.session === 'LUNCH' && (!campusId || c.campusId === campusId)) : null;
  const session = menu ? (menu[0]?.sessions || []).find((s) => s.session === 'LUNCH' && s.menus.length) : null;
  const normal = (session?.menus || []).filter((m) => m.type !== MENU_TYPE.ALLERGY);
  const confirmed = (c) => c.status === MEAL_COUNT_STATUS.CONFIRMED;
  return {
    meals: lunches ? lunches.reduce((n, c) => n + c.totals.normal + c.totals.substitute, 0) : null,
    campuses: lunches ? lunches.length : null,
    confirmed: lunches ? lunches.filter(confirmed).length : null,
    pendingCampuses: lunches ? lunches.filter((c) => !confirmed(c)).map((c) => campusName(c.campusId)) : [],
    reconfirm: !!lunches?.some((c) => c.needsReconfirmation),
    menuLoaded: !!menu,
    published: !!session,
    dishes: [...new Set(normal.flatMap((m) => m.dishes.map((d) => d.name)))],
    allergyMenus: (session?.menus.length || 0) - normal.length,
  };
}

/** Sổ báo ăn + thực đơn đã công bố hôm nay; nguồn lỗi hoặc 403 theo vai trò trả null. */
// withCounts=false: trang chủ theo lớp chỉ hiện món; sổ báo ăn toàn trường chỉ HT/PHT/bếp đọc được (403 với GV)
export async function getLunchSources(user, { date, withCounts = true }) {
  const [counts, menu] = await Promise.all([
    withCounts
      ? getMealCounts({ date }, user)
          .then((r) => r?.counts || [])
          .catch(() => null)
      : null,
    getPublishedMenu({ date, view: 'day' }, user).catch(() => null),
  ]);
  return { counts, menu };
}

/** Nguồn phụ của "Tiến độ trong ngày": mỗi nguồn lỗi (hoặc 403 với vai trò) trả null, không làm hỏng cả khối. */
export async function getDayProgressSources(user, { date, schoolYear, campusId }) {
  const [lunch, assessment] = await Promise.all([
    getLunchSources(user, { date }),
    getClassAssessmentOverview({ period: OVERVIEW_PERIOD.DAY, date, schoolYear, campusId: campusId || undefined }, user).catch(() => null),
  ]);
  return { ...lunch, assessment };
}
