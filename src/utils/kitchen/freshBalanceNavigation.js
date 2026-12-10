import { hasBePermission } from '@/utils/bePermissions';
import { isIsoDate } from '@/utils/format';
import { mondayOf } from '@/utils/week';

// DTO hiện chỉ có lời giải thích: khớp hai lý do cân đối do BE trả, không suy từ các điều kiện kiểm hàng khác.
const BALANCE_REASONS = new Set(['Chưa cân đối khẩu phần lần 2', 'Suất ăn hoặc thực đơn đã đổi, cân đối lại lần 2']);

export function roundTwoBalanceTarget(round, date, user) {
  if (round?.round !== 2 || round.available || !BALANCE_REASONS.has(round.unavailableReason) || !isIsoDate(date)) return null;
  if (!['PRINCIPAL', 'VICE_PRINCIPAL'].includes(user?.role) || !hasBePermission(user, 'MENU_MANAGE')) return null;
  return `/menu/nutrition?week=${mondayOf(date)}&date=${date}&round=2`;
}

// Lần 1 bị chặn vì bản dự trù còn nháp: BE trả id bản nháp để mở chốt
export function roundOneForecastTarget(round, campusId) {
  if (round?.round !== 1 || round.available || !round.forecastId) return null;
  return `/kitchen/forecast/${round.forecastId}?campusId=${campusId}`;
}
