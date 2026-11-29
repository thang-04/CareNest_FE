import { AllergenChips } from '@/components/menu-planning/MenuBadges';
import { ContractStatusBadge } from '@/components/menu-planning/ContractStatusBadge';
import {
  FOOD_GROUP_LABELS,
  FOOD_ORIGIN_LABELS,
  FOOD_STORAGE_LABELS,
  FOOD_UNIT_LABELS,
  formatMoney,
} from '@/models/menu-planning/menuPlanningConstants';

/** Ô "Thông tin chung" của một thực phẩm cho `InfoGrid`: dùng chung trang chi tiết và hộp xem nhanh thực phẩm. */
export const foodInfoItems = (f) => [
  { label: 'Mã', value: <span className="fw-600">{f.code}</span> },
  { label: 'Nhóm', value: FOOD_GROUP_LABELS[f.group] },
  { label: 'Nguồn gốc', value: FOOD_ORIGIN_LABELS[f.origin] || <span className="td-warn">Chưa có</span> },
  { label: 'Bảo quản', value: FOOD_STORAGE_LABELS[f.storage] || '—' },
  { label: 'Đơn vị tính', value: f.purchaseUnit || '—' },
  {
    label: 'Quy đổi',
    value: `1 ${f.purchaseUnit || 'đơn vị'} = ${(f.purchaseUnitSize ?? 0).toLocaleString('vi-VN')} ${FOOD_UNIT_LABELS[f.unit]}`,
  },
  { label: 'Tỷ lệ thải bỏ', value: `${f.wastePct ?? 0}%` },
  {
    label: 'Đơn giá',
    value: <span className="fw-600">{f.unitPrice == null ? 'Chưa có' : `${formatMoney(f.unitPrice)} / ${f.purchaseUnit}`}</span>,
  },
  {
    label: 'Nhà cung cấp',
    value: f.supplierName ? (
      <span className="td-chips">
        {f.supplierName} <ContractStatusBadge status={f.contractStatus} size="sm" />
      </span>
    ) : (
      <span className="td-warn">Chưa gán</span>
    ),
  },
  { label: 'Hay dùng', value: f.favorite ? 'Có' : 'Không' },
  { label: 'Chất gây dị ứng', wide: true, value: <AllergenChips allergens={f.allergens} empty="Không có" /> },
  { label: 'Ghi chú', wide: true, value: f.note || '—' },
];
