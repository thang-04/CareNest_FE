import { devNow } from '@/utils/devClock';
const pad = (n) => String(n).padStart(2, '0');

/** Giữ các đoạn ngày/tháng khi sửa giữa chuỗi; chỉ tự chèn dấu khi người dùng gõ liền 8 chữ số. */
export const normalizeDateInput = (raw) => {
  const value = String(raw || '').replace(/[^\d/]/g, '');
  if (!value.includes('/')) {
    const digits = value.slice(0, 8);
    return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
  }
  // Có dấu "/" do người dùng gõ: giữ dấu (kể cả ở cuối, vd "5/"), đoạn ngày/tháng quá 2 số thì phần dư sang đoạn sau
  const parts = value.split('/').slice(0, 3);
  const out = [];
  let carry = '';
  parts.forEach((part, i) => {
    const seg = carry + part;
    carry = '';
    if (i < 2 && seg.length > 2) {
      out.push(seg.slice(0, 2));
      carry = seg.slice(2);
    } else {
      out.push(i === 2 ? seg.slice(0, 4) : seg);
    }
  });
  if (carry) out.push(carry.slice(0, 4));
  return out.slice(0, 3).join('/');
};

/** "5/9/2027" -> "05/09/2027"; text that is not d/m/yyyy is returned unchanged. */
export const padDisplayDate = (text) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text || '');
  return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : text;
};

/** yyyy-mm-dd or ISO -> dd/mm/yyyy */
export const formatDate = (value) => {
  if (!value) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}/${m}/${y}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

const WEEKDAY_NAMES = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];

/** yyyy-mm-dd -> "thứ Tư 11/11" (thứ trong tuần + ngày/tháng). */
export const formatWeekdayDate = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAY_NAMES[new Date(y, m - 1, d).getDay()]} ${pad(d)}/${pad(m)}`;
};

/** dd/mm/yyyy -> yyyy-mm-dd; null when the text is not a real calendar date (31/02, 29/02 of a non-leap year…). */
export const parseDisplayDate = (text) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text || '');
  if (!m) return null;
  const y = m[3];
  const d = m[1].padStart(2, '0');
  const mo = m[2].padStart(2, '0');
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== Number(mo) - 1 || date.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo}-${d}`;
};

/** True for a real yyyy-mm-dd date. */
export const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !!parseDisplayDate(formatDate(value));

/** ISO -> dd/mm/yyyy HH:mm */
export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${formatDate(value)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** ISO -> HH:mm (giờ máy, cùng cách formatDateTime) */
export const formatTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const timeAgo = (value) => {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return formatDateTime(value);
};

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DAY_MS = 86400000;

/** Số ngày lịch địa phương từ value tới now (0 = cùng ngày, 1 = hôm qua); NaN khi value sai. */
export const calendarDaysAgo = (value, now = devNow()) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NaN;
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(now) - start(date)) / DAY_MS);
};

/** Mốc ngày của thông báo theo lịch địa phương: 'today' | 'yesterday' | 'older'. */
export const notificationDayKey = (value, now = devNow()) => {
  const days = calendarDaysAgo(value, now);
  if (!(days >= 1)) return 'today';
  return days === 1 ? 'yesterday' : 'older';
};

/** Thời gian ngắn cho thông báo: "5 phút trước", "Hôm qua 09:00", "T2 05/12 09:00", "05/12/2026". */
export const formatNotificationTime = (value, now = devNow()) => {
  const days = calendarDaysAgo(value, now);
  if (Number.isNaN(days)) return '—';
  const date = new Date(value);
  if (days <= 0) {
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    if (minutes < 1) return 'Vừa xong';
    if (minutes < 60) return `${minutes} phút trước`;
    return `${Math.floor(minutes / 60)} giờ trước`;
  }
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (days === 1) return `Hôm qua ${time}`;
  if (days < 7) return `${WEEKDAY_SHORT[date.getDay()]} ${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${time}`;
  return formatDate(value);
};

export const todayInput = () => {
  const d = devNow();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** yyyy-mm-dd cộng / trừ số ngày, tính theo lịch địa phương (không qua toISOString). */
export const addDays = (iso, days) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  const date = new Date(y, m - 1, d + days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Ngày địa phương yyyy-mm-dd của một thời điểm ISO (toISOString lệch múi giờ). */
export const localDateOf = (value) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** 1500000 -> '1.500.000 đ'; không phải số -> '—'. */
export const formatMoney = (n) => (typeof n === 'number' && !Number.isNaN(n) ? `${Math.round(n).toLocaleString('vi-VN')} đ` : '—');

/** Số lượng tối đa 3 số lẻ theo định dạng Việt Nam (2,4); không phải số -> '—'. */
export const formatQty = (n) =>
  n === null || n === undefined || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 });

/** Số có dấu và đủ số lẻ (z-score): 2.31 -> '+2,31', -0.5 -> '-0,50', 0 -> '0,00'; không phải số -> '—'. */
export const formatSigned = (n, digits = 2) =>
  n === null || n === undefined || n === '' || Number.isNaN(Number(n))
    ? '—'
    : Number(n).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: 'exceptZero' });

/** Lower-case and strip Vietnamese accents for search. */
export const normalizeText = (text) =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

export const initials = (name) =>
  String(name || '')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/** Chỉ số màu pastel 0–4 cố định theo tên (avatar chữ cái; chỉ trang trí). */
export const avatarTone = (name) => [...String(name || '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 5;

/** Ngày đầu, ngày cuối của tháng chứa ngày ISO `date` (YYYY-MM-DD), không qua múi giờ. */
export const monthRangeOf = (date) => {
  const [y, m] = String(date).split('-').map(Number);
  const mm = String(m).padStart(2, '0');
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
};
