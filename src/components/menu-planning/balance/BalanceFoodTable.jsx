import { useState } from 'react';
import { Button, Checkbox, DataTable } from '@/components';
import { Info } from '@/components/ui/icons';
import { FoodInfoModal } from '@/components/menu-planning/FoodInfoModal';
import { NumberCell } from '@/components/menu-planning/balance/NumberCell';
import { MEAL_SESSION_LABELS, formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { baseUnitLabels } from '@/utils/menu-planning/foodUnits';
import { formatAmount, foodRowsOf, storageGroupLabel, withStorageOrder } from '@/utils/menu-planning/dayBalance';

const money = (value) => (value == null ? '—' : formatMoney(Number(value)));

// Cột BE tính, ẩn mặc định để bảng gọn; người dùng mở bằng ô "Hiện cột tính toán"
const CALC_COLUMNS = new Set(['code', 'totalGrams', 'wastePct', 'purchaseTotal', 'purchaseUnitSize', 'unitPrice']);

/**
 * Bảng thực phẩm của một nhóm tuổi (bố cục PMS): gam một trẻ và lượng mua theo đơn vị mua sửa được, các cột còn lại BE tính.
 * `onEdit(edit)` không truyền ⇒ chỉ xem.
 */
export function BalanceFoodTable({ view, group, busy, onEdit }) {
  const [detail, setDetail] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [info, setInfo] = useState(null);
  const rows = withStorageOrder(foodRowsOf(view, group.ageGroupId));
  const children = view.groups.find((g) => String(g.ageGroupId) === String(group.ageGroupId))?.children ?? 0;
  const edit = (foodId, change) => onEdit({ ageGroupId: group.ageGroupId, foodId, ...change });

  const columns = [
    { key: 'code', header: 'Mã', className: 'center', render: (r) => <span className="muted">{r.code}</span> },
    {
      key: 'name',
      header: 'Tên thực phẩm',
      className: 'td-bal__name',
      render: (r) => (
        <div className="td-bal__food">
          <span className="td-bal__food-name">
            <b>{r.name}</b>
            {/* Xem thông tin, thành phần dinh dưỡng của thực phẩm khi cân đối, như nút thông tin món ở Thực đơn tuần */}
            <Button
              variant="icon"
              icon={Info}
              aria-label={`Thông tin ${r.name}`}
              title={`Thông tin ${r.name}`}
              onClick={() => setInfo({ id: r.foodId, name: r.name })}
            />
          </span>
          {detail && (
            <ul className="td-bal__meals text-sm muted">
              {r.meals.map((m, i) => (
                <li key={`${m.session}-${i}`}>
                  {MEAL_SESSION_LABELS[m.session] || m.session} · {m.dishName}: {formatAmount(m.grams)} {baseUnitLabels(r.unit).small}
                </li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
    {
      key: 'gramsPerChild',
      header: 'Ăn 1 trẻ (g/ml)',
      className: 'num',
      render: (r) =>
        onEdit ? (
          <NumberCell
            value={r.gramsPerChild}
            max={5000}
            disabled={busy}
            label={`Gam một trẻ ${r.name}`}
            onCommit={(gramsPerChild) => edit(r.foodId, { gramsPerChild })}
          />
        ) : (
          formatAmount(r.gramsPerChild)
        ),
    },
    {
      key: 'totalGrams',
      header: `Ăn ${children} trẻ (kg/lít)`,
      className: 'num',
      render: (r) => `${formatAmount(Number(r.totalGrams) / 1000, 3)} ${baseUnitLabels(r.unit).big}`,
    },
    { key: 'wastePct', header: 'Thải bỏ (%)', className: 'num', render: (r) => formatAmount(r.wastePct) },
    {
      key: 'purchaseTotal',
      header: `Mua ${children} trẻ (kg/lít)`,
      className: 'num',
      render: (r) => `${formatAmount(Number(r.purchaseTotal) / 1000, 3)} ${baseUnitLabels(r.unit).big}`,
    },
    {
      key: 'purchaseQuantity',
      header: 'Mua theo ĐVT',
      className: 'num',
      render: (r) =>
        onEdit && children > 0 && r.purchaseQuantity != null ? (
          <NumberCell
            value={r.purchaseQuantity}
            max={1000000}
            disabled={busy}
            label={`Lượng mua ${r.name}`}
            onCommit={(purchaseQuantity) => edit(r.foodId, { purchaseQuantity })}
          />
        ) : (
          formatAmount(r.purchaseQuantity, 3)
        ),
    },
    { key: 'purchaseUnit', header: 'ĐVT', className: 'center' },
    {
      key: 'purchaseUnitSize',
      header: 'Quy đổi (g/ml)',
      className: 'num',
      render: (r) => `${formatAmount(r.purchaseUnitSize)} ${baseUnitLabels(r.unit).small}`,
    },
    { key: 'unitPrice', header: 'Đơn giá', className: 'money', render: (r) => money(r.unitPrice) },
    { key: 'cost', header: 'Thành tiền', className: 'money', render: (r) => money(r.cost) },
  ];

  const visibleColumns = showCalc ? columns : columns.filter((c) => !CALC_COLUMNS.has(c.key));
  const groupCost = (items) => items.reduce((sum, r) => sum + Number(r.cost || 0), 0);

  return (
    <section className="card">
      <div className="card__header">
        <h2 className="card__title td-bal-food__title">
          Thực phẩm · {group.name} · {children} trẻ
        </h2>
        <div className="td-bal-food__tools">
          <label className="checkbox text-sm">
            <Checkbox checked={showCalc} onChange={(e) => setShowCalc(e.target.checked)} /> Hiện cột tính toán
          </label>
          <label className="checkbox text-sm">
            <Checkbox checked={detail} onChange={(e) => setDetail(e.target.checked)} /> Hiện chi tiết theo bữa
          </label>
          <Button size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Thu gọn bảng' : 'Mở rộng bảng'}
          </Button>
        </div>
      </div>
      <div className={`td-bal-food__scroll${expanded ? ' td-bal-food__scroll--full' : ''}`}>
        <DataTable
          className="td-bal__table table--compact"
          columns={visibleColumns}
          rows={rows}
          rowKey="foodId"
          groupBy={(r) => (r.storage === 'DRY' ? 'DRY' : 'FRESH')}
          groupLabel={(key, items) => (
            <>
              {storageGroupLabel(key)}{' '}
              <span className="muted">
                · {items.length} thực phẩm · {money(groupCost(items))}
              </span>
            </>
          )}
          empty={{ title: 'Chưa có thực phẩm', description: 'Món của ngày chưa khai định lượng cho nhóm tuổi này.' }}
        />
      </div>
      {info && <FoodInfoModal foodId={info.id} fallbackName={info.name} onClose={() => setInfo(null)} />}
    </section>
  );
}
