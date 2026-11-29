import { ROLES } from '@/models/User';
import { EDITABLE_PROFILE_FIELDS } from '@/models/account/accountConstants';
import { PERMISSIONS } from '@/models/account/permissionConstants';
import { hasBePermission } from '@/utils/bePermissions';

/* SRS 4.4 Permission Matrix: "Own profile & password – View / Change" is Full for every web role; nobody sees another user's. */
const ACCOUNT_ROLES = Object.values(ROLES);

export const canManageOwnAccount = (user) => !!user && ACCOUNT_ROLES.includes(user.role);

export const canViewProfile = (profile, user) => canManageOwnAccount(user) && !!profile && profile.id === user.id;

export const canEditProfileField = (field, user) => canManageOwnAccount(user) && EDITABLE_PROFILE_FIELDS.includes(field);

/** A notification is visible only to its recipient (SRS 1.4 step 6). */
export const canViewNotification = (notification, user) => !!user && !!notification && notification.userId === user.id;

export { hasBePermission };

/** AUTH-18: Hiệu trưởng (mọi trẻ) và Phó hiệu trưởng (cơ sở mình) cấp tài khoản phụ huynh khi có quyền PARENT_ACCOUNT_MANAGE. */
export const canManageParentAccounts = (user) =>
  [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL].includes(user?.role) && hasBePermission(user, PERMISSIONS.PARENT_ACCOUNT_MANAGE);

const DUTY_RULES = [
  // AUTH-20: PHT dinh dưỡng là người được HT cấp sửa danh mục bán trú
  { key: 'nutrition', label: 'Phụ trách dinh dưỡng', short: 'Dinh dưỡng', codes: [PERMISSIONS.NUTRITION_MANAGE] },
  // EDU-108: BE trả EDU_ACADEMIC_DUTY cho PHT trừ khi HT thu hồi (giao dinh dưỡng)
  { key: 'academic', label: 'Phụ trách chuyên môn', short: 'Chuyên môn', codes: [PERMISSIONS.EDU_ACADEMIC_DUTY] },
];

/**
 * Mảng phụ trách của PHT, suy từ `bePermissions` BE trả; mock không có dữ liệu này ⇒ không hiện.
 * Dùng chung cho hồ sơ tài khoản và hộp tài khoản ở sidebar.
 */
export const accountDutyTags = (user) =>
  user?.role === ROLES.VICE_PRINCIPAL && Array.isArray(user.bePermissions)
    ? DUTY_RULES.filter((rule) => rule.codes.some((code) => user.bePermissions.includes(code))).map(({ key, label, short }) => ({
        key,
        label,
        short,
      }))
    : [];
