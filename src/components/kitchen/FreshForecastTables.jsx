import { ForecastDayPlanBadge } from '@/components/kitchen/KitchenBadges';
import { dayShort } from '@/components/kitchen/ForecastBlocks';
import { fmtQty } from '@/components/kitchen/KitchenFilters';
import { DataTable } from '@/components';
import { EmptyState } from '@/components/ui/States';
import { TextField } from '@/components/form/Field';
import { formatDate, formatWeekdayDate } from '@/utils/format';

/** Số trẻ theo nhóm tuổi: đang theo học (BE trả) và dự kiến (sửa được khi `editable`). */
export function ForecastCountsTable({ counts, editable, errors = {}, onChange }) {
  return (
    <div className="table-wrap">
      <table className="table table--grid">
        <thead>
          <tr>
            <th>Nhóm tuổi</th>
            <th className="num">Đang theo học</th>
            <th className="num">Dự kiến</th>
          </tr>
        </thead>
        <tbody>
          {counts.map((count, i) => (
            <tr key={count.ageGroupId}>
              <td>{count.ageGroupName}</td>
              <td className="num">{count.enrolledCount}</td>
              <td className="num">
                {editable ? (
                  <>
                    <TextField
                      type="number"
                      min="0"
                      step="1"
                      className={`input kb-num ${errors[`counts.${i}`] ? 'input--error' : ''}`}
                      value={count.expectedCount}
                      onChange={(e) => onChange(i, e.target.value)}
                      aria-label={`Số trẻ dự kiến ${count.ageGroupName}`}
                    />
                    {errors[`counts.${i}`] && <div className="field__error">{errors[`counts.${i}`]}</div>}
                  </>
                ) : (
                  count.expectedCount
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Thẻ "Hàng khô cần nhập thêm" của bản dự trù (NUT-11): chỉ dòng BE báo thiếu, theo đơn vị mua. BE tính lại theo tồn kho
 * lúc xem nên bản dự trù cũ xem lại có thể khác lúc lập.
 */
export function ForecastDryCard({ forecast, className = '' }) {
  const { dryLines, periodTo } = forecast;
  return (
    <section className={`card ${className}`.trim()}>
      <div className="card__header">
        <div>
          <div className="card__title">Hàng khô cần nhập thêm</div>
          <div className="text-sm muted">Tính theo tồn kho lúc xem, từ hôm nay đến {formatDate(periodTo)}.</div>
        </div>
      </div>
      {dryLines.length ? (
        <div className="table-wrap">
          <table className="table table--grid">
            <thead>
              <tr>
                <th className="num">STT</th>
                <th className="min-w-220">Thực phẩm</th>
                <th className="num">Cần đến {formatDate(periodTo)}</th>
                <th className="num">Tồn dùng được</th>
                <th className="num">Nhập thêm</th>
                <th className="center">Đơn vị</th>
                <th className="center">Thiếu từ ngày</th>
              </tr>
            </thead>
            <tbody>
              {dryLines.map((line, i) => (
                <tr key={line.food.id}>
                  <td className="num">{i + 1}</td>
                  <td>{line.food.name}</td>
                  <td className="num">{fmtQty(line.purchaseRequiredQty)}</td>
                  <td className="num">{fmtQty(line.purchaseAvailableQty)}</td>
                  <td className="num fw-600">{fmtQty(line.purchaseShortQty)}</td>
                  <td className="center">{line.food.purchaseUnit}</td>
                  <td className="center nowrap">{formatWeekdayDate(line.shortFrom)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="Kho khô đủ cho kỳ này" description="Không có thực phẩm khô nào cần nhập thêm đến hết kỳ dự trù." />
      )}
    </section>
  );
}

/**
 * Lượng hàng khô đặt cho kỳ (theo đơn vị mua). Khi lập: BE gợi ý bằng phần thiếu, PHT sửa được (0 = không đặt); bản đã lưu
 * là số chụp dùng để in và đối chiếu lúc lập phiếu nhập hàng khô.
 */
export function ForecastDryOrderTable({ lines, editable, errors = {}, onChange }) {
  const columns = [
    { key: 'no', header: 'STT', className: 'num', render: (line) => lines.indexOf(line) + 1 },
    { key: 'food', header: 'Thực phẩm', render: (line) => line.food.name },
    {
      key: 'qty',
      header: 'Lượng đặt',
      className: 'num',
      render: (line) => {
        const i = lines.indexOf(line);
        if (!editable) return <span className="fw-600">{fmtQty(line.purchaseQuantity)}</span>;
        return (
          <>
            {/* Không dùng type="number": dấu thập phân của ô đó theo ngôn ngữ trình duyệt, Chrome tiếng Anh nhận "3,5" thành 35 */}
            <TextField
              inputMode="decimal"
              className={`input kb-num ${errors[`dryOrder.${i}`] ? 'input--error' : ''}`}
              value={String(line.purchaseQuantity ?? '').replace('.', ',')}
              onChange={(e) => onChange(i, e.target.value.replace(',', '.'))}
              aria-label={`Lượng đặt ${line.food.name}`}
            />
            {errors[`dryOrder.${i}`] && <div className="field__error">{errors[`dryOrder.${i}`]}</div>}
          </>
        );
      },
    },
    { key: 'unit', header: 'Đơn vị', className: 'center', render: (line) => line.food.purchaseUnit },
  ];
  return <DataTable columns={columns} rows={lines} rowKey={(line) => line.food.id} />;
}

/** Thực phẩm cần đặt: tổng cả kỳ và từng ngày, theo đơn vị mua. Bản đã chốt có chênh lệch thì ô lệch thêm dòng ▲/▼ → số mới. */
export function ForecastLinesTable({ forecast, lines = forecast.lines, diffs = new Map() }) {
  const { days } = forecast;
  return (
    <div className="table-wrap">
      <table className="table table--grid">
        <thead>
          <tr>
            <th className="num">STT</th>
            <th className="min-w-220">Thực phẩm</th>
            <th>Nhà cung cấp</th>
            <th className="num">Tổng cộng</th>
            <th className="center">Đơn vị</th>
            {days.map((day) => (
              <th key={day.date} className="num">
                <div className="nowrap">{dayShort(day.date)}</div>
                <div className="kb-day-plan">
                  {day.off ? <span className="muted">Ngày nghỉ</span> : <ForecastDayPlanBadge status={day.planStatus} />}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => {
            const byDate = Object.fromEntries(line.byDate.map((cell) => [cell.date, cell]));
            const changed = days.some((day) => diffs.has(`${line.food.id}|${day.date}`));
            return (
              <tr key={line.food.id} className={changed ? 'kb-delta-row' : undefined}>
                <td className="num">{i + 1}</td>
                <td>{line.food.name}</td>
                <td>{line.supplierName || <span className="muted">Chưa gán</span>}</td>
                <td className="num fw-600">{fmtQty(line.purchaseTotal)}</td>
                <td className="center">{line.food.purchaseUnit}</td>
                {days.map((day) => {
                  const d = diffs.get(`${line.food.id}|${day.date}`);
                  return (
                    <td key={day.date} className="num">
                      <div className="kb-qty">
                        <span className="kb-qty__value">
                          {byDate[day.date] ? fmtQty(byDate[day.date].purchaseQuantity) : <span className="muted">—</span>}
                        </span>
                        {d && d.purchaseDiff !== 0 && (
                          <span
                            className={`kb-delta ${d.purchaseDiff > 0 ? 'kb-delta--up' : 'kb-delta--down'}`}
                            title={`Cần ${fmtQty(d.purchaseNeeded)} ${line.food.purchaseUnit} · đã đặt ${fmtQty(d.purchaseOrdered)} ${line.food.purchaseUnit}`}
                          >
                            {d.purchaseDiff > 0 ? '▲' : '▼'} {fmtQty(Math.abs(d.purchaseDiff))}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
