import { ALL_CAMPUSES } from '@/models/kitchen/kitchenConstants';
import { isIsoDate, todayInput } from '@/utils/format';
import { addDays, mondayOf, schoolWeekStart } from '@/utils/week';

/** Giữ ngữ cảnh kỳ khi đổi phạm vi; vào từ menu thì chọn tuần học hiện tại. */
export function forecastScopePath(campusId, { week, date, today = todayInput() } = {}) {
  const selectedWeek = isIsoDate(week) && mondayOf(week) === week ? week : schoolWeekStart(isIsoDate(date) ? date : today);
  const inWeek = (value) => isIsoDate(value) && value >= selectedWeek && value <= addDays(selectedWeek, 4);
  const selectedDate = inWeek(date) ? date : inWeek(today) ? today : selectedWeek;
  const params = new URLSearchParams({ campusId, week: selectedWeek, date: selectedDate });
  if (campusId === ALL_CAMPUSES) params.set('scope', 'school');
  return `/kitchen/forecast?${params}`;
}
