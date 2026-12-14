import { useMemo, useRef, useState } from 'react';
import { EmptyState, Modal, PrintPaperFit, PrintToolbar, RowMenu } from '@/components';
import { Tabs } from '@/components/ui/Tabs';
import { Printer } from '@/components/ui/icons';
import { ForecastAdjustmentPrint } from '@/components/kitchen/FreshForecastPrint';
import { ForecastLinesTable } from '@/components/kitchen/FreshForecastTables';
import { useSuppliers } from '@/hooks/kitchen/useKitchen';
import { adjustmentBySupplier, adjustmentSummary, changedLines, diffCells, linesWithDiffs } from '@/utils/kitchen/forecastDiffs';

const asciiSlug = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** Card "Hàng tươi cần đặt": bản đã chốt có chênh lệch thì hiện tóm tắt, lọc dòng thay đổi và in phiếu điều chỉnh theo NCC. */
export function ForecastFreshSection({ forecast, campusName }) {
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [printKey, setPrintKey] = useState(null);
  const sheetRef = useRef(null);
  const hasDiffs = forecast.status === 'CONFIRMED' && forecast.supplierDiffs.length > 0;
  // Không lọc trạng thái để NCC đã ngưng vẫn ra tên trên phiếu; chỉ tải khi có chênh lệch
  const suppliersQ = useSuppliers({ enabled: hasDiffs });
  const supplierNames = useMemo(
    () => new Map((suppliersQ.data || []).filter((s) => s.id != null && s.name).map((s) => [String(s.id), s.name])),
    [suppliersQ.data],
  );
  const groups = useMemo(() => (hasDiffs ? adjustmentBySupplier(forecast, supplierNames) : []), [forecast, hasDiffs, supplierNames]);
  const diffs = useMemo(() => (hasDiffs ? diffCells(forecast.supplierDiffs) : new Map()), [forecast, hasDiffs]);
  const allLines = hasDiffs ? linesWithDiffs(forecast) : forecast.lines;
  const changed = hasDiffs ? changedLines(forecast) : [];
  const lines = hasDiffs && onlyChanged ? changed : allLines;
  const summary = adjustmentSummary(groups);
  const printGroups = printKey === 'all' ? groups : groups.filter((g) => g.key === printKey);
  // Tên file chỉ ASCII; in một NCC thì thêm tên NCC
  const supplierSlug = printGroups.length === 1 && printKey !== 'all' ? asciiSlug(printGroups[0].name) : '';
  const fileBase = `Dieu_chinh_dat_hang_${forecast.periodFrom}${supplierSlug ? `_${supplierSlug}` : ''}`;
  return (
    <section className="card mb-16">
      <div className="card__header kb-fresh-head">
        <div>
          <div className="card__title">Hàng tươi cần đặt</div>
          {hasDiffs && (
            <div className="kb-fresh-head__summary" role="status">
              <span className="chip chip--orange">Cân đối đổi sau khi chốt</span>
              <span>
                <b>{summary.foodCount}</b> thực phẩm · <b>{summary.supplierCount}</b> nhà cung cấp cần báo
              </span>
            </div>
          )}
        </div>
        {hasDiffs && (
          <div className="kb-fresh-head__actions">
            <Tabs
              variant="pill"
              ariaLabel="Lọc dòng thực phẩm"
              value={onlyChanged ? 'changed' : 'all'}
              onChange={(key) => setOnlyChanged(key === 'changed')}
              items={[
                { key: 'all', label: 'Tất cả', count: allLines.length },
                { key: 'changed', label: 'Có thay đổi', count: changed.length },
              ]}
            />
            <RowMenu
              label="In phiếu điều chỉnh"
              text="In phiếu điều chỉnh"
              icon={<Printer size={16} aria-hidden />}
              items={[
                { label: 'Tất cả nhà cung cấp', onClick: () => setPrintKey('all') },
                ...groups.map((g) => ({ label: g.name, onClick: () => setPrintKey(g.key) })),
              ]}
            />
          </div>
        )}
      </div>
      {lines.length ? (
        <ForecastLinesTable forecast={forecast} lines={lines} diffs={diffs} />
      ) : (
        <EmptyState title="Kỳ này chưa có thực phẩm tươi cần đặt" description="Kiểm tra thực đơn của các ngày trong kỳ đã được lập chưa." />
      )}
      <Modal
        open={printKey != null}
        onClose={() => setPrintKey(null)}
        size="print"
        className="print-modal"
        title="Phiếu điều chỉnh đặt hàng"
        footer={<PrintToolbar sheetRef={sheetRef} fileBase={fileBase} onClose={() => setPrintKey(null)} />}
      >
        <PrintPaperFit>
          <ForecastAdjustmentPrint ref={sheetRef} forecast={forecast} campusName={campusName} groups={printGroups} />
        </PrintPaperFit>
      </Modal>
    </section>
  );
}
