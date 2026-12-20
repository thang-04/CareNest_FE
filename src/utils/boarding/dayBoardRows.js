import { MEAL_SESSION_LABELS } from '@/models/mealSessions';
import { formatWeekdayDate } from '@/utils/format';
import { addDays, mondayOf } from '@/utils/week';

/*
 * "Bán trú hôm nay": đổi dữ liệu GET /nutrition/day-board của một điểm trường thành 5 dòng việc (tên · trạng thái · chi tiết ·
 * nút tới việc). Chỉ ánh xạ mã trạng thái BE sang chữ và tông màu, không tính lại số liệu hay trạng thái.
 */
const UNKNOWN = ['gray', 'Chưa có thông tin'];

const PLAN_STATUS = { NONE: ['gray', 'Chưa lập'], DRAFT: ['orange', 'Bản nháp'], PUBLISHED: ['green', 'Đã công bố'] };
const MEAL_COUNT_STATUS = {
  NONE: ['gray', 'Chưa tổng hợp'],
  PENDING_CONFIRMATION: ['purple', 'Chờ xác nhận'],
  NEEDS_RECONFIRMATION: ['red', 'Cần xác nhận lại'],
  CONFIRMED: ['green', 'Đã xác nhận'],
};

const withQuery = (path, query) => {
  const search = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')).toString();
  return search ? `${path}?${search}` : path;
};

const menuRow = (campus) => {
  const menu = campus.menu || {};
  const thisWeek = PLAN_STATUS[menu.status] || UNKNOWN;
  const nextWeek = PLAN_STATUS[menu.nextWeekStatus] || UNKNOWN;
  const [tone, status] = menu.dayOff ? ['gray', 'Ngày nghỉ'] : thisWeek;
  return {
    key: 'menu',
    title: 'Thực đơn tuần',
    // Một thực đơn chung cho mọi điểm trường (NUT-13): bảng gộp một ô, tiến độ đếm một lần
    shared: true,
    tone,
    status,
    detail: `Tuần này: ${thisWeek[1]} · Tuần sau: ${nextWeek[1]}`,
    actions: [
      { label: 'Kế hoạch tuần', to: withQuery('/menu/weekly', { week: menu.weekStart }) },
      ...(menu.nextWeekStart ? [{ label: 'Tuần sau', to: withQuery('/menu/weekly', { week: menu.nextWeekStart }) }] : []),
    ],
  };
};

const mealCountRow = (campus, date) => {
  const counts = campus.mealCounts || {};
  const [tone, status] = MEAL_COUNT_STATUS[counts.status] || UNKNOWN;
  const sessions = (counts.sessions || []).map((s) => `${MEAL_SESSION_LABELS[s.session] || s.session} ${s.servings}`);
  let detail = 'Chưa có số suất.';
  if (counts.totalServings > 0)
    detail = sessions.length ? `${counts.totalServings} suất · ${sessions.join(', ')}` : `${counts.totalServings} suất`;
  return {
    key: 'mealCount',
    title: 'Số suất',
    tone,
    status,
    detail,
    actions: [{ label: 'Sổ suất ăn', to: withQuery('/attendance/meal-count', { date }) }],
  };
};

const DRY_STOCK_STATUS = {
  DAY_OFF: ['gray', () => 'Ngày nghỉ', () => 'Hôm nay không trừ kho.'],
  NO_MENU: ['gray', () => 'Không có thực đơn', () => 'Chưa có thực đơn đã công bố cho ngày này nên chưa trừ kho.'],
  WAITING_COUNT: ['orange', () => 'Chờ suất', () => 'Chờ số suất ăn được xác nhận.'],
  NOT_SYNCED: [
    'red',
    (d) => `Chưa trừ ${d.foodCount ?? 0} thực phẩm`,
    () => 'Suất đã xác nhận nhưng kho chưa trừ đủ (lần trừ tự động bị lỗi). Bấm "Đồng bộ kho" để trừ lại.',
  ],
  NOTHING_TO_DEDUCT: ['gray', () => 'Không có hàng khô cần trừ', () => 'Thực đơn hôm nay không có thực phẩm khô.'],
  DEDUCTED: [
    'green',
    (d) => `Đã trừ ${d.foodCount ?? 0} thực phẩm`,
    (d) => (d.openShortfallCount > 0 ? `Còn ${d.openShortfallCount} phần thiếu chờ bổ sung.` : 'Kho đã trừ theo số suất.'),
  ],
  SHORTFALL: [
    'red',
    (d) => `Thiếu ${d.shortfallFoodCount ?? 0} thực phẩm`,
    (d) => `Còn ${d.openShortfallCount ?? d.shortfallFoodCount ?? 0} phần thiếu chờ bổ sung.`,
  ],
};

const dryStockRow = (campus) => {
  const stock = campus.dryStock || {};
  const [baseTone, statusOf, detailOf] = DRY_STOCK_STATUS[stock.status] || ['gray', () => UNKNOWN[1], () => ''];
  // Đã trừ đủ hôm nay nhưng còn phần thiếu từ ngày cũ chưa bù: không báo xanh "xong"
  const tone = stock.status === 'DEDUCTED' && stock.openShortfallCount > 0 ? 'orange' : baseTone;
  const shortfall = stock.status === 'SHORTFALL';
  const link =
    shortfall || stock.openShortfallCount > 0
      ? { label: 'Phần thiếu', to: withQuery('/kitchen/stock-shortfalls', { campusId: campus.campusId }) }
      : { label: 'Lịch sử nhập/trừ', to: withQuery('/kitchen/stock-history', { campusId: campus.campusId }) };
  // NUT-11: BE báo số thực phẩm khô sắp thiếu tới hết tuần sau; lượng cần nhập thêm xem ở bản dự trù
  const upcoming = stock.upcomingShortFoodCount > 0;
  const upcomingText = upcoming
    ? `Sắp thiếu ${stock.upcomingShortFoodCount} thực phẩm khô từ ${formatWeekdayDate(stock.upcomingShortFrom)} — đặt thêm theo bản dự trù.`
    : '';
  const links = upcoming ? [link, { label: 'Bản dự trù', to: withQuery('/kitchen/forecast', { campusId: campus.campusId }) }] : [link];
  // INS-03: M1 kho khô đã ký thì BE chặn đồng bộ tay (mọi trạng thái kho); muốn đồng bộ phải Sửa lại biên bản M1 khô
  const signedText = stock.m1DrySigned ? 'Biên bản M1 kho khô đã ký — đồng bộ kho bị khóa (Sửa lại biên bản để đồng bộ).' : '';
  return {
    key: 'dryStock',
    title: 'Kho khô',
    tone,
    status: statusOf(stock),
    detail: [detailOf(stock), upcomingText, signedText].filter(Boolean).join(' '),
    // NOT_SYNCED: nút gọi BE trừ lại; BE trả cờ canSync theo quyền (BE cũ chưa có cờ thì vẫn hiện, BE kiểm quyền khi bấm)
    actions:
      stock.status === 'NOT_SYNCED' && !stock.m1DrySigned && stock.canSync !== false
        ? [{ key: 'syncStock', label: 'Đồng bộ kho', syncStock: true }, ...links]
        : links,
  };
};

const FRESH_STATUS = {
  NO_FORECAST: ['gray', 'Chưa có bản dự trù', 'Chưa có bản dự trù cho ngày này nên chưa kiểm nhận hàng tươi lần 1.'],
  ROUND1_PENDING: ['orange', 'Chờ kiểm lần 1', 'Kiểm nhận hàng tươi lần 1 so với bản dự trù.'],
  ROUND1_DONE: ['blue', 'Đã kiểm lần 1', 'Chờ số suất ăn được xác nhận để kiểm nhận lần 2.'],
  ROUND2_PENDING: ['orange', 'Chờ kiểm lần 2', 'Kiểm nhận hàng tươi lần 2 so với suất đã xác nhận.'],
  DONE: ['green', 'Đã kiểm đủ 2 lần', 'Hàng tươi hôm nay đã kiểm nhận cả hai lần.'],
  DAY_OFF: ['gray', 'Ngày nghỉ', 'Hôm nay không nhận hàng tươi.'],
};

// Dự trù lập cho cả trường: màn Cả trường của tuần chứa ngày này, đang lọc cơ sở này; thiếu ngày thì menu tự chọn tuần hiện tại
const schoolForecastPath = (campusId, date) => {
  if (!date) return '/kitchen/forecast';
  const week = mondayOf(date);
  return withQuery('/kitchen/forecast', { scope: 'school', campusId, week, date: date <= addDays(week, 4) ? date : week });
};

const freshReceiptRow = (campus, date) => {
  const [tone, status, detail] = FRESH_STATUS[campus.freshReceiptStatus] || [...UNKNOWN, ''];
  const noForecast = campus.freshReceiptStatus === 'NO_FORECAST';
  // INS-03: M1 hàng tươi đã ký thì BE khóa kiểm nhận cả hai lần tới khi Sửa lại biên bản
  const signed = !!campus.m1FreshSigned;
  const signedText = signed ? 'Biên bản M1 hàng tươi đã ký — kiểm nhận bị khóa (Sửa lại biên bản để sửa).' : '';
  return {
    key: 'freshReceipt',
    title: 'Hàng tươi lần 1/2',
    tone,
    status,
    detail: [detail, signedText].filter(Boolean).join(' '),
    actions: [
      noForecast
        ? { label: 'Lập dự trù cả trường', to: schoolForecastPath(campus.campusId, date) }
        : { label: signed ? 'Xem kiểm nhận' : 'Kiểm nhận', to: withQuery('/kitchen/fresh-receipts', { campusId: campus.campusId, date }) },
    ],
  };
};

const FOOD_SAMPLE_STATUS = {
  UP_TO_DATE: ['green', 'Đã duyệt hết', 'Không còn bản lưu mẫu hay hủy mẫu chờ duyệt.'],
  NONE: ['gray', 'Chưa có bản lưu mẫu', 'Bếp chưa ghi lưu mẫu nào cho ngày này.'],
};

const foodSampleRow = (campus, date) => {
  const pending = campus.foodSampleStatus === 'PENDING_APPROVAL';
  const [tone, status, detail] = pending
    ? ['purple', `${campus.foodSamplePendingCount ?? 0} chờ duyệt`, 'Mẫu lấy trong ngày đã chọn đang chờ duyệt lưu hoặc hủy.']
    : FOOD_SAMPLE_STATUS[campus.foodSampleStatus] || [...UNKNOWN, ''];
  return {
    key: 'foodSample',
    title: 'Lưu mẫu chờ duyệt',
    tone,
    status,
    detail,
    actions: [
      {
        label: pending ? 'Duyệt lưu mẫu' : 'Sổ lưu mẫu',
        to: withQuery('/kitchen/food-samples', {
          campusId: campus.campusId,
          ...(pending ? { status: 'pending' } : {}),
          to: date,
          from: date,
        }),
      },
    ],
  };
};

export const buildDayBoardRows = (campus, { date } = {}) => [
  menuRow(campus || {}),
  mealCountRow(campus || {}, date),
  dryStockRow(campus || {}),
  freshReceiptRow(campus || {}, date),
  foodSampleRow(campus || {}, date),
];

// Nhóm hiển thị của tông trạng thái cho dải số liệu đầu trang (chỉ đếm số việc theo tông BE đã trả, không đánh giá lại).
// Đỏ, cam, tím là việc người dùng cần làm (cùng tập với dòng "Việc tiếp theo"); xanh dương là chờ bước khác.
const TONE_BUCKET = { red: 'attention', orange: 'attention', purple: 'attention', blue: 'waiting', green: 'done', gray: 'idle' };

/** Đếm số việc của mọi điểm trường theo nhóm: cần xử lý · chờ bước khác · hoàn tất · chưa có thông tin hoặc ngày nghỉ. */
export const summarizeBoardRows = (rowsPerCampus) => {
  const total = { attention: 0, waiting: 0, done: 0, idle: 0 };
  const counted = rowsPerCampus.flatMap((rows, i) => (i ? rows.filter((row) => !row.shared) : rows));
  counted.forEach((row) => {
    total[TONE_BUCKET[row.tone] || 'idle'] += 1;
  });
  return total;
};

// Thứ tự ưu tiên tông khi chọn "Việc tiếp theo": đỏ (cần xử lý) trước, rồi cam/tím (đang chờ người làm); xanh dương là chờ bước khác
const NEXT_TONES = [['red'], ['orange', 'purple']];

/**
 * Chọn việc hiển thị ở dòng "Việc tiếp theo": việc đầu tiên theo thứ tự hàng cố định (thực đơn tuần → … → lưu mẫu), điểm trường
 * theo thứ tự BE trả, có tông BE đã gán là đỏ, nếu không có thì cam/tím. Không có ⇒ null. Việc chung cả trường trả campus null.
 * Chỉ chọn để hiển thị, không đánh giá lại.
 */
export const nextBoardTask = (rowsPerCampus, campuses) => {
  const taskCount = rowsPerCampus[0]?.length || 0;
  for (const tones of NEXT_TONES)
    for (let t = 0; t < taskCount; t += 1)
      for (let c = 0; c < rowsPerCampus.length; c += 1) {
        const row = rowsPerCampus[c][t];
        if (row && tones.includes(row.tone)) return { row, campus: row.shared ? null : campuses[c], action: row.actions[0] };
      }
  return null;
};
