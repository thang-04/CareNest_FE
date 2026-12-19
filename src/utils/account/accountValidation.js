import { AUTH_USE_MOCK } from '@/config/env';
import { OTP_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, GENDER } from '@/models/account/accountConstants';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizePhone = (phone) => String(phone || '').replace(/[\s.-]/g, '');

// Tên đăng nhập BE = SĐT; người dùng gõ email thì màn không biết SĐT ⇒ null (dòng "không trùng" chỉ để thông tin)
export const loginUsernameOf = (identifier) => {
  const value = String(identifier || '').trim();
  return value && !value.includes('@') ? normalizePhone(value) : null;
};

/** Each policy rule, for the live checklist under the new-password field. */
export const passwordRules = (password = '', username = null) => [
  {
    key: 'length',
    label: `Từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự`,
    ok: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
  },
  {
    // BE trả 1021 nếu trùng tên đăng nhập; ở màn đổi mật khẩu biết SĐT nên tick được, màn quên mật khẩu chỉ hiện dòng
    key: 'notUsername',
    label: 'Không trùng tên đăng nhập (số điện thoại)',
    ok: username != null && password.toLowerCase() !== username.toLowerCase(),
  },
  ...(AUTH_USE_MOCK
    ? [
        { key: 'letter', label: 'Có ít nhất 1 chữ cái', ok: /[A-Za-z]/.test(password) },
        { key: 'digit', label: 'Có ít nhất 1 chữ số', ok: /\d/.test(password) },
        { key: 'space', label: 'Không chứa khoảng trắng', ok: password.length > 0 && !/\s/.test(password) },
      ]
    : []),
];

export const validateEmailForm = ({ email }) => {
  const e = {};
  const value = String(email || '').trim();
  if (!value) e.email = 'Vui lòng nhập email đã đăng ký';
  else if (!EMAIL_RE.test(value)) e.email = 'Email chưa đúng định dạng (ví dụ: ten@thuonghong.carenest.edu.vn)';
  return e;
};

export const validateOtp = ({ otp }) => {
  const e = {};
  const value = String(otp || '').trim();
  if (!value) e.otp = 'Vui lòng nhập mã xác thực';
  else if (value.length !== OTP_LENGTH || !/^\d+$/.test(value)) e.otp = `Mã xác thực gồm ${OTP_LENGTH} chữ số`;
  return e;
};

/** New password + confirmation; `requireCurrent` for the signed-in change form (SRS 1.2). */
export const validatePasswordChange = ({ currentPassword, newPassword, confirmPassword }, { requireCurrent = false } = {}) => {
  const e = {};
  if (requireCurrent && !currentPassword) e.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
  if (!newPassword) e.newPassword = 'Vui lòng nhập mật khẩu mới';
  // "Không trùng tên đăng nhập" là dòng thông tin (màn quên mật khẩu không biết SĐT) ⇒ BE 1021 chặn; không chặn gửi ở FE
  else if (
    passwordRules(newPassword)
      .filter((r) => r.key !== 'notUsername')
      .some((r) => !r.ok)
  )
    e.newPassword = 'Mật khẩu mới chưa đạt yêu cầu bên dưới';
  else if (AUTH_USE_MOCK && requireCurrent && currentPassword && newPassword === currentPassword)
    e.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';
  if (!confirmPassword) e.confirmPassword = 'Vui lòng nhập lại mật khẩu mới';
  else if (newPassword && confirmPassword !== newPassword) e.confirmPassword = 'Mật khẩu nhập lại không khớp';
  return e;
};

// Chỉ kiểm định dạng; ngày sinh sau hôm nay do BE chặn theo đồng hồ hệ thống (AUTH-29)
export const validateProfile = ({ dateOfBirth, gender, address }) => {
  const e = {};
  if (dateOfBirth && Number.isNaN(new Date(dateOfBirth).getTime())) e.dateOfBirth = 'Ngày sinh không hợp lệ';
  if (gender && !Object.values(GENDER).includes(gender)) e.gender = 'Giới tính không hợp lệ';
  if (address && String(address).length > 255) e.address = 'Địa chỉ tối đa 255 ký tự';
  return e;
};
