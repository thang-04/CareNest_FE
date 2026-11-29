import { useState } from 'react';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { FormField } from '@/components/form/FormField';
import { DateInput } from '@/components/form/DateInput';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { endSubstituteTeacher } from '@/services/school-config/schoolConfigService';
import { formatDate, isIsoDate, todayInput } from '@/utils/format';

/** Kết thúc sớm đợt dạy thay (chọn ngày dạy cuối) hoặc hủy đợt chưa bắt đầu; phân công chính của lớp không đổi. */
export function EndSubstituteModal({ cls, substitute, onClose }) {
  const { user } = useAuth();
  const toast = useToast();
  const today = todayInput();
  const upcoming = substitute.validFrom > today;
  const [lastDay, setLastDay] = useState(today);
  const [error, setError] = useState('');
  const title = upcoming ? 'Hủy đợt dạy thay?' : 'Kết thúc dạy thay?';

  const confirm = async () => {
    if (!upcoming && (!isIsoDate(lastDay) || lastDay < today || lastDay > substitute.validTo)) {
      setError(`Chọn ngày từ hôm nay đến ${formatDate(substitute.validTo)}`);
      return;
    }
    try {
      await endSubstituteTeacher({ assignmentId: substitute.assignmentId, validTo: upcoming ? today : lastDay }, user);
      toast.success(upcoming ? 'Đã hủy đợt dạy thay.' : `Đợt dạy thay kết thúc sau ngày ${formatDate(lastDay)}.`);
      onClose(true);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <ConfirmationModal
      open
      title={title}
      message={`${substitute.fullName} dạy thay ${cls.name} từ ${formatDate(substitute.validFrom)} đến ${formatDate(substitute.validTo)}. Giáo viên chính của lớp không đổi.`}
      confirmLabel={upcoming ? 'Hủy đợt dạy thay' : 'Kết thúc dạy thay'}
      error={error}
      onConfirm={confirm}
      onClose={() => onClose(false)}
    >
      {!upcoming && (
        <FormField label="Ngày dạy thay cuối cùng" required>
          <DateInput
            min={today}
            max={substitute.validTo}
            value={lastDay}
            onChange={(value) => {
              setLastDay(value);
              setError('');
            }}
          />
        </FormField>
      )}
    </ConfirmationModal>
  );
}
