import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useReceiptOrigin } from '@/hooks/kitchen/useReceiptOrigin';
import { Download, Plus } from '@/components/ui/icons';
import { exportWithPreview } from '@/components/ui/ExportPreview';
import { Button, DEFAULT_PAGE_SIZE, EmptyState, ErrorState, LoadingState, Pagination, paginate, SelectField } from '@/components';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { clampPage, filterReceiptsByKeyword } from '@/utils/kitchen/listFilters';
import { KbOptionalDateFilter } from '@/components/kitchen/KitchenFilters';
import { ReceiptStatusBadge } from '@/components/kitchen/KitchenBadges';
import { useCanManageStock, useReceipts } from '@/hooks/kitchen/useDryStock';
import { RECEIPT_STATUS_LABELS } from '@/models/kitchen/kitchenConstants';
import { clickableRowProps } from '@/utils/clickableRow';
import { formatDate, formatMoney, todayInput } from '@/utils/format';

/** Danh sách phiếu nhập kho của một điểm trường; mở phiếu để xem, sửa nháp, xác nhận hoặc hủy. */
export function StockReceiptsTab({ campusId }) {
  const navigate = useNavigate();
  const origin = useReceiptOrigin();
  const canManage = useCanManageStock(campusId);
  const [filters, setFilters] = useState({ status: '', from: '', to: '', q: '' });
  const [page, setPage] = useState(1);
  const { q, ...serverFilters } = filters;
  const receipts = useReceipts({ campusId, ...serverFilters });
  const changeFilter = (patch) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const filtered = filters.status || filters.from || filters.to || q;
  const rows = filterReceiptsByKeyword(receipts.data, q);
  const safePage = clampPage(page, rows.length, DEFAULT_PAGE_SIZE);
  const create = (
    <Link className="btn btn--primary" to={`/kitchen/stock-receipts/new?campusId=${campusId}`} state={origin}>
      <Plus size={16} /> Lập phiếu nhập
    </Link>
  );

  let body;
  if (receipts.error) body = <ErrorState error={receipts.error} onRetry={receipts.reload} />;
  else if (receipts.loading || !receipts.data) body = <LoadingState />;
  else if (!rows.length)
    body = (
      <EmptyState
        title="Chưa có phiếu nhập kho"
        description={filtered ? 'Không có phiếu khớp bộ lọc.' : 'Lập phiếu khi nhận hàng khô từ nhà cung cấp.'}
        action={canManage && create}
      />
    );
  else
    body = (
      <div className="table-wrap">
        <table className="table table--grid">
          <thead>
            <tr>
              <th className="center">Ngày nhập</th>
              <th className="center">Nhà cung cấp</th>
              <th className="num">Số mặt hàng</th>
              <th className="money">Tổng tiền</th>
              <th className="center">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {paginate(rows, safePage).map((r) => (
              <tr
                key={r.id}
                className="row-click"
                {...clickableRowProps(() => navigate(`/kitchen/stock-receipts/${r.id}`, { state: origin }))}
              >
                <td className="fw-600 text-primary center">{formatDate(r.receivedDate)}</td>
                <td className="center">{r.supplierName}</td>
                <td className="num">{r.lines.length}</td>
                <td className="money nowrap">{formatMoney(r.totalValue)}</td>
                <td className="center">
                  <ReceiptStatusBadge status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={safePage} total={rows.length} onChange={setPage} unit="phiếu" />
      </div>
    );

  const exportCsv = () =>
    exportWithPreview(
      [
        ['Ngày nhập', 'Nhà cung cấp', 'Số mặt hàng', 'Tổng tiền', 'Trạng thái'],
        ...rows.map((r) => [
          formatDate(r.receivedDate),
          r.supplierName,
          r.lines.length,
          r.totalValue ?? '',
          RECEIPT_STATUS_LABELS[r.status] || r.status,
        ]),
      ],
      `phieu-nhap-kho-${todayInput()}.xlsx`,
    );

  return (
    <section className="card">
      <div className="card__body kb-toolbar kb-toolbar--card">
        <Button className="kb-export" icon={Download} onClick={exportCsv} disabled={!rows.length}>
          Xuất Excel
        </Button>
        <label className="date-filter">
          Trạng thái
          <SelectField className="select" value={filters.status} onChange={(e) => changeFilter({ status: e.target.value })}>
            <option value="">Tất cả</option>
            {Object.entries(RECEIPT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        </label>
        <KbOptionalDateFilter label="Từ ngày" value={filters.from} max={filters.to} onChange={(from) => changeFilter({ from })} />
        <KbOptionalDateFilter label="Đến ngày" value={filters.to} min={filters.from} onChange={(to) => changeFilter({ to })} />
        <SearchSubmit value={q} placeholder="Tìm nhà cung cấp" label="Tìm nhà cung cấp" onSearch={(next) => changeFilter({ q: next })} />
        <Button disabled={!filtered} onClick={() => changeFilter({ status: '', from: '', to: '', q: '' })}>
          Đặt lại bộ lọc
        </Button>
      </div>
      {body}
    </section>
  );
}
