// Phóng tối đa để chữ không quá to trên màn rất rộng; thu nhỏ thoải mái cho màn hẹp.
export const MAX_SCALE = 2;

/** Vùng cuộn gần nhất bao ngoài `el` (thường là thân modal); `styleOf` mặc định getComputedStyle. */
export const scrollParentOf = (el, styleOf = getComputedStyle) => {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(styleOf(node).overflowY)) return node;
  }
  return null;
};

/**
 * Vùng cuộn luôn chừa chỗ thanh cuộn. Không chừa thì tờ vừa chớm cao hơn khung sẽ lặp mãi:
 * thanh cuộn bật làm khung hẹp lại, tờ thu nhỏ hết cần cuộn, thanh cuộn tắt, tờ phóng lại (nháy liên tục).
 * Trả hàm khôi phục giá trị cũ.
 */
export const reserveScrollbarGutter = (scroller) => {
  if (!scroller) return () => {};
  const previous = scroller.style.scrollbarGutter;
  scroller.style.scrollbarGutter = 'stable';
  return () => {
    scroller.style.scrollbarGutter = previous;
  };
};

/** Bề rộng trong (trừ padding) của `el`. */
export const innerWidthOf = (el, styleOf = getComputedStyle) => {
  const style = styleOf(el);
  return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
};

/**
 * Hàm đo cho ResizeObserver: phóng/thu tờ giấy (con đầu của `box`) theo bề rộng `frame`.
 * Chỉ ghi DOM khi tỉ lệ hoặc cỡ tờ thật sự đổi để lần ghi không tự kích observer thêm vòng nữa; trả true khi có ghi.
 * `options`: `availOf(frame)` bề rộng dành cho tờ, `scaleFor(avail, naturalW)` tỉ lệ (mặc định vừa khung, tối đa MAX_SCALE),
 * `onScale(scale, fit)` báo tỉ lệ đang áp và tỉ lệ vừa khung (cho thanh thu phóng).
 */
export const createPaperMeasure = (frame, stage, box, styleOf = getComputedStyle, options = {}) => {
  const {
    availOf = (el) => innerWidthOf(el, styleOf),
    scaleFor = (avail, naturalW) => Math.min(MAX_SCALE, avail / naturalW),
    onScale,
  } = options;
  let last = '';
  return () => {
    const sheet = box.firstElementChild;
    if (!sheet) return false;
    const avail = availOf(frame);
    const naturalW = sheet.offsetWidth;
    if (!naturalW || avail <= 0) return false;
    const scale = scaleFor(avail, naturalW);
    const key = `${scale}|${naturalW}|${sheet.offsetHeight}`;
    if (key === last) return false;
    last = key;
    box.style.transform = `scale(${scale})`;
    stage.style.width = `${naturalW * scale}px`;
    stage.style.height = `${sheet.offsetHeight * scale}px`;
    onScale?.(scale, avail / naturalW);
    return true;
  };
};
