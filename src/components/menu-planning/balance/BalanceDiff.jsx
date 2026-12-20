import { ArrowDown, ArrowUp } from '@/components/ui/icons';
import { formatAmount } from '@/utils/menu-planning/dayBalance';

/**
 * Lệch so với lần 1 đặt ngay cạnh số của cân đối lần 2: mũi tên xanh tăng / đỏ giảm kèm phần lệch BE trả (`diff` = lần 2 −
 * lần 1), số lần 1 ở chú thích. Không có số lần 1 (đang xem lần 1 hoặc lần 1 chưa lưu) hoặc không lệch thì không hiện gì.
 */
export function BalanceDiff({ before, diff, digits = 3 }) {
  if (diff == null || Number(diff) === 0) return null;
  const up = Number(diff) > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  const amount = formatAmount(Math.abs(Number(diff)), digits);
  const label = `${up ? 'Tăng' : 'Giảm'} ${amount} so với lần 1 (${formatAmount(before, digits)})`;
  return (
    <span className={`td-bal-diff ${up ? 'td-bal-diff--up' : 'td-bal-diff--down'}`} title={label} aria-label={label}>
      <Icon size={14} aria-hidden="true" />
      {amount}
    </span>
  );
}

/** Có ô nào lệch so với lần 1 (theo cờ lệch BE trả). */
export const hasRound1Diff = (items, field) => items.some((item) => item[field] != null && Number(item[field]) !== 0);
