/** Bộ lọc trống của bảng phiếu nhập trên chi tiết nhà cung cấp. */
export const EMPTY_SUPPLIER_RECEIPT_FILTERS = { status: '', campusId: '', from: '', to: '' };

export const hasSupplierReceiptFilters = (f) => !!(f.status || f.campusId || f.from || f.to);

/** Lọc phiếu đã tải theo lựa chọn của người xem (ngày `YYYY-MM-DD` so chuỗi, hai đầu khoảng tính cả ngày đó). */
export const filterSupplierReceipts = (rows, { status, campusId, from, to } = {}) =>
  (rows || []).filter(
    (r) =>
      (!status || r.status === status) &&
      (!campusId || String(r.campusId) === String(campusId)) &&
      (!from || r.date >= from) &&
      (!to || r.date <= to),
  );
