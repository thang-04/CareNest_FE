import { useMemo, useState } from 'react';
import { Check, RotateCcw } from '@/components/ui/icons';
import { Modal } from '@/components/education-plan/eduUi';
import { GoalPicker } from '@/components/education-plan/GoalPicker';
import { numberGoals } from '@/models/education-plan/goalTable';
import { goalDisplayLabel } from '@/models/education-plan/goalLabels.mjs';

/**
 * Modal tùy chọn mục tiêu giáo dục cho chủ đề (BE:EDU-121): tích từng nội dung như kế hoạch tổ, tích MT là chọn cả nội dung;
 * mặc định đúng các nội dung kế hoạch tổ đã tích cho chủ đề. customTicks lưu theo id nội dung (khóa id MT cũ vẫn đọc được).
 * goalsElsewhere: id MT đang có ở chủ đề khác của lớp, để cảnh báo khi bỏ MT khiến cả năm không còn chủ đề nào dạy (EDU-80).
 */
export default function ThemeGoalPickerModal({ open, onClose, theme, yearPlan, customTicks = {}, goalsElsewhere = null, onApply }) {
  const tree = useMemo(() => {
    if (!yearPlan?.domains) return [];
    const numbers = numberGoals(yearPlan.domains);
    const domainList = [];

    yearPlan.domains.forEach((d) => {
      let currentSub = { key: 'sub-default', name: '', groups: [] };
      let currentGroup = { key: 'grp-default', title: '', goals: [] };
      const domainObj = { name: d.name, subs: [] };

      (d.rows || []).forEach((r, idx) => {
        if (r.kind === 'sub') {
          currentSub = { key: r.id || `sub-${idx}`, name: r.text || '', groups: [] };
          currentGroup = { key: `grp-${idx}-0`, title: '', goals: [] };
          domainObj.subs.push(currentSub);
        } else if (r.kind === 'group') {
          currentGroup = { key: r.id || `grp-${idx}`, title: r.text || '', goals: [] };
          if (!domainObj.subs.includes(currentSub)) {
            domainObj.subs.push(currentSub);
          }
          currentSub.groups.push(currentGroup);
        } else if (r.kind === 'goal' && numbers[r.id]) {
          // MT không có nội dung không vào được chủ đề (themeGoalBlocks bỏ qua)
          const contents = (r.contents || []).filter((c) => c.text?.trim());
          if (!contents.length) return;
          if (!domainObj.subs.includes(currentSub)) {
            domainObj.subs.push(currentSub);
          }
          if (!currentSub.groups.includes(currentGroup)) {
            currentSub.groups.push(currentGroup);
          }
          currentGroup.goals.push({
            id: r.id,
            code: goalDisplayLabel(r, numbers[r.id]),
            text: r.text || '',
            contents: contents.map((c) => c.text),
            contentIds: contents.map((c) => c.id),
            defaults: contents.map((c) => (c.themes || []).includes(theme?.id)),
          });
        }
      });

      domainObj.subs = domainObj.subs
        .map((s) => ({
          ...s,
          groups: s.groups.filter((g) => g.goals.length > 0),
        }))
        .filter((s) => s.groups.length > 0);

      if (domainObj.subs.length > 0) {
        domainList.push(domainObj);
      }
    });

    return domainList;
  }, [yearPlan, theme?.id]);

  const allGoals = useMemo(() => tree.flatMap((d) => d.subs.flatMap((s) => s.groups.flatMap((g) => g.goals))), [tree]);
  const goalById = useMemo(() => new Map(allGoals.map((g) => [g.id, g])), [allGoals]);
  const keysOf = (g) => g.contents.map((_, i) => `${g.id}:${i}`);
  const defaultSet = () => new Set(allGoals.flatMap((g) => keysOf(g).filter((_, i) => g.defaults[i])));

  // Khóa `${goalId}:${index}` như GoalPicker; nội dung tự khóa trước, rồi khóa MT (bản cũ), rồi mặc định của tổ
  const [initial] = useState(
    () =>
      new Set(
        allGoals.flatMap((g) =>
          keysOf(g).filter((_, i) => {
            const own = customTicks[g.contentIds[i]];
            if (own !== undefined) return Boolean(own);
            if (customTicks[g.id] !== undefined) return Boolean(customTicks[g.id]);
            return g.defaults[i];
          }),
        ),
      ),
  );
  const [contentPicked, setContentPicked] = useState(initial);
  const goalsOf = (set) => new Set(allGoals.filter((g) => keysOf(g).some((k) => set.has(k))).map((g) => g.id));
  const picked = goalsOf(contentPicked);

  const toggle = (ids) => {
    // MT đang chọn một phần nội dung: tích lần nữa là chọn đủ mọi nội dung, chỉ bỏ hết khi đã chọn đủ
    const on = !ids.every((id) => keysOf(goalById.get(id)).every((k) => contentPicked.has(k)));
    const next = new Set(contentPicked);
    ids.forEach((id) => keysOf(goalById.get(id)).forEach((k) => (on ? next.add(k) : next.delete(k))));
    setContentPicked(next);
  };

  const toggleContent = (goalId, index) => {
    const key = `${goalId}:${index}`;
    const next = new Set(contentPicked);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setContentPicked(next);
  };

  const handleResetToDefault = () => setContentPicked(defaultSet());

  const handleApply = () => {
    const nextTicks = {};
    allGoals.forEach((g) =>
      g.contentIds.forEach((id, i) => {
        const on = contentPicked.has(`${g.id}:${i}`);
        if (on !== g.defaults[i]) nextTicks[id] = on;
      }),
    );
    onApply?.(nextTicks);
    onClose?.();
  };

  const hasCustom = allGoals.some((g) => g.defaults.some((d, i) => d !== contentPicked.has(`${g.id}:${i}`)));
  // EDU-121 (2): MT vừa bỏ khỏi chủ đề mà không còn chủ đề nào khác của lớp dạy
  const orphaned = goalsElsewhere
    ? [...goalsOf(initial)].filter((id) => !picked.has(id) && !goalsElsewhere.has(String(id))).map((id) => goalById.get(id).code)
    : [];

  if (!open) return null;

  return (
    <Modal
      title={`Tùy chọn mục tiêu cho chủ đề: ${theme?.name || ''}`}
      width={1100}
      className="ga-cur-modal"
      onClose={onClose}
      footer={
        <div className="row row--between row--middle w-100 gap-2">
          <button
            type="button"
            className="btn btn--outline-secondary btn--sm"
            onClick={handleResetToDefault}
            title="Khôi phục toàn bộ lựa chọn về đúng các nội dung kế hoạch tổ đã tích cho chủ đề"
          >
            <RotateCcw size={16} aria-hidden /> Khôi phục về mặc định mục tiêu sẵn có của năm
          </button>
          <div className="row row--middle gap-2">
            <button type="button" className="btn btn--outline-secondary btn--sm" onClick={onClose}>
              Hủy
            </button>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleApply}>
              <Check size={16} aria-hidden /> Áp dụng ({picked.size} mục tiêu)
            </button>
          </div>
        </div>
      }
    >
      <div className="ga-cur-meta mb-2">
        <span className="chip chip--blue">{theme?.name || 'Chủ đề'}</span>
        <span className="muted text-sm">Kế hoạch năm học: {yearPlan?.schoolYear}</span>
        {hasCustom && (
          <span className="chip chip--orange text-xs" title="Đang có nội dung chọn khác với phân bổ của kế hoạch tổ">
            Đã tùy chỉnh khác Kế hoạch năm
          </span>
        )}
      </div>
      {orphaned.length > 0 && (
        <div className="alert alert--warning mb-2" role="alert">
          {orphaned.join(', ')} không còn ở chủ đề nào khác của lớp. Cần đưa vào chủ đề khác, nếu không cuối năm sẽ không gửi duyệt được vì
          còn mục tiêu chưa dạy.
        </div>
      )}

      <GoalPicker tree={tree} picked={picked} onToggle={toggle} contentPicked={contentPicked} onToggleContent={toggleContent} />
    </Modal>
  );
}
