/** Mỗi cơ sở là một giao dịch; giữ phần đã lưu để lần thử lại chỉ xử lý phần thiếu. */
export async function createMissingSchoolForecasts({ api, request, campuses }) {
  const results = [];
  for (const campus of campuses) {
    const base = { campusId: campus.campusId, name: campus.name };
    if (campus.saved) {
      results.push({ ...base, status: 'existing', forecast: campus.forecast, message: 'Đã có bản dự trù.' });
    } else if (!campus.canCreate) {
      results.push({ ...base, status: 'blocked', message: campus.reason || 'Chưa đủ điều kiện lập dự trù.' });
    } else {
      try {
        const forecast = await api.ensureSchoolForecast({ ...request, campusId: campus.campusId });
        results.push({ ...base, status: 'saved', forecast, message: 'Đã lưu bản dự trù nháp.' });
      } catch (error) {
        results.push({ ...base, status: 'error', message: error.message || 'Chưa lập được dự trù. Vui lòng thử lại.' });
      }
    }
  }
  return results;
}

/** Dòng đặt hàng in: lượng cả kỳ và từng ngày theo đơn vị mua, đúng số BE trả. */
export const toOrderRow = (line) => ({
  food: line.food,
  qty: line.purchaseTotal,
  days: new Map((line.byDate || []).map((cell) => [cell.date, cell.purchaseQuantity])),
});

/**
 * Gom bản dự trù từng cơ sở thành phiếu đặt cả trường: nhà cung cấp → cơ sở nhận hàng → dòng thực phẩm, để NCC biết giao
 * mỗi cơ sở bao nhiêu mỗi ngày. NCC theo dòng BE trả (NCC ngày đầu có lượng); `preview` = cơ sở chưa lập, số xem trước.
 */
export function groupSchoolOrderBySupplier(campuses) {
  const suppliers = [];
  for (const campus of campuses) {
    for (const line of campus.forecast?.lines || []) {
      const key = line.supplierId == null ? 'none' : String(line.supplierId);
      let supplier = suppliers.find((s) => s.key === key);
      if (!supplier) suppliers.push((supplier = { key, name: line.supplierName || 'Chưa gán nhà cung cấp', campuses: [] }));
      let target = supplier.campuses.find((c) => c.campusId === campus.campusId);
      if (!target) supplier.campuses.push((target = { campusId: campus.campusId, name: campus.name, preview: !campus.saved, rows: [] }));
      target.rows.push(toOrderRow(line));
    }
  }
  return suppliers;
}

/** Trạng thái bản dự trù của cơ sở; null khi chưa lập. */
export const schoolCampusStatus = (campus) => (campus.saved ? (campus.forecast?.status ?? null) : null);
