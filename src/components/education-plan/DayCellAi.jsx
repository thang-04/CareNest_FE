import { useState } from 'react';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { Button } from '@/components/ui/Button';
import { RefreshCw, Sparkles } from '@/components/ui/icons';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import { lessonEditContext, lessonEditPreview, lessonSelection } from '@/models/education-plan/dayLessonEdit.mjs';
import { suggestLessonEdit } from '@/services/education-plan/educationPlanService';
import { AiClassContentModal } from './AiClassContentModal';
import { AiComparison } from './AiComparison';

export function DayCellAi({ ai, label, value, max, onChange }) {
  const [selection, setSelection] = useState(null);
  const open = (event) => {
    const input = event.currentTarget.closest('td').querySelector('textarea.ga-cell-input');
    if (input) setSelection(lessonSelection(value, input.selectionStart, input.selectionEnd));
  };
  return (
    <div className="ga-act-cell__foot">
      <Button
        variant="icon"
        icon={Sparkles}
        title="Viết lại bằng AI"
        aria-haspopup="dialog"
        aria-label={'Sửa bằng AI – ' + label}
        onMouseDown={(event) => event.preventDefault()}
        onClick={open}
      />
      {selection && (
        <EditPanel
          selection={selection}
          ai={ai}
          label={label}
          value={value}
          max={max}
          onChange={onChange}
          close={() => setSelection(null)}
        />
      )}
    </div>
  );
}

function EditPanel({ selection, ai, label, value, max, onChange, close }) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [replacement, setReplacement] = useState('');
  const run = useAiRun();
  const preview = replacement ? lessonEditPreview(selection, value, replacement, max) : null;

  const generate = async () => {
    if (busy || run.cooling) return;
    const context = lessonEditContext({ ...ai, label });
    if (context.length > 64000) {
      setError('Nội dung hoạt động quá dài để gửi AI. Hãy rút gọn rồi thử lại.');
      return;
    }
    const live = run.begin();
    setBusy(true);
    setReplacement('');
    setError('');
    try {
      const result = await suggestLessonEdit({
        classId: ai.classId,
        field: ai.field,
        context,
        ...selection,
        request: prompt.trim(),
      });
      if (live()) {
        if (!result?.replacement?.trim()) setError('AI chưa trả về nội dung. Hãy thử lại.');
        else setReplacement(result.replacement);
      }
    } catch (err) {
      if (live()) setError(err?.message || 'Không tạo được gợi ý. Hãy thử lại.');
    } finally {
      if (live()) setBusy(false);
    }
  };
  if (busy)
    return (
      <AiWorkingOverlay
        lock
        text="AI đang tạo gợi ý…"
        onCancel={() => {
          run.cancel();
          setBusy(false);
        }}
      />
    );
  return (
    <LessonEditForm
      label={label}
      selection={selection}
      prompt={prompt}
      replacement={replacement}
      error={error || preview?.error}
      cooling={run.cooling}
      onPrompt={(text) => {
        setPrompt(text);
        setError('');
        setReplacement('');
      }}
      onClose={close}
      onGenerate={generate}
      onApply={() => {
        if (preview?.next) {
          onChange(preview.next);
          close();
        }
      }}
    />
  );
}

export function LessonEditForm({
  label,
  selection,
  prompt,
  replacement,
  error,
  cooling,
  onPrompt,
  onClose,
  onGenerate,
  onApply,
}) {
  const partial = selection.start !== 0 || selection.end !== selection.text.length;
  const current = selection.text.slice(selection.start, selection.end);
  return (
    <AiClassContentModal
      size={replacement ? 'lg' : undefined}
      scopeLabel={label.replace(/^\d+\. /, '') + (partial ? ', đoạn đã chọn' : ', cả ô')}
      note="Chỉ thay đổi khi bạn bấm Áp dụng."
      requestValue={prompt}
      onRequestChange={onPrompt}
      submitDisabled={cooling}
      submitLabel={error ? 'Thử lại' : 'Tạo gợi ý'}
      onSubmit={onGenerate}
      onClose={onClose}
      footer={
        replacement ? (
          <>
            <Button onClick={onClose}>Bỏ</Button>
            <Button variant="outline-primary" icon={RefreshCw} disabled={cooling} onClick={onGenerate}>
              Thử lại
            </Button>
            <Button variant="primary" disabled={!!error || replacement === current} onClick={onApply}>
              Áp dụng
            </Button>
          </>
        ) : undefined
      }
    >
      {replacement && (
        <div role="status">
          <AiComparison current={current} next={replacement} />
        </div>
      )}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </AiClassContentModal>
  );
}
