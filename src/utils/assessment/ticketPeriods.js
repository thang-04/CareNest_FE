/** Trạng thái phát phiếu của từng kỳ do BE trả (`periodStatus`): FE chỉ ghép nhãn, không tự tính điều kiện. */
export const periodNote = (status) => {
  if (!status) return '';
  if (status.pending > 0) return `còn ${status.pending} trẻ chưa phát`;
  return status.eligible > 0 ? 'đã phát đủ' : 'chưa trẻ nào đủ điều kiện';
};

/** Các kỳ còn trẻ đủ điều kiện chưa được phát, kỳ cũ trước. */
export const pendingPeriods = (periods, statuses) => {
  const byStart = new Map((statuses || []).map((s) => [s.start, s]));
  return (periods || [])
    .filter((p) => byStart.get(p.start)?.pending > 0)
    .map((p) => ({ ...p, pending: byStart.get(p.start).pending }))
    .sort((a, b) => a.start.localeCompare(b.start));
};
