import { useMemo, useState } from 'react';
import { Checkbox, EmptyState, RowMenu } from '@/components';
import { Printer } from '@/components/ui/icons';
import { ForecastLinesTable } from '@/components/kitchen/FreshForecastTables';
import { useSuppliers } from '@/hooks/kitchen/useKitchen';
import { adjustmentBySupplier, adjustmentSummary, changedLines, diffCells, linesWithDiffs } from '@/utils/kitchen/forecastDiffs';

/** Card "Hàng tươi cần đặt": bản đã chốt có chênh lệch thì hiện tóm tắt, lọc dòng thay đổi và in phiếu điều chỉnh theo NCC. */
export function ForecastFreshSection({ forecast, campusName }) {
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [printKey, setPrintKey] = useState(null);
  // Không lọc trạng thái để NCC đã ngưng vẫn ra tên trên phiếu
  const suppliersQ = useSuppliers();
  const hasDiffs = forecast.status === 'CONFIRMED' && forecast.supplierDiffs.length > 0;
  const supplierNames = useMemo(
    () => new Map((suppliersQ.data || []).filter((s) => s.id != null && s.name).map((s) => [String(s.id), s.name])),
    [suppliersQ.data],
  );
  const groups = useMemo(() => (hasDiffs ? adjustmentBySupplier(forecast, supplierNames) : []), [forecast, hasDiffs, supplierNames]);
  const diffs = useMemo(() => (hasDiffs ? diffCells(forecast.supplierDiffs) : new Map()), [forecast, hasDiffs]);
  const lines = hasDiffs ? (onlyChanged ? changedLines(forecast) : linesWithDiffs(forecast)) : forecast.lines;
  const summary = adjustmentSummary(groups);
  return (
    <section className="card mb-16">
      <div className="card__header">
        <div className="card__title">Hàng tươi cần đặt</div>
      </div>
      {hasDiffs && (
        <div className="alert alert--warning mb-16 kb-diff-bar" role="alert">
          <span>
            ⚠ Cân đối đổi sau khi chốt: {summary.foodCount} thực phẩm, {summary.supplierCount} nhà cung cấp cần báo
          </span>
          <label className="row gap-2">
            <Checkbox checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
            <span>Chỉ hiện dòng có thay đổi</span>
          </label>
          <RowMenu
            label="In phiếu điều chỉnh"
            text="In phiếu điều chỉnh"
            icon={Printer}
            items={[
              { label: 'Tất cả nhà cung cấp', onClick: () => setPrintKey('all') },
              ...groups.map((g) => ({ label: g.name, onClick: () => setPrintKey(g.key) })),
            ]}
          />
        </div>
      )}
      {lines.length ? (
        <ForecastLinesTable forecast={forecast} lines={lines} diffs={diffs} />
      ) : (
        <EmptyState title="Kỳ này chưa có thực phẩm tươi cần đặt" description="Kiểm tra thực đơn của các ngày trong kỳ đã được lập chưa." />
      )}
    </section>
  );
}
