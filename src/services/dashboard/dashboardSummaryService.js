import { getAttendanceSummary } from '@/services/attendance/attendanceService';
import { getDailyHealthOverview } from '@/services/dailyHealthService';
import { getCutoffSetting } from '@/services/school-config/schoolConfigService';
import { addDays, isSchoolDay, schoolNow } from '@/utils/attendance/attendanceTime';
import { ATTENDANCE_STATUS } from '@/models/attendance/attendanceConstants';

/*
 * Số "Hôm nay" + "Cần chú ý hôm nay" của dashboard BGH; scope do facade trả (AUTH-08), không đưa tên trẻ ra.
 * PROPOSED backend: GET /reports/dashboard/today?date= → cùng hình kết quả của buildDashboardToday.
 */

const rateOf = (present, total) => (total > 0 ? Math.round((present / total) * 100) : null);

const totalsOf = (summary) => {
  const classes = summary?.classes || [];
  const sum = (key) => classes.reduce((t, c) => t + (c[key] || 0), 0);
  const total = sum('size');
  const present = sum('present');
  const excused = sum('excused');
  const unexcused = sum('unexcused');
  const recorded = present + excused + unexcused;
  return { present, excused, unexcused, recorded, missing: Math.max(0, total - recorded), total, rate: rateOf(present, total) };
};

/** Tên lớp không kèm chữ "Lớp" ở đầu (dữ liệu đã có sẵn "Lớp Chồi 1"), để câu không thành "Lớp Lớp Chồi 1". */
export const shortClassName = (name = '') => name.replace(/^Lớp\s+/i, '');

/** Cut-off có hiệu lực cho ngày `date`; null khi năm học chưa cấu hình (ATT-06 PENDING P-03, không hard-code giờ). */
export const activeCutoff = (setting, date) =>
  setting?.time && (!setting.effectiveFrom || date >= setting.effectiveFrom) ? setting.time : null;

const MAX_CLASSES = 4;

/** "Lá 2 · Mầm 3" hoặc, khi nhiều campus, "Campus 1: Lá 2 · Campus 2: Mầm 3"; quá 4 lớp thì thêm "và N lớp khác". */
const classList = (allRows, campusName, label = (r) => shortClassName(r.className)) => {
  const rows = allRows.slice(0, MAX_CLASSES);
  const more = allRows.length > MAX_CLASSES ? ` và ${allRows.length - MAX_CLASSES} lớp khác` : '';
  const campuses = [...new Set(rows.map((r) => r.campusId))];
  if (campuses.length < 2) return rows.map(label).join(' · ') + more;
  return (
    campuses
      .map(
        (id) =>
          `${campusName(id)}: ${rows
            .filter((r) => r.campusId === id)
            .map(label)
            .join(', ')}`,
      )
      .join(' · ') + more
  );
};

/**
 * Hàm thuần, để test và để thay bằng response BE sau này.
 * today/lastWeek: kết quả getAttendanceSummary một ngày (scope MULTI); health: getDailyHealthOverview.
 */
export function buildDashboardToday({ date, now, today, lastWeek, health, cutoff, campusName = (id) => id }) {
  const att = totalsOf(today);
  // Tuần trước chưa có bản ghi điểm danh nào thì không so sánh (không coi là 0%)
  const prevTotals = lastWeek ? totalsOf(lastWeek) : null;
  const prev = prevTotals?.recorded ? prevTotals : null;
  const classes = (today?.classes || [])
    .map((c) => {
      const recorded = c.present + c.excused + c.unexcused;
      return {
        classId: c.classId,
        className: c.className,
        campusId: c.campusId,
        size: c.size,
        present: c.present,
        taken: recorded > 0,
        // Còn trẻ chưa ghi (kể cả lớp mới ghi một phần) ⇒ chưa xong, cùng cách Sổ suất ăn báo "chưa hoàn thành"
        complete: recorded >= c.size,
        rate: rateOf(c.present, c.size),
      };
    })
    // Lớp chưa điểm danh đứng đầu, rồi tỷ lệ có mặt tăng dần
    .sort((a, b) => Number(a.taken) - Number(b.taken) || (a.rate ?? 0) - (b.rate ?? 0) || a.className.localeCompare(b.className, 'vi'));

  const attention = [];
  const notTaken = classes.filter((c) => !c.complete && c.size > 0);
  const pastCutoff = cutoff && date === now.date && now.time >= cutoff;
  // Có cut-off: chỉ báo sau giờ chốt. Chưa cấu hình cut-off: báo "chưa điểm danh", không ghi "quá giờ".
  if (notTaken.length && (!cutoff || pastCutoff)) {
    const head =
      notTaken.length === 1 ? `Lớp ${shortClassName(notTaken[0].className)} chưa điểm danh đủ` : `${notTaken.length} lớp chưa điểm danh đủ`;
    attention.push({
      key: 'not-taken',
      tone: 'orange',
      title: pastCutoff ? `${head}, đã quá ${cutoff}` : head,
      meta: notTaken.length === 1 ? null : classList(notTaken, campusName),
      to: `/attendance/summary?from=${date}&to=${date}`,
      badge: pastCutoff ? 'Quá giờ' : null,
    });
  }

  const healthRows = health?.classes || [];
  const noted = healthRows.filter((r) => r.noted > 0);
  const notedTotal = noted.reduce((t, r) => t + r.noted, 0);
  if (notedTotal) {
    attention.push({
      key: 'health-noted',
      tone: 'red',
      title: `${notedTotal} trẻ có dấu hiệu cần lưu ý khi khám đầu ngày`,
      meta: classList(noted, campusName, (r) =>
        r.noted > 1 ? `${shortClassName(r.className)} (${r.noted})` : shortClassName(r.className),
      ),
      to: noted.length === 1 ? `/attendance/health?date=${date}&classId=${noted[0].classId}` : `/attendance/health?date=${date}`,
      badge: 'Cần xử lý',
    });
  }

  const unchecked = healthRows.filter((r) => r.present > r.checked);
  const uncheckedTotal = unchecked.reduce((t, r) => t + (r.present - r.checked), 0);
  if (uncheckedTotal) {
    attention.push({
      key: 'health-unchecked',
      tone: 'gray',
      title: `${uncheckedTotal} trẻ có mặt chưa được khám đầu ngày`,
      meta: classList(unchecked, campusName),
      to: `/attendance/health?date=${date}`,
      badge: null,
    });
  }

  if (att.unexcused) {
    const top = [...(today?.classes || [])].sort((a, b) => b.unexcused - a.unexcused)[0];
    attention.push({
      key: 'unexcused',
      tone: 'red',
      title: `${att.unexcused} trẻ nghỉ không phép`,
      meta: top?.unexcused ? `Nhiều nhất: lớp ${shortClassName(top.className)} (${top.unexcused} trẻ)` : null,
      to: `/attendance/summary?from=${date}&to=${date}`,
      badge: null,
    });
  }

  const healthTotals = health?.totals || null;
  // Mức chung để so cột từng lớp: chỉ tính lớp đã điểm danh, lớp chưa điểm danh không kéo tỷ lệ xuống
  const takenClasses = classes.filter((c) => c.taken);
  const classAverage = rateOf(
    takenClasses.reduce((t, c) => t + c.present, 0),
    takenClasses.reduce((t, c) => t + c.size, 0),
  );
  const campuses = [...new Set(classes.map((c) => c.campusId))].sort().map((campusId) => {
    const rows = classes.filter((c) => c.campusId === campusId && c.size > 0);
    return {
      campusId,
      name: campusName(campusId),
      present: rows.reduce((t, c) => t + c.present, 0),
      total: rows.reduce((t, c) => t + c.size, 0),
      classes: rows.length,
      // Lớp điểm danh đủ (không còn trẻ chưa ghi), cùng cách mục "chưa điểm danh đủ" và Sổ suất ăn
      taken: rows.filter((c) => c.complete).length,
    };
  });
  return {
    date,
    cutoff: cutoff || null,
    pastCutoff: !!pastCutoff,
    campuses,
    attendance: {
      ...att,
      lastWeek: prev && prev.rate != null ? { date: addDays(date, -7), rate: prev.rate } : null,
      deltaPoints: prev && prev.rate != null && att.rate != null ? att.rate - prev.rate : null,
    },
    health: healthTotals ? { present: healthTotals.present, checked: healthTotals.checked, noted: healthTotals.noted } : null,
    classes,
    classAverage,
    attention,
  };
}

export const STEP_STATUS = { DONE: 'done', DOING: 'doing', LATE: 'late', TODO: 'todo', NONE: 'none', UNKNOWN: 'unknown' };
const STEP_LABEL = { done: 'Xong', doing: 'Đang làm', todo: 'Chưa làm', none: 'Không có', unknown: 'Chưa tải được' };

const progressStatus = (value, total) =>
  !total ? STEP_STATUS.NONE : value >= total ? STEP_STATUS.DONE : value > 0 ? STEP_STATUS.DOING : STEP_STATUS.TODO;

const step = (s) => ({ ...s, badge: s.badge || STEP_LABEL[s.status] });

/**
 * "Tiến độ trong ngày" 5 bước: điểm danh → khám đầu ngày → báo suất ăn trưa → bếp công bố thực đơn → đánh giá cuối ngày.
 * today = buildDashboardToday(); lunch = buildLunch(); assessment = getClassAssessmentOverview({period: DAY}) (null = lỗi/không có quyền).
 */
export function buildDayProgress({ today, lunch, assessment }) {
  const date = today?.date;
  const classes = (today?.classes || []).filter((c) => c.size > 0);
  const taken = classes.filter((c) => c.taken).length;
  const notTaken = classes.filter((c) => !c.taken);
  const attStatus = !today
    ? STEP_STATUS.UNKNOWN
    : notTaken.length && today.pastCutoff
      ? STEP_STATUS.LATE
      : progressStatus(taken, classes.length);
  const attNote = !classes.length
    ? 'Chưa có lớp trong phạm vi của bạn'
    : !notTaken.length
      ? 'Đã điểm danh đủ các lớp'
      : [
          today.cutoff ? `Hạn ${today.cutoff}` : null,
          notTaken.length === 1 ? `Lớp ${shortClassName(notTaken[0].className)} chưa xong` : `${notTaken.length} lớp chưa xong`,
        ]
          .filter(Boolean)
          .join(' · ');

  const health = today?.health;
  const healthStatus = !today ? STEP_STATUS.UNKNOWN : !health ? STEP_STATUS.UNKNOWN : progressStatus(health.checked, health.present);

  const mealStatus =
    lunch?.campuses == null ? STEP_STATUS.UNKNOWN : !lunch.campuses ? STEP_STATUS.NONE : progressStatus(lunch.confirmed, lunch.campuses);

  const kitchenStatus = !lunch?.menuLoaded ? STEP_STATUS.UNKNOWN : lunch.published ? STEP_STATUS.DONE : STEP_STATUS.TODO;
  const evalTotals = assessment?.totals;
  const evalStatus = !evalTotals ? STEP_STATUS.UNKNOWN : progressStatus(evalTotals.complete, evalTotals.classes);

  return [
    step({
      key: 'attendance',
      label: 'Điểm danh đầu ngày',
      value: today ? taken : null,
      total: classes.length,
      unit: 'lớp',
      status: attStatus,
      badge: attStatus === STEP_STATUS.LATE ? `Quá giờ ${notTaken.length} lớp` : null,
      note: today ? attNote : 'Không tải được số điểm danh',
      to: `/attendance/summary?from=${date}&to=${date}`,
    }),
    step({
      key: 'health',
      label: 'Khám đầu ngày',
      value: health ? health.checked : null,
      total: health?.present || 0,
      unit: 'trẻ',
      status: healthStatus,
      note: !health
        ? 'Không tải được số khám đầu ngày'
        : !health.present
          ? 'Chưa có trẻ có mặt để khám'
          : health.noted
            ? `${health.noted} trẻ có dấu hiệu cần lưu ý`
            : 'Chưa có trẻ cần lưu ý',
      to: `/attendance/health?date=${date}`,
    }),
    step({
      key: 'meal',
      label: 'Báo suất ăn trưa',
      value: lunch?.meals ?? null,
      total: null,
      unit: 'suất',
      progress: lunch?.campuses ? lunch.confirmed / lunch.campuses : null,
      status: mealStatus,
      // Cờ BE: số suất đổi sau khi xác nhận (mở lại điểm danh / điều chỉnh) ⇒ phải xác nhận lại (NUT-03)
      badge: lunch?.reconfirm
        ? 'Cần xác nhận lại'
        : mealStatus === STEP_STATUS.DOING || mealStatus === STEP_STATUS.TODO
          ? `${lunch.confirmed}/${lunch.campuses} điểm trường`
          : null,
      note:
        mealStatus === STEP_STATUS.UNKNOWN
          ? 'Không tải được sổ báo ăn'
          : mealStatus === STEP_STATUS.NONE
            ? 'Hôm nay không có bữa trưa bán trú'
            : lunch.pendingCampuses.length
              ? `${lunch.pendingCampuses.join(', ')} chưa xác nhận sĩ số`
              : 'Các điểm trường đã xác nhận sĩ số',
      to: `/attendance/meal-count?date=${date}`,
    }),
    step({
      key: 'kitchen',
      label: 'Bếp',
      text: kitchenStatus === STEP_STATUS.UNKNOWN ? '—' : lunch.published ? 'Đã công bố' : 'Chưa công bố',
      progress: kitchenStatus === STEP_STATUS.UNKNOWN ? null : lunch.published ? 1 : 0,
      status: kitchenStatus,
      note:
        kitchenStatus === STEP_STATUS.UNKNOWN
          ? 'Không tải được thực đơn'
          : !lunch.published
            ? 'Chưa có thực đơn trưa hôm nay'
            : lunch.allergyMenus
              ? `Thực đơn hôm nay · ${lunch.allergyMenus} thực đơn thay thế`
              : 'Thực đơn hôm nay',
      to: '/kitchen/published-menu',
    }),
    step({
      key: 'assessment',
      label: 'Đánh giá cuối ngày',
      value: evalTotals ? evalTotals.complete : null,
      total: evalTotals?.classes || 0,
      unit: 'lớp',
      status: evalStatus,
      note: !evalTotals
        ? 'Không tải được tổng quan đánh giá'
        : evalTotals.complete >= evalTotals.classes && evalTotals.classes
          ? 'Các lớp đã đánh giá xong'
          : 'Lớp đánh giá đủ trẻ có mặt mới tính là xong',
      to: '/assessment/overview',
    }),
  ];
}

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** "Thứ Hai tuần trước 88% · −4 điểm"; null khi không có số tuần trước. */
export const attendanceCompareText = (attendance) => {
  const prev = attendance?.lastWeek;
  if (!prev || attendance.deltaPoints == null) return null;
  const d = attendance.deltaPoints;
  const delta = d === 0 ? 'bằng' : `${d > 0 ? '+' : '−'}${Math.abs(d)} điểm`;
  return `${WEEKDAYS[new Date(`${prev.date}T00:00:00`).getDay()]} tuần trước ${prev.rate}% · ${delta}`;
};

/** Lấy dữ liệu một ngày cho người xem. Nguồn phụ (tuần trước, cut-off) lỗi thì bỏ phần so sánh, không làm hỏng cả khối. */
export async function getDashboardToday(user, { date, schoolYear, campusId, campusName } = {}) {
  const now = schoolNow();
  const day = date || now.date;
  const lastWeekDate = addDays(day, -7);
  const scope = campusId ? { campusId } : {};
  const [today, lastWeek, health, cutoffRes] = await Promise.all([
    getAttendanceSummary({ from: day, to: day, ...scope }, user),
    isSchoolDay(lastWeekDate) ? getAttendanceSummary({ from: lastWeekDate, to: lastWeekDate, ...scope }, user).catch(() => null) : null,
    getDailyHealthOverview({ date: day, ...scope }, user).catch(() => null),
    schoolYear ? getCutoffSetting(schoolYear).catch(() => null) : null,
  ]);
  return buildDashboardToday({
    date: day,
    now,
    today,
    lastWeek,
    health,
    cutoff: activeCutoff(cutoffRes?.setting, day),
    campusName,
  });
}

// Giá trị PICKUP_STATUS của module đón trẻ (models/pickup), chép giá trị vì service tổng hợp không import module pickup
const PICKED_UP = 'PICKED_UP';
const WAITING = 'WAITING';

/**
 * "Lớp tôi hôm nay" cho Giáo viên / Tổ trưởng (trang chủ phương án A): scope = lớp được phân công (BE chặn số cấp trường).
 * sheet = getClassAttendance(); pickup = getPickupBoard(); daily = getDailyAssessment(); null = nguồn lỗi.
 * Tiến độ 5 bước: điểm danh → khám đầu ngày → báo ăn → đánh giá cuối ngày → trả trẻ.
 */
export function buildClassDay({ sheet, pickup, daily }) {
  if (!sheet) return null;
  const date = sheet.date;
  const classId = sheet.classId;
  const rows = sheet.children || [];
  const statusOf = (r) => r.record?.status;
  const present = rows.filter((r) => statusOf(r) === ATTENDANCE_STATUS.PRESENT);
  const missing = rows.filter((r) => !r.record).length;
  const attendance = {
    total: rows.length,
    present: present.length,
    excused: rows.filter((r) => statusOf(r) === ATTENDANCE_STATUS.EXCUSED).length,
    unexcused: rows.filter((r) => statusOf(r) === ATTENDANCE_STATUS.UNEXCUSED).length,
    missing,
    recorded: rows.length - missing,
  };
  const allergic = rows.filter((r) => (r.child?.allergies || []).length).length;
  const checked = present.filter((r) => r.healthSummary?.checked).length;
  const flagged = rows.filter((r) => r.healthSummary?.flagged).length;
  const leaves = rows.filter((r) => r.leaveRequest).length;
  const lunch = present.filter((r) => r.record?.meals?.LUNCH).length;
  const hasLunch = (sheet.mealSessions || []).includes('LUNCH');

  const attStatus = !sheet.schoolDay
    ? STEP_STATUS.NONE
    : missing && sheet.locked
      ? STEP_STATUS.LATE
      : progressStatus(attendance.recorded, attendance.total);
  const healthStatus = !attendance.present ? STEP_STATUS.NONE : progressStatus(checked, attendance.present);
  const mealStatus = !hasLunch
    ? STEP_STATUS.NONE
    : sheet.mealCountStatus === 'CONFIRMED'
      ? STEP_STATUS.DONE
      : attendance.recorded
        ? STEP_STATUS.DOING
        : STEP_STATUS.TODO;
  const dailyRows = daily?.rows || [];
  const assessed = dailyRows.filter((r) => r.recorded).length;
  const evalStatus = !sheet.schoolDay ? STEP_STATUS.NONE : !daily ? STEP_STATUS.UNKNOWN : progressStatus(assessed, dailyRows.length);
  const pickupRows = (pickup?.rows || []).filter((r) => r.status === PICKED_UP || r.status === WAITING);
  const picked = pickupRows.filter((r) => r.status === PICKED_UP).length;
  const pickupStatus = !pickup ? STEP_STATUS.UNKNOWN : progressStatus(picked, pickupRows.length);

  const steps = [
    step({
      key: 'attendance',
      label: 'Điểm danh đầu ngày',
      value: attendance.recorded,
      total: attendance.total,
      unit: 'trẻ',
      status: attStatus,
      badge: attStatus === STEP_STATUS.LATE ? `Quá giờ ${missing} trẻ` : null,
      note: !sheet.schoolDay
        ? 'Hôm nay không phải ngày học'
        : missing
          ? `Hạn ${sheet.cutoff} · còn ${missing} trẻ`
          : `${attendance.present} có mặt · ${attendance.excused + attendance.unexcused} nghỉ`,
      to: `/attendance?classId=${classId}`,
    }),
    step({
      key: 'health',
      label: 'Khám đầu ngày',
      value: checked,
      total: attendance.present,
      unit: 'trẻ',
      status: healthStatus,
      note: !attendance.present ? 'Chưa có trẻ có mặt để khám' : flagged ? `${flagged} trẻ có dấu hiệu cần lưu ý` : 'Chưa có trẻ cần lưu ý',
      // Màn Sức khỏe trong ngày đọc tổng hợp cấp trường (chỉ BGH); giáo viên khám đầu ngày ngay trên màn điểm danh của lớp
      to: `/attendance?classId=${classId}`,
    }),
    step({
      key: 'meal',
      label: 'Báo suất ăn trưa',
      value: hasLunch ? lunch : null,
      total: null,
      unit: 'suất',
      progress: mealStatus === STEP_STATUS.DONE ? 1 : attendance.total ? attendance.recorded / attendance.total : 0,
      status: mealStatus,
      badge: mealStatus === STEP_STATUS.DOING ? 'Chờ xác nhận' : null,
      note: !hasLunch
        ? 'Lớp không có bữa trưa bán trú hôm nay'
        : [`Hạn ${sheet.cutoff}`, allergic ? `${allergic} trẻ dị ứng thực phẩm` : null].filter(Boolean).join(' · '),
      to: `/attendance?classId=${classId}`,
    }),
    step({
      key: 'assessment',
      label: 'Đánh giá cuối ngày',
      value: daily ? assessed : null,
      total: dailyRows.length,
      unit: 'trẻ',
      status: evalStatus,
      note: !sheet.schoolDay
        ? 'Hôm nay không phải ngày học'
        : !daily
          ? 'Không tải được đánh giá hằng ngày'
          : 'Ghi nhận sức khỏe, cảm xúc, tiêu chí đạt của trẻ có mặt',
      to: '/assessment/daily',
    }),
    step({
      key: 'pickup',
      label: 'Trả trẻ',
      value: pickup ? picked : null,
      total: pickupRows.length,
      unit: 'trẻ',
      status: pickupStatus,
      note: !pickup ? 'Không tải được danh sách đón trẻ' : `${pickupRows.length - picked} trẻ chờ đón`,
      to: `/pickup?classId=${classId}`,
    }),
  ];

  const attention = [];
  if (flagged)
    attention.push({
      key: 'health-noted',
      tone: 'red',
      title: `${flagged} trẻ có dấu hiệu cần lưu ý khi khám đầu ngày`,
      meta: 'Mở điểm danh của lớp để xem lần khám',
      to: `/attendance?classId=${classId}`,
      badge: 'Cần xử lý',
    });
  if (allergic && hasLunch)
    attention.push({
      key: 'allergy',
      tone: 'orange',
      title: `${allergic} trẻ dị ứng thực phẩm cần lưu ý khi báo ăn`,
      meta: 'Trao đổi với phụ huynh về món ăn',
      to: `/attendance?classId=${classId}`,
      badge: null,
    });
  if (leaves)
    attention.push({
      key: 'leave',
      tone: 'gray',
      title: `${leaves} đơn xin nghỉ của phụ huynh`,
      meta: 'Đơn nghỉ gắn với ngày hôm nay',
      to: '/attendance/leave-requests',
      badge: null,
    });

  return { classId, className: sheet.className, date, attendance, allergic, steps, attention, lesson: daily?.lesson || null };
}
