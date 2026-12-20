import { useEffect, useRef, useState } from 'react';
import { Checkbox } from '@/components/form/Checkbox';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { Button } from '@/components/ui/Button';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { BookOpen, CalendarDays, CalendarRange, ChevronDown, RefreshCw, Shapes, Sparkles, Sun, Sunset } from '@/components/ui/icons';
import { TextAreaField } from '@/components/form/Field';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import { DAY_SECTIONS, longDay } from '@/models/education-plan/classPlan';
import {
  alreadyApplied,
  applyLessonSelection,
  availableLessonKeys,
  generateLessons,
  draftActivity,
  lessonInput,
  mergeLessonResult,
  weeklyLessons,
} from '@/models/education-plan/dayLessonDraft.mjs';
import { suggestLessonSteps } from '@/services/education-plan/educationPlanService';
import { RagRefLine } from './reviewUi';
import { AiComparison } from './AiComparison';

const activityIcons = { hoc: BookOpen, ngoai_troi: Sun, goc: Shapes, chieu: Sunset };
const label = (key) => DAY_SECTIONS.find((s) => s.key === key).label.replace(/^\d+\. /, '');
const levels = [
  { value: 'short', label: 'Ngắn gọn' },
  { value: 'normal', label: 'Vừa đủ' },
  { value: 'detailed', label: 'Chi tiết' },
];

function ActivityIcon({ activity }) {
  const Icon = activityIcons[activity];
  return (
    <span className="ga-day-ai__icon" aria-hidden="true">
      <Icon size={21} />
    </span>
  );
}

function DetailLevel({ value, onChange }) {
  return (
    <fieldset className="ga-day-ai__level">
      <legend>Mức độ chi tiết</legend>
      <RadioGroup name="lesson-detail" aria-label="Mức độ chi tiết" value={value} options={levels} onChange={onChange} />
    </fieldset>
  );
}

export function DayAiComposer(props) {
  const [open, setOpen] = useState(false);
  const { cooling } = useAiRun();
  const available = availableLessonKeys(props.fromWeek);
  if (!available.length) return null;
  return (
    <>
      <Button variant="outline-primary" size="sm" icon={Sparkles} disabled={cooling} onClick={() => setOpen(true)}>
        AI soạn giáo án
      </Button>
      {open && <DayAiDialog {...props} available={available} onClose={() => setOpen(false)} />}
    </>
  );
}

export function DayAiDialog({ draft, index, update, context, goals, cards, fromWeek, available, onClose }) {
  const day = draft.days[index];
  const shared = weeklyLessons(draft, fromWeek);
  const [checkedKeys, setCheckedKeys] = useState(() => available.filter((key) => !alreadyApplied(day, key, shared)));
  const selected = available.filter((key) => checkedKeys.includes(key));
  const [scopes, setScopes] = useState(() =>
    Object.fromEntries(available.filter((key) => draft.days.some((d) => d && alreadyApplied(d, key, shared))).map((key) => [key, 'day'])),
  );
  const [detail, setDetail] = useState('normal');
  const [fillOnly, setFillOnly] = useState(false);
  const [request, setRequest] = useState('');
  const [retryKey, setRetryKey] = useState(null);
  const [results, setResults] = useState({});
  const [skipped, setSkipped] = useState(new Set());
  const [progress, setProgress] = useState(null);
  const [preview, setPreview] = useState(false);
  const run = useAiRun();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const stop = () => {
    run.cancel();
    setProgress(null);
    if (!Object.keys(results).length) setPreview(false);
  };
  const generate = async (keys, retryRequest = null) => {
    if (run.cooling || progress || !keys.length) return;
    const active = run.begin();
    const live = () => mounted.current && active();
    setRetryKey(null);
    if (retryRequest === null) {
      setResults({});
      setSkipped(new Set());
    }
    setPreview(true);
    await generateLessons(keys, {
      live,
      progress: setProgress,
      suggest: (key, retry) => {
        const input = lessonInput({ draft, index, goals, cards, context, key, detail, request: retryRequest ?? request, fillOnly });
        return draftActivity({
          day,
          key,
          fillOnly,
          live,
          retry,
          previous: retryRequest !== null && !!results[key]?.changes?.length,
          suggest: () => suggestLessonSteps(input),
        });
      },
      receive: (key, result) => {
        setResults((prev) => mergeLessonResult(prev, key, result));
        if (result.changes?.length) setSkipped((prev) => new Set([...prev].filter((id) => !id.startsWith(key + ':'))));
      },
    });
  };
  const changes = selected.flatMap((key) => results[key]?.changes || []);
  const chosen = changes.filter((item) => !skipped.has(item.id));
  const apply = (items) => {
    if (!items.length || progress) return;
    update((doc) => {
      const target = doc.days[index];
      if (target?.date === day.date) {
        applyLessonSelection(doc, index, items, { goals, cards, offDays: context.offDays, fillOnly, shared, results, scopes });
      }
      return doc;
    });
    onClose();
  };
  if (progress)
    return (
      <AiWorkingOverlay
        lock
        onCancel={stop}
        text="AI đang soạn giáo án…"
        steps={[
          <span key={progress.key}>
            {progress.done + 1}/{progress.total} · {label(progress.key)}
            {progress.attempt && ` · Thử lại ${progress.attempt}/2`}
            <progress className="ga-day-ai__progress" aria-label="Số hoạt động đã soạn" max={progress.total} value={progress.done} />
          </span>,
        ]}
      />
    );

  const footer = preview ? (
    <>
      <Button onClick={onClose}>Bỏ tất cả</Button>
      {skipped.size > 0 && <Button onClick={() => apply(changes)}>Giữ tất cả</Button>}
      <Button variant="primary" disabled={!chosen.length} onClick={() => apply(chosen)}>
        {skipped.size ? 'Giữ phần đã chọn' : 'Giữ tất cả'} ({chosen.length})
      </Button>
    </>
  ) : (
    <>
      <Button onClick={onClose}>Hủy</Button>
      <Button variant="primary" icon={Sparkles} disabled={!selected.length || run.cooling} onClick={() => generate(selected)}>
        {fillOnly ? 'Bổ sung phần thiếu' : selected.length ? `Soạn ${selected.length} hoạt động` : 'Soạn giáo án'}
      </Button>
    </>
  );

  return (
    <Modal
      open
      title={preview ? 'Xem trước giáo án' : 'AI soạn giáo án'}
      size="lg"
      className="ga-day-ai"
      closeOnBackdrop={false}
      onClose={onClose}
      footer={footer}
    >
      <div className="ga-day-ai__body" key={preview ? 'preview' : 'setup'}>
        <div className="ga-day-ai__context">
          <CalendarDays size={20} aria-hidden="true" />
          <div>
            <strong>{[longDay(day.date, index), context.ageGroup].filter(Boolean).join(' · ')}</strong>
            <div className="text-sm">{[context.theme, context.branch].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        {!preview && (
          <>
            <ActivityScope
              day={day}
              shared={shared}
              fromWeek={fromWeek}
              selected={selected}
              available={available}
              setCheckedKeys={setCheckedKeys}
            />
            {selected.some((key) => day.sections[key].rows.length > 10) && (
              <p className="text-sm text-warning">AI chỉ gợi ý cho 10 bước đầu của mỗi hoạt động. Các bước sau được giữ nguyên.</p>
            )}
            <DetailLevel value={detail} onChange={setDetail} />
            <label className="ga-day-ai__fill">
              <Checkbox checked={fillOnly} onChange={(e) => setFillOnly(e.target.checked)} />
              <span>
                <strong>Chỉ bổ sung ô trống</strong>
                <span className="muted text-sm">Nếu bỏ chọn, AI có thể đề xuất sửa cả ô đã có chữ. Bạn xem và chọn trước khi giữ.</span>
              </span>
            </label>
            <details className="ga-day-ai__settings">
              <summary tabIndex={0}>
                Tùy chỉnh yêu cầu cho AI
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <TextAreaField
                label="Yêu cầu cho AI (không bắt buộc)"
                rows={4}
                maxLength={500}
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                placeholder="Ví dụ: Nhiều trẻ còn ngại phát biểu. Hãy chia nhóm nhỏ và thêm câu hỏi gợi mở."
              />
            </details>
          </>
        )}
        {preview && (
          <p className="muted text-sm" role="status">
            Bản nháp chưa lưu. Bỏ chọn phần bạn không muốn giữ hoặc viết lại từng hoạt động.
          </p>
        )}
        {preview &&
          selected.map(
            (key) =>
              results[key] && (
                <ActivityPreview
                  key={key}
                  activity={key}
                  result={results[key]}
                  shared={shared[key]}
                  scope={scopes[key]}
                  fillOnly={fillOnly}
                  onScopeChange={(value) => setScopes((prev) => ({ ...prev, [key]: value }))}
                  skipped={skipped}
                  setSkipped={setSkipped}
                  cooling={run.cooling}
                  editingRetry={retryKey === key}
                  onEditRetry={setRetryKey}
                  onRetry={(prompt) => generate([key], prompt)}
                />
              ),
          )}
      </div>
    </Modal>
  );
}

export function ActivityScope({ day, shared, fromWeek, selected, available, setCheckedKeys }) {
  return (
    <fieldset className="ga-day-ai__scope">
      <legend>
        Hoạt động cần soạn{' '}
        <span aria-live="polite">
          Đã chọn {selected.length}/{DAY_SECTIONS.length}
        </span>
      </legend>
      {DAY_SECTIONS.map(({ key }) => (
        <label key={key} className="ga-day-ai__option">
          <ActivityIcon activity={key} />
          <span className="ga-day-ai__copy">
            <strong>{label(key)}</strong>
            <span className="text-sm">{available.includes(key) ? fromWeek[key].main || fromWeek[key].name : 'Chưa có nội dung'}</span>
            {shared[key] && (
              <StatusBadge
                tone={alreadyApplied(day, key, shared) ? 'green' : 'teal'}
                icon={CalendarRange}
                label={alreadyApplied(day, key, shared) ? 'Đã áp dụng cả tuần' : 'Soạn một lần, áp dụng cả tuần'}
              />
            )}
          </span>
          <Checkbox
            disabled={!available.includes(key)}
            checked={selected.includes(key)}
            onChange={(e) => {
              const checked = e.target.checked;
              setCheckedKeys((prev) => available.filter((k) => (k === key ? checked : prev.includes(k))));
            }}
          />
        </label>
      ))}
    </fieldset>
  );
}

// EDU-95: chỉ nhóm ở bản xem trước. Giữ nguyên id, số dòng và thứ tự dữ liệu khi áp dụng.
const previewGroups = [['aims'], ['prep'], ['title', 'Tên các bước'], ['teacher', 'Hoạt động của cô'], ['child', 'Hoạt động của trẻ']];

function RetryRequest({ activity, cooling, onCancel, onRetry }) {
  const [prompt, setPrompt] = useState('');
  return (
    <div className="ga-day-ai__request stack" role="group" aria-label={'Viết lại ' + label(activity)}>
      <TextAreaField
        autoFocus
        label="Yêu cầu cho AI (không bắt buộc)"
        rows={3}
        maxLength={500}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Ví dụ: Thêm trò chơi vận động cho trẻ."
      />
      <div className="row row--wrap gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Hủy
        </Button>
        <Button variant="primary" icon={RefreshCw} disabled={cooling} onClick={() => onRetry(prompt.trim())}>
          Viết lại bằng AI
        </Button>
      </div>
    </div>
  );
}

export function ActivityPreview({
  activity,
  result,
  shared,
  scope,
  onScopeChange,
  fillOnly,
  skipped,
  setSkipped,
  cooling,
  editingRetry,
  onEditRetry,
  onRetry,
}) {
  const details = useRef(null);
  const { changes = [] } = result;
  const kept = changes.filter((item) => !skipped.has(item.id)).length;
  return (
    <section className="ga-day-ai__group">
      <details ref={details} className="ga-day-ai__result" open>
        <summary tabIndex={0}>
          <ActivityIcon activity={activity} />
          <span>
            <strong>{label(activity)}</strong>
            <span className="text-sm">
              {changes.length ? 'Giữ ' + kept + '/' + changes.length : result.error ? 'Có lỗi' : 'Không có thay đổi'}
            </span>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        {editingRetry && (
          <RetryRequest
            activity={activity}
            cooling={cooling}
            onRetry={onRetry}
            onCancel={() => {
              onEditRetry(null);
              details.current?.querySelector('summary')?.focus();
            }}
          />
        )}
        {shared && !scope && <StatusBadge tone="teal" icon={CalendarRange} label="Áp dụng cả tuần" />}
        {shared && scope && changes.length > 0 && (
          <fieldset className="ga-day-ai__level ga-day-ai__scope">
            <legend>Phạm vi áp dụng</legend>
            <RadioGroup
              name={'lesson-scope-' + activity}
              aria-label={'Phạm vi áp dụng cho ' + label(activity)}
              value={scope}
              onChange={onScopeChange}
              options={[
                { value: 'day', label: 'Chỉ áp dụng cho ngày này' },
                { value: 'week', label: 'Áp dụng cho cả tuần' },
              ]}
            />
            <p className="muted text-sm" role="status">
              {scope === 'day'
                ? 'Các ngày khác giữ nguyên nội dung.'
                : fillOnly
                  ? 'Chỉ bổ sung các ô trống trên các ngày học.'
                  : 'Các ô bạn giữ sẽ thay thế cả nội dung đã sửa riêng ở các ngày học khác.'}
            </p>
          </fieldset>
        )}
        {result.error && (
          <p className="field__error" role="alert">
            {result.error}
          </p>
        )}
        {result.notice && (
          <p className="muted text-sm" role="status">
            {result.notice}
          </p>
        )}
        {previewGroups.map(([field, heading]) => {
          const items = changes.filter((item) => item.field === field);
          if (!items.length) return null;
          return (
            <div key={field} role="group" aria-label={heading || items[0].label}>
              {heading && <h4 className="ga-day-ai__heading">{heading}</h4>}
              {items.map((item) => (
                <label key={item.id} className="ga-day-ai__change">
                  <Checkbox
                    aria-label={item.label}
                    checked={!skipped.has(item.id)}
                    onChange={() =>
                      setSkipped((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                  />
                  <span>
                    <strong>{item.row == null ? item.label : `Bước ${item.row + 1}`}</strong>
                    <AiComparison current={item.current} next={item.next} />
                  </span>
                </label>
              ))}
            </div>
          );
        })}
        {!!result.refs?.length && <RagRefLine refs={result.refs} />}
      </details>
      <Button
        className="ga-day-ai__retry"
        size="sm"
        icon={RefreshCw}
        variant="outline-primary"
        disabled={cooling}
        aria-label={'Viết lại ' + label(activity)}
        aria-expanded={!!editingRetry}
        onClick={() => {
          details.current.open = true;
          onEditRetry(editingRetry ? null : activity);
        }}
      >
        Viết lại
      </Button>
    </section>
  );
}
