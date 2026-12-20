import { useState } from 'react';
import { Button, DataTable } from '@/components';
import { NumberCell } from '@/components/menu-planning/balance/NumberCell';
import { BalanceDiff, hasRound1Diff } from '@/components/menu-planning/balance/BalanceDiff';
import { childrenOfCampus } from '@/utils/menu-planning/dayBalance';

/**
 * Số trẻ: mặc định một dòng tóm tắt theo nhóm tuổi (số BE trả ở `groups[].children`), bấm nút mới mở bảng điểm trường × nhóm tuổi.
 * Lần 1 nhập được, không vượt tổng trẻ đang học (BE NUT-35) và hiện dạng nhập / tổng; `onChange` không truyền thì chỉ xem.
 * Lần 2 có lệch so với lần 1 (BE trả `round1Children`, `childrenDiff`) thì mở sẵn bảng để thấy ô nào đổi.
 */
export function BalanceCounts({ title, view, busy, onChange }) {
  const changed = hasRound1Diff(view.counts, 'childrenDiff');
  const [open, setOpen] = useState(changed);
  const childrenOf = (ageGroupId) => view.groups.find((g) => String(g.ageGroupId) === String(ageGroupId))?.children ?? 0;
  const total = view.ageGroups.reduce((sum, g) => sum + Number(childrenOf(g.ageGroupId)), 0);
  const columns = [
    { key: 'name', header: title, render: (campus) => <b>{campus.name}</b> },
    ...view.ageGroups.map((group) => ({
      key: `ag-${group.ageGroupId}`,
      header: group.name,
      className: 'num',
      render: (campus) => {
        const cell = view.counts.find(
          (c) => String(c.campusId) === String(campus.campusId) && String(c.ageGroupId) === String(group.ageGroupId),
        );
        if (!onChange)
          return (
            <div className="td-bal-diff-cell">
              {cell?.children ?? 0}
              <BalanceDiff before={cell?.round1Children} diff={cell?.childrenDiff} digits={0} />
            </div>
          );
        const enrolled = cell?.enrolled;
        return (
          <div className="td-bal__count">
            <NumberCell
              value={cell?.children ?? 0}
              max={enrolled ?? 5000}
              disabled={busy}
              label={`Số trẻ ${group.name} ${campus.name}`}
              onCommit={(children) => onChange({ campusId: campus.campusId, ageGroupId: group.ageGroupId, children: Math.round(children) })}
            />
            {enrolled != null && (
              <span className="muted nowrap" aria-label={`Tổng trẻ đang học ${group.name} ${campus.name}`}>
                / {enrolled}
              </span>
            )}
          </div>
        );
      },
    })),
    {
      key: 'total',
      header: 'Tổng',
      className: 'num',
      render: (campus) => <b>{childrenOfCampus(view.counts, campus.campusId)}</b>,
    },
  ];
  return (
    <section className="card">
      <div className="td-bal-kids">
        <span>
          <b>{title}:</b>{' '}
          {view.ageGroups.map((g, i) => (
            <span key={g.ageGroupId}>
              {i > 0 && ' · '}
              {g.name} <b>{childrenOf(g.ageGroupId)}</b>
            </span>
          ))}{' '}
          = <b>{total}</b> trẻ
          {changed && <span className="muted"> · Có ô lệch so với lần 1 (mũi tên trong bảng)</span>}
        </span>
        <Button size="sm" variant="outline-primary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Ẩn bảng số trẻ' : onChange ? 'Sửa số trẻ' : 'Xem theo điểm trường'}
        </Button>
      </div>
      {open && <DataTable columns={columns} rows={view.campuses} rowKey="campusId" empty={{ title: 'Chưa có điểm trường có lớp' }} />}
    </section>
  );
}
