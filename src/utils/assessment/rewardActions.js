import { REWARD_STATUS as S } from '@/models/assessment/assessmentConstants';

/** Danh sách đang chờ đúng người này xử lý. BE OBS-14: chỉ lập, xem xét, phê duyệt ở năm đang hoạt động. */
export const rewardWaitsFor = (row, { yearActive, vicePrincipal = false, principal = false }) =>
  !!yearActive &&
  ((vicePrincipal && row.status === S.PENDING_VP) || (principal && [S.PENDING_VP, S.PENDING_PRINCIPAL].includes(row.status)));

/** Nút ở một dòng danh sách khen thưởng; không có việc cần làm thì chỉ "Xem danh sách". */
export const rewardRowAction = (row, who) => {
  if (who.yearActive && !who.leader && [undefined, null, S.DRAFT, S.RETURNED].includes(row.status))
    return { primary: true, label: row.status ? 'Tiếp tục lập' : 'Lập danh sách' };
  if (rewardWaitsFor(row, who)) return { primary: true, label: who.principal ? 'Phê duyệt' : 'Xem xét' };
  return { primary: false, label: 'Xem danh sách' };
};
