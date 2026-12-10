// Độ rộng sidebar người dùng kéo: kẹp trong [MIN, MAX]; thu gọn chỉ còn icon là nút riêng ở header, không qua đây
export const SIDEBAR_WIDTH_KEY = 'carenest.sidebar.width';
export const SIDEBAR_MIN_WIDTH = 224; // nhãn mục cha còn ~15 ký tự mỗi dòng, nhãn dài xuống tối đa 2 dòng
export const SIDEBAR_MAX_WIDTH = 360;
export const SIDEBAR_DEFAULT_WIDTH = 284; // bằng --sidebar-width trong tokens.css
export const SIDEBAR_WIDTH_STEP = 16;

export const clampSidebarWidth = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return SIDEBAR_DEFAULT_WIDTH;
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(n)));
};

export const readSidebarWidth = (storage = globalThis.localStorage) => {
  try {
    const raw = storage?.getItem(SIDEBAR_WIDTH_KEY);
    return raw == null ? SIDEBAR_DEFAULT_WIDTH : clampSidebarWidth(raw);
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
};

export const writeSidebarWidth = (width, storage = globalThis.localStorage) => {
  try {
    storage?.setItem(SIDEBAR_WIDTH_KEY, String(clampSidebarWidth(width)));
  } catch {
    /* storage blocked: keep in memory only */
  }
};

/** Độ rộng mới khi kéo: sidebar nằm bên trái nên kéo sang phải (x tăng) là nới rộng. */
export const widthFromDrag = (startWidth, startX, currentX) => clampSidebarWidth(startWidth + (currentX - startX));

/** Phím trên tay kéo: ←/→ đổi một bước, Home/End về mức nhỏ nhất/lớn nhất; phím khác trả null. */
export const widthFromKey = (width, key) => {
  switch (key) {
    case 'ArrowLeft':
      return clampSidebarWidth(width - SIDEBAR_WIDTH_STEP);
    case 'ArrowRight':
      return clampSidebarWidth(width + SIDEBAR_WIDTH_STEP);
    case 'Home':
      return SIDEBAR_MIN_WIDTH;
    case 'End':
      return SIDEBAR_MAX_WIDTH;
    default:
      return null;
  }
};
