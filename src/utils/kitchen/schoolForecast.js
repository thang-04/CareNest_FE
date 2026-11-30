/** Mỗi cơ sở là một giao dịch; giữ phần đã lưu để lần thử lại chỉ xử lý phần thiếu. */
export async function createMissingSchoolForecasts({ api, request, campuses }) {
  const results = [];
  for (const campus of campuses) {
    const base = { campusId: campus.campusId, name: campus.name };
    if (campus.saved) {
      results.push({ ...base, status: 'existing', forecast: campus.forecast, message: 'Giữ bản dự trù đã có.' });
    } else if (!campus.canCreate) {
      results.push({ ...base, status: 'blocked', message: campus.reason || 'Chưa đủ điều kiện lập dự trù.' });
    } else {
      try {
        const forecast = await api.ensureSchoolForecast({ ...request, campusId: campus.campusId });
        results.push({ ...base, status: 'saved', forecast, message: 'Đã có bản dự trù.' });
      } catch (error) {
        results.push({ ...base, status: 'error', message: error.message || 'Chưa lập được dự trù. Vui lòng thử lại.' });
      }
    }
  }
  return results;
}
