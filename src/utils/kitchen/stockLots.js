/*
 * Trình bày tồn kho khô: gom lô theo thực phẩm và nhắc hạn dùng. Chỉ để đọc cho dễ; lô nào được trừ trước, lô nào còn
 * dùng được do BE quyết định.
 */
import { formatDate } from '@/utils/format';

const round3 = (n) => Math.round(n * 1000) / 1000;

// Lô còn ít hơn số ngày này thì tô cảnh báo (gợi ý hiển thị, không chặn thao tác)
export const EXPIRY_WARN_DAYS = 14;

const dayNumber = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** Số ngày từ `today` đến hạn dùng (âm = đã quá hạn); null khi thiếu ngày. */
export const daysUntil = (expiryDate, today) => (expiryDate && today ? dayNumber(expiryDate) - dayNumber(today) : null);

/** { state: 'EXPIRED'|'SOON'|'OK'|'NONE', days } để tô màu nhãn hạn dùng. */
export const expiryStatus = (expiryDate, today) => {
  const days = daysUntil(expiryDate, today);
  if (days == null) return { state: 'NONE', days };
  if (days < 0) return { state: 'EXPIRED', days };
  return { state: days <= EXPIRY_WARN_DAYS ? 'SOON' : 'OK', days };
};

/** Có lô bị lấy quá số tồn không; `taken` = { [lotId]: lượng đang nhập }. Chỉ nhắc khi nhập, BE kiểm lại lúc ghi xuất. */
export const overLotStock = (lots, taken) => lots.some((lot) => Number(taken[lot.id]) > lot.qty);

/** Lô nhập mới nhất lên đầu; trùng ngày nhập thì lô tạo sau (id lớn hơn) đứng trước. Chỉ là thứ tự hiển thị, không đổi quy tắc xuất kho. */
const byNewestReceipt = (a, b) =>
  String(b.receivedDate || '').localeCompare(String(a.receivedDate || '')) || Number(b.id) - Number(a.id) || 0;

/** Gom lô theo thực phẩm (tên A-Z); trong mỗi thực phẩm xếp ngày nhập giảm dần (lô mới nhất trên cùng). */
export const groupLotsByFood = (lots = []) => {
  const groups = new Map();
  lots.forEach((lot) => {
    const key = String(lot.food?.id ?? lot.id);
    if (!groups.has(key)) groups.set(key, { food: lot.food, lots: [], remaining: 0 });
    const group = groups.get(key);
    group.lots.push(lot);
    group.remaining = round3(group.remaining + Number(lot.remaining || 0));
  });
  groups.forEach((g) => g.lots.sort(byNewestReceipt));
  return [...groups.values()].sort((a, b) => String(a.food?.name || '').localeCompare(String(b.food?.name || ''), 'vi'));
};

/** Tên người thao tác để hiện; BE trả mã số thay vì tên thì bỏ (không hiện ID cho người dùng). */
export const personName = (value) => (value == null || value === '' || /^\d+$/.test(String(value)) ? '' : String(value));

/** Gom dòng lịch sử theo ngày để đọc nhanh: dòng trừ theo ngày ăn, dòng còn lại theo ngày ghi; nhãn chỉ là ngày (cột Loại đã phân biệt); giữ thứ tự BE trả. */
export const groupMovementsByDay = (items) => {
  const groups = new Map();
  (items || []).forEach((m) => {
    const label = formatDate(m.mealDate || m.createdAt);
    if (!groups.has(label)) groups.set(label, { key: label, label, items: [] });
    groups.get(label).items.push(m);
  });
  return [...groups.values()];
};
