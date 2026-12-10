/*
 * Bộ chọn phiên bản dùng chung cho mọi danh sách hồ sơ kế hoạch giáo dục (năm học, tổ, kế hoạch giáo dục chủ đề, ngày).
 * Mặc định Hiện hành; "Bản cũ" lọc ở FE: lấy một lần số lượng lớn rồi tự cắt trang (số bản cũ mỗi năm nhỏ).
 */
export const VERSION_VIEW = { ALL: 'all', CURRENT: 'current', OLD: 'old' };

export const DEFAULT_VERSION_VIEW = VERSION_VIEW.CURRENT;

export const VERSION_VIEW_OPTIONS = [
  { value: VERSION_VIEW.ALL, label: 'Tất cả' },
  { value: VERSION_VIEW.CURRENT, label: 'Hiện hành' },
  { value: VERSION_VIEW.OLD, label: 'Bản cũ' },
];

export const OLD_FETCH_SIZE = 200;

/** BE chỉ ẩn bản đã thay thế khi xem Hiện hành; Tất cả và Bản cũ lấy đủ rồi lọc ở FE. */
export const currentOnlyOf = (view) => view === VERSION_VIEW.CURRENT;

/** Trang page (từ 1) của danh sách đã lọc ở FE. */
export const pageSlice = (items, page, size) => items.slice((page - 1) * size, page * size);

/**
 * Số phiên bản của dòng hồ sơ lớp đang hiện: đã ban hành = lần ban hành cuối (bản cũ chưa có lần nào = 1);
 * Nháp/Trả lại (kể cả điều chỉnh) = lần ban hành cuối + 1, như kế hoạch năm học và tổ.
 */
export const workingVersionOf = (releases, issued) => {
  const last = releases.at(-1)?.version ?? 0;
  return issued ? Math.max(last, 1) : last + 1;
};
