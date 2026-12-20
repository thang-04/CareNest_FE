import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { unplaceAdmission } from '@/services/children/childrenService';

/**
 * "Bỏ xếp lớp" cho trẻ Sắp nhập học (user chốt 2026-12-20): bỏ lớp dự kiến, trẻ về chưa xếp lớp và vẫn giữ đăng ký năm sau
 * (CHD-11). Mount có điều kiện, key theo trẻ.
 */
export function UnplaceAdmissionModal({ child, onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const { schoolYearId, schoolYearName, className } = child.plannedAdmission;

  const confirm = async () => {
    try {
      await unplaceAdmission(child.id, schoolYearId, user);
      toast.success(`${child.fullName} về danh sách chờ xếp lớp.`, 'Đã bỏ xếp lớp');
      onDone?.();
      onClose();
    } catch (err) {
      // 409: lớp dự kiến đã đổi ở nơi khác hoặc năm học đã kích hoạt ⇒ tải lại để danh sách không còn cũ
      if (err?.status === 409) onDone?.();
      toast.error(err, 'Không bỏ xếp lớp được');
    }
  };

  return (
    <ConfirmationModal
      open
      title={`Bỏ xếp lớp của ${child.fullName}?`}
      message={`Trẻ không còn ở lớp dự kiến ${className} và về chưa xếp lớp. Đăng ký năm học ${schoolYearName} vẫn giữ. Phải xếp lớp lại trước khi kích hoạt năm học.`}
      confirmLabel="Bỏ xếp lớp"
      onConfirm={confirm}
      onClose={onClose}
    />
  );
}
