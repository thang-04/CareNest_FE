import { normalizeText } from '@/utils/format';

// Bộ lọc hiển thị trên danh sách BE đã trả (lọc tại chỗ, không đổi dữ liệu); ngày ISO YYYY-MM-DD so được bằng chuỗi.

export const matchesKeyword = (text, keyword) => {
  const q = normalizeText(keyword).trim();
  return !q || normalizeText(text).includes(q);
};

/** Khoảng [fromA, toA] giao [from, to]; chạm mép tính là giao, bỏ trống một đầu thì không chặn đầu đó. */
export const overlapsRange = (fromA, toA, from, to) => (!to || fromA <= to) && (!from || toA >= from);

const FORECAST_STATE = { current: true, replaced: false };

/** state: '' | 'current' | 'replaced'; bản BE cũ chưa có `current` chỉ hiện khi không lọc trạng thái. */
export const filterForecasts = (rows, { state = '', from = '', to = '' } = {}) =>
  (rows || []).filter((f) => (!state || f.current === FORECAST_STATE[state]) && overlapsRange(f.periodFrom, f.periodTo, from, to));

export const filterReceiptsByKeyword = (rows, q) => (rows || []).filter((r) => matchesKeyword(r.supplierName, q));

export const filterShortfalls = (rows, { q = '', from = '', to = '' } = {}) =>
  (rows || []).filter((r) => matchesKeyword(r.food?.name, q) && (!from || r.mealDate >= from) && (!to || r.mealDate <= to));

export const clampPage = (page, total, pageSize) => Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / pageSize)));
