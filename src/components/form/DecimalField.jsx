import { forwardRef } from 'react';
import { TextField } from './Field';

// Chỉ một dấu phân cách thì đổi dấu; gõ dở sai dạng ("1.250.000") giữ nguyên chữ để kiểm lỗi của form chặn, không đoán số
const DECIMAL = /^\d*[.,]?\d*$/;
const TYPEABLE = /^[\d.,]*$/;
const toText = (value) => {
  const text = String(value ?? '');
  return DECIMAL.test(text) ? text.replace('.', ',') : text;
};
// Gán lại chữ trong ô mà không để con trỏ nhảy về cuối (gõ tiếp sẽ sai vị trí)
const rewrite = (input, text, caret) => {
  input.value = text;
  input.setSelectionRange(caret, caret);
};

/**
 * Ô số không âm có phần thập phân: hiện dấu phẩy, gõ `,` hay `.` đều nhận, giống nhau ở mọi ngôn ngữ trình duyệt.
 * Không dùng type="number" vì Chrome tiếng Anh nhận "3,5" thành 35. `onChange(value)` nhận chuỗi số dấu chấm ('3.5', '' khi
 * trống) để đưa thẳng vào Number(); giới hạn min / max do kiểm lỗi của form. Prop khác như `TextField`.
 *
 * <DecimalField value={line.qty} onChange={(v) => setLine(i, { qty: v })} aria-label="Số lượng" />
 */
export const DecimalField = forwardRef(function DecimalField({ value, onChange, ...props }, ref) {
  const shown = toText(value);
  const change = ({ target }) => {
    const typed = target.value;
    const caret = target.selectionStart;
    const text = typed.trim();
    if (!TYPEABLE.test(text)) return rewrite(target, shown, Math.max(0, caret - (typed.length - shown.length)));
    if (text !== toText(text)) rewrite(target, toText(text), caret);
    return onChange?.(DECIMAL.test(text) ? text.replace(',', '.') : text);
  };
  return <TextField autoComplete="off" {...props} ref={ref} inputMode="decimal" value={shown} onChange={change} />;
});
