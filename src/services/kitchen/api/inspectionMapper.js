import { INSPECTION_COLUMNS, INSPECTION_STATUS } from '@/models/kitchen/inspectionConstants';

/*
 * Đổi bản trả của BE (`GET /inspections/day`: sheets[] theo `tab` HOA, lịch sử `actorName`) sang shape màn hình đang dùng
 * (tabs theo khóa thường, `canEdit`/`canReopen` theo mẫu, `byName`). Hàm thuần.
 */

/** Mã mẫu BE (FRESH...) ⇄ khóa FE (fresh...). */
export const toApiTab = (tab) => String(tab).toUpperCase();
export const toUiTab = (tab) => String(tab).toLowerCase();

const editableColumns = (tab) => INSPECTION_COLUMNS[tab].filter((col) => !col.readOnly);

/** Ô PHT nhập luôn có giá trị ('' hoặc null cho số) để form không gặp undefined, như mock. */
const normalizeRow = (tab, row) => {
  const result = { ...row };
  editableColumns(tab).forEach((col) => {
    if (result[col.key] === undefined || result[col.key] === null) result[col.key] = col.type === 'number' ? null : '';
  });
  return result;
};

export const mapSheet = (sheet, { canEdit }) => {
  const tab = toUiTab(sheet.tab);
  const signed = sheet.status === INSPECTION_STATUS.SIGNED;
  const signature = sheet.signature ? { ...sheet.signature, signerName: sheet.signature.signerName || '' } : null;
  return {
    tab,
    rows: sheet.rows.map((row) => normalizeRow(tab, row)),
    status: sheet.status,
    version: sheet.version,
    updatedAt: sheet.updatedAt || null,
    signature,
    history: (sheet.history || []).map((event) => ({
      action: event.action,
      at: event.at,
      byName: event.actorName,
      note: event.note || '',
    })),
    header: { place: sheet.header?.place || '', checkedAt: sheet.header?.checkedAt || '' },
    // Mẫu đã ký bị khóa; chỉ "Sửa lại" (kèm lý do) mới mở khóa. Ngày đã qua vẫn ghi được, lưu kèm lý do (INS-05)
    canEdit: !!canEdit && !signed,
    canReopen: !!canEdit && signed,
    // BE nêu lý do chưa ký được (vd. sổ báo ăn chưa xác nhận); null ⇒ ký được
    signBlockedReason: signed ? '' : sheet.signBlockedReason || '',
  };
};

export const mapDay = (day) => {
  const entries = day.sheets.map((sheet) => [toUiTab(sheet.tab), mapSheet(sheet, { canEdit: day.canEdit })]);
  return {
    campusId: day.campusId,
    date: day.date,
    canEdit: day.canEdit,
    tabs: Object.fromEntries(entries),
  };
};

/** Nhà cung cấp BE `{ id, name, phone, address, deliveryPerson, ... }` → `{ id, name, address, phone, contactName }` (bỏ CCCD). */
export const mapSupplier = (supplier) => ({
  id: supplier.id,
  name: supplier.name,
  address: supplier.address || '',
  phone: supplier.phone || '',
  contactName: supplier.deliveryPerson || '',
});
