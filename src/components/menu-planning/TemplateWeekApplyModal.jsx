import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Tabs } from '@/components/ui/Tabs';
import { AlertTriangle, Check } from '@/components/ui/icons';
import { formatWeekdayDate } from '@/utils/format';
import { TEMPLATE_KIND_LABELS, templateKind, templateWeekImpact, templateWeekNos } from '@/utils/menu-planning/menuTemplateGrid';

const FILL = { EMPTY_ONLY: 'EMPTY_ONLY', REPLACE: 'REPLACE' };

/**
 * Xác nhận điền cả tuần kế hoạch từ mẫu tuần/tháng. Mẫu tháng có nhiều tuần ⇒ người lập chọn tuần của bộ; mẫu tuần chỉ một tuần.
 * Ngày đã có món của khối (kể cả món tự thêm) được liệt kê; mặc định giữ nguyên các ngày đó, chỉ điền ngày còn trống.
 * `onApply(weekNo, { keepFilled })`.
 */
export function TemplateWeekApplyModal({ template, draft, block, blockLabel, syncNote, onApply, onClose }) {
  const weekNos = templateWeekNos(template);
  const [weekNo, setWeekNo] = useState(weekNos[0] ?? 1);
  const [fill, setFill] = useState(FILL.EMPTY_ONLY);
  const impact = templateWeekImpact(draft, template, weekNo, block);
  const keepFilled = fill === FILL.EMPTY_ONLY;
  const fillDays = keepFilled ? impact.days - impact.filled.length : impact.days;
  const option = (title, hint) => (
    <span className="td-apply__text">
      <strong>{title}</strong>
      <span className="text-xs muted">{hint}</span>
    </span>
  );
  return (
    <Modal
      open
      size="md"
      title={`Áp ${TEMPLATE_KIND_LABELS[templateKind(template.items)].toLowerCase()} cho cả tuần`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" icon={Check} disabled={fillDays === 0} onClick={() => onApply(weekNo, { keepFilled })}>
            {impact.filled.length > 0 && !keepFilled ? 'Áp và thay món đã có' : 'Áp cho cả tuần'}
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
          <>
            {impact.filled.length > 0 && (
              <div className="alert alert--warning" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <b>
                    {impact.filled.length} ngày đã có món của khối {blockLabel}:
                  </b>
                  <ul className="td-apply__days">
                    {impact.filled.map((day) => (
                      <li key={day.date}>
                        {formatWeekdayDate(day.date)}: {day.count} món
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {impact.filled.length > 0 && (
              <RadioGroup
                name="td-apply-fill"
                className="td-apply"
                aria-label="Cách điền ngày đã có món"
                value={fill}
                onChange={setFill}
                options={[
                  {
                    value: FILL.EMPTY_ONLY,
                    className: 'td-apply__opt',
                    label: option('Chỉ điền ngày còn trống', 'Giữ nguyên món đang có ở các ngày trên.'),
                  },
                  {
                    value: FILL.REPLACE,
                    className: 'td-apply__opt',
                    label: option(
                      'Thay cả ngày đã có món',
                      `${impact.replaced} món ở các ngày trên bị thay bằng món của mẫu, kể cả món đã sửa tay.`,
                    ),
                  },
                ]}
              />
            )}
            <p>
              {fillDays > 0 ? (
                <>
                  Điền món cho <b>{fillDays} ngày</b> của khối {blockLabel}, các ngày nghỉ giữ nguyên.{syncNote}
                </>
              ) : (
                'Các ngày mẫu có món đều đã có món, không còn ngày trống để điền.'
              )}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
