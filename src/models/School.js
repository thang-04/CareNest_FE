import { todayInput } from '@/utils/format';
/**
 * Shared school structure used by many modules (classes, children, attendance, health, assessment…).
 * @typedef {Object} SchoolClass
 * @property {string} id
 * @property {string} name
 * @property {string} campusId
 * @property {string} ageGroupId
 * @property {string|null} locationId   room of the class (school configuration)
 * @property {string|null} homeroomTeacherId
 * @property {string[]} teacherIds
 * @property {string} schoolYear         '2026-2027'
 * @property {number} capacity
 *
 * @typedef {Object} Child
 * @property {string} id
 * @property {string} code
 * @property {string} fullName
 * @property {'MALE'|'FEMALE'} gender
 * @property {string} dateOfBirth        yyyy-mm-dd
 * @property {string|null} classId
 * @property {string} campusId
 * @property {'ACTIVE'|'PENDING_PLACEMENT'|'LEFT'} status
 * @property {string} enrolledAt
 * @property {string[]} allergies
 * @property {{ fullName: string, relation: string, phone: string, email: string, accountStatus: 'NOT_ACTIVATED'|'ACTIVE' }[]} guardians
 */

// ageFromMonths/ageToMonths như nhóm tuổi BE (age_groups) để gợi ý nhóm tuổi cùng một cách cho mock và BE
export const AGE_GROUPS = [
  { id: 'ag-2', name: 'Nhà trẻ (24–36 tháng)', shortName: 'Nhà trẻ', level: 'NURSERY', ageFromMonths: 24, ageToMonths: 36 },
  { id: 'ag-3', name: 'Mẫu giáo bé (3–4 tuổi)', shortName: 'Mẫu giáo bé', level: 'KINDERGARTEN', ageFromMonths: 36, ageToMonths: 48 },
  { id: 'ag-4', name: 'Mẫu giáo nhỡ (4–5 tuổi)', shortName: 'Mẫu giáo nhỡ', level: 'KINDERGARTEN', ageFromMonths: 48, ageToMonths: 60 },
  { id: 'ag-5', name: 'Mẫu giáo lớn (5–6 tuổi)', shortName: 'Mẫu giáo lớn', level: 'KINDERGARTEN', ageFromMonths: 60, ageToMonths: 72 },
];

// Nhóm nhà trẻ dưới 24 tháng (BE ag-0, ag-1): chỉ bán trú dùng khi HT bật nhóm ở Thiết lập dinh dưỡng;
// hồ sơ trẻ, xếp lớp giữ 4 nhóm trên
export const INFANT_AGE_GROUPS = [
  { id: 'ag-0', name: 'Nhà trẻ (3–12 tháng)', shortName: 'Nhà trẻ 3–12 th', level: 'NURSERY', ageFromMonths: 3, ageToMonths: 13 },
  { id: 'ag-1', name: 'Nhà trẻ (13–24 tháng)', shortName: 'Nhà trẻ 13–24 th', level: 'NURSERY', ageFromMonths: 13, ageToMonths: 25 },
];
export const ALL_AGE_GROUPS = [...INFANT_AGE_GROUPS, ...AGE_GROUPS];

export const ageGroupById = (id) => ALL_AGE_GROUPS.find((g) => g.id === id) || null;
export const isNurseryAgeGroup = (id) => ageGroupById(id)?.level === 'NURSERY';

export const CHILD_STATUS = {
  ACTIVE: 'ACTIVE',
  PENDING_PLACEMENT: 'PENDING_PLACEMENT',
  LEFT: 'LEFT',
};

export const CHILD_STATUS_LABELS = {
  ACTIVE: 'Đang học',
  PENDING_PLACEMENT: 'Chờ xếp lớp',
  LEFT: 'Đã nghỉ học',
};

export const GENDER_LABELS = { MALE: 'Nam', FEMALE: 'Nữ' };

/** Age in months on a given date (yyyy-mm-dd); mặc định hôm nay theo giờ VN (không dùng toISOString — UTC lệch ngày 0h–7h). */
export const ageInMonths = (dateOfBirth, on = todayInput()) => {
  const [y1, m1, d1] = dateOfBirth.split('-').map(Number);
  const [y2, m2, d2] = on.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
};

export const ageLabel = (dateOfBirth) => {
  const m = ageInMonths(dateOfBirth);
  return m < 36 ? `${m} tháng` : `${Math.floor(m / 12)} tuổi ${m % 12} tháng`;
};
