import { forwardRef } from 'react';
import { PrintHeader } from '@/components/print/PrintHeader';
import { OrderTable } from '@/components/kitchen/FreshForecastPrint';
import { formatDate } from '@/utils/format';

/**
 * Danh sách đặt hàng tươi cả trường A4 ngang (mẫu `.print-sheet`): mỗi nhà cung cấp một phần, trong đó chia theo cơ sở nhận hàng,
 * mỗi bảng có lượng từng ngày và tổng kỳ theo đơn vị mua. `suppliers` từ `groupSchoolOrderBySupplier`.
 */
export const SchoolForecastPrint = forwardRef(function SchoolForecastPrint({ days, suppliers, periodFrom, periodTo }, ref) {
  const mealDays = days.filter((day) => !day.off);
  return (
    <div className="print-sheet print-sheet--landscape" ref={ref}>
      <PrintHeader />
      <div className="ps-title">
        <h1>DANH SÁCH ĐẶT HÀNG TƯƠI CẢ TRƯỜNG</h1>
        <div>
          Từ {formatDate(periodFrom)} đến {formatDate(periodTo)}
        </div>
      </div>
      {suppliers.some((supplier) => supplier.campuses.some((campus) => campus.preview)) && (
        <p>Cơ sở ghi "số xem trước" chưa lập dự trù, số có thể đổi khi lập.</p>
      )}
      {suppliers.map((supplier) => (
        <div key={supplier.key}>
          <h2 className="ps-section">Hàng tươi · {supplier.name}</h2>
          {supplier.campuses.map((campus) => (
            <div key={campus.campusId}>
              <p>
                <strong>Giao tại {campus.name}</strong>
                {campus.preview ? ' (số xem trước)' : ''}
              </p>
              <OrderTable sections={[{ key: `${supplier.key}-${campus.campusId}`, rows: campus.rows }]} days={mealDays} qtyLabel="Tổng" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
});
