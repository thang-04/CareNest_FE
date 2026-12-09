import { useEffect, useState } from 'react';
import { useAsync } from '@/hooks/useAsync';
import { getOverdueClasses } from '@/services/assessment/assessmentService';
import { OVERDUE_KIND_LABELS } from '@/models/assessment/evaluationLocks.mjs';
import { DataTable } from '@/components/ui/DataTable';
import { formatDate } from '@/utils/format';

const OVERDUE_PAGE_SIZE = 5;

/** BGH: lớp quá hạn chưa xong nhận xét tuần / đánh giá kỳ trong phạm vi (BE OBS-30); không có lớp nào thì ẩn. */
/** Lớp quá hạn của năm học đang chọn ở đầu trang (năm đã đóng: chỉ xem; năm sắp diễn ra: chưa có). */
export function OverdueClassesCard({ user, campusLabel, schoolYear, campusId = '' }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    () => getOverdueClasses({ schoolYear, campusId }, user),
    [user?.id, schoolYear, campusId],
  );
  useEffect(() => setPage(1), [schoolYear, campusId]);
  if (!loading && !error && !data?.length) return null;
  const columns = [
    { key: 'kind', header: 'Loại', render: (r) => OVERDUE_KIND_LABELS[r.kind] || r.kind },
    {
      key: 'className',
      header: 'Lớp',
      className: 'fw-600',
      render: (r) => (
        <>
          {r.className}
          {campusLabel && <div className="text-sm muted">{campusLabel(r.campusId)}</div>}
        </>
      ),
    },
    { key: 'label', header: 'Kỳ' },
    { key: 'deadline', header: 'Hạn', className: 'center nowrap', render: (r) => formatDate(r.deadline) },
    { key: 'done', header: 'Đã xong', className: 'num', render: (r) => `${r.done}/${r.total}` },
  ];
  return (
    <div className="card mb-16">
      <div className="card__header">
        <h2 className="card__title">Lớp quá hạn</h2>
      </div>
      <DataTable
        columns={columns}
        rows={data}
        rowKey={(r) => `${r.kind}-${r.classId}-${r.periodKey}`}
        loading={loading}
        error={error}
        onRetry={reload}
        page={page}
        onPageChange={setPage}
        pageSize={OVERDUE_PAGE_SIZE}
        unit="lớp"
      />
    </div>
  );
}
