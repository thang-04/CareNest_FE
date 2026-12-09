import { NOTE_MAX } from '@/models/kitchen/kitchenConstants';
import { toPurchaseQuantity } from './stockUnits';

/** Ghi chú phiếu nhập giới hạn NOTE_MAX ký tự như BE (`StockReceiptRequest.note`); báo lỗi thay vì cắt ngầm khi dán. */
export const receiptNoteError = (note) =>
  String(note || '').length > NOTE_MAX ? `Ghi chú không được vượt quá ${NOTE_MAX} ký tự` : undefined;

/* Form phiếu nhập kho khô: số lượng nhập theo đơn vị mua. Kiểm tra chỉ để nhắc nhập đủ ô; BE kiểm tra thật khi lưu/xác nhận. */
let lineSeq = 0;
export const emptyLine = (over = {}) => ({
  key: `line-${(lineSeq += 1)}`,
  foodId: '',
  lotNo: '',
  expiryDate: '',
  purchaseQty: '',
  unitPrice: '',
  ...over,
});

export const emptyReceiptForm = ({ campusId = '', today = '', foodId = '' } = {}) => ({
  campusId,
  supplierId: '',
  receivedDate: today,
  note: '',
  lines: [emptyLine({ foodId })],
});

/** Phiếu BE -> giá trị form (số lượng đổi sang đơn vị mua). */
export const receiptToForm = (receipt) => ({
  campusId: String(receipt.campusId ?? ''),
  supplierId: String(receipt.supplierId ?? ''),
  receivedDate: receipt.receivedDate || '',
  note: receipt.note || '',
  lines: (receipt.lines || []).map((line) =>
    emptyLine({
      foodId: String(line.food?.id ?? ''),
      lotNo: line.lotNo || '',
      expiryDate: line.expiryDate || '',
      purchaseQty: String(toPurchaseQuantity(line.quantity, line.food)),
      unitPrice: line.unitPrice == null ? '' : String(line.unitPrice),
    }),
  ),
});

/** Số lô gợi ý L{yyMMdd}-{mã thực phẩm} từ ngày nhập (YYYY-MM-DD); thiếu ngày hoặc mã thì để trống để người dùng tự nhập. */
export const autoLotNo = (receivedDate, foodCode) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(receivedDate || ''));
  const code = String(foodCode || '').trim();
  return m && code ? `L${m[1].slice(2)}${m[2]}${m[3]}-${code}` : '';
};

/** Số lô gợi ý chưa bị dùng: `base`, rồi `base-2`, `base-3`…; `taken` = tập số lô (chữ thường) đã có trong kho hoặc trên phiếu. */
export const uniqueLotNo = (base, taken) => {
  if (!base) return '';
  let candidate = base;
  for (let n = 2; taken.has(candidate.toLowerCase()); n += 1) candidate = `${base}-${n}`;
  return candidate;
};

/** Số lô còn là bản tự sinh của `base` (chính nó hoặc kèm đuôi -n), chưa bị người dùng gõ đè. */
export const isAutoLotNo = (lotNo, base) =>
  !!base && (lotNo === base || (String(lotNo).startsWith(`${base}-`) && /^\d+$/.test(String(lotNo).slice(base.length + 1))));

const blank = (v) => v === '' || v == null;

/**
 * NUT-11: số lô định danh một lô trong kho điểm trường, kể cả khác thực phẩm ⇒ dòng sau trùng số lô dòng trước (không phân biệt
 * hoa thường) bị báo lỗi. `lotLine` chọn dòng thành lô (kiểm nhận: dòng không đạt không vào kho). BE kiểm lại cả lô đã có trong kho.
 */
export const duplicateLotErrors = (lines, lotLine = () => true) => {
  const errors = {};
  const seen = new Set();
  lines.forEach((line, i) => {
    const key = String(line.lotNo || '')
      .trim()
      .toLowerCase();
    if (!key || !lotLine(line)) return;
    if (seen.has(key)) errors[`lines.${i}.lotNo`] = 'Số lô trùng với dòng khác trên phiếu';
    seen.add(key);
  });
  return errors;
};

/** Lỗi theo ô: { campusId, supplierId, receivedDate, lines, 'lines.0.purchaseQty', … }. Rỗng = đủ để gửi. */
export const validateReceiptForm = (form) => {
  const errors = {};
  if (blank(form.campusId)) errors.campusId = 'Chọn điểm trường';
  if (blank(form.supplierId)) errors.supplierId = 'Chọn nhà cung cấp';
  if (blank(form.receivedDate)) errors.receivedDate = 'Chọn ngày nhập kho';
  const noteError = receiptNoteError(form.note);
  if (noteError) errors.note = noteError;
  if (!form.lines.length) errors.lines = 'Thêm ít nhất một thực phẩm';
  form.lines.forEach((line, i) => {
    if (blank(line.foodId)) errors[`lines.${i}.foodId`] = 'Chọn thực phẩm';
    if (blank(line.lotNo)) errors[`lines.${i}.lotNo`] = 'Nhập số lô';
    if (blank(line.expiryDate)) errors[`lines.${i}.expiryDate`] = 'Chọn hạn sử dụng';
    if (blank(line.purchaseQty) || !(Number(line.purchaseQty) > 0)) errors[`lines.${i}.purchaseQty`] = 'Nhập số lượng lớn hơn 0';
    if (blank(line.unitPrice) || !(Number(line.unitPrice) >= 0)) errors[`lines.${i}.unitPrice`] = 'Nhập đơn giá';
  });
  return { ...duplicateLotErrors(form.lines), ...errors };
};

// Tên ô trong lỗi BE (lines[0].quantity) -> ô trên form (lines.0.purchaseQty)
const LINE_FIELD = { quantity: 'purchaseQty' };

/** Lỗi 400 của BE (details theo tên field DTO) -> khóa ô của form; phần không nhận ra gom vào `_form`. */
export const mapReceiptErrors = (details = {}) =>
  Object.fromEntries(
    Object.entries(details).map(([key, message]) => {
      const line = /^lines\[(\d+)\]\.(\w+)$/.exec(key);
      if (line) return [`lines.${line[1]}.${LINE_FIELD[line[2]] || line[2]}`, message];
      return [key, message];
    }),
  );
