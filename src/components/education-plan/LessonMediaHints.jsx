import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Check, Copy, FileImage, Play, Sparkles, Wand2 } from '@/components/ui/icons';

const options = [
  ['videoQuery', 'Từ khóa tìm video', Play],
  ['imageQuery', 'Từ khóa tìm ảnh', FileImage],
  ['imagePrompt', 'Prompt tạo ảnh', Wand2],
];

export function LessonMediaHints({ hints, sectionLabel }) {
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
    <section className="ga-day-ai__media" aria-label={'Gợi ý học liệu – ' + sectionLabel}>
      <div className="row row--middle row--wrap gap-2">
        <strong className="row row--middle gap-2">
          <Sparkles size={18} aria-hidden="true" />
          Gợi ý AI
        </strong>
        {items.map(([key, title, Icon]) => (
          <Button
            className="ga-resource-action"
            key={key}
            icon={Icon}
            size="sm"
            variant={active === key ? 'outline-primary' : 'ghost'}
            aria-expanded={active === key}
            onClick={() => {
              setFeedback(null);
              setActive(active === key ? null : key);
            }}
          >
            {title}
          </Button>
        ))}
      </div>
      {selected && (
        <div className="ga-day-ai__hint">
          <div className="ga-day-ai__text">
            {text}
            {status && (
              <div role="status" className="text-sm">
                {status}
              </div>
            )}
          </div>
          <Button
            variant="icon"
            icon={status === 'Đã sao chép' ? Check : Copy}
            title="Sao chép"
            aria-label={'Sao chép ' + selected[1].toLowerCase()}
            onClick={copy}
          />
        </div>
      )}
    </section>
  );
}
