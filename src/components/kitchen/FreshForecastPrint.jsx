import { forwardRef } from 'react';
import { PrintHeader } from '@/components/print/PrintHeader';
import { PrintSignRow } from '@/components/print/PrintSignRow';
import { fmtQty } from '@/components/kitchen/KitchenFilters';
import { dayShort } from '@/components/kitchen/ForecastBlocks';
import { formatDate, formatDateTime, formatWeekdayDate } from '@/utils/format';
import { toOrderRow } from '@/utils/kitchen/schoolForecast';

// Khung bảng in dùng chung cho phiếu đặt hàng và phiếu điều chỉnh
const PrintSheetTable = ({ head, children }) => (
  <table className="ps-table">
    <thead>
      <tr>{head}</tr>
    </thead>
    <tbody>{children}</tbody>
  </table>
);

/**
 * Bảng đặt hàng A4 dùng chung các phiếu dự trù. `sections` = [{ key, label?, rows }], dòng `{ food, qty, need?, days? }`
 * (`days` = Map ngày → lượng); `days` của bảng thêm cột từng ngày trước cột lượng; STT chạy liền qua các phần.
 */
export const OrderTable = ({ sections, needLabel, days = [], qtyLabel = 'Số lượng', note = true }) => {
  let no = 0;
  const span = 4 + days.length + (needLabel ? 1 : 0) + (note ? 1 : 0);
  return (
    <PrintSheetTable
      head={
        <>
          <th>STT</th>
          <th>Thực phẩm</th>
          {days.map((day) => (
            <th key={day.date} className="nowrap">
              {dayShort(day.date)}
            </th>
          ))}
          <th>{qtyLabel}</th>
          <th>Đơn vị</th>
          {needLabel && <th>{needLabel}</th>}
          {/* Có cột từng ngày thì bảng chật, rút gọn tiêu đề để không vỡ dòng */}
          {note && <th>{days.length ? 'Ghi chú NCC' : 'Ghi chú nhà cung cấp'}</th>}
        </>
      }
    >
      {sections.map((section) => [
        section.label && (
          <tr key={`section-${section.key}`}>
            <th colSpan={span}>{section.label}</th>
          </tr>
        ),
        ...section.rows.map((row) => (
          <tr key={row.food.id}>
            <td className="c">{(no += 1)}</td>
            <td className={days.length ? 'nowrap' : undefined}>{row.food.name}</td>
            {days.map((day) => {
              const qty = row.days?.get(day.date);
              return (
                <td key={day.date} className="c">
                  {qty == null ? '' : fmtQty(qty)}
                </td>
              );
            })}
            <td className="c">{fmtQty(row.qty)}</td>
            <td className="c">{row.food.purchaseUnit}</td>
            {needLabel && <td className="c">{row.need}</td>}
            {note && <td className="kb-print-note" />}
          </tr>
        )),
      ])}
    </PrintSheetTable>
  );
};

/**
 * Danh sách đặt hàng A4 (mẫu `.print-sheet`) của một bản dự trù: hàng tươi từng ngày và tổng kỳ, hàng khô đặt cho kỳ, theo đơn
 * vị mua, hàng tươi chia theo nhà cung cấp; cột ghi chú nhà cung cấp để trống. Phần nào không có dòng thì bỏ. Bản nháp in kèm dải NHÁP.
 */
export const FreshForecastPrint = forwardRef(function FreshForecastPrint({ forecast, campusName }, ref) {
  // Hàng tươi tách theo NCC (BE trả theo mức giá hiệu lực) để gửi từng nhà cung cấp
  const freshBySupplier = forecast.lines.reduce((acc, line) => {
    const name = line.supplierName || 'Chưa gán nhà cung cấp';
    let g = acc.find((x) => x.name === name);
    if (!g) acc.push((g = { name, rows: [] }));
    g.rows.push(toOrderRow(line));
    return acc;
  }, []);
  // Hàng tươi giao theo ngày nên in thêm cột từng ngày có bữa
  const freshDays = forecast.days.filter((day) => !day.off);
  // Hàng khô in theo lượng đặt đã chốt; "Cần trước" lấy ngày bắt đầu thiếu BE tính lúc xem (không còn thiếu thì để trống)
  const shortFrom = Object.fromEntries(forecast.dryLines.map((line) => [String(line.food.id), line.shortFrom]));
  const dry = forecast.dryOrder.map((line) => ({
    food: line.food,
    qty: line.purchaseQuantity,
    need: shortFrom[String(line.food.id)] ? formatWeekdayDate(shortFrom[String(line.food.id)]) : '',
  }));
  return (
    <div className="print-sheet" ref={ref}>
      {forecast.status === 'DRAFT' && <div className="ps-stamp ps-stamp--orange kb-print-draft">NHÁP</div>}
      <PrintHeader />
      <div className="ps-title">
        <h1>DANH SÁCH ĐẶT HÀNG</h1>
        <div>
          Từ {formatDate(forecast.periodFrom)} đến {formatDate(forecast.periodTo)}
          {campusName ? ` · ${campusName}` : ''}
        </div>
      </div>
      {forecast.note && <p>Ghi chú: {forecast.note}</p>}
      {freshBySupplier.map((g) => (
        <div key={g.name}>
          <h2 className="ps-section">Hàng tươi · {g.name}</h2>
          <OrderTable sections={[{ key: g.name, rows: g.rows }]} days={freshDays} qtyLabel="Tổng" />
        </div>
      ))}
      {dry.length > 0 && (
        <>
          <h2 className="ps-section">Hàng khô</h2>
          <OrderTable sections={[{ key: 'dry', rows: dry }]} needLabel="Cần trước" />
        </>
      )}
    </div>
  );
});

// Lệch 0 không có dấu ▲/▼
const signedQty = (qty) => (qty === 0 ? fmtQty(0) : `${qty > 0 ? '▲' : '▼'} ${fmtQty(Math.abs(qty))}`);

/**
 * Phiếu điều chỉnh đặt hàng (A4): mỗi NCC một trang, chỉ dòng thay đổi sau khi chốt. Lệnh là số phải giao cuối cùng
 * nên in nhiều lần vẫn đúng (thay thế đơn đã gửi và mọi phiếu trước), không cộng dồn.
 */
export const ForecastAdjustmentPrint = forwardRef(function ForecastAdjustmentPrint({ forecast, campusName, groups }, ref) {
  const printedAt = formatDateTime(new Date().toISOString());
  return (
    <div className="print-sheet" ref={ref}>
      {groups.map((g) => (
        <div key={g.key} className="kb-adjust-page">
          <PrintHeader />
          <div className="ps-title">
            <h1>PHIẾU ĐIỀU CHỈNH ĐẶT HÀNG</h1>
            <div>
              Kỳ {formatDate(forecast.periodFrom)} – {formatDate(forecast.periodTo)}
              {campusName ? ` · ${campusName}` : ''}
            </div>
          </div>
          <p>Gửi: {g.name}</p>
          <p>
            Thay thế các số tương ứng trong đơn đã gửi lúc {formatDateTime(forecast.confirmedAt)} và mọi phiếu điều chỉnh trước. Lập lúc{' '}
            {printedAt}.
          </p>
          <PrintSheetTable
            head={
              <>
                <th>Ngày</th>
                <th>Thực phẩm</th>
                <th>ĐVT</th>
                <th>Đơn đã gửi</th>
                <th>GIAO THEO SỐ MỚI</th>
                <th>Chênh</th>
              </>
            }
          >
            {g.rows.map((r) => (
              <tr key={`${r.date}-${r.food.id}`}>
                <td className="c nowrap">{formatDate(r.date)}</td>
                <td>{r.food.name}</td>
                <td className="c">{r.food.purchaseUnit}</td>
                <td className="c">{fmtQty(r.purchaseOrdered)}</td>
                <td className="c fw-600">{fmtQty(r.purchaseNeeded)}</td>
                <td className="c nowrap">{signedQty(r.purchaseDiff)}</td>
              </tr>
            ))}
          </PrintSheetTable>
          <p>Các mặt hàng và ngày khác giữ nguyên như đơn đã gửi.</p>
          <PrintSignRow
            signers={[
              { title: 'Người lập', name: '' },
              { title: 'Nhà cung cấp xác nhận', name: '' },
            ]}
          />
        </div>
      ))}
    </div>
  );
});
