import { useCallback, useEffect, useRef, useState } from 'react';
import { TextAreaField } from '@/components/form/Field';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { Button } from '@/components/ui/Button';
import { Check, RefreshCw, Sparkles, X } from '@/components/ui/icons';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import { lessonEditContext, lessonEditPreview, lessonSelection } from '@/models/education-plan/dayLessonEdit.mjs';
import { suggestLessonEdit } from '@/services/education-plan/educationPlanService';
import FloatingPanel from './FloatingPanel';

const PROMPT_MAX = 500;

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
      <button ref={anchorRef} type="button" className="icon-btn ga-edit-trigger" aria-haspopup="dialog" title="Sửa bằng AI"
        aria-expanded={!!selection} aria-label={'Sửa bằng AI – ' + label}
        onMouseDown={(event) => event.preventDefault()} onClick={open}>
        <Sparkles size={18} aria-hidden="true" />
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
    const frame = requestAnimationFrame(() => {
      const target = panelRef.current?.querySelector(replacement ? '[role="status"]' : 'textarea');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    });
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
  }, [busy, anchorRef, close, replacement]);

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
    <FloatingPanel anchorRef={anchorRef} panelRef={panelRef} minWidth={464}>
      <LessonEditForm label={label} topic={ai.source.main || ai.source.name} selection={selection}
        prompt={prompt} replacement={replacement} error={error || preview?.error} cooling={run.cooling}
        onPrompt={(text) => { setPrompt(text); setError(''); setReplacement(''); }}
        onClose={() => close()} onGenerate={generate}
        onApply={() => { if (preview?.next) { onChange(preview.next); close(); } }} />
    </FloatingPanel>
  );
}

export function LessonEditForm({
  label, topic, selection, prompt, replacement, error, cooling, onPrompt, onClose, onGenerate, onApply,
}) {
  const { text, start, end } = selection;
  const retry = Boolean(replacement || error);
  return (
    <div className="ga-edit-panel" role="dialog" aria-label="Sửa bằng AI"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      }}>
      <div className="ga-edit-panel__header">
        <span className="ga-day-ai__icon"><Sparkles size={20} aria-hidden="true" /></span>
        <div>
          <strong className="modal__title">Sửa bằng AI</strong>
          <div className="text-sm muted">{label.replace(/^\d+\. /, '')}</div>
        </div>
        <Button variant="icon" aria-label="Đóng" onClick={onClose}><X size={18} /></Button>
      </div>
      <div className="ga-edit-panel__body">
        {topic && <strong className="ga-edit-panel__topic">{topic}</strong>}
        {text && (
          <div>
            <div className="field__label">{start === 0 && end === text.length ? 'Nội dung cả ô' : 'Đoạn đã chọn'}</div>
            <div className="ga-edit-panel__source">{text.slice(start, end)}</div>
          </div>
        )}
        <TextAreaField label="Yêu cầu chỉnh sửa" rows={3} maxLength={PROMPT_MAX} value={prompt}
          hint={`${prompt.length}/${PROMPT_MAX}`} fieldClassName="ga-edit-panel__prompt"
          onChange={(event) => onPrompt(event.target.value)}
          placeholder="Ví dụ: Thêm hai câu hỏi mở phù hợp với độ tuổi của trẻ." />
        {replacement && (
          <div role="status" tabIndex={-1} className="ga-edit-panel__answer">
            <strong className="row row--middle gap-2"><Sparkles size={16} aria-hidden="true" />Gợi ý của AI</strong>
            <div>{replacement}</div>
          </div>
        )}
        {error && <p className="field__error" role="alert">{error}</p>}
      </div>
      <div className="ga-edit-panel__actions">
        <Button onClick={onClose}>{replacement ? 'Bỏ' : 'Hủy'}</Button>
        <Button variant={replacement ? 'outline-primary' : 'primary'} icon={retry ? RefreshCw : Sparkles}
          disabled={!prompt.trim() || cooling} onClick={onGenerate}>{retry ? 'Thử lại' : 'Tạo gợi ý'}</Button>
        {replacement && <Button variant="primary" icon={Check} disabled={!!error} onClick={onApply}>Áp dụng</Button>}
      </div>
    </div>
  );
}
