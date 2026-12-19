import { useState } from 'react';
import { Sparkles } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/form/Field';
import { Notice } from '@/components/education-plan/eduUi';
import { cardText } from '@/models/education-plan/classPlan';

const SITUATION_MAX = 500;

/**
 * BE:EDU-115: ghi yêu cầu cho AI (không bắt buộc, tự do) trước khi AI viết lại nội dung. Nêu trước các thẻ hoạt động sẽ bị xóa nếu
 * giữ bản AI. `scopeLabel` mô tả phạm vi (tất cả / một mục tiêu / một dòng).
 */
export function AiClassContentModal({
  scopeLabel,
  lostCards = [],
  usedCellsOf = () => 0,
  busy,
  onSubmit,
  onClose,
  // BE:EDU-114: cùng hộp cho AI gợi ý hoạt động
  title = 'AI viết lại nội dung',
  note = 'Nội dung AI sẽ thay nội dung cũ trong phạm vi này; bấm ✗ để trả lại dòng cũ.',
  submitLabel = 'Tạo nội dung',
  requestValue,
  onRequestChange,
  requestRequired = false,
  submitDisabled = false,
  footer,
  children,
}) {
  const [localRequest, setLocalRequest] = useState('');
  const situation = requestValue ?? localRequest;
  return (
    <Modal
      open
      title={title}
      onClose={onClose}
      footer={footer ?? (
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" icon={Sparkles} loading={busy}
            disabled={submitDisabled || (requestRequired && !situation.trim())} onClick={() => onSubmit(situation.trim())}>
            {submitLabel}
          </Button>
        </>
      )}
    >
      <div className="stack">
        <p className="muted text-sm">
          Phạm vi: {scopeLabel}. {note}
        </p>
        <TextAreaField
          label={requestRequired ? 'Yêu cầu cho AI' : 'Yêu cầu cho AI (không bắt buộc)'}
          placeholder="Vd. lớp chỉ có ít khối gỗ; viết ngắn gọn hơn; thêm trò chơi vận động"
          hint="Không ghi tên trẻ."
          rows={4}
          maxLength={SITUATION_MAX}
          value={situation}
          onChange={(e) => (onRequestChange ?? setLocalRequest)(e.target.value)}
        />
        {children}
        {lostCards.length > 0 && (
          <Notice>
            <span>Giữ bản AI thì các thẻ hoạt động sau bị xóa:</span>
            <ul>
              {lostCards.map((c) => (
                <li key={c.id}>
                  {cardText(c)}
                  {usedCellsOf(c.id) > 0 && ` (đang xếp ở ${usedCellsOf(c.id)} ô kế hoạch tuần)`}
                </li>
              ))}
            </ul>
          </Notice>
        )}
      </div>
    </Modal>
  );
}
