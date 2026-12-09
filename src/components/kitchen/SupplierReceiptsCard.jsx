import { useState } from 'react';
import { Button, DataTable, DEFAULT_PAGE_SIZE, LoadingState, SelectField } from '@/components';
import { KbOptionalDateFilter } from '@/components/kitchen/KitchenFilters';
import { ReceiptStatusBadge } from '@/components/kitchen/KitchenBadges';
import { RECEIPT_STATUS_LABELS } from '@/models/kitchen/kitchenConstants';
import { formatDate, formatMoney } from '@/utils/format';
import { EMPTY_SUPPLIER_RECEIPT_FILTERS, filterSupplierReceipts, hasSupplierReceiptFilters } from '@/utils/kitchen/supplierReceipts';

/**
 * Phiếu nhập kho của một nhà cung cấp (chỉ xem): lọc trạng thái, điểm trường, khoảng ngày; phân trang.
 * rows: [{ id, code?, date, campusId, campusName, itemCount, total, status, to }]; onOpen(row) null ⇒ dòng không bấm được.
 */
export function SupplierReceiptsCard({ rows, loading, error, onRetry, onOpen }) {
  const [filters, setFilters] = useState(EMPTY_SUPPLIER_RECEIPT_FILTERS);
  const [page, setPage] = useState(1);
  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const all = rows || [];
  const visible = filterSupplierReceipts(all, filters);
  const filtered = hasSupplierReceiptFilters(filters);
  const showCode = all.some((r) => r.code);
  // Chỉ các điểm trường có phiếu của nhà cung cấp này
  const campuses = [...new Map(all.map((r) => [String(r.campusId), r.campusName])).entries()].map(([id, name]) => ({ id, name }));

  const columns = [
    ...(showCode ? [{ key: 'code', header: 'Mã phiếu', render: (r) => <span className="fw-600 text-primary">{r.code}</span> }] : []),
    {
      key: 'date',
      header: 'Ngày nhập',
      className: 'center',
      render: (r) => <span className={showCode ? undefined : 'fw-600 text-primary'}>{formatDate(r.date)}</span>,
    },
    { key: 'campusName', header: 'Điểm trường' },
    { key: 'itemCount', header: 'Số mặt hàng', className: 'num' },
    { key: 'total', header: 'Tổng tiền', className: 'money nowrap', render: (r) => formatMoney(r.total) },
    { key: 'status', header: 'Trạng thái', className: 'center', render: (r) => <ReceiptStatusBadge status={r.status} /> },
  ];

  const ready = !loading && !error && rows;
  return (
    <section className="card">
      <div className="card__header">
        <h2 className="card__title">Phiếu nhập kho từ nhà cung cấp này</h2>
        {ready && <span className="text-sm muted">{filtered ? `${visible.length}/${all.length}` : all.length} phiếu · chỉ xem</span>}
      </div>
      {all.length > 0 && (
        <div className="card__body kb-toolbar kb-toolbar--card">
          <label className="date-filter">
            Trạng thái
            <SelectField className="select" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">Tất cả</option>
              {Object.entries(RECEIPT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>
          </label>
          {campuses.length > 1 && (
            <label className="date-filter">
              Điểm trường
              <SelectField className="select" value={filters.campusId} onChange={(e) => setFilter('campusId', e.target.value)}>
                <option value="">Tất cả</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </label>
          )}
          <KbOptionalDateFilter label="Từ ngày" value={filters.from} max={filters.to} onChange={(v) => setFilter('from', v)} />
          <KbOptionalDateFilter label="Đến ngày" value={filters.to} min={filters.from} onChange={(v) => setFilter('to', v)} />
          <Button
            disabled={!filtered}
            onClick={() => {
              setFilters(EMPTY_SUPPLIER_RECEIPT_FILTERS);
              setPage(1);
            }}
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      )}
      {loading && !rows ? (
        <LoadingState />
      ) : (
        <DataTable
          columns={columns}
          rows={visible}
          error={error}
          onRetry={onRetry}
          empty={
            filtered
              ? { title: 'Không có phiếu khớp bộ lọc', description: 'Đổi hoặc đặt lại bộ lọc để xem phiếu khác.' }
              : { title: 'Chưa có phiếu nhập kho', description: 'Phiếu nhập chọn nhà cung cấp này sẽ hiện ở đây.' }
          }
          onRowClick={onOpen || undefined}
          page={page}
          onPageChange={setPage}
          pageSize={DEFAULT_PAGE_SIZE}
          unit="phiếu"
        />
      )}
    </section>
  );
}
