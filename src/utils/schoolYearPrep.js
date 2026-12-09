import { formatDate, todayInput } from '@/utils/format';

const findYear = (schoolYears, schoolYear) => schoolYears.find((o) => String(o.id) === String(schoolYear));

/**
 * CFG-YR-05/CHD-12: năm sắp diễn ra (PLANNED) chưa tới ngày mở chuẩn bị (BE trả `preparing`=false, kể cả khi thiếu prepDate)
 * ⇒ màn trẻ chỉ xem. Trả năm bị khóa (phần tử danh sách năm ở header) hoặc null.
 */
export const lockedYearOf = (schoolYears, schoolYear) => {
  const year = findYear(schoolYears, schoolYear);
  return year?.status === 'PLANNED' && !year.preparing ? year : null;
};

/** CHD-11: năm sắp diễn ra đã tới ngày mở chuẩn bị ⇒ được tiếp nhận, xếp lớp cho năm đó. */
export const preparingYearOf = (schoolYears, schoolYear) => {
  const year = findYear(schoolYears, schoolYear);
  return year?.status === 'PLANNED' && year.preparing ? year : null;
};

export const NO_INTAKE_YEAR = 'Chưa có năm học mở tiếp nhận';

/** CHD-11: BE nhận vào năm đang hoạt động còn hạn hoặc năm kế tiếp đã mở chuẩn bị. */
export function resolveIntakeYear(schoolYears, today = todayInput()) {
  const active = schoolYears.find((year) => year.status === 'ACTIVE' && year.endDate >= today);
  if (active) return active;
  const next = schoolYears
    .filter((year) => year.status === 'PLANNED' && year.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  return next?.preparing && next.endDate >= today ? next : null;
}

export const lockedYearMessage = (year) =>
  `Năm học ${year.label} ${year.prepDate ? `mở chuẩn bị từ ${formatDate(year.prepDate)}` : 'chưa tới ngày mở chuẩn bị'} – chỉ xem.`;
