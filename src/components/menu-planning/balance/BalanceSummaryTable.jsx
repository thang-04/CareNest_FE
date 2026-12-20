import { Link } from 'react-router-dom';
import { DataTable } from '@/components';
import { formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { BalanceDiff, hasRound1Diff } from '@/components/menu-planning/balance/BalanceDiff';
import { baseUnitLabels } from '@/utils/menu-planning/foodUnits';
import { formatAmount, storageGroupLabel, withStorageOrder } from '@/utils/menu-planning/dayBalance';

/**
 * Tổng hợp mua hàng toàn trường và phần của từng điểm trường (BE chia, cộng lại đúng tổng), chia hàng tươi / hàng khô.
 * Chỉ để xem khi cân đối; phiếu in và xuất Excel nằm ở Đi chợ theo ngày. `marketHref` null khi lần đang xem chưa lưu
 * (Đi chợ chỉ đọc bản đã lưu nên chưa mở được). Lần 2 hiện mũi tên lệch so với lần 1 (BE trả) cạnh từng ô.
 */
export function BalanceSummaryTable({ view, marketHref }) {
  const foods = new Map(view.foods.map((f) => [String(f.foodId), f]));
  const rows = withStorageOrder(view.summary.map((row) => ({ ...foods.get(String(row.foodId)), ...row })));
  const amount = (quantity, total, unit) =>
    quantity == null ? `${formatAmount(Number(total) / 1000, 3)} ${baseUnitLabels(unit).big}` : formatAmount(quantity, 3);
  const costOf = (items) => items.reduce((sum, r) => sum + Number(r.cost || 0), 0);
  const columns = [
    { key: 'name', header: 'Thực phẩm', render: (r) => <b>{r.name}</b> },
    { key: 'purchaseUnit', header: 'ĐVT' },
    {
      key: 'total',
      header: 'Toàn trường',
      className: 'num',
      render: (r) => (
        <div className="td-bal-diff-cell">
          <b>{amount(r.purchaseQuantity, r.purchaseTotal, r.unit)}</b>
          <BalanceDiff before={r.round1PurchaseQuantity} diff={r.purchaseDiff} />
        </div>
      ),
    },
    ...view.campuses.map((campus) => ({
      key: `campus-${campus.campusId}`,
      header: campus.name,
      className: 'num',
      render: (r) => {
        const share = r.campuses.find((c) => String(c.campusId) === String(campus.campusId));
        return share ? (
          <div className="td-bal-diff-cell">
            {amount(share.purchaseQuantity, share.purchaseTotal, r.unit)}
            <BalanceDiff before={share.round1PurchaseQuantity} diff={share.purchaseDiff} />
          </div>
        ) : (
          '—'
        );
      },
    })),
    { key: 'cost', header: 'Tiền', className: 'money', render: (r) => formatMoney(Number(r.cost || 0)) },
  ];
  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h2 className="card__title">Tổng hợp mua hàng cả trường</h2>
          <div className="text-sm muted">
            Số xem trước theo lần cân đối đang mở. Phiếu in và xuất Excel ở Đi chợ theo ngày (đọc bản đã lưu).
            {hasRound1Diff(view.summary, 'purchaseDiff') &&
              ' Mũi tên cạnh số là phần tăng/giảm so với lần 1, cần báo nhà cung cấp; rê chuột để xem số lần 1.'}
          </div>
        </div>
        <div className="row">
          <span className="text-sm">
            Tổng tiền: <b>{formatMoney(costOf(rows))}</b>
          </span>
          {marketHref ? (
            <Link className="btn btn--sm" to={marketHref}>
              Mở Đi chợ theo ngày
            </Link>
          ) : (
            <span className="text-sm muted">Lưu cân đối để mở Đi chợ theo ngày</span>
          )}
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey="foodId"
        groupBy={(r) => (r.storage === 'DRY' ? 'DRY' : 'FRESH')}
        groupLabel={(key, items) => (
          <>
            {storageGroupLabel(key)}{' '}
            <span className="muted">
              · {items.length} thực phẩm · {formatMoney(costOf(items))}
            </span>
          </>
        )}
        empty={{ title: 'Chưa có thực phẩm' }}
      />
    </section>
  );
}
