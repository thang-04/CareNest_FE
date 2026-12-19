// BE:EDU-115 — AI viết lại nội dung kế hoạch chủ đề: thay dòng cũ của phạm vi đã chọn thành nháp chờ ✓/✗. Thẻ hoạt động gắn
// dòng bị thay bị xóa theo bản AI; ✗ trả lại cả dòng cũ lẫn thẻ.

const refsOf = (goalId, indexes) => new Set(indexes.map((i) => `${goalId}:${i}`));
const replacedIndexes = (lines, lineIndex) => (lineIndex == null ? lines.map((_, i) => i) : [lineIndex]);

export const formatContentLines = (lines) => lines.map((l) => `- ${l}`).join('\n');

/** goals: [{ id, lines }] đang có trong bảng; scope: {} = tất cả, { goalId } hoặc { goalId, lineIndex }. */
export function rewriteRequestGoals(goals, scope = {}) {
  return goals
    .filter((g) => scope.goalId == null || String(g.id) === String(scope.goalId))
    .map((g) => ({ id: g.id, lines: g.lines, lineIndex: scope.lineIndex ?? null }));
}

/** Thẻ sẽ bị xóa nếu giữ bản AI (để hỏi trước khi gọi). */
export function cardsLostByRewrite(cards, requestGoals) {
  const refs = new Set(requestGoals.flatMap((g) => [...refsOf(g.id, replacedIndexes(g.lines, g.lineIndex))]));
  return cards.filter((c) => (c.contentRefs || []).some((r) => refs.has(r)));
}

/**
 * Áp kết quả: mục tiêu không có gợi ý hoặc đã bị sửa trong lúc chờ thì giữ nguyên.
 * current: { [goalId]: { text, lines } } là nội dung hiện tại của bảng.
 * Trả { rows: { [goalId]: text }, cards, pending: { [goalId]: { before, sources, refs, removed } }, changed, skipped }.
 */
export function applyRewrite({ requestGoals, current, cards, matches, cardPending = {} }) {
  const rows = {};
  const pending = {};
  let nextCards = cards;
  let skipped = 0;
  for (const asked of requestGoals) {
    const mine = (matches || []).filter((m) => String(m.goalId) === String(asked.id) && String(m.text ?? '').trim());
    if (!mine.length) continue;
    const now = current[asked.id];
    if (!now || JSON.stringify(now.lines) !== JSON.stringify(asked.lines)) {
      skipped += 1;
      continue;
    }
    const lines =
      asked.lineIndex == null
        ? mine.map((m) => m.text.trim())
        : asked.lines.map((l, i) => (i === asked.lineIndex ? mine[0].text.trim() : l));
    if (JSON.stringify(lines) === JSON.stringify(asked.lines)) continue;
    const refs = refsOf(asked.id, replacedIndexes(asked.lines, asked.lineIndex));
    const removed = nextCards.filter((c) => (c.contentRefs || []).some((r) => refs.has(r)));
    nextCards = nextCards.filter((c) => !removed.includes(c));
    rows[asked.id] = formatContentLines(lines);
    pending[asked.id] = {
      before: now.text,
      // Viết lại một dòng ⇒ chỉ tô dòng đó; null = cả mục tiêu
      lineIndex: asked.lineIndex,
      sources: [...new Set((asked.lineIndex == null ? mine : mine.slice(0, 1)).map((m) => m.source || 'AI'))],
      refs: mine.map((m) => m.ref).filter(Boolean),
      removed,
      removedPending: Object.fromEntries(removed.filter((c) => c.id in cardPending).map((c) => [c.id, cardPending[c.id]])),
    };
  }
  return { rows, cards: nextCards, pending, changed: Object.keys(rows).length, skipped };
}

/** ✗: trả lại thẻ đã gỡ (thẻ đã được thêm lại bằng tay thì không nhân đôi). */
export const restoreCards = (cards, removed) => [...cards, ...removed.filter((r) => !cards.some((c) => c.id === r.id))];

/**
 * BE:EDU-114 — dòng nội dung cần gợi ý hoạt động: nút chung (goalId null) lấy dòng chưa có thẻ; nút từng MT lấy mọi dòng của
 * MT đó; MT không còn dòng nào thì bỏ. `index` giữ vị trí thật của từng dòng, `all` để nhận ra bảng đã đổi.
 */
export function activityTargets(goals, cards, goalId = null, lineIndex = null) {
  const used = new Set(cards.flatMap((c) => c.contentRefs || []));
  return goals
    .filter((g) => goalId == null || String(g.id) === String(goalId))
    .map((g) => {
      // Tiền 08/12/2026: nút ✨ của một dòng nội dung chỉ gửi đúng dòng đó
      const index = g.lines
        .map((_, i) => i)
        .filter((i) => (lineIndex != null ? i === lineIndex : goalId != null || !used.has(`${g.id}:${i}`)));
      return { id: g.id, no: g.no, text: g.text, lines: index.map((i) => g.lines[i]), index, all: g.lines };
    })
    .filter((g) => g.lines.length);
}

const ofGoal = (c, goalId) => (c.goalIds || []).map(String).includes(String(goalId));

/** BE:EDU-114 (Tiền 06/12/2026): bấm ✨ một MT ⇒ thẻ AI chưa ✓/✗ của MT đó bị thay bằng lượt mới; nút chung không thay. */
/** EDU-115, EDU-114: số gợi ý AI đang chờ ✓/✗ trong bảng (thẻ hoạt động nháp + nội dung viết lại), cho nút "Giữ tất cả". */
export const pendingAiCount = (cardPending = {}, contentPending = {}) =>
  Object.keys(cardPending || {}).length + Object.keys(contentPending || {}).length;

/**
 * "Bỏ tất cả gợi ý AI": thẻ AI nháp bị xóa, MT được AI viết lại trở về nội dung cũ và lấy lại thẻ đã bị thay. Gộp một lần để
 * nhiều MT không ghi đè nhau; trả { cards, rows: [{ goal, contents }] }.
 */
export function dropAllPending(cards, goals, cardPending = {}, contentPending = {}) {
  let next = cards.filter((c) => !(c.id in cardPending));
  const rows = [];
  for (const goal of goals) {
    const entry = contentPending[goal.id];
    if (!entry) continue;
    rows.push({ goal, contents: entry.before });
    if (entry.removed?.length) next = restoreCards(next, entry.removed.filter((c) => !(c.id in (entry.removedPending || {}))));
  }
  return { cards: next, rows };
}

export const replacedDrafts = (cards, pending, goalId, lineIndex = null) =>
  goalId == null
    ? []
    : cards.filter(
        (c) => c.id in pending && ofGoal(c, goalId) && (lineIndex == null || (c.contentRefs || []).includes(`${goalId}:${lineIndex}`)),
      );

/** Tên hoạt động đã có của MT (gửi kèm để AI không lặp), tối đa 40 như BE. */
export const existingNames = (cards, goalId) =>
  [...new Set(cards.filter((c) => ofGoal(c, goalId)).map((c) => String(c.name || '').trim()))].filter(Boolean).slice(0, 40);

/** Đổi chỉ số dòng AI trả về thành contentRefs thật; MT đã sửa nội dung trong lúc chờ thì bỏ gợi ý của MT đó. */
export function activityDrafts(items, targets, current) {
  const drafts = [];
  let skipped = 0;
  for (const item of items || []) {
    const target = targets.find((g) => String(g.id) === String(item.goalId));
    if (!target) continue;
    if (JSON.stringify(current[target.id]) !== JSON.stringify(target.all)) {
      skipped += 1;
      continue;
    }
    const contentRefs = (item.lines || []).filter((i) => i >= 0 && i < target.index.length).map((i) => `${target.id}:${target.index[i]}`);
    if (contentRefs.length) drafts.push({ slot: item.slot, name: item.name, goalIds: [target.id], contentRefs, ref: item.ref });
  }
  return { drafts, skipped };
}
