/**
 * Gom chênh lệch bản dự trù đã chốt (BE tính sẵn trong `supplierDiffs`, đã quy đơn vị mua ở freshGoodsApi) để vẽ
 * trên bảng hàng tươi và in phiếu điều chỉnh theo nhà cung cấp. Không tính lại nghiệp vụ, chỉ gom và sắp xếp.
 */
export const UNASSIGNED_SUPPLIER = 'Chưa gán nhà cung cấp';

const cellKey = (foodId, date) => `${foodId}|${date}`;
const byName = (a, b) => a.localeCompare(b, 'vi');

export const diffCells = (diffs) => new Map((diffs || []).map((d) => [cellKey(d.food.id, d.date), d]));

export function linesWithDiffs(forecast) {
  const lines = forecast.lines || [];
  const known = new Set(lines.map((l) => String(l.food.id)));
  const extra = new Map();
  // Thực phẩm mới chỉ có trong cân đối (vd đổi món sau khi chốt): thêm dòng trống để ô vẫn hiện chênh lệch
  for (const d of forecast.supplierDiffs || []) {
    const id = String(d.food.id);
    if (!known.has(id) && !extra.has(id)) {
      extra.set(id, { food: d.food, purchaseTotal: 0, byDate: [], supplierId: null, supplierName: null });
    }
  }
  return [...lines, ...extra.values()];
}

export function changedLines(forecast) {
  const changed = new Set((forecast.supplierDiffs || []).map((d) => String(d.food.id)));
  return linesWithDiffs(forecast)
    .filter((l) => changed.has(String(l.food.id)))
    .sort(
      (a, b) => byName(a.supplierName || UNASSIGNED_SUPPLIER, b.supplierName || UNASSIGNED_SUPPLIER) || byName(a.food.name, b.food.name),
    );
}

// NCC của một ô: theo ngày (BE trả trong byDate). Chỉ lấy tên NCC của dòng khi ô đó cùng NCC với dòng, tránh gán nhầm
function cellSupplier(line, date, names) {
  const id = line?.byDate?.find((c) => c.date === date)?.supplierId ?? line?.supplierId;
  const idKey = id != null ? String(id) : null;
  let name;
  if (idKey != null && names.has(idKey)) name = names.get(idKey);
  else if (idKey == null || idKey === String(line?.supplierId)) name = line?.supplierName || UNASSIGNED_SUPPLIER;
  else name = UNASSIGNED_SUPPLIER;
  return { key: idKey != null ? `id:${idKey}` : `name:${name}`, name };
}

// supplierNames: id NCC → tên (vd từ useSuppliers); tên truyền vào thắng tên suy ra từ dòng
export function adjustmentBySupplier(forecast, supplierNames = new Map()) {
  const lines = linesWithDiffs(forecast);
  const names = new Map(lines.filter((l) => l.supplierId != null && l.supplierName).map((l) => [String(l.supplierId), l.supplierName]));
  for (const [id, name] of supplierNames) names.set(String(id), name);
  const byFood = new Map(lines.map((l) => [String(l.food.id), l]));
  const groups = new Map();
  for (const d of forecast.supplierDiffs || []) {
    const s = cellSupplier(byFood.get(String(d.food.id)), d.date, names);
    if (!groups.has(s.key)) groups.set(s.key, { key: s.key, name: s.name, rows: [] });
    groups.get(s.key).rows.push(d);
  }
  const list = [...groups.values()].sort((a, b) => byName(a.name, b.name));
  list.forEach((g) => g.rows.sort((a, b) => a.date.localeCompare(b.date) || byName(a.food.name, b.food.name)));
  return list;
}

export const adjustmentSummary = (groups) => ({
  foodCount: new Set(groups.flatMap((g) => g.rows.map((r) => String(r.food.id)))).size,
  supplierCount: groups.length,
});
