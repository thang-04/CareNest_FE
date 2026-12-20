import { formatAmount } from '@/utils/menu-planning/dayBalance';

/**
 * Dòng phụ dưới ô số của cân đối lần 2: số lần 1 và lệch BE trả (`diff` = lần 2 − lần 1). Không có số lần 1 (đang xem lần 1
 * hoặc lần 1 chưa lưu) hoặc không lệch thì không hiện gì.
 */
export function BalanceDiff({ before, diff, digits = 3 }) {
  if (diff == null || Number(diff) === 0) return null;
  const up = Number(diff) > 0;
  return (
    <span className="td-bal-diff">
      lần 1 {formatAmount(before, digits)}{' '}
      <b className={up ? 'td-bal-diff--up' : 'td-bal-diff--down'}>
        {up ? '+' : '−'}
        {formatAmount(Math.abs(Number(diff)), digits)}
      </b>
    </span>
  );
}

/** Có ô nào lệch so với lần 1 (theo cờ lệch BE trả). */
export const hasRound1Diff = (items, field) => items.some((item) => item[field] != null && Number(item[field]) !== 0);
