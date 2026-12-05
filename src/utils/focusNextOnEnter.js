/** onKeyDown cho ô một dòng: Enter (không Shift, không đang gõ dấu) chuyển tới ô kế tiếp khớp selector trong cùng bảng. */
export const focusNextOnEnter = (selector) => (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent?.isComposing) return;
  e.preventDefault();
  const cells = [...(e.target.closest('table')?.querySelectorAll(selector) || [])];
  cells[cells.indexOf(e.target) + 1]?.focus();
};
