import { usePolling } from '@/hooks/usePolling';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useAsync } from '@/hooks/useAsync';
import { useMasterData } from '@/hooks/useMasterData';
import { buildLunch, getDayProgressSources, getLunchSources, getPendingApprovals } from '@/services/dashboard/dashboardService';
import { buildDayProgress, getDashboardToday } from '@/services/dashboard/dashboardSummaryService';
import { canViewPendingApprovals } from '@/utils/dashboard/dashboardPermissions';
import { todayInput } from '@/utils/format';

/**
 * One dashboard widget = one independent loader, so a failing service only breaks its own card.
 * `loader(user)` must call a service facade; it reloads silently when the data changes elsewhere.
 */
export function useWidget(loader, deps = [], { enabled = true } = {}) {
  const { user } = useAuth();
  return useAsync(() => loader(user), [user?.id, ...deps], { refreshOnDataChange: true, enabled: enabled && !!user });
}

/** Pending approval groups of the signed-in user (#126). `total` counts only the groups that loaded. */
export function usePendingApprovals() {
  const { user } = useAuth();
  const { schoolYear } = useSchoolYear();
  const enabled = canViewPendingApprovals(user);
  const { data, loading, error, reload } = useAsync(
    () => getPendingApprovals(user, { schoolYear, date: todayInput() }),
    [user?.id, schoolYear],
    {
      refreshOnDataChange: true,
      enabled,
    },
  );
  usePolling(() => reload({ silent: true }), { enabled: enabled && !loading });
  const groups = data || [];
  return {
    groups,
    total: groups.reduce((n, g) => n + g.items.length, 0),
    failed: groups.filter((g) => g.error),
    loading: enabled && loading,
    error,
    reload,
  };
}

/** Số "Hôm nay", "Cần chú ý" và xếp hạng lớp của dashboard BGH; `campusId` = bộ lọc điểm trường của Hiệu trưởng. */
export function useDashboardToday(campusId = '') {
  const { schoolYear } = useSchoolYear();
  const md = useMasterData();
  const campusName = (id) => md.campusById?.(id)?.shortName || md.campusById?.(id)?.name || id;
  return useWidget((u) => getDashboardToday(u, { schoolYear, campusId, campusName }), [schoolYear, campusId, md.campuses?.length]);
}

/**
 * "Tiến độ trong ngày" + "Bữa trưa hôm nay" của trang chủ; todayQ = useDashboardToday(campusId) để dùng chung số điểm danh, khám.
 * Số do hàm service tính (buildLunch, buildDayProgress); hook chỉ ghép nguồn.
 */
export function useDayProgress(todayQ, campusId = '') {
  const { schoolYear } = useSchoolYear();
  const md = useMasterData();
  const date = todayInput();
  const src = useWidget((u) => getDayProgressSources(u, { date, schoolYear, campusId }), [date, schoolYear, campusId]);
  const campusName = (id) => md.campusById?.(id)?.shortName || md.campusById?.(id)?.name || id;
  const lunch = src.data ? buildLunch({ counts: src.data.counts, menu: src.data.menu, campusId, campusName }) : null;
  const steps = todayQ.data ? buildDayProgress({ today: todayQ.data, lunch, assessment: src.data?.assessment }) : [];
  return {
    steps,
    lunch,
    loading: (todayQ.loading && todayQ.data == null) || (src.loading && src.data == null),
    error: todayQ.error,
    reload: () => {
      todayQ.reload();
      src.reload();
    },
  };
}

/** Bữa trưa hôm nay (món đã công bố, thực đơn thay thế) cho trang chủ theo lớp; Giáo viên không đọc được sổ báo ăn toàn trường. */
export function useLunchToday() {
  const md = useMasterData();
  const date = todayInput();
  const src = useWidget((u) => getLunchSources(u, { date, withCounts: false }), [date]);
  const campusName = (id) => md.campusById?.(id)?.shortName || md.campusById?.(id)?.name || id;
  return {
    lunch: src.data ? buildLunch({ counts: src.data.counts, menu: src.data.menu, campusName }) : null,
    loading: src.loading && src.data == null,
  };
}
