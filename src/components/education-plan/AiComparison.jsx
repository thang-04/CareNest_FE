export function AiComparison({ current, next, as: Tag = 'span' }) {
  return (
    <Tag className="ga-compare-columns">
      <Tag className="ga-compare-side">
        <strong className="text-sm">Nội dung cũ</strong>
        <Tag className="ga-compare-text">{current || '—'}</Tag>
      </Tag>
      <Tag className="ga-compare-side">
        <strong className="text-sm">AI</strong>
        <Tag className="ga-compare-text">{next || '—'}</Tag>
      </Tag>
    </Tag>
  );
}
