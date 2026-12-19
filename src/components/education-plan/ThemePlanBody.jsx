import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/education-plan/eduUi';
import { GoalLinks } from '@/components/education-plan/GoalLinks';
import { Cell, enterKey, focusCell } from '@/components/education-plan/planUi';
import { domainLabel } from '@/models/education-plan/educationPlanConstants';
import { domainRoman, numberGoals } from '@/models/education-plan/goalTable';
import {
  cardText,
  contentLinesOf,
  contentRowsOf,
  newCard,
  normalizeTheme,
  remapContentRefs,
  setContentRow,
  slotLabel,
  themeGoalBlocks,
} from '@/models/education-plan/classPlan';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Adjustments, Check, Plus, RotateCcw, Sparkles, X } from '@/components/ui/icons';
import { AiPick, RagRefLine } from '@/components/education-plan/reviewUi';
import { RowMenu } from '@/components/ui/RowMenu';
import { AiWorkingOverlay } from '@/components/ui/AiWorkingOverlay';
import { useAiRun } from '@/hooks/education-plan/useAiRun';
import ThemeGoalPickerModal from '@/components/education-plan/ThemeGoalPickerModal';
import ActivityCardEditor from '@/components/education-plan/ActivityCardEditor';
import { AiClassContentModal } from '@/components/education-plan/AiClassContentModal';
import { ThemeAiReview } from './ThemeAiReview';
import {
  activityDrafts,
  activityTargets,
  applyRewrite,
  dropAllPending,
  existingNames,
  pendingAiCount,
  replacedDrafts,
  cardsLostByRewrite,
  restoreCards,
  rewriteRequestGoals,
} from '@/models/education-plan/aiClassContent.mjs';
import { AI_CONTENT_SOURCE_LABELS } from '@/models/education-plan/aiGoalContent.mjs';
import { Button } from '@/components';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';

/**
 * Dòng của một mục tiêu. Nội dung giáo dục do Phó HT / Tổ trưởng lập ở kế hoạch năm (các nội dung đã tích cho chủ đề),
 * giáo viên không sửa; giáo viên chỉ viết hoạt động giáo dục.
 */
export const themeRowOf = (draft, g) => ({
  activities: draft?.rows?.[g.id]?.activities || '',
  contents: draft?.rows?.[g.id]?.contents !== undefined ? draft.rows[g.id].contents : g.contents.map((c) => `- ${c}`).join('\n'),
});

/**
 * Thẻ hoạt động của một MT (BE:EDU-78): chip "Loại giờ: tên"; thẻ nhiều MT hiện ở mọi MT của nó, sửa một chỗ đổi mọi chỗ.
 * Thẻ cũ chưa rõ loại giờ có nhãn cảnh báo (FR-006, clarify 12/11).
 */
function CardChips({ cards, editable, onEdit, pending = {}, onKeep, onDrop }) {
  // Chỉ xem: từng dòng "- Loại giờ: tên" như ô chữ cũ và bản in; đang soạn: dòng bấm được để sửa, cùng kiểu dòng gợi ý của
  // kế hoạch tuần (tự xuống dòng, không tràn ô)
  if (!editable) return <div className="ga-goal-table__pad ga-cell-text">{cards.map((c) => `- ${cardText(c)}`).join('\n')}</div>;
  return (
    <div className="ga-goal-table__pad">
      {cards.map((c) => {
        const colon = c.legacy ? c.name.indexOf(':') : -1;
        const type = c.slot ? slotLabel(c.slot) : '';
        return (
          <Fragment key={c.id}>
            <button
              type="button"
              className={`ga-sug${c.id in pending ? ' ga-ai-filled' : ''}`}
              aria-label={`Sửa hoạt động ${cardText(c)}`}
              onClick={() => onEdit(c)}
            >
              <span className="ga-sug__body">
                {c.slot ? <span className="ga-sug__type">{type}</span> : <span className="text-danger text-sm">Chưa rõ loại giờ</span>}
                <span className="ga-sug__text">{colon > 0 && c.slot ? c.name.slice(colon + 1).trim() : c.name}</span>
              </span>
            </button>
            {c.id in pending && (
              <>
                {pending[c.id] && <RagRefLine refs={[pending[c.id]]} />}
                <AiPick label={cardText(c)} onKeep={() => onKeep(c.id)} onDrop={() => onDrop(c.id)} />
              </>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/** BE:EDU-115: nháp nội dung AI chờ ✓/✗, nằm ngay trong ô được tô như thẻ hoạt động (Tiền 16/12/2026). */
function ContentPick({ goal, pending, onKeep, onDrop }) {
  return (
    <div className="ga-goal-table__pad">
      <div className="text-sm muted">Gợi ý AI · {pending.sources.map((s) => AI_CONTENT_SOURCE_LABELS[s] || s).join(', ')}</div>
      <RagRefLine refs={[...new Map(pending.refs.map((r) => [r.id, r])).values()]} />
      <AiPick label={`Nội dung ${goal.label}`} onKeep={onKeep} onDrop={onDrop} />
    </div>
  );
}

/**
 * Nội dung kế hoạch chủ đề (I. mục tiêu, nội dung, hoạt động; II. môi trường). Dùng ở trang soạn và chỉ đọc ở trang
 * duyệt giáo án tuần đầu của chủ đề (kế hoạch chủ đề duyệt chung với tuần đó).
 */
export function ThemePlanBody({
  domainLabels,
  yearPlan,
  themeId,
  draft,
  editable = false,
  setRow,
  setField,
  flagOf = () => null,
  added = null,
  usedCellsOf = () => 0,
  // AI gợi ý hoạt động (bản giả), báo kết quả
  suggestActivities = null,
  notify = () => {},
  unsaved = true,
  // BE:EDU-115: AI viết lại nội dung; null khi chỉ xem
  rewriteContents = null,
  // MT không còn ở chủ đề nào của lớp [{ id, label }]: dòng đỏ đầu bảng, bấm số MT xem chi tiết (BE:EDU-121 (2))
  missingGoals = [],
  // Chỗ đặt menu "Lấy / gợi ý hoạt động" ở trái hàng nút của trang (phần tử DOM do trang cấp)
}) {
  const blocks = themeGoalBlocks(yearPlan.domains, numberGoals(yearPlan.domains), themeId, draft?.customTicks);
  const goals = blocks.flatMap((b) => b.goals);
  const rowOf = (g) => themeRowOf(draft, g);
  // Thẻ của kế hoạch chủ đề; bản cũ dựng từ ô chữ (FR-006)
  const cards = normalizeTheme(
    draft,
    goals.map((g) => g.id),
  );
  const cardsOf = (g) => cards.filter((c) => (c.goalIds || []).map(String).includes(String(g.id)));
  const [editing, setEditing] = useState(null);
  const putCards = (next) => setField('activities', next);
  // Nhớ loại giờ vừa dùng làm mặc định cho thẻ mới kế tiếp (nhập nhanh, Tiền 13/11/2026)
  const [lastSlot, setLastSlot] = useState('');
  const saveCard = (card) => {
    if (card.slot) setLastSlot(card.slot);
    putCards(cards.some((c) => c.id === card.id) ? cards.map((c) => (c.id === card.id ? card : c)) : [...cards, card]);
    setEditing(null);
  };
  // Giữ g.contents: rowOf/setRow cần nội dung nguồn khi mục tiêu chưa được sửa trong kế hoạch
  const lineGoals = () =>
    goals.map((g) => ({ id: g.id, no: g.no, text: g.text, contents: g.contents, lines: contentLinesOf(rowOf(g).contents) }));
  // BE:EDU-114: gợi ý theo dòng nội dung (nút chung: dòng chưa có hoạt động; nút từng MT: mọi dòng của MT)
  const [ai, setAi] = useState({ busy: false, goalId: null, lineIndex: null });
  // Tiền 08/12/2026: mọi nút ✨ gợi ý hoạt động mở hộp "Yêu cầu cho AI"; { goalId, lineIndex } | null
  const [activityAsk, setActivityAsk] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [replacedCards, setReplacedCards] = useState([]);
  const activityRun = useAiRun();
  const rewriteRun = useAiRun();
  const cancelActivities = () => {
    activityRun.cancel();
    setAi({ busy: false, goalId: null, lineIndex: null });
  };
  const cancelRewrite = () => {
    rewriteRun.cancel();
    setRewrite({ scope: null, busy: false });
  };
  const askAi = async ({ goalId = null, lineIndex = null } = {}, request = '') => {
    const targets = activityTargets(lineGoals(), cards, goalId, lineIndex);
    if (!targets.length) {
      setActivityAsk(null);
      notify('Mục tiêu chưa có nội dung để gợi ý', 'warn');
      return;
    }
    // BE:EDU-114 bấm lại: thẻ nháp AI của MT (hoặc của dòng) này sẽ bị thay; tên thẻ còn lại gửi kèm để AI không lặp
    const replaced = new Set(replacedDrafts(cards, aiPending, goalId, lineIndex).map((c) => c.id));
    const kept = cards.filter((c) => !replaced.has(c.id));
    setActivityAsk(null);
    setAi({ busy: true, goalId, lineIndex });
    const live = activityRun.begin();
    try {
      const items = await suggestActivities({
        themeName: currentTheme.name,
        goals: targets.map(({ id, no, text, lines }) => ({ id: String(id), no, text, lines, existing: existingNames(kept, id) })),
        request: request || undefined,
      });
      if (!live()) return;
      const now = latest.current;
      const { drafts, skipped } = activityDrafts(items, targets, Object.fromEntries(now.lines.map((g) => [g.id, g.lines])));
      // Điền thẳng vào bảng (Tiền 25/11/2026): thẻ thành nháp chờ ✓/✗; Lưu mà không bấm ⇒ giữ hết
      const next = drafts.map(({ ref, ...d }) => ({ ...newCard(d), ref }));
      // Không có gợi ý mới thì giữ nháp cũ
      const drop = next.length ? replaced : new Set();
      if (next.length) {
        setReplacedCards(now.cards.filter((c) => drop.has(c.id)));
        setReviewOpen(true);
      }
      if (next.length) now.setField('activities', [...now.cards.filter((c) => !drop.has(c.id)), ...next.map(({ ref: _ref, ...c }) => c)]);
      setAiPending((p) => ({
        ...Object.fromEntries(Object.entries(p).filter(([id]) => !drop.has(id))),
        ...Object.fromEntries(next.map((c) => [c.id, c.ref || null])),
      }));
      if (!next.length) notify('AI chưa có gợi ý phù hợp', 'warn');
      else if (skipped) notify('Mục tiêu đã sửa trong lúc chờ AI được giữ nguyên', 'warn');
    } catch (error) {
      if (!live()) return;
      notify(error.message || 'Chưa gợi ý được, thử lại sau', 'err');
    } finally {
      if (live()) setAi({ busy: false, goalId: null, lineIndex: null });
    }
  };
  // Thẻ AI đang chờ: { [cardId]: ref RAG | null } — chỉ ở màn hình, không lưu vào kế hoạch
  const [aiPending, setAiPending] = useState({});
  const settleAi = (id) => setAiPending(({ [id]: _, ...rest }) => rest);
  const dropAi = (id) => {
    putCards(cards.filter((c) => c.id !== id));
    settleAi(id);
  };
  // EDU-115: nội dung AI viết lại đang chờ ✓/✗, theo MT; scope = {} (tất cả) | { goalId } | { goalId, lineIndex }
  const [contentPending, setContentPending] = useState({});
  const [rewrite, setRewrite] = useState({ scope: null, busy: false });
  // Một nút giữ hết gợi ý AI đang chờ (thẻ hoạt động đã nằm trong bảng, nội dung AI đã điền): chỉ bỏ trạng thái chờ ✓/✗
  const keepAllAi = () => {
    setReviewOpen(false);
    setAiPending({});
    setContentPending({});
  };
  // Bỏ hết một lần: xóa thẻ AI nháp, khôi phục nội dung và thẻ cũ của các MT được AI viết lại (gộp để không ghi đè nhau)
  const [confirmDropAll, setConfirmDropAll] = useState(false);
  const dropAllAi = () => {
    setReviewOpen(false);
    const result = dropAllPending(cards, goals, aiPending, contentPending);
    result.rows.forEach(({ goal, contents }) => setRow(goal, 'contents', contents));
    putCards(result.cards);
    setAiPending({});
    setContentPending({});
  };
  // Đã lưu ⇒ giữ hết gợi ý đang chờ
  useEffect(() => {
    if (!unsaved) {
      setReviewOpen(false);
      setAiPending({});
      setContentPending({});
    }
  }, [unsaved]);
  const rewriteGoals = (scope) =>
    rewriteRequestGoals(
      lineGoals().filter((g) => !(g.id in contentPending)),
      scope,
    );
  // Bảng mới nhất tại thời điểm AI trả lời (cô có thể vẫn đang gõ trong lúc chờ)
  const latest = useRef(null);
  const runRewrite = async (situation) => {
    const requestGoals = rewriteGoals(rewrite.scope);
    setRewrite((r) => ({ ...r, busy: true }));
    const live = rewriteRun.begin();
    try {
      const res = await rewriteContents({ situation, goals: requestGoals });
      if (!live()) return;
      const now = latest.current;
      const result = applyRewrite({
        requestGoals,
        current: Object.fromEntries(now.lines.map((g) => [g.id, { text: now.rowOf(g).contents, lines: g.lines }])),
        cards: now.cards,
        cardPending: now.aiPending,
        matches: res?.matches,
      });
      now.lines.filter((g) => g.id in result.rows).forEach((g) => now.setRow(g, 'contents', result.rows[g.id]));
      if (result.cards.length !== now.cards.length) {
        now.setField('activities', result.cards);
        const remaining = new Set(result.cards.map((c) => String(c.id)));
        setAiPending((p) => Object.fromEntries(Object.entries(p).filter(([id]) => remaining.has(id))));
      }
      if (result.changed) {
        setReplacedCards([]);
        setReviewOpen(true);
      }
      setContentPending((p) => ({ ...p, ...result.pending }));
      if (!result.changed) notify('AI chưa có nội dung phù hợp để thay', 'warn');
      else if (result.skipped) notify('Mục tiêu đã sửa trong lúc chờ AI được giữ nguyên', 'warn');
      setRewrite({ scope: null, busy: false });
    } catch (error) {
      if (!live()) return;
      setRewrite((r) => ({ ...r, busy: false }));
      notify(error.message || 'AI chưa viết được nội dung, thử lại sau', 'err');
    }
  };
  const keepContent = (goalId) => setContentPending(({ [goalId]: _, ...rest }) => rest);
  const dropContent = (g) => {
    const entry = contentPending[g.id];
    setRow(g, 'contents', entry.before);
    if (entry.removed.length) putCards(restoreCards(cards, entry.removed));
    setAiPending((p) => ({ ...p, ...entry.removedPending }));
    keepContent(g.id);
  };
  latest.current = { lines: lineGoals(), rowOf, cards, setRow, setField, aiPending };
  // Trùng tên và loại giờ: chỉ cảnh báo (edge case)
  const dupes = cards.filter((c, i) => cards.findIndex((x) => x.slot === c.slot && x.name.trim() === c.name.trim()) !== i);
  // Mục I và II là hai thẻ riêng, mỗi thẻ thu gọn / mở được như các phần khác (Tiền 12/11/2026)
  const [foldedGoals, setFoldedGoals] = useState(false);
  const [foldedEnv, setFoldedEnv] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);

  const currentTheme = yearPlan?.themes?.find((t) => t.id === themeId) || { id: themeId, name: '' };

  const hasCustomTicks = useMemo(() => {
    if (!draft?.customTicks) return false;
    return Object.keys(draft.customTicks).length > 0;
  }, [draft?.customTicks]);

  const resetToDefault = () => {
    if (setField) setField('customTicks', {});
  };
  return (
    <>
      <Card
        title="I. Mục tiêu, nội dung và hoạt động giáo dục"
        // Dòng đếm tiến độ chữ xám luôn hiện như kế hoạch năm (Tiền 13/11/2026)
        actions={
          goals.length > 0 && (
            <span className="text-success text-xs nowrap">
              {goals.length} mục tiêu · {goals.filter((g) => !cardsOf(g).length).length} chưa có hoạt động
            </span>
          )
        }
        bodyClass={null}
        collapsed={foldedGoals}
        onToggle={() => setFoldedGoals((v) => !v)}
      >
        <div className="card__body">
          {/* Một hàng (Tiền 06/12/2026): cảnh báo MT bên trái; bên phải menu Mục tiêu và menu AI; Khôi phục mặc định hỏi xác nhận */}
          {(editable || missingGoals.length > 0) && (
            <div className="ga-theme-goal-head mb-8 row row--wrap row--middle gap-2">
              {missingGoals.length > 0 && (
                <p className="text-danger text-sm" role="alert">
                  <GoalLinks goals={missingGoals} /> chưa thuộc chủ đề nào của lớp.
                </p>
              )}
              <span className="spacer" />
              {editable && (
                <RowMenu
                  label="Mục tiêu"
                  text="Mục tiêu"
                  icon={<Adjustments size={16} aria-hidden />}
                  className="btn btn--sm btn--outline-primary"
                  items={[
                    { label: 'Tùy chọn mục tiêu', icon: Adjustments, onClick: () => setShowGoalModal(true) },
                    {
                      label: 'Khôi phục mặc định',
                      icon: RotateCcw,
                      onClick: resetToDefault,
                      disabled: !hasCustomTicks,
                      danger: true,
                      confirm: {
                        title: 'Khôi phục mục tiêu mặc định?',
                        message:
                          'Mục tiêu và nội dung của chủ đề này sẽ trở về như kế hoạch tổ; các tùy chọn mục tiêu đã chỉnh sẽ mất khi lưu.',
                        confirmLabel: 'Khôi phục',
                      },
                    },
                  ]}
                />
              )}
              {editable && pendingAiCount(aiPending, contentPending) > 0 && (
                <Button size="sm" disabled={ai.busy || rewrite.busy} onClick={() => setReviewOpen(true)}>
                  Đối chiếu gợi ý AI
                </Button>
              )}
              {editable && pendingAiCount(aiPending, contentPending) > 0 && (
                <Button variant="outline-primary" size="sm" icon={Check} disabled={ai.busy || rewrite.busy} onClick={keepAllAi}>
                  Giữ tất cả gợi ý AI ({pendingAiCount(aiPending, contentPending)})
                </Button>
              )}
              {editable && pendingAiCount(aiPending, contentPending) > 0 && (
                <Button
                  variant="outline-danger"
                  size="sm"
                  icon={X}
                  disabled={ai.busy || rewrite.busy}
                  onClick={() => setConfirmDropAll(true)}
                >
                  Bỏ tất cả gợi ý AI ({pendingAiCount(aiPending, contentPending)})
                </Button>
              )}
              {/* Bỏ viết lại nội dung cho cả chủ đề (Tiền 08/12/2026): chỉ còn theo mục tiêu / từng dòng */}
              {editable && suggestActivities && (
                <RowMenu
                  label="AI"
                  text={(ai.busy && !ai.goalId) || rewrite.busy ? 'AI đang chạy…' : 'AI'}
                  icon={<Sparkles size={16} aria-hidden />}
                  className="btn btn--sm btn--outline-primary"
                  items={[
                    suggestActivities && {
                      label: 'Gợi ý hoạt động cho nội dung chưa có',
                      icon: Sparkles,
                      onClick: () => setActivityAsk({ goalId: null, lineIndex: null }),
                      disabled: ai.busy || activityRun.cooling || !activityTargets(lineGoals(), cards).length,
                    },
                  ].filter(Boolean)}
                />
              )}
            </div>
          )}

          {/* Nhắc dạng chữ đỏ nhỏ, căn phải như bước tạo chủ đề ở mục tiêu năm học, nằm ngay bên trên bảng */}
          {goals.length === 0 && <p className="text-danger text-sm text-right mb-8">Kế hoạch năm chưa tích nội dung nào vào chủ đề này.</p>}
          {editable && cards.some((c) => c.legacy && !c.slot) && (
            <p className="text-danger text-sm text-right mb-8">Có hoạt động chưa rõ loại giờ.</p>
          )}
          {editable && dupes.length > 0 && (
            <p className="text-danger text-sm text-right mb-8">Trùng hoạt động: {dupes.map((c) => cardText(c)).join('; ')}.</p>
          )}
          {editing && (
            <ActivityCardEditor
              card={editing.card}
              goals={goals}
              contentsOf={(g) => rowOf(g).contents}
              defaultGoalIds={editing.goalIds || []}
              defaultRefs={editing.refs || null}
              defaultSlot={editing.card ? '' : lastSlot}
              defaultName={editing.name || ''}
              usedCells={editing.card ? usedCellsOf(editing.card.id) : 0}
              onSave={saveCard}
              onDelete={(card) => {
                putCards(cards.filter((c) => c.id !== card.id));
                setEditing(null);
              }}
              onClose={() => setEditing(null)}
            />
          )}
          {editable && reviewOpen && !confirmDropAll && (
            <ThemeAiReview
              goals={goals}
              cards={cards}
              rowOf={rowOf}
              aiPending={aiPending}
              contentPending={contentPending}
              replaced={replacedCards}
              keepContent={keepContent}
              dropContent={dropContent}
              settleAi={settleAi}
              dropAi={dropAi}
              onClose={() => setReviewOpen(false)}
              onKeepAll={keepAllAi}
              onDropAll={() => setConfirmDropAll(true)}
            />
          )}
          <ConfirmationModal
            open={confirmDropAll}
            danger
            title="Bỏ tất cả gợi ý AI?"
            message="Thẻ hoạt động AI vừa gợi ý bị xóa, nội dung AI viết lại trở về bản trước đó. Phần cô tự soạn không bị ảnh hưởng."
            confirmLabel="Bỏ tất cả"
            onConfirm={() => {
              setConfirmDropAll(false);
              dropAllAi();
            }}
            onClose={() => setConfirmDropAll(false)}
          />
          {ai.busy && <AiWorkingOverlay lock onCancel={cancelActivities} text="AI đang gợi ý hoạt động…" />}
          {rewrite.busy && <AiWorkingOverlay lock onCancel={cancelRewrite} text="AI đang viết lại nội dung…" />}
          {activityAsk && (
            <AiClassContentModal
              title="AI gợi ý hoạt động"
              note="Hoạt động AI gợi ý điền vào bảng thành nháp chờ ✓/✗."
              submitLabel="Gợi ý hoạt động"
              scopeLabel={
                activityAsk.goalId == null
                  ? 'các dòng nội dung chưa có hoạt động'
                  : `${goals.find((g) => String(g.id) === String(activityAsk.goalId))?.label}${
                      activityAsk.lineIndex == null ? '' : `, dòng ${activityAsk.lineIndex + 1}`
                    }`
              }
              busy={ai.busy}
              onSubmit={(request) => askAi(activityAsk, request)}
              onClose={() => !ai.busy && setActivityAsk(null)}
            />
          )}
          {rewrite.scope && (
            <AiClassContentModal
              scopeLabel={`${goals.find((g) => String(g.id) === String(rewrite.scope.goalId))?.label}${
                rewrite.scope.lineIndex == null ? '' : `, dòng ${rewrite.scope.lineIndex + 1}`
              }`}
              lostCards={cardsLostByRewrite(cards, rewriteGoals(rewrite.scope))}
              usedCellsOf={usedCellsOf}
              busy={rewrite.busy}
              onSubmit={runRewrite}
              onClose={() => !rewrite.busy && setRewrite({ scope: null, busy: false })}
            />
          )}
          {showGoalModal && (
            <ThemeGoalPickerModal
              open={showGoalModal}
              onClose={() => setShowGoalModal(false)}
              theme={currentTheme}
              yearPlan={yearPlan}
              customTicks={draft?.customTicks || {}}
              onApply={(nextTicks) => {
                if (setField) setField('customTicks', nextTicks);
              }}
              onResetDefault={resetToDefault}
            />
          )}
          <div className="table-wrap ga-theme-goals-table">
            <table className="table ga-plan-table ga-goal-table" onMouseDown={focusCell}>
              <colgroup>
                <col className="ga-goal-table__del" />
                <col className="ga-goal-table__goaltext" />
                <col />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th className={editable ? 'cell--fixed ga-stt' : 'ga-stt'}>TT</th>
                  <th className={editable ? 'cell--fixed' : ''}>Mục tiêu giáo dục</th>
                  <th className={editable ? 'ga-th-editable' : ''}>Nội dung giáo dục</th>
                  <th className={editable ? 'ga-th-editable' : ''}>Hoạt động giáo dục</th>
                </tr>
              </thead>
              <tbody>
                {blocks.map((b, i) => (
                  <Fragment key={`${b.domain}-${b.sub}-${i}`}>
                    {(i === 0 || blocks[i - 1].domain !== b.domain) && (
                      <tr>
                        <td colSpan={4} className="ga-goal-table__domain">
                          <div className="ga-goal-table__pad">
                            <h3>
                              {domainRoman(b.domain)}. {domainLabel(b.domain, domainLabels).toUpperCase()}
                            </h3>
                          </div>
                        </td>
                      </tr>
                    )}
                    {b.sub && (
                      <tr>
                        <td colSpan={4} className="ga-goal-table__subband">
                          <div className="ga-goal-table__subname">{b.sub}</div>
                        </td>
                      </tr>
                    )}
                    {b.goals.map((g) => {
                      // BE:EDU-114 (Tiền 08/12/2026): mỗi dòng nội dung một hàng; hàng "Chung" cuối cho thẻ không gắn dòng và nút cả MT
                      const text = rowOf(g).contents;
                      const rows = contentRowsOf(text, editable);
                      const own = cardsOf(g);
                      const lineCards = (index) => own.filter((c) => (c.contentRefs || []).includes(`${g.id}:${index}`));
                      const shown = new Set(rows.filter((r) => r.index != null).flatMap((r) => lineCards(r.index).map((c) => c.id)));
                      const common = own.filter((c) => !shown.has(c.id));
                      const pending = contentPending[g.id];
                      const showCommon = editable || common.length > 0;
                      const lines = rows.length ? rows : [{ text: '', index: null }];
                      const isAiLine = (r) => !!pending && (pending.lineIndex == null ? r.index != null : pending.lineIndex === r.index);
                      // ✓/✗ ở ô AI đầu tiên; không còn dòng nào để tô thì để ở hàng "Chung"
                      const pickAt = lines.findIndex(isAiLine);
                      const contentPick = pending && (
                        <ContentPick goal={g} pending={pending} onKeep={() => keepContent(g.id)} onDrop={() => dropContent(g)} />
                      );
                      const span = lines.length + (showCommon ? 1 : 0);
                      const editRow = (k, value) => {
                        const next = setContentRow(rows, k, value);
                        const moved = remapContentRefs(cards, g.id, rows, contentRowsOf(next, true));
                        setRow(g, 'contents', next);
                        if (moved !== cards) putCards(moved);
                      };
                      // Enter: chèn dòng trống ngay dưới rồi đưa con trỏ xuống (dòng trống không có chỉ số nên không dời thẻ)
                      const enterRow = (e, k) => {
                        if (!enterKey(e)) return;
                        e.preventDefault();
                        const tr = e.currentTarget.closest('tr');
                        if (k < rows.length - 1) {
                          const texts = rows.map((r) => r.text);
                          texts.splice(k + 1, 0, '');
                          setRow(g, 'contents', texts.map((l) => (l.trim() ? `- ${l.trimStart()}` : '')).join('\n'));
                        }
                        requestAnimationFrame(() => tr?.nextElementSibling?.querySelector('.ga-cell-input')?.focus());
                      };
                      const head = (
                        <>
                          <td rowSpan={span} className={editable ? 'cell--fixed ga-stt' : 'ga-stt'}>
                            <div className="ga-goal-table__pad">
                              <span className="ga-goal-code">{g.label}</span>
                              {/* Phiên bản kế hoạch năm mới (BE:EDU-26): MT đổi hiện đỏ, MT mới có nhãn "mới" */}
                              {flagOf(g.id) && <StatusBadge tone="red" label="Đổi" size="sm" />}
                              {added?.has(g.id) && <StatusBadge tone="blue" label="Mới" size="sm" />}
                            </div>
                          </td>
                          <td rowSpan={span} className={editable ? 'cell--fixed' : ''}>
                            <div className="ga-goal-table__pad">
                              {g.text}
                              {flagOf(g.id) && <div className="field__error">{flagOf(g.id).message}</div>}
                            </div>
                          </td>
                        </>
                      );
                      return (
                        <Fragment key={g.id}>
                          {lines.map((r, k) => {
                            const aiLine = isAiLine(r);
                            const linked = r.index == null ? [] : lineCards(r.index);
                            return (
                              <tr key={`${g.id}-${k}`}>
                                {k === 0 && head}
                                <td className={`${editable ? 'ga-cell-editable' : ''}${aiLine ? ' ga-cell--ai' : ''}`}>
                                  <div className="ga-act-cell">
                                    <Cell
                                      editable={editable}
                                      value={r.text}
                                      label={`Nội dung ${g.label}, dòng ${k + 1}`}
                                      placeholder={editable && k === rows.length - 1 ? '+ Thêm dòng nội dung' : undefined}
                                      onChange={(v) => editRow(k, v)}
                                      onKeyDown={(e) => enterRow(e, k)}
                                    />
                                    {k === pickAt && contentPick}
                                    {editable && rewriteContents && r.index != null && (
                                      <div className="ga-act-cell__foot">
                                        <Button
                                          variant="icon"
                                          icon={Sparkles}
                                          title={`Viết lại dòng ${r.index + 1} (AI)`}
                                          aria-label={`Viết lại dòng ${r.index + 1} của ${g.label} bằng AI`}
                                          disabled={rewrite.busy || activityRun.cooling || !!pending}
                                          onClick={() => setRewrite({ scope: { goalId: g.id, lineIndex: r.index }, busy: false })}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className={linked.some((c) => c.id in aiPending) ? 'ga-cell--ai' : ''}>
                                  <div className="ga-act-cell">
                                    {linked.length > 0 ? (
                                      <CardChips
                                        cards={linked}
                                        editable={editable}
                                        onEdit={(card) => setEditing({ card })}
                                        pending={aiPending}
                                        onKeep={settleAi}
                                        onDrop={dropAi}
                                      />
                                    ) : (
                                      !editable && (
                                        <div className="ga-goal-table__pad ga-cell-text">
                                          <span className="muted">—</span>
                                        </div>
                                      )
                                    )}
                                    {editable && r.index != null && (
                                      <div className="ga-act-cell__foot">
                                        <Button
                                          variant="icon"
                                          title="Thêm hoạt động cho dòng này"
                                          aria-label={`Thêm hoạt động cho ${g.label}, dòng ${r.index + 1}`}
                                          onClick={() => setEditing({ card: null, goalIds: [g.id], refs: [`${g.id}:${r.index}`] })}
                                        >
                                          <Plus size={16} aria-hidden />
                                        </Button>
                                        {suggestActivities && (
                                          <Button
                                            variant="icon"
                                            title={`Gợi ý hoạt động (AI) cho dòng ${r.index + 1}`}
                                            aria-label={`Gợi ý hoạt động bằng AI cho ${g.label}, dòng ${r.index + 1}`}
                                            loading={ai.busy && String(ai.goalId) === String(g.id) && ai.lineIndex === r.index}
                                            disabled={ai.busy || activityRun.cooling}
                                            onClick={() => setActivityAsk({ goalId: g.id, lineIndex: r.index })}
                                          >
                                            <Sparkles size={16} aria-hidden />
                                          </Button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {showCommon && (
                            <tr>
                              <td>
                                <div className="ga-act-cell">
                                  {pending
                                    ? pickAt < 0 && contentPick
                                    : editable &&
                                      rewriteContents && (
                                        <div className="ga-act-cell__foot">
                                          <Button
                                            variant="icon"
                                            icon={Sparkles}
                                            title={`Viết lại nội dung ${g.label} (AI)`}
                                            aria-label={`Viết lại toàn bộ nội dung ${g.label} bằng AI`}
                                            disabled={rewrite.busy || activityRun.cooling}
                                            onClick={() => setRewrite({ scope: { goalId: g.id, lineIndex: null }, busy: false })}
                                          />
                                        </div>
                                      )}
                                </div>
                              </td>
                              <td className={common.some((c) => c.id in aiPending) ? 'ga-cell--ai' : ''}>
                                <div className="ga-act-cell">
                                  <div className="ga-goal-table__pad text-sm muted">Chung (không gắn dòng nội dung)</div>
                                  {common.length > 0 && (
                                    <CardChips
                                      cards={common}
                                      editable={editable}
                                      onEdit={(card) => setEditing({ card })}
                                      pending={aiPending}
                                      onKeep={settleAi}
                                      onDrop={dropAi}
                                    />
                                  )}
                                  {editable && (
                                    <div className="ga-act-cell__foot">
                                      <Button
                                        variant="icon"
                                        title="Thêm hoạt động (chọn loại giờ, mục tiêu, nội dung)"
                                        aria-label={`Thêm hoạt động cho ${g.label}`}
                                        onClick={() => setEditing({ card: null, goalIds: [g.id] })}
                                      >
                                        <Plus size={16} aria-hidden />
                                      </Button>
                                      {suggestActivities && (
                                        <Button
                                          variant="icon"
                                          title={`Gợi ý hoạt động (AI) cho mọi dòng của ${g.label}`}
                                          aria-label={`Gợi ý hoạt động bằng AI cho mọi dòng của ${g.label}`}
                                          loading={ai.busy && String(ai.goalId) === String(g.id) && ai.lineIndex == null}
                                          disabled={ai.busy || activityRun.cooling}
                                          onClick={() => setActivityAsk({ goalId: g.id, lineIndex: null })}
                                        >
                                          <Sparkles size={16} aria-hidden />
                                        </Button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
      <Card
        title="II. Môi trường giáo dục"
        className="mt-16"
        bodyClass={null}
        collapsed={foldedEnv}
        onToggle={() => setFoldedEnv((v) => !v)}
      >
        <div className="card__body">
          <div className="table-wrap">
            <table className="table ga-plan-table ga-goal-table" onMouseDown={focusCell}>
              <thead>
                <tr>
                  <th>1. Trong lớp</th>
                  <th>2. Ngoài lớp</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <Cell
                      editable={editable}
                      value={draft.envIn}
                      label="Môi trường trong lớp"
                      placeholder="Trang trí, góc chơi, đồ dùng…"
                      onChange={(v) => setField('envIn', v)}
                    />
                  </td>
                  <td>
                    <Cell
                      editable={editable}
                      value={draft.envOut}
                      label="Môi trường ngoài lớp"
                      placeholder="Sân chơi, khu vực ngoài lớp…"
                      onChange={(v) => setField('envOut', v)}
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </>
  );
}
