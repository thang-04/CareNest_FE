import { forwardRef } from 'react';
import { PrintHeader } from '@/components/print/PrintHeader';
import { fmtQty } from '@/components/kitchen/KitchenFilters';
import { dayShort } from '@/components/kitchen/ForecastBlocks';
import { formatDate } from '@/utils/format';

/**
 * Bảng hàng tươi cả trường A4 (mẫu `.print-sheet`): tổng kỳ và từng ngày theo đơn vị mua, chia nhóm thực phẩm như trên màn.
 * `groups` = [{ key, label, rows: [{ line }] }] đã gom sẵn; `preview` = còn cơ sở chưa lập nên có số xem trước.
 */
export const SchoolForecastPrint = forwardRef(function SchoolForecastPrint({ days, groups, periodFrom, periodTo, preview }, ref) {
  let no = 0;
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
      <table className="ps-table">
        <thead>
          <tr>
            <th>STT</th>
            <th>Thực phẩm</th>
            <th>Đơn vị</th>
            {days.map((day) => (
              <th key={day.date} className="nowrap">
                {dayShort(day.date)}
              </th>
            ))}
            <th>Tổng</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => [
            <tr key={group.key}>
              <th colSpan={4 + days.length}>{group.label}</th>
            </tr>,
            ...group.rows.map(({ line }) => (
              <tr key={line.food.id}>
                <td className="c">{(no += 1)}</td>
                <td className="nowrap">{line.food.name}</td>
                <td className="c">{line.food.purchaseUnit}</td>
                {days.map((day) => {
                  const qty = line.byDate.find((cell) => cell.date === day.date)?.purchaseQuantity;
                  return (
                    <td key={day.date} className="c">
                      {qty == null ? '' : fmtQty(qty)}
                    </td>
                  );
                })}
                <td className="c">{fmtQty(line.purchaseTotal)}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
});
