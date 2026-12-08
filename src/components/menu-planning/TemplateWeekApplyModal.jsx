import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Tabs } from '@/components/ui/Tabs';
import { Check } from '@/components/ui/icons';
import { TEMPLATE_KIND_LABELS, templateKind, templateWeekImpact, templateWeekNos } from '@/utils/menu-planning/menuTemplateGrid';

/**
 * Xác nhận điền cả tuần kế hoạch từ mẫu tuần/tháng. Mẫu tháng có nhiều tuần ⇒ người lập chọn tuần của bộ; mẫu tuần chỉ một tuần.
 * Ghi rõ số ngày được điền và số món sẽ bị thay (kể cả món đã sửa tay) trước khi áp. `onApply(weekNo)`.
 */
export function TemplateWeekApplyModal({ template, draft, block, blockLabel, syncNote, onApply, onClose }) {
  const weekNos = templateWeekNos(template);
  const [weekNo, setWeekNo] = useState(weekNos[0] ?? 1);
  const impact = templateWeekImpact(draft, template, weekNo, block);
  return (
    <Modal
      open
      size="md"
      title={`Áp ${TEMPLATE_KIND_LABELS[templateKind(template.items)].toLowerCase()} cho cả tuần`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" icon={Check} disabled={impact.days === 0} onClick={() => onApply(weekNo)}>
            Áp cho cả tuần
          </Button>
        </>
      }
    >
      <div className="td-sections">
        <p>
          Mẫu <b>{template.name}</b>
          {template.seasonLabel ? ` · ${template.seasonLabel}` : ''}
        </p>
        {weekNos.length > 1 && (
          <div>
            <p className="text-sm muted">Mẫu có {weekNos.length} tuần, chọn tuần của mẫu sẽ điền vào tuần đang lập:</p>
            <Tabs
              items={weekNos.map((n) => ({ key: n, label: `Tuần ${n}` }))}
              value={weekNo}
              onChange={setWeekNo}
              ariaLabel="Tuần trong bộ mẫu"
            />
          </div>
        )}
        {impact.days === 0 ? (
          <div className="alert alert--warning">
            <div>Mẫu chưa có món cho các ngày đi học của tuần này, nên chưa điền được.</div>
          </div>
        ) : (
          <p>
            Điền món cho <b>{impact.days} ngày</b> của khối {blockLabel}, các ngày nghỉ giữ nguyên.
            {impact.replaced > 0 && ` ${impact.replaced} món đang có ở các ngày này sẽ bị thay, kể cả món đã sửa tay.`}
            {syncNote}
          </p>
        )}
      </div>
    </Modal>
  );
}
