/** Link người khác gửi: sau đăng nhập quay về đúng trang, giữ cả bộ lọc trên URL. */
export const returnPath = (from) => (from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/');

/**
 * Trang mở sau khi đăng nhập. Biết người vừa rời trang mà nay đăng nhập tài khoản khác ⇒ gắn cờ `accountSwitched`
 * để RoleGuard đưa về trang chủ thay vì báo 403; cùng tài khoản hoặc không rõ người trước ⇒ giữ như cũ.
 */
export function loginTarget(locationState, user) {
  const to = returnPath(locationState?.from);
  const previousId = locationState?.fromUserId;
  const switched = previousId != null && user?.id != null && String(previousId) !== String(user.id);
  return { to, state: switched ? { accountSwitched: true } : undefined };
}
