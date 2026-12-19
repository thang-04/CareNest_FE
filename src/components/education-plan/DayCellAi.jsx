import { useCallback, useEffect, useRef, useState } from 'react';
import { TextAreaField } from '@/components/form/Field';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { Button } from '@/components/ui/Button';
import { Sparkles } from '@/components/ui/icons';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import { lessonEditContext, lessonEditPreview, lessonSelection } from '@/models/education-plan/dayLessonEdit.mjs';
import { suggestLessonEdit } from '@/services/education-plan/educationPlanService';
import FloatingPanel from './FloatingPanel';

export function DayCellAi({ ai, label, value, max, onChange }) {
  const anchorRef = useRef(null);
  const [selection, setSelection] = useState(null);
  const open = () => {
    if (selection) {
      setSelection(null);
      return;
    }
    const input = anchorRef.current.closest('td').querySelector('textarea.ga-cell-input');
    if (!input) return;
    setSelection(lessonSelection(value, input.selectionStart, input.selectionEnd));
  };
  const close = useCallback((restoreFocus = true) => {
    setSelection(null);
    if (restoreFocus) anchorRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <button ref={anchorRef} type="button" className="ga-edit-trigger" aria-haspopup="dialog"
        aria-expanded={!!selection} aria-label={'Sửa bằng AI – ' + label}
        onMouseDown={(event) => event.preventDefault()} onClick={open}>
        <Sparkles size={15} aria-hidden="true" /> Sửa bằng AI
      </button>
      {selection && (
        <EditPanel anchorRef={anchorRef} selection={selection} ai={ai} label={label}
          value={value} max={max} onChange={onChange} close={close} />
      )}
    </>
  );
}

function EditPanel({ anchorRef, selection, ai, label, value, max, onChange, close }) {
  const panelRef = useRef(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [replacement, setReplacement] = useState('');
  const run = useAiRun();
  const preview = replacement ? lessonEditPreview(selection, value, replacement, max) : null;

  useEffect(() => {
    if (busy) return undefined;
    const frame = requestAnimationFrame(() => panelRef.current?.querySelector('textarea')?.focus({ preventScroll: true }));
    const dismiss = (event) => {
      if (!panelRef.current?.contains(event.target) && !anchorRef.current?.contains(event.target)) close(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [busy, anchorRef, close]);

  const generate = async () => {
    if (!prompt.trim() || busy || run.cooling) return;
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
        classId: ai.classId, field: ai.field, context, ...selection, request: prompt.trim(),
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
  if (busy) return (
    <AiWorkingOverlay lock text="AI đang tạo gợi ý…" onCancel={() => { run.cancel(); setBusy(false); }} />
  );
  return (
    <FloatingPanel anchorRef={anchorRef} panelRef={panelRef}>
      <div className="ga-edit-panel" role="dialog" aria-label="Sửa bằng AI"
        onKeyDown={(event) => {
          if (event.key === 'Escape') { event.stopPropagation(); close(); }
        }}>
        <div className="row row--middle gap-2"><Sparkles size={18} aria-hidden="true" /><strong>Sửa bằng AI</strong></div>
        <div className="text-sm">{label} · {ai.source.main || ai.source.name}</div>
        {selection.text && <div className="ga-edit-panel__source">{selection.text.slice(selection.start, selection.end)}</div>}
        <TextAreaField label="Bạn muốn chỉnh sửa như thế nào?" rows={3} maxLength={500} value={prompt}
          onChange={(e) => { setPrompt(e.target.value); setError(''); setReplacement(''); }}
          placeholder="Ví dụ: Thêm hai câu hỏi mở phù hợp với độ tuổi của trẻ." />
        {replacement && <div role="status"><strong>Gợi ý của AI</strong><div className="ga-edit-panel__answer">{replacement}</div></div>}
        {(error || preview?.error) && <p className="field__error" role="alert">{error || preview.error}</p>}
        <div className="ga-edit-panel__actions">
          <Button onClick={() => close()}>{replacement ? 'Bỏ' : 'Hủy'}</Button>
          <Button variant={replacement ? 'outline-primary' : 'primary'} disabled={!prompt.trim() || run.cooling}
            onClick={generate}>{replacement || error ? 'Thử lại' : 'Tạo gợi ý'}</Button>
          {replacement && <Button variant="primary" disabled={!preview?.next} onClick={() => {
            onChange(preview.next);
            close();
          }}>Áp dụng</Button>}
        </div>
      </div>
    </FloatingPanel>
  );
}
