import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/* Ô nhập trong bảng kiểu bảng mục tiêu năm / giáo án (lớp CSS ga-cell-input, ga-cell-text trong education-plan.css). */

// Ô nhập tự cao theo nội dung để đọc đủ đoạn dài, không cuộn trong ô: trình duyệt có `field-sizing: content`
// (education-plan.css) thì CSS tự lo, không đo bằng JS; trình duyệt cũ mới đo
export const NATIVE_FIT = typeof CSS !== 'undefined' && !!CSS.supports?.('field-sizing', 'content');
export const fitHeight = (el) => {
  if (!el || NATIVE_FIT) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
};

/** Enter dùng chung các bảng kế hoạch giáo dục: không tính Shift+Enter và lúc bộ gõ tiếng Việt đang ghép dấu. */
export const enterKey = (e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing;

/** Đặt con trỏ vào ô vừa tạo sau lần vẽ lại; ô trong bảng đo lại chiều cao khi đổi cỡ cửa sổ. */
export function useCellFocus() {
  const [focusId, setFocusId] = useState(null);
  useEffect(() => {
    if (!focusId) return;
    const el = document.querySelector(`[data-focus="${focusId}"]`);
    // Dòng mới nằm đúng chỗ đang gõ nên không cuộn trang khi chuyển con trỏ sang ô mới
    el?.focus({ preventScroll: true });
    el?.setSelectionRange?.(el.value.length, el.value.length);
    setFocusId(null);
  }, [focusId]);
  useEffect(() => {
    if (NATIVE_FIT) return undefined;
    const fitAll = () => document.querySelectorAll('.ga-cell-input').forEach(fitHeight);
    window.addEventListener('resize', fitAll);
    return () => window.removeEventListener('resize', fitAll);
  }, []);
  return setFocusId;
}

/** Ô chữ trong bảng: gõ thẳng khi sửa được, chữ thường (giữ xuống dòng) khi chỉ xem. */
export function Cell({ value, onChange, editable, label, placeholder, onKeyDown, ...rest }) {
  const ref = useRef(null);
  // Đo lại chiều cao sau khi bảng có độ rộng thật (lần vẽ đầu cột còn hẹp nên ô bị cao) và khi đổi cỡ cửa sổ;
  // chỉ đo khi chữ đổi hoặc đổi chế độ sửa, vì trang dài có hàng trăm ô, đo mỗi lần vẽ lại sẽ giật
  useLayoutEffect(() => {
    if (NATIVE_FIT) return undefined;
    fitHeight(ref.current);
    const id = requestAnimationFrame(() => fitHeight(ref.current));
    return () => cancelAnimationFrame(id);
  }, [value, editable]);
  useEffect(() => {
    if (NATIVE_FIT) return undefined;
    const onResize = () => fitHeight(ref.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  if (!editable) return <div className="ga-goal-table__pad ga-cell-text">{value?.trim() ? value : <span className="muted">—</span>}</div>;
  return (
    <textarea
      className="ga-cell-input"
      rows={1}
      ref={ref}
      onInput={(e) => fitHeight(e.target)}
      aria-label={label}
      placeholder={placeholder}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      {...rest}
    />
  );
}

/** Bấm vào phần trống của ô (dưới ô nhập khi hàng cao hơn) cũng đặt con trỏ vào ô nhập, như bảng tính. */
export const focusCell = (e) => {
  if (e.target.tagName !== 'TD') return;
  const input = e.target.querySelector('.ga-cell-input');
  if (!input) return;
  e.preventDefault();
  input.focus();
};
