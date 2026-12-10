import { useEffect, useMemo, useState } from 'react';
import { ChildAvatar } from '@/components/ChildAvatar';
import { Save } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Spinner } from '@/components/ui/States';
import { PlacementActionBadge } from '@/components/school-config/SchoolConfigBadges';
import { savePlacements } from '@/services/school-config/schoolConfigService';
import {
  PLACEMENT_ACTION,
  PLACEMENT_ACTION_LABELS,
  PLACEMENT_ACTION_SHORT,
  PLACEMENT_IN_CLASS,
} from '@/models/school-config/schoolConfigConstants';
import { groupTargetsByAge } from '@/utils/school-config/placementOptions';

const { PROMOTE, STAY, LEAVE, GRADUATE } = PLACEMENT_ACTION;

/** Nhóm tuổi phù hợp của một trẻ: ở lại thì giữ nhóm đang học; lên lớp thì theo tuổi từng trẻ BE tính. */
const suggestedGroup = (from, ch, action) => (action === STAY ? from.ageGroupId : (ch?.suggestedAgeGroupId ?? from.nextAgeGroupId));
/** Xếp tay được khác nhóm; trong mỗi nhóm tuổi, lớp cùng điểm trường đứng trước. */
const sortTargets = (targets, from) =>
  [...targets].sort(
    (a, b) => Number(b.campusId === from.campusId) - Number(a.campusId === from.campusId) || a.name.localeCompare(b.name, 'vi'),
  );
const defaultTarget = (targets, from, action, ch) => {
  if (action !== PROMOTE) return sortTargets(targets, from).find((t) => t.ageGroupId === from.ageGroupId)?.id || '';
  // BE gợi ý lớp cho từng trẻ; bản cũ chưa trả thì dùng gợi ý chung của lớp
  return (ch?.suggestedTargetId !== undefined ? ch.suggestedTargetId : from.suggestedTargetId) || '';
};
// BE CFG-YR-04: xét từng trẻ, lớp lẫn tuổi thì trẻ đủ tuổi vẫn được ra trường (graduationEligible)
const mayGraduate = (from, ch) => from.graduating || ch.graduationEligible === true;
const actionsFor = (from, ch) => [mayGraduate(from, ch) ? GRADUATE : PROMOTE, STAY, LEAVE];
const initialRows = (from, targets) =>
  Object.fromEntries(
    from.children.map((ch) => {
      if (ch.placement) return [ch.id, { action: ch.placement.action, toClassId: ch.placement.toClassId || '' }];
      const first = actionsFor(from, ch)[0];
      // Chỉ gợi ý "Ra trường" khi trẻ đã hoàn thành chương trình; còn lại HT tự chọn
      if (first === GRADUATE && ch.programCompleted !== true) return [ch.id, { action: '', toClassId: '' }];
      return [ch.id, { action: first, toClassId: defaultTarget(targets, from, first, ch) }];
    }),
  );

/**
 * Xếp lớp năm mới cho các trẻ của một lớp cũ (bản dự kiến, áp dụng khi kích hoạt năm học).
 * Một dòng điều khiển "Cả lớp lên", chọn nhiều trẻ để đổi kết quả cùng lúc, thanh lưu luôn hiện ở cuối.
 */
export function PlacementClassPanel({
  yearId,
  from,
  targets,
  ageGroups = [],
  campusName,
  groupName = () => '',
  editable,
  onDirty,
  onSaved,
  heading,
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(() => initialRows(from, targets));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState([]);
  const [wholeClass, setWholeClass] = useState(from.suggestedTargetId || '');
  const [bulkAction, setBulkAction] = useState('');
  const bulkActions = [...new Set(from.children.flatMap((ch) => actionsFor(from, ch)))];
  const mixed = !from.graduating && from.children.some((ch) => ch.graduationEligible === true);
  const saved = useMemo(() => initialRows(from, targets), [from, targets]);
  // Chỉ tính là sửa khi người dùng đổi so với bản đã lưu / gợi ý ban đầu; trẻ chưa xếp chỉ là gợi ý, chưa hỏi khi rời màn
  const dirty = from.children.some(
    (ch) => rows[ch.id]?.action !== saved[ch.id]?.action || rows[ch.id]?.toClassId !== saved[ch.id]?.toClassId,
  );
  const suggested = from.children.filter((ch) => !ch.placement).length;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  // Số chỗ đã dùng sau khi lưu: chỗ của các lớp cũ khác + lựa chọn đang sửa ở lớp này
  const seats = useMemo(() => {
    const base = Object.fromEntries(targets.map((t) => [t.id, t.taken]));
    from.children.forEach((ch) => {
      if (ch.placement && PLACEMENT_IN_CLASS.includes(ch.placement.action)) base[ch.placement.toClassId] -= 1;
    });
    Object.values(rows).forEach((r) => {
      if (PLACEMENT_IN_CLASS.includes(r.action) && r.toClassId) base[r.toClassId] = (base[r.toClassId] || 0) + 1;
    });
    return base;
  }, [rows, targets, from]);
  const over = targets.filter((t) => seats[t.id] > t.capacity);
  const count = (a) => Object.values(rows).filter((r) => r.action === a).length;
  // Sĩ số hiện một chỗ: chỉ các lớp đang được chọn cho trẻ của lớp này
  const usedIds = new Set([wholeClass, ...Object.values(rows).map((r) => (PLACEMENT_IN_CLASS.includes(r.action) ? r.toClassId : ''))]);
  const used = targets.filter((t) => usedIds.has(t.id));
  const classLabel = (t) => `${t.name} · ${campusName(t.campusId)}`;
  // Ô chọn lớp chia theo độ tuổi: nhóm phù hợp trước, các nhóm khác từ nhỏ đến lớn
  const ageOptions = (group, suffix = () => '') =>
    groupTargetsByAge(sortTargets(targets, from), ageGroups, group).map((g) => (
      <optgroup key={g.id} label={`${g.suggested ? 'Phù hợp độ tuổi' : 'Nhóm khác'}: ${groupName(g.list[0].ageGroupId)}`}>
        {g.list.map((t) => (
          <option key={t.id} value={t.id}>
            {classLabel(t)}
            {suffix(t)}
          </option>
        ))}
      </optgroup>
    ));
  const seatsLeft = (t) => {
    const left = t.capacity - (seats[t.id] || 0);
    return ` · ${left > 0 ? `còn ${left} chỗ` : 'hết chỗ'}`;
  };
  // BE OBS-14: đánh giá cuối năm. Cả lớp giống nhau thì ghi một dòng, không lặp từng trẻ
  const unrated = (ch) => (mayGraduate(from, ch) ? ch.programCompleted == null : ch.yearEndConfirmed === false);
  const allUnrated = from.children.length > 0 && from.children.every(unrated);
  const ratingChip = (ch) => {
    if (allUnrated) return null;
    if (mayGraduate(from, ch) && ch.programCompleted === true) return <span className="chip chip--green">Hoàn thành CT</span>;
    if (mayGraduate(from, ch) && ch.programCompleted === false) return <span className="chip chip--orange">Chưa hoàn thành CT</span>;
    return unrated(ch) ? <span className="chip chip--gray">Chưa đánh giá cuối năm</span> : null;
  };

  const patchRows = (ids, patch) => {
    setRows((current) => {
      const next = { ...current };
      ids.forEach((id) => {
        const row = { ...current[id], ...patch };
        if (patch.action && !patch.toClassId)
          row.toClassId = PLACEMENT_IN_CLASS.includes(patch.action)
            ? defaultTarget(
                targets,
                from,
                patch.action,
                from.children.find((ch) => ch.id === id),
              )
            : '';
        next[id] = row;
      });
      return next;
    });
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([id]) => id !== '_form' && !ids.includes(id))));
  };
  const applyWholeClass = () =>
    patchRows(
      from.children.filter((ch) => !mayGraduate(from, ch)).map((ch) => ch.id),
      { action: PROMOTE, toClassId: wholeClass },
    );
  const applyBulk = () => {
    if (!bulkAction) return;
    const fits = from.children.filter((ch) => picked.includes(ch.id) && actionsFor(from, ch).includes(bulkAction)).map((ch) => ch.id);
    patchRows(fits, { action: bulkAction });
    const skipped = picked.filter((id) => !fits.includes(id));
    if (skipped.length)
      setErrors((e) => ({ ...e, ...Object.fromEntries(skipped.map((id) => [id, 'Trẻ này không chọn được kết quả đó'])) }));
    setPicked([]);
    setBulkAction('');
  };
  const togglePick = (id) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const allPicked = picked.length === from.children.length && picked.length > 0;

  const reset = () => {
    setRows(saved);
    setErrors({});
    setPicked([]);
  };
  const submit = async () => {
    const missing = Object.fromEntries(
      Object.entries(rows)
        .filter(([, r]) => !r.action || (PLACEMENT_IN_CLASS.includes(r.action) && !r.toClassId))
        .map(([id, r]) => [id, r.action ? 'Chọn lớp năm học mới' : 'Chọn ra trường hoặc ở lại']),
    );
    setErrors(missing);
    const missingIds = Object.keys(missing);
    if (missingIds.length) {
      // Lỗi nằm ở từng dòng trong bảng cuộn nên phải báo ngay và đưa dòng đầu tiên vào tầm nhìn
      toast.error(`Còn ${missingIds.length} trẻ chưa chọn kết quả hoặc lớp năm học mới.`, from.name);
      document.querySelector(`[data-child-row="${missingIds[0]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (over.length) return;
    setSaving(true);
    try {
      await savePlacements(yearId, { items: Object.entries(rows).map(([childId, r]) => ({ childId, ...r })) }, user);
      toast.success('Đã lưu xếp lớp (dự kiến).', from.name);
      onSaved();
    } catch (err) {
      setErrors(err.details || { _form: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sc-plc__panel">
      {errors._form && (
        <div className="alert alert--danger mb-12" role="alert">
          {errors._form}
        </div>
      )}
      {/* Tên lớp, "Cả lớp lên" và sĩ số chung một hàng để bảng trẻ có nhiều chỗ hơn */}
      <div className="sc-plc__toolbar">
        {heading}
        {editable && !from.graduating && (
          <>
            <label className="field__label" htmlFor="plc-whole">
              Cả lớp lên
            </label>
            <select
              id="plc-whole"
              className="select sc-placement__select"
              value={wholeClass}
              onChange={(e) => setWholeClass(e.target.value)}
            >
              <option value="">Chọn lớp năm mới…</option>
              {ageOptions(from.nextAgeGroupId)}
            </select>
            <button className="btn" type="button" disabled={!wholeClass} onClick={applyWholeClass}>
              Áp dụng
            </button>
          </>
        )}
        {used.map((t) => (
          <span key={t.id} className={`chip ${seats[t.id] > t.capacity ? 'chip--red' : 'chip--gray'}`} title="Sĩ số dự kiến">
            {t.name}: {seats[t.id] || 0}/{t.capacity}
          </span>
        ))}
      </div>
      {(from.graduating || mixed || allUnrated) && (
        <p className="muted text-sm sc-plc__hint">
          {from.graduating && 'Nhóm tuổi lớn nhất: trẻ hoàn thành chương trình ra trường, trẻ khác bạn chọn. '}
          {mixed && 'Lớp có trẻ đủ tuổi ra trường: "Cả lớp lên" chỉ áp cho trẻ còn lại. '}
          {allUnrated && `Cả lớp chưa đánh giá cuối năm${from.graduating ? '.' : ' (không chặn xếp lớp).'}`}
        </p>
      )}

      {picked.length > 0 && (
        <div className="sc-plc__bulk" role="region" aria-label="Đổi kết quả cho trẻ đã chọn">
          <span className="fw-600">Đã chọn {picked.length} trẻ</span>
          <select className="select" aria-label="Kết quả mới" value={bulkAction} onChange={(e) => setBulkAction(e.target.value)}>
            <option value="">Chọn kết quả…</option>
            {bulkActions.map((a) => (
              <option key={a} value={a}>
                {PLACEMENT_ACTION_LABELS[a]}
              </option>
            ))}
          </select>
          <button className="btn btn--primary" type="button" disabled={!bulkAction} onClick={applyBulk}>
            Đổi kết quả cho {picked.length} trẻ
          </button>
          <button className="btn btn--ghost" type="button" onClick={() => setPicked([])}>
            Bỏ chọn
          </button>
        </div>
      )}

      {over.length > 0 && (
        <div className="alert alert--danger" role="alert">
          Vượt sĩ số tối đa: {over.map((t) => `${t.name} (${seats[t.id]}/${t.capacity})`).join(', ')}. Chọn lớp khác cho một số trẻ.
        </div>
      )}

      <div className="table-wrap sc-plc__table">
        <table className="table table--grid table--compact">
          <thead>
            <tr>
              {editable && (
                <th className="sc-plc__check">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả trẻ"
                    checked={allPicked}
                    onChange={() => setPicked(allPicked ? [] : from.children.map((ch) => ch.id))}
                  />
                </th>
              )}
              <th>Trẻ</th>
              <th>Kết quả</th>
              <th>Lớp năm học mới</th>
            </tr>
          </thead>
          <tbody>
            {from.children.map((ch) => {
              const r = rows[ch.id] || {};
              const inClass = PLACEMENT_IN_CLASS.includes(r.action);
              const group = suggestedGroup(from, ch, r.action);
              const chosen = targets.find((t) => t.id === r.toClassId);
              const otherAge = inClass && chosen && group && chosen.ageGroupId !== group;
              const own = actionsFor(from, ch);
              // Bản đã lưu có kết quả ngoài danh sách vẫn hiện đúng để sửa
              const options = r.action && !own.includes(r.action) ? [...own, r.action] : own;
              // Chỉ xem: trẻ chưa lưu thì ghi rõ là gợi ý
              const hint = ch.placement ? '' : 'Gợi ý: ';
              return (
                <tr key={ch.id} data-child-row={ch.id} className={picked.includes(ch.id) ? 'is-picked' : ''}>
                  {editable && (
                    <td className="sc-plc__check">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${ch.fullName}`}
                        checked={picked.includes(ch.id)}
                        onChange={() => togglePick(ch.id)}
                      />
                    </td>
                  )}
                  <td className="nowrap sc-plc__child">
                    <ChildAvatar child={{ ...ch, photoUrl: ch.photoUrl || undefined }} size="sm" />
                    <span className="fw-600">{ch.fullName}</span>
                    <span className="muted text-xs">
                      {ch.code}
                      {!ch.placement && suggested < from.children.length && <span className="sc-plc__new"> · chưa lưu</span>}
                    </span>
                    {ratingChip(ch)}
                  </td>
                  <td>
                    {editable ? (
                      <select
                        className={`select sc-plc__action ${r.action && r.action !== own[0] ? 'is-changed' : ''}`}
                        aria-label={`Kết quả của ${ch.fullName}`}
                        value={r.action || ''}
                        onChange={(e) => e.target.value && patchRows([ch.id], { action: e.target.value })}
                      >
                        {!r.action && <option value="">Chọn kết quả</option>}
                        {options.map((a) => (
                          <option key={a} value={a}>
                            {PLACEMENT_ACTION_SHORT[a]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={ch.placement ? '' : 'muted'}>
                        {r.action ? `${hint}${PLACEMENT_ACTION_SHORT[r.action]}` : 'Chưa xếp'}
                      </span>
                    )}
                    {!inClass && errors[ch.id] && <p className="field__error">{errors[ch.id]}</p>}
                  </td>
                  <td>
                    {!inClass ? (
                      <span className="muted">{r.action ? 'Không xếp lớp' : '—'}</span>
                    ) : editable ? (
                      <select
                        className="select sc-placement__select"
                        aria-label={`Lớp năm mới của ${ch.fullName}`}
                        value={r.toClassId || ''}
                        onChange={(e) => patchRows([ch.id], { toClassId: e.target.value })}
                      >
                        <option value="">Chọn lớp</option>
                        {ageOptions(group, seatsLeft)}
                      </select>
                    ) : (
                      <span className={ch.placement ? '' : 'muted'}>{chosen ? classLabel(chosen) : 'Chưa chọn lớp'}</span>
                    )}
                    {otherAge && <span className="chip chip--orange">Khác độ tuổi</span>}
                    {inClass && errors[ch.id] && <p className="field__error">{errors[ch.id]}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editable && (
        <div className="sc-plc__footer">
          <div className="row row--wrap">
            {[PROMOTE, STAY, LEAVE, GRADUATE].map((a) => (count(a) ? <PlacementActionBadge key={a} action={a} count={count(a)} /> : null))}
            {dirty && <span className="chip chip--orange">Có thay đổi chưa lưu</span>}
            {!dirty && suggested > 0 && <span className="chip">{suggested} trẻ đang là gợi ý, bấm Lưu để xếp</span>}
          </div>
          <div className="row">
            <button className="btn" type="button" disabled={!dirty || saving} onClick={reset}>
              Hoàn tác
            </button>
            <button className="btn btn--primary" type="button" disabled={saving || over.length > 0} onClick={submit}>
              {saving ? <Spinner small /> : <Save size={16} />} Lưu xếp lớp
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
