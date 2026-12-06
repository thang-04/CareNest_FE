import { forwardRef } from 'react';
import { PrintHeader } from '@/components/print/PrintHeader';
import { OrderTable } from '@/components/kitchen/FreshForecastPrint';
import { formatDate } from '@/utils/format';

/**
 * Bảng hàng tươi cả trường A4 (mẫu `.print-sheet`): tổng kỳ và từng ngày theo đơn vị mua, chia nhóm thực phẩm như trên màn.
 * `groups` = [{ key, label, rows: [{ line }] }] đã gom sẵn; `preview` = còn cơ sở chưa lập nên có số xem trước.
 */
export const SchoolForecastPrint = forwardRef(function SchoolForecastPrint({ days, groups, periodFrom, periodTo, preview }, ref) {
  const sections = groups.map((group) => ({
    key: group.key,
    label: group.label,
    rows: group.rows.map(({ line }) => ({
      food: line.food,
      qty: line.purchaseTotal,
      days: new Map(line.byDate.map((cell) => [cell.date, cell.purchaseQuantity])),
    })),
  }));
  return (
    <div className="print-sheet" ref={ref}>
      <PrintHeader />
      <div className="ps-title">
        <h1>TỔNG HỢP HÀNG TƯƠI CẢ TRƯỜNG</h1>
        <div>
          Từ {formatDate(periodFrom)} đến {formatDate(periodTo)}
        </div>
      </div>
      {preview && <p>Gồm số xem trước của cơ sở chưa lập dự trù.</p>}
      <OrderTable sections={sections} days={days} qtyLabel="Tổng" note={false} />
    </div>
  );
});
