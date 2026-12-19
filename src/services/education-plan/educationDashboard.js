import { ROLES } from '@/models/User';
import { eduAlertRows, planAlerts, progressText } from '@/models/education-plan/dashboardAlerts.mjs';
import { getAllClassDocSummaries, getClassDoc, getClassDocContext, getGoalPage, getOverdueBoard } from './educationPlanService';
import { getNotificationFeed } from '@/services/notificationService';

export async function principalTotals(user, schoolYearId) {
  const [board, feed] = await Promise.all([
    getOverdueBoard(user, schoolYearId, { tab: 'overdue', size: 1 }),
    getNotificationFeed(user.id, { limit: 100 }).catch(() => null),
  ]);
  return {
    overdue: board.overdueCount,
    extended: board.extendedCount,
    requests: feed?.items.filter((n) => n.type === 'EDU_EXTEND_REQUEST' && !n.read).length,
  };
}

async function plansFor(user, schoolYearId, planLevel) {
  const plans = [];
  for (let page = 0, pages = 1; page < pages; page++) {
    const result = await getGoalPage(user, { planLevel, schoolYearId, currentOnly: true, page, size: 100 });
    plans.push(...result.items);
    pages = result.totalPages ?? 1;
  }
  return planAlerts(plans);
}

export async function educationAlerts(user, schoolYearId, classId) {
  // EDU-73: danh sách chính chỉ trả bản nháp trong phạm vi soạn. Không mở rộng bằng view duyệt.
  const [docs, context, annual, team] = await Promise.all([
    getAllClassDocSummaries(schoolYearId, user, ['semester', 'dossier'], {
      statuses: ['DRAFT', 'REVIEW'],
      currentOnly: true,
      classIds: classId ? [classId] : [],
    }),
    getClassDocContext(schoolYearId),
    user.role === ROLES.TEACHER ? [] : plansFor(user, schoolYearId, 'SCHOOL_YEAR'),
    user.role === ROLES.TEACHER ? [] : plansFor(user, schoolYearId, 'TEAM'),
  ]);
  const classes = new Map(context.classes.map((c) => [String(c.id), c]));
  const rows = eduAlertRows(
    docs.filter((d) => classes.has(String(d.classId)) && !d.unreleased),
    (id) => classes.get(String(id)).name,
  );
  const alerts = [...annual, ...team, ...rows].sort((a, b) => a.rank - b.rank);
  await Promise.all(
    alerts.slice(0, 5).map(async (row) => {
      if (row.kind !== 'semester' || row.doc.status !== 'DRAFT') return;
      const pkg = await getClassDoc('semester', row.doc.id).catch(() => null);
      if (pkg && pkg.version === row.doc.version) row.progress = progressText(pkg);
    }),
  );
  return alerts;
}
