import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cardText, contentLinesOf } from '@/models/education-plan/classPlan';
import { AiComparison } from './AiComparison';
import { AiPick } from './reviewUi';

export function ThemeAiReview({
  goals,
  cards,
  rowOf,
  aiPending,
  contentPending,
  keepContent,
  dropContent,
  settleAi,
  dropAi,
  onClose,
  onKeepAll,
  onDropAll,
}) {
  const rewrites = goals
    .filter((g) => g.id in contentPending)
    .map((goal) => {
      const entry = contentPending[goal.id];
      return {
        goal,
        current: entry.before,
        next: rowOf(goal).contents,
        removed: entry.removed.map((card) => ({ id: card.id, current: cardText(card) })),
      };
    });
  const additions = cards
    .filter((c) => c.id in aiPending)
    .map((card) => ({
      card,
      next: cardText(card),
      goal: goals.find((g) => String(g.id) === String(card.goalIds[0])),
    }));
  if (!rewrites.length && !additions.length) return null;
  return (
    <Modal
      open
      title="Đối chiếu gợi ý AI"
      size="lg"
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button onClick={onClose}>Về bảng</Button>
          <Button variant="outline-danger" onClick={onDropAll}>
            Bỏ tất cả
          </Button>
          <Button variant="primary" onClick={onKeepAll}>
            Giữ tất cả
          </Button>
        </>
      }
    >
      <div className="stack">
        <p className="muted text-sm">Gợi ý đang ở bản nháp. Nếu bấm Lưu trên bảng, bạn sẽ giữ cả những gợi ý còn chờ.</p>
        {rewrites.map(({ goal, current, next, removed }) => (
          <section className="ga-compare-item" key={goal.id}>
            <div className="row row--middle row--wrap gap-2">
              <strong>{goal.label} · Nội dung giáo dục</strong>
              <AiPick label={goal.label} onKeep={() => keepContent(goal.id)} onDrop={() => dropContent(goal)} />
            </div>
            <AiComparison current={current} next={next} />
            {removed.length > 0 && (
              <>
                <strong className="text-sm">Hoạt động sẽ bị gỡ nếu giữ nội dung này</strong>
                {removed.map((item) => (
                  <AiComparison key={item.id} current={item.current} />
                ))}
              </>
            )}
          </section>
        ))}
        {additions.map(({ card, goal, next }) => {
          const existing = cards.filter((c) => !(c.id in aiPending) && c.contentRefs?.some((ref) => card.contentRefs.includes(ref)));
          const lines = goal && contentLinesOf(rowOf(goal).contents).filter((_, i) => card.contentRefs.includes(goal.id + ':' + i));
          return (
            <section className="ga-compare-item" key={card.id}>
              <div className="row row--middle row--wrap gap-2">
                <strong>{goal?.label} · Hoạt động giáo dục</strong>
                <AiPick label={next} onKeep={() => settleAi(card.id)} onDrop={() => dropAi(card.id)} />
              </div>
              <span className="text-sm">{lines?.join(' · ')}</span>
              <AiComparison current={existing.map(cardText).join('\n')} next={next} />
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
