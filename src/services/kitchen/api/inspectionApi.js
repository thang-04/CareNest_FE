import { axiosClient } from '@/services/http/axiosClient';
import { mapDay, mapSheet, mapSupplier, toApiTab } from '@/services/kitchen/api/inspectionMapper';

/*
 * Biên bản kiểm thực ba bước M1–M3 và soát sổ lưu mẫu M5 (INS-01..04): contract ở BE `docs/modules/nutrition.md`. Cùng tên hàm và
 * tham số với mock; BE trả `{ sheets[] }` nên bản trả được đổi sang shape màn hình ở `inspectionMapper`. Quyền ghi/ký
 * (`canEdit`) do BE trả; người dùng lấy từ token.
 */

const params = ({ campusId, date }) => ({ params: { campusId, date } });

export const inspectionApi = {
  getInspectionDay: async ({ campusId, date }) => mapDay(await axiosClient.get('/inspections/day', { params: { campusId, date } })),
  /**
   * `header` = { place, checkedAt }, `rows` = [{ key, ...ô nhập }], `version` = phiên bản đang sửa (0 khi chưa lưu);
   * lệch phiên bản ⇒ 409 vì có người lưu trước. `reason` bắt buộc khi ghi biên bản của ngày đã qua (INS-05).
   */
  saveInspectionTab: async ({ campusId, date, tab, header, rows, version, reason }) => {
    const sheet = await axiosClient.put(
      `/inspections/day/${toApiTab(tab)}`,
      { expectedVersion: version ?? 0, header, rows, reason: reason || undefined },
      params({ campusId, date }),
    );
    return { version: sheet.version, status: sheet.status };
  },
  /** Nhà cung cấp đang dùng (danh mục bán trú) để điền nhanh "Nơi cung cấp". */
  getInspectionSuppliers: async () => (await axiosClient.get('/nutrition/suppliers', { params: { status: 'ACTIVE' } })).map(mapSupplier),
  /** Mở khóa mẫu đã ký để sửa: bắt buộc `reason` (≥ 3 ký tự); BE đưa lần chốt cũ vào lịch sử. */
  reopenInspectionTab: async ({ campusId, date, tab, reason }) => {
    const sheet = await axiosClient.post(`/inspections/day/${toApiTab(tab)}/reopen`, { reason }, params({ campusId, date }));
    return { status: sheet.status };
  },
  /** Chốt mẫu (INS-03): `signerName` in ở ô Người kiểm tra; trống ⇒ bản in chừa chỗ để trường ký tay. */
  signInspectionTab: async ({ campusId, date, tab, signerName }) => {
    const sheet = await axiosClient.post(`/inspections/day/${toApiTab(tab)}/sign`, { signerName }, params({ campusId, date }));
    const mapped = mapSheet(sheet, { canEdit: true });
    return { status: mapped.status, signature: mapped.signature };
  },
};
