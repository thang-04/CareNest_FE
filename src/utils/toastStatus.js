const STATUS_LABELS = { success: 'Thành công', error: 'Thất bại', warning: 'Cảnh báo', info: 'Thông báo' };

// Lỗi do thao tác hoặc dữ liệu (kiểm tra, không tìm thấy, xung đột, sai định dạng tệp, tệp quá lớn):
// thông điệp tiếng Việt đã đủ, không ghi thêm gì
const PLAIN_CODES = new Set([400, 404, 409, 413, 415, 422]);

// Lời chỉ dẫn khi bị từ chối quyền (vd vừa bị thu quyền lúc đang thao tác)
export const FORBIDDEN_HINT = 'Cần làm: tải lại trang hoặc nhờ Hiệu trưởng cấp quyền.';

/**
 * Nội dung toast: chuỗi, hoặc lỗi đã chuẩn hoá { message, status } (axiosClient / ApiError của mock).
 * status 0 = không kết nối được máy chủ. Lỗi 403 kèm chỉ dẫn cách xử lý.
 */
export function toastContent(message) {
  if (message && typeof message === 'object') {
    const code = Number.isInteger(message.status) ? message.status : undefined;
    let text = message.message || '';
    if (code === 403 && !text.includes('Hiệu trưởng')) {
      text = text ? `${text.replace(/\.\s*$/, '')}. ${FORBIDDEN_HINT}` : FORBIDDEN_HINT;
    }
    return { text, code };
  }
  return { text: message ?? '', code: undefined };
}

/** Dòng trạng thái đầu toast: luôn nói rõ thành công / thất bại; lỗi quyền, máy chủ, mất kết nối ghi lý do bằng lời, không lộ mã kỹ thuật. */
export function toastStatusText(type, code) {
  const label = STATUS_LABELS[type] || STATUS_LABELS.info;
  if (type !== 'error' || code === undefined || PLAIN_CODES.has(code)) return label;
  if (code === 0) return `${label} · Mất kết nối`;
  if (code === 401) return `${label} · Hết phiên đăng nhập`;
  if (code === 403) return `${label} · Không có quyền`;
  if (code >= 500) return `${label} · Lỗi máy chủ`;
  return label;
}
