import { useMemo } from 'react';
import { Checkbox } from '@/components/form/Checkbox';
import { changeKind, compareText } from '@/models/education-plan/aiComparison.mjs';

const labels = { add: 'Thêm', edit: 'Sửa', remove: 'Xóa', same: 'Không đổi' };

export function AiChangeSummary({ changes, onlyChanges, onFilter }) {
  const counts = { add: 0, edit: 0, remove: 0 };
  for (const { current, next } of changes) {
    const kind = changeKind(current, next);
    if (kind !== 'same') counts[kind]++;
  }
  return (
    <div className="ga-compare-summary row row--middle row--wrap gap-2">
      {Object.entries(counts).map(
        ([kind, count]) =>
          count > 0 && (
            <span key={kind} className={'ga-compare-tag ga-compare-' + kind}>
              {labels[kind]} {count}
            </span>
          ),
      )}
      {onFilter && (
        <label className="row row--middle gap-2 text-sm">
          <Checkbox checked={onlyChanges} onChange={(e) => onFilter(e.target.checked)} />
          Chỉ hiện phần thay đổi
        </label>
      )}
    </div>
  );
}

export function AiComparison({ current = '', next = '', onlyChanges, beforeLabel = 'Hiện tại' }) {
  const parts = useMemo(() => compareText(current, next), [current, next]);
  const kind = changeKind(current, next);
  const side = (key, label) => (
    <span className="ga-compare-side">
      <span className="muted text-sm">{label}</span>
      <span className="ga-compare-text">
        {onlyChanges && !parts.some((part) => part.kind !== 'same' && part[key])
          ? '—'
          : parts.map((part, i) => {
              if (!part[key]) return null;
              if (part.kind === 'same') return onlyChanges && kind !== 'same' && part[key].trim() ? ' … ' : part[key];
              if (key === 'current')
                return (
                  <del className="ga-compare-remove" key={i}>
                    {part.current}
                  </del>
                );
              return (
                <ins key={i} className={'ga-compare-' + part.kind}>
                  {part.next}
                </ins>
              );
            })}
      </span>
    </span>
  );
  return (
    <span className="ga-compare">
      <span className={'ga-compare-tag ga-compare-' + kind}>{labels[kind]}</span>
      <span className="ga-compare-columns">
        {current && side('current', beforeLabel)}
        {next && kind !== 'same' && side('next', 'Đề xuất AI')}
      </span>
    </span>
  );
}
