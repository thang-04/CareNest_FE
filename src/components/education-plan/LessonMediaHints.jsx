import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Check, Copy, Images, Plus } from '@/components/ui/icons';

const options = [
  ['videoQuery', 'Từ khóa tìm video'],
  ['imageQuery', 'Từ khóa tìm ảnh'],
  ['imagePrompt', 'Prompt tạo ảnh'],
];

export function LessonMediaHints({ hints, section, onAdd }) {
  const [active, setActive] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const items = options.filter(([key]) => typeof hints?.[key] === 'string' && hints[key].trim());
  if (!items.length) return null;
  const selected = items.find(([key]) => key === active);
  const text = selected && hints[active];
  const status = feedback?.text === text ? feedback?.message : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ text, message: 'Đã sao chép' });
    } catch {
      setFeedback({ text, message: 'Hãy bôi đen và sao chép thủ công.' });
    }
  };
  return (
    <section className="ga-day-ai__media" aria-label={'Gợi ý học liệu – ' + section.label}>
      <div className="row row--middle row--wrap gap-2">
        <strong className="row row--middle gap-2">
          <Images size={18} aria-hidden="true" />
          Gợi ý học liệu
        </strong>
        {items.map(([key, title]) => (
          <Button
            key={key}
            size="sm"
            variant={active === key ? 'primary' : 'outline-primary'}
            aria-expanded={active === key}
            onClick={() => {
              setFeedback(null);
              setActive(active === key ? null : key);
            }}
          >
            {title}
          </Button>
        ))}
        {onAdd && (
          <Button size="sm" icon={Plus} variant="outline-primary" onClick={() => onAdd(section)}>
            Thêm học liệu
          </Button>
        )}
      </div>
      {selected && (
        <div className="ga-day-ai__hint">
          <div className="ga-day-ai__text">
            {text}
            {status && <div role="status" className="text-sm">{status}</div>}
          </div>
          <Button variant="icon" icon={status === 'Đã sao chép' ? Check : Copy} title="Sao chép"
            aria-label={'Sao chép ' + selected[1].toLowerCase()} onClick={copy} />
        </div>
      )}
    </section>
  );
}
