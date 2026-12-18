import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { TextAreaField } from '@/components';
import { useLeaveOptions } from '@/hooks/children/useChildRecords';
import { withdrawChild } from '@/services/children/childrenService';

/**
 * "Hủy nhập học" cho trẻ Sắp nhập học (user chốt 2026-12-18): gọi cho nghỉ học từ hôm nay theo giờ BE (leave-options),
 * BE hủy đăng ký năm sau, giữ hồ sơ và khóa tài khoản phụ huynh không còn con đang học (CHD-04, CHD-11).
 * Mount with key={child.id} so the form resets per child.
 */
export function CancelAdmissionModal({ child, onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const { options, loading, error, reload } = useLeaveOptions(child?.id);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const blocked = !!options && !options.todayAllowed;

  const confirm = async () => {
    if (!reason.trim()) {
      setErrors({ reason: 'Nhập lý do hủy nhập học' });
      return;
    }
    try {
      await withdrawChild(child.id, { leftAt: options.today, reason: reason.trim() }, user);
      toast.success(`${child.fullName} không nhập học. Hồ sơ chuyển sang Đã nghỉ học.`, 'Đã hủy nhập học');
      onDone?.();
      onClose();
    } catch (err) {
      if (err.details) setErrors(err.details);
      toast.error(err, 'Không hủy nhập học được');
    }
  };

  return (
    <ConfirmationModal
      open={!!child}
      danger
      title={`Hủy nhập học của ${child?.fullName || 'trẻ'}?`}
      message="Trẻ không còn trong danh sách sắp nhập học và không được xếp vào lớp năm học mới. Hồ sơ và lịch sử vẫn được giữ, có thể mở lại hồ sơ khi gia đình đổi ý. Tài khoản phụ huynh không còn con nào đang học hoặc sắp nhập học sẽ bị khóa."
      confirmLabel="Hủy nhập học"
      confirmDisabled={loading || !!error || !options || blocked}
      onConfirm={confirm}
      onClose={onClose}
    >
      {loading && <LoadingState text="Đang kiểm tra..." />}
      {!loading && error && <ErrorState error={error} onRetry={reload} />}
      {options && (
        <div className="stack gap-3 mt-12">
          {blocked && options.todayBlockedReason && <p className="text-muted">{options.todayBlockedReason}</p>}
          <TextAreaField
            label="Lý do"
            required
            rows={3}
            maxLength={300}
            placeholder="Ví dụ: Gia đình cho trẻ học trường khác"
            value={reason}
            error={errors.reason || errors.leftAt}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors({});
            }}
          />
        </div>
      )}
    </ConfirmationModal>
  );
}
