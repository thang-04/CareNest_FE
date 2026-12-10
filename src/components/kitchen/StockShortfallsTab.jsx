import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from '@/components/ui/icons';
import { Button, DEFAULT_PAGE_SIZE, EmptyState, ErrorState, LoadingState, Pagination, paginate } from '@/components';
import { KbOptionalDateFilter } from '@/components/kitchen/KitchenFilters';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { clampPage, filterShortfalls } from '@/utils/kitchen/listFilters';
import { useCanManageStock, useShortfalls } from '@/hooks/kitchen/useDryStock';
import { formatPurchaseQty } from '@/utils/kitchen/stockUnits';
import { formatDate } from '@/utils/format';

/** Kho khô còn thiếu của một điểm trường: thực phẩm kho chưa đủ để trừ theo số suất. */
export function StockShortfallsTab({ campusId }) {
  const canManage = useCanManageStock(campusId);
  const shortfalls = useShortfalls(campusId);
  const [filters, setFilters] = useState({ q: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const changeFilter = (patch) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const filtered = filters.q || filters.from || filters.to;
  const rows = filterShortfalls(shortfalls.data, filters);
  const safePage = clampPage(page, rows.length, DEFAULT_PAGE_SIZE);

  let body;
  if (shortfalls.error) body = <ErrorState error={shortfalls.error} onRetry={shortfalls.reload} />;
  else if (shortfalls.loading || !shortfalls.data) body = <LoadingState />;
  else if (!shortfalls.data.length)
    body = <EmptyState title="Không có phần thiếu" description="Kho đủ thực phẩm cho các ngày đã trừ theo số suất." />;
  else if (!rows.length)
    body = <EmptyState title="Không có phần thiếu khớp bộ lọc" description="Đổi từ khóa hoặc ngày ăn để xem phần thiếu khác." />;
  else
    body = (
      <div className="table-wrap">
        <table className="table table--grid">
          <thead>
            <tr>
              <th>Ngày ăn</th>
              <th>Thực phẩm</th>
              <th className="num">Cần dùng</th>
              <th className="num">Đang thiếu</th>
              {canManage && <th className="cell--actions">Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {paginate(rows, safePage).map((row) => (
              <tr key={`${row.mealDate}-${row.food?.id}`}>
                <td className="nowrap">{formatDate(row.mealDate)}</td>
                <td className="fw-600">{row.food?.name}</td>
                <td className="num nowrap">{formatPurchaseQty(row.requiredQty, row.food)}</td>
                <td className="num nowrap kb-short">{formatPurchaseQty(row.shortfallQty, row.food)}</td>
                {canManage && (
                  <td className="cell--actions">
                    <Link className="btn btn--sm" to={`/kitchen/stock-receipts/new?campusId=${campusId}&foodId=${row.food?.id}`}>
                      <Plus size={14} /> Nhập bổ sung
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={safePage} total={rows.length} onChange={setPage} unit="dòng" />
      </div>
    );

  return (
    <section className="card">
      {!!shortfalls.data?.length && (
        <div className="card__body kb-toolbar kb-toolbar--card">
          <SearchSubmit value={filters.q} placeholder="Tìm thực phẩm" label="Tìm thực phẩm" onSearch={(q) => changeFilter({ q })} />
          <KbOptionalDateFilter label="Ngày ăn từ" value={filters.from} max={filters.to} onChange={(from) => changeFilter({ from })} />
          <KbOptionalDateFilter label="Đến ngày" value={filters.to} min={filters.from} onChange={(to) => changeFilter({ to })} />
          <Button disabled={!filtered} onClick={() => changeFilter({ q: '', from: '', to: '' })}>
            Đặt lại bộ lọc
          </Button>
        </div>
      )}
      {body}
    </section>
  );
}
