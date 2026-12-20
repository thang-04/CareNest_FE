import { CHILD_STATUS } from '@/models/School';
import { normalizeText } from '@/utils/format';
import { isNotStarted } from '@/utils/children/startDate';

/** Tab màn Xếp lớp (G94-180, user chốt 21/12/2026). */
export const PLACEMENT_TAB = { WAITING: 'WAITING', SCHEDULED: 'SCHEDULED', TRANSFER: 'TRANSFER' };

export const PLACEMENT_TABS = [
  { key: PLACEMENT_TAB.WAITING, label: 'Chờ xếp lớp' },
  { key: PLACEMENT_TAB.SCHEDULED, label: 'Đã có lớp dự kiến' },
  { key: PLACEMENT_TAB.TRANSFER, label: 'Chuyển lớp' },
];

/** Đã có lớp dự kiến = lớp chưa bắt đầu; trẻ đang học kể cả đã hẹn chuyển lớp ở tab Chuyển lớp. */
export function placementTabOf(child) {
  if (child?.status === CHILD_STATUS.PENDING_PLACEMENT) return PLACEMENT_TAB.WAITING;
  if (child?.status !== CHILD_STATUS.ACTIVE) return null;
  return isNotStarted(child) ? PLACEMENT_TAB.SCHEDULED : PLACEMENT_TAB.TRANSFER;
}

/** Lớp dùng cho ô lọc Lớp: lớp dự kiến hoặc lớp đang học (cùng là classId của trẻ). */
export function placementClassOf(child) {
  if (!child?.classId || placementTabOf(child) === PLACEMENT_TAB.WAITING) return null;
  return { id: child.classId, name: child.className, campusId: child.campusId };
}

/** Chỉ giữ trẻ người dùng được xếp lớp (PHT: điểm trường mình); BE vẫn kiểm lại khi xếp. */
export const placementScope = (children, user, canPlace) => children.filter((c) => canPlace(c, user));

const sameId = (a, b) => String(a) === String(b);

export function placementList(children, { tab, keyword = '', campusId = '', classId = '' }) {
  const kw = normalizeText(keyword).trim();
  // G94-180/CHD-14: trẻ đã tới ngày bắt đầu đi học mà chưa có lớp lên đầu (cờ startDue do BE tính)
  return children
    .filter((c) => placementTabOf(c) === tab)
    .filter((c) => !campusId || sameId(c.campusId, campusId))
    .filter((c) => !classId || sameId(c.classId, classId))
    .filter((c) => !kw || normalizeText(`${c.fullName} ${c.code}`).includes(kw))
    .sort((a, b) => Number(!!b.startDue) - Number(!!a.startDue));
}

export function placementClassOptions(children, { tab, campusId = '' }) {
  const byId = new Map();
  children
    .filter((c) => placementTabOf(c) === tab)
    .map(placementClassOf)
    .filter((cls) => cls && (!campusId || sameId(cls.campusId, campusId)))
    .forEach((cls) => byId.set(String(cls.id), cls));
  return [...byId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi', { numeric: true }));
}
