import { ROLES } from '@/models/User';
import { EDITABLE_PROFILE_FIELDS } from '@/models/account/accountConstants';
import { PERMISSIONS } from '@/models/account/permissionConstants';
import { VP_TASK_PRESETS } from '@/models/account/vpTaskAreas';
import { hasBePermission } from '@/utils/bePermissions';
import { vpPresetKeysOfCodes } from '@/utils/account/vpTasks';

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

// Tên ngắn cho chỗ hẹp (sidebar); tên đủ lấy từ nhãn giao nhanh của màn Phân công PHT
const DUTY_SHORT = { nutrition: 'Dinh dưỡng', academic: 'Chuyên môn' };

/**
 * Mảng phụ trách của PHT, suy từ `bePermissions` BE trả theo cùng quy tắc đủ bộ của màn Phân công PHT (vpPresetsOf):
 * BE tự bật EDU_ACADEMIC_DUTY cho mọi PHT (EDU-108), nên xét từng mã lẻ sẽ hiện mảng Hiệu trưởng chưa giao.
 * Mock không có dữ liệu này ⇒ không hiện. Dùng chung cho hồ sơ tài khoản, hộp tài khoản ở sidebar và thứ tự menu.
 */
export const accountDutyTags = (user) => {
  if (user?.role !== ROLES.VICE_PRINCIPAL || !Array.isArray(user.bePermissions)) return [];
  const keys = vpPresetKeysOfCodes(user.bePermissions);
  return VP_TASK_PRESETS.filter((preset) => keys.includes(preset.key)).map(({ key, label }) => ({ key, label, short: DUTY_SHORT[key] }));
};
