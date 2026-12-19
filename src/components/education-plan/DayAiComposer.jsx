import { useEffect, useRef, useState } from 'react';
import { Checkbox } from '@/components/form/Checkbox';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Sparkles } from '@/components/ui/icons';
import { SelectField, TextAreaField } from '@/components/form/Field';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import { DAY_SECTIONS, longDay } from '@/models/education-plan/classPlan';
import {
  alreadyApplied, applyLessonSelection, availableLessonKeys, generateLessons,
  lessonChanges, lessonInput, mergeLessonResult, weeklyLessons,
} from '@/models/education-plan/dayLessonDraft.mjs';
import { suggestLessonSteps } from '@/services/education-plan/educationPlanService';
import { RagRefLine } from './reviewUi';

const allKeys = DAY_SECTIONS.map((s) => s.key);
const label = (key) => DAY_SECTIONS.find((s) => s.key === key).label.replace(/^\d+\. /, '');
const levels = [
  { value: 'short', label: 'Ngắn gọn' },
  { value: 'normal', label: 'Vừa đủ' },
  { value: 'detailed', label: 'Chi tiết' },
];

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

function DayAiDialog({ draft, index, update, context, goals, cards, fromWeek, available, onClose }) {
  const day = draft.days[index];
  const shared = weeklyLessons(draft, fromWeek);
  const [checkedKeys, setCheckedKeys] = useState(() => available.filter((key) => !alreadyApplied(day, key, shared)));
  const selected = available.filter((key) => checkedKeys.includes(key));
  const [detail, setDetail] = useState('normal');
  const [fillOnly, setFillOnly] = useState(false);
  const [situation, setSituation] = useState('');
  const [request, setRequest] = useState('');
  const [results, setResults] = useState({});
  const [skipped, setSkipped] = useState(new Set());
  const [progress, setProgress] = useState(null);
  const [preview, setPreview] = useState(false);
  const run = useAiRun();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const stop = () => {
    run.cancel();
    setProgress(null);
    if (!Object.keys(results).length) setPreview(false);
  };
  const close = () => {
    if (progress) stop();
    else onClose();
  };
  const generate = async (keys, retry = false) => {
    if (run.cooling || progress || !keys.length) return;
    const live = run.begin();
    if (!retry) {
      setResults({});
      setSkipped(new Set());
    }
    setPreview(true);
    await generateLessons(keys, {
      live: () => mounted.current && live(),
      progress: setProgress,
      suggest: async (key) => {
        const input = lessonInput({ draft, index, goals, cards, context, key, detail, situation, request, fillOnly });
        const result = await suggestLessonSteps(input);
        return { changes: lessonChanges(day, key, result, fillOnly), refs: result.refs };
      },
      receive: (key, result) => {
        setResults((prev) => mergeLessonResult(prev, key, result));
        if (!result.error) setSkipped((prev) => new Set([...prev].filter((id) => !id.startsWith(key + ':'))));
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
        applyLessonSelection(doc, index, items, { goals, cards, offDays: context.offDays, fillOnly, shared });
      }
      return doc;
    });
    onClose();
  };
  const footer = progress ? null : preview ? (
    <>
      <Button onClick={onClose}>Bỏ tất cả</Button>
      <Button onClick={() => setPreview(false)}>Đổi tùy chọn</Button>
      {skipped.size > 0 && <Button onClick={() => apply(changes)}>Giữ tất cả</Button>}
      <Button variant="primary" disabled={!chosen.length} onClick={() => apply(chosen)}>
        {skipped.size ? 'Giữ phần đã chọn' : 'Giữ tất cả'}
      </Button>
    </>
  ) : (
    <>
      <Button onClick={onClose}>Hủy</Button>
      <Button variant="primary" icon={Sparkles} disabled={!selected.length || run.cooling} onClick={() => generate(selected)}>
        {fillOnly ? 'Bổ sung phần thiếu' : selected.length === allKeys.length ? 'Soạn cả ngày' : 'Soạn hoạt động đã chọn'}
      </Button>
    </>
  );

  return (
    <Modal open title="AI soạn giáo án" size="lg" className="ga-day-ai" closeOnBackdrop={false} onClose={close} footer={footer}>
      <div className="stack">
        <div>
          <strong>{longDay(day.date, index)}</strong>
          <div className="muted text-sm">{[context.ageGroup, context.theme, context.branch].filter(Boolean).join(' · ')}</div>
        </div>
        {!preview && (
          <>
            <fieldset className="ga-day-ai__scope">
              <legend>Hoạt động cần soạn</legend>
              {DAY_SECTIONS.map(({ key }) => (
                <label key={key} className="ga-day-ai__option">
                  <Checkbox disabled={!available.includes(key)} checked={selected.includes(key)} onChange={(e) => {
                    const checked = e.target.checked;
                    setCheckedKeys((prev) => available.filter((k) => k === key ? checked : prev.includes(k)));
                  }} />
                  <span>
                    <strong>{label(key)}</strong>
                    <span className="muted text-sm">{available.includes(key) ? fromWeek[key].main || fromWeek[key].name : 'Chưa có nội dung'}</span>
                    {shared[key] && (
                      <span className="text-sm">
                        {alreadyApplied(day, key, shared) ? 'Đã áp dụng cả tuần' : 'Soạn một lần, áp dụng cả tuần'}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
            {selected.some((key) => day.sections[key].rows.length > 10) && (
              <p className="text-sm text-warning">AI chỉ gợi ý cho 10 bước đầu của mỗi hoạt động. Các bước sau được giữ nguyên.</p>
            )}
            <label className="ga-day-ai__option">
              <Checkbox checked={fillOnly} onChange={(e) => setFillOnly(e.target.checked)} />
              <span><strong>Chỉ bổ sung ô trống</strong>
                <span className="muted text-sm">Giữ cả phần tự lấy từ kế hoạch tuần. Nội dung bạn tự nhập luôn được giữ.</span>
              </span>
            </label>
          </>
        )}
        {!progress && (
          <div className="stack">
            <SelectField label="Mức độ chi tiết" options={levels} value={detail} onChange={(e) => setDetail(e.target.value)} />
            <TextAreaField label="Tình hình của trẻ trong lớp (tùy chọn)" rows={2} maxLength={500} value={situation}
              onChange={(e) => setSituation(e.target.value)} placeholder="Ví dụ: Nhiều trẻ còn ngại phát biểu, thích làm việc theo nhóm nhỏ."
              hint="Chỉ mô tả chung, không ghi tên hoặc thông tin riêng của trẻ. Nội dung này không lưu vào giáo án." />
            <TextAreaField label="Yêu cầu thêm (tùy chọn)" rows={2} maxLength={500} value={request}
              onChange={(e) => setRequest(e.target.value)} placeholder="Ví dụ: Tận dụng lá cây có sẵn, thêm câu hỏi gợi mở." />
          </div>
        )}
        {progress && (
          <AiWorkingOverlay
            lock
            onCancel={stop}
            text="AI đang soạn giáo án…"
            steps={[
              <span key={progress.key}>
                {progress.done + 1}/{progress.total} · {label(progress.key)}
                <progress className="ga-day-ai__progress" aria-label="Số hoạt động đã soạn"
                  max={progress.total} value={progress.done} />
              </span>,
            ]}
          />
        )}
        {preview && !progress && (
          <p className="muted text-sm" role="status">
            Bản xem trước chưa được lưu. Bỏ chọn những phần không muốn dùng. Đổi yêu cầu ở trên rồi bấm Viết lại để tạo lại riêng một hoạt động.
          </p>
        )}
        {preview && selected.map((key) => {
          const result = results[key];
          if (!result) return null;
          return (
            <section className="ga-day-ai__result" key={key}>
              <div className="row row--wrap row--between row--middle gap-2">
                <strong>{label(key)}</strong>
                <Button size="sm" variant="outline-primary" disabled={!!progress || run.cooling}
                  aria-label={'Viết lại ' + label(key)} onClick={() => generate([key], true)}>Viết lại</Button>
              </div>
              {result.error && <p className="field__error" role="alert">{result.error}</p>}
              {!result.error && !result.changes?.length && <p className="muted text-sm">Không có nội dung mới để bổ sung.</p>}
              {result.changes?.map((item) => (
                <label key={item.id} className="ga-day-ai__option">
                  <Checkbox disabled={!!progress} checked={!skipped.has(item.id)} onChange={() => setSkipped((prev) => {
                    const next = new Set(prev);
                    if (next.has(item.id)) next.delete(item.id);
                    else next.add(item.id);
                    return next;
                  })} />
                  <span>
                    <strong>{item.label}</strong>
                    {item.current && <span className="muted text-sm">Từ kế hoạch tuần: {item.current}</span>}
                    <span className="ga-day-ai__text">{item.next}</span>
                  </span>
                </label>
              ))}
              {!!result.refs?.length && <RagRefLine refs={result.refs} />}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
