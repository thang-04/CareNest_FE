import { useState } from 'react';
import { Button, SelectField, Spinner } from '@/components';
import { Info } from '@/components/ui/icons';
import { BalanceDelta, BalanceVerdictList } from '@/components/menu-planning/balance/BalanceVerdict';
import { ROUNDING_STEPS } from '@/utils/menu-planning/dayBalance';

// Cách làm tròn theo BE NUT-31: từng nhóm tuổi, gần nhất theo bước
const ROUND_NOTE =
  'Làm tròn gần nhất theo bước cho lượng mua của từng nhóm tuổi (hàng tươi có lượng tối thiểu 1 bước); hàng khô giữ số lẻ. ' +
  'Nếu dinh dưỡng chưa đạt, sửa lại ô "Mua theo ĐVT" của nhóm tuổi.';

/**
 * Panel kết quả dính bên phải: tiến trình hai lần cân đối, ba tiêu chí của nhóm tuổi đang xem, lần sửa vừa rồi và làm tròn.
 * Luôn nhìn thấy khi cuộn bảng để sửa gam. `onRound` / `onReset` không truyền ⇒ ẩn thao tác tương ứng.
 */
export function BalanceResultPanel({ timeline, evaluation, previous, groupName, busy, onRound, onReset }) {
  const [step, setStep] = useState(ROUNDING_STEPS[0]);
  return (
    <aside className="card td-bal-panel" aria-label="Kết quả cân đối">
      <div className="td-bal-panel__section">{timeline}</div>
      <div className="card__header td-bal-panel__head">
        <div>
          <h2 className="card__title">Kết quả cân đối</h2>
          {groupName && <p className="td-bal-panel__group text-sm muted">{groupName}</p>}
        </div>
        {busy && (
          <span className="td-bal-panel__busy text-sm muted">
            <Spinner small /> Đang tính…
          </span>
        )}
      </div>
      <div className="card__body td-bal-panel__body">
        {evaluation ? (
          <>
            <BalanceVerdictList evaluation={evaluation} />
            <BalanceDelta evaluation={evaluation} previous={previous} />
          </>
        ) : (
          <p className="text-sm muted">Chọn một nhóm tuổi để xem kết quả cân đối.</p>
        )}
        {onRound && (
          <div className="td-bal-panel__actions">
            <label className="td-bal__step text-sm">
              Bước làm tròn kg / lít
              <SelectField className="select" value={String(step)} onChange={(e) => setStep(Number(e.target.value))}>
                {ROUNDING_STEPS.map((value) => (
                  <option key={value} value={String(value)}>
                    {value.toLocaleString('vi-VN')}
                  </option>
                ))}
              </SelectField>
            </label>
            <Button variant="primary" disabled={busy} onClick={() => onRound(step)}>
              Làm tròn số
            </Button>
            {onReset && (
              <Button disabled={busy} onClick={onReset}>
                Về công thức món
              </Button>
            )}
            <span className="td-bal-panel__help" title={ROUND_NOTE} aria-label={ROUND_NOTE} role="img">
              <Info size={16} />
            </span>
          </div>
        )}
      </div>
    </aside>
  );
}
