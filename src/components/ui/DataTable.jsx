import { clickableRowProps } from '@/utils/clickableRow';
import { Pagination, paginate } from './Pagination';
import { EmptyState, ErrorState, SkeletonRows } from './States';

// [[key, rows]] theo thứ tự nhóm xuất hiện đầu tiên
const groupRows = (rows, groupBy) => {
  const map = new Map();
  rows.forEach((row) => {
    const key = groupBy(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  return [...map.entries()];
};

/**
 * Bảng danh sách chuẩn: gói sẵn khung `table--grid`, trạng thái đang tải / trống / lỗi và phân trang,
 * để mỗi màn không tự ráp lại (và không quên một trạng thái).
 *
 * columns: [{ key, header, className?, render?: (row) => node, rowSpan?: (row) => number }] — `className` áp cho cả th và td
 * (center, num, cell--actions…). `rowSpan` (tùy chọn) gộp ô theo chiều dọc: trả số dòng ô trải xuống, 0 = ô đã bị dòng trên gộp
 * (bỏ qua); không truyền ⇒ mỗi dòng một ô như cũ. Dòng gộp phải liền nhau, không dùng cùng phân trang.
 * empty:   props của EmptyState ({ title, description, action }).
 * groupBy/groupLabel (tùy chọn): gom dòng thành nhóm theo `groupBy(row)`, mỗi nhóm có một dòng tiêu đề `groupLabel(key, rows)`
 * trải hết bảng (bảng hai cấp); không dùng cùng phân trang.
 * Phân trang phía client: truyền page + onPageChange (+ pageSize, unit); bỏ trống ⇒ hiện mọi dòng.
 *
 * <DataTable columns={columns} rows={data} loading={loading} error={error} onRetry={reload}
 *   empty={{ title: 'Chưa có nhà cung cấp nào' }} onRowClick={open} page={page} onPageChange={setPage} unit="nhà cung cấp" />
 */
export function DataTable({
  columns,
  rows,
  rowKey = 'id',
  loading = false,
  error,
  onRetry,
  empty,
  onRowClick,
  page,
  onPageChange,
  pageSize,
  unit,
  className = '',
  groupBy,
  groupLabel,
}) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  const list = rows || [];
  const paged = onPageChange != null;
  const lastPage = Math.max(1, Math.ceil(list.length / (pageSize || list.length || 1)));
  const safePage = Math.min(page || 1, lastPage);
  const visible = paged ? paginate(list, safePage, pageSize) : list;
  const keyOf = typeof rowKey === 'function' ? rowKey : (row) => row[rowKey];
  const groups = groupBy ? groupRows(visible, groupBy) : null;
  const renderRow = (row) => (
    <tr key={keyOf(row)} className={onRowClick ? 'row-click' : undefined} {...(onRowClick ? clickableRowProps(() => onRowClick(row)) : {})}>
      {columns.map((col) => {
        const span = col.rowSpan ? col.rowSpan(row) : 1;
        if (span === 0) return null;
        return (
          <td key={col.key} className={col.className} rowSpan={span > 1 ? span : undefined}>
            {col.render ? col.render(row) : (row[col.key] ?? <span className="muted">—</span>)}
          </td>
        );
      })}
    </tr>
  );

  return (
    <>
      <div className="table-wrap">
        <table className={`table table--grid ${className}`.trim()}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={col.className}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && !rows ? (
              <SkeletonRows rows={5} cols={columns.length} />
            ) : list.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState {...empty} />
                </td>
              </tr>
            ) : groups ? (
              groups.flatMap(([key, items]) => [
                <tr key={`group-${key}`} className="table__group">
                  <th colSpan={columns.length} scope="colgroup">
                    {groupLabel ? groupLabel(key, items) : key}
                  </th>
                </tr>,
                ...items.map(renderRow),
              ])
            ) : (
              visible.map(renderRow)
            )}
          </tbody>
        </table>
      </div>
      {paged && !loading && list.length > 0 && (
        <Pagination page={safePage} total={list.length} onChange={onPageChange} pageSize={pageSize} unit={unit} />
      )}
    </>
  );
}
