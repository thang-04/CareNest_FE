import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarRange, CircleCheck, Clock, Info, Users, Wand2 } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Tabs } from '@/components/ui/Tabs';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { ScNoAccess } from '@/components/school-config/ScNoAccess';
import { PlacementClassPanel } from '@/components/school-config/PlacementClassPanel';
import { NewAdmissionPlacementPanel } from '@/components/school-config/NewAdmissionPlacementPanel';
import { usePlacements, useSchoolYears } from '@/hooks/school-config/useSchoolConfig';
import { autoPlace } from '@/services/school-config/schoolConfigService';
import { canConfigureSchool, canViewYearPlacement, nextYearToActivate } from '@/utils/school-config/schoolConfigPermissions';
import { placementCrumbs } from '@/utils/school-config/breadcrumbs';
import { formatDate, todayInput } from '@/utils/format';
import '@/styles/modules/school-config.css';

const placedOf = (c) => c.children.filter((ch) => ch.placement).length;

/**
 * Xếp lớp năm học mới (Hiệu trưởng, hoặc PHT được Hiệu trưởng giao theo điểm trường / toàn trường):
 * trái là danh sách lớp năm cũ, phải là trẻ của lớp đang chọn.
 * Bản dự kiến, áp dụng khi kích hoạt năm học.
 */
export default function YearPlacementPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { years } = useSchoolYears();
  // CFG-YR-03: chỉ xếp lớp cho năm sắp diễn ra sớm nhất (năm kế tiếp năm đang hoạt động)
  const nextYear = nextYearToActivate(years);
  const yearId = nextYear?.id || '';
  const campusId = params.get('campus') || '';
  const groupId = params.get('group') || '';
  const filtered = !!(campusId || groupId);
  // Hai tab: trẻ đang học (lên lớp / ở lại / ra trường) và trẻ mới tiếp nhận cho năm sau
  const tab = params.get('tab') === 'new' ? 'new' : 'current';
  const { plan, loading, error, reload } = usePlacements(yearId, { live: false });
  const [selectedId, setSelectedId] = useState('');
  const [classDirty, setClassDirty] = useState(false);
  const [admissionDirty, setAdmissionDirty] = useState(false);
  const dirty = classDirty || admissionDirty;
  const [pendingId, setPendingId] = useState(null);
  const [confirmAuto, setConfirmAuto] = useState(false);
  const [autoGroup, setAutoGroup] = useState(null);
  const [autoError, setAutoError] = useState('');

  const campusName = (id) => plan?.campuses.find((c) => c.id === id)?.name || id;
  const groupName = (id) => plan?.ageGroups.find((g) => g.id === id)?.shortName || '—';
  // Lọc theo điểm trường và nhóm tuổi; xếp theo nhóm tuổi (nhỏ đến lớn, đúng thứ tự cấu hình) rồi đến điểm trường
  const classes = useMemo(() => {
    const order = (id) => (plan?.ageGroups || []).findIndex((g) => g.id === id);
    return (plan?.classes || [])
      .filter((c) => (!campusId || c.campusId === campusId) && (!groupId || c.ageGroupId === groupId))
      .sort(
        (a, b) => order(a.ageGroupId) - order(b.ageGroupId) || a.campusId.localeCompare(b.campusId) || a.name.localeCompare(b.name, 'vi'),
      );
  }, [plan, campusId, groupId]);
  const groupOptions = (plan?.ageGroups || []).filter(
    (g) => (plan?.classes || []).some((c) => c.ageGroupId === g.id) || (plan?.newAdmissions || []).some((a) => a.ageGroupId === g.id),
  );
  const autoLabel = filtered ? 'Xếp tự động các lớp đang lọc' : 'Xếp tự động tất cả lớp';
  // Danh sách lớp gom theo nhóm tuổi (nhỏ đến lớn) để dễ nhìn và xếp cả nhóm một lần
  const groups = useMemo(() => {
    const map = new Map();
    classes.forEach((c) => {
      if (!map.has(c.ageGroupId)) map.set(c.ageGroupId, []);
      map.get(c.ageGroupId).push(c);
    });
    return [...map.entries()].map(([id, list]) => ({
      id,
      list,
      graduating: list.every((c) => c.graduating),
      nextId: list.find((c) => c.nextAgeGroupId)?.nextAgeGroupId,
      left: list.reduce((n, c) => n + c.children.length - placedOf(c), 0),
    }));
  }, [classes]);
  const groupAutoLabel = (g) => (g.graduating ? `Xếp ra trường nhóm ${groupName(g.id)}` : `Cả nhóm lên ${groupName(g.nextId)}`);
  const confirmLabel = autoGroup ? autoGroup.label : autoLabel;
  const selected = classes.find((c) => c.id === selectedId) || classes[0];
  const all = classes.flatMap((c) => c.children);
  const unplaced = all.filter((ch) => !ch.placement).length;
  // Một thông báo chung thay cho dòng cảnh báo lặp ở từng thẻ lớp
  const missingTargets = [
    ...new Set(
      classes.filter((c) => !c.graduating && !c.suggestedTargetId).map((c) => `${groupName(c.nextAgeGroupId)} (${campusName(c.campusId)})`),
    ),
  ];
  const admissions = useMemo(
    () =>
      (plan?.newAdmissions || []).filter(
        (item) => (!campusId || String(item.campusId) === String(campusId)) && (!groupId || String(item.ageGroupId) === String(groupId)),
      ),
    [plan?.newAdmissions, campusId, groupId],
  );
  const admissionsLeft = admissions.filter((item) => !item.targetClassId).length;
  const lockedUntil = plan?.placementOpenFrom && plan.placementOpenFrom > todayInput() ? plan.placementOpenFrom : '';
  const onClassDirty = useCallback((value) => setClassDirty(value), []);
  const onAdmissionDirty = useCallback((value) => setAdmissionDirty(value), []);
  // Rời màn / đổi bước wizard khi lớp đang chọn còn thay đổi chưa lưu: hỏi trước (lưu ở khung lớp)
  const guard = useLeaveGuard({ when: dirty });

  const applyParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  // Đổi bộ lọc / xếp tự động làm khung lớp nạp lại: còn chọn chưa lưu thì hỏi trước (bỏ thay đổi mới làm tiếp)
  const unlessDirty = (run) =>
    guard.leave(() => {
      setClassDirty(false);
      setAdmissionDirty(false);
      run();
    });
  const setParam = (key, value) => unlessDirty(() => applyParam(key, value));
  // Đổi lớp khi đang sửa dở thì hỏi trước để không mất thay đổi
  const pick = (id) => {
    if (id === selected?.id) return;
    if (classDirty) setPendingId(id);
    else setSelectedId(id);
  };
  const onListKey = (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !classes.length) return;
    event.preventDefault();
    const i = classes.findIndex((c) => c.id === selected?.id);
    const next = classes[Math.min(classes.length - 1, Math.max(0, i + (event.key === 'ArrowDown' ? 1 : -1)))];
    pick(next.id);
    document.getElementById(`plc-class-${next.id}`)?.focus();
  };

  const runAuto = async () => {
    try {
      const r = await autoPlace(yearId, user, {
        campusId: campusId || undefined,
        ageGroupId: autoGroup?.ageGroupId || groupId || undefined,
      });
      setConfirmAuto(false);
      setAutoGroup(null);
      const left = r.unplaced.map((u) => `${u.className}: ${u.count} trẻ`).join(', ');
      const undecided = r.undecided
        ? ` ${r.undecided} trẻ lớp ra trường chưa hoàn thành chương trình / chưa đánh giá: chọn ra trường hoặc ở lại.`
        : '';
      toast.success(
        `${r.promoted} trẻ lên lớp, ${r.graduated} trẻ ra trường.${undecided}${left ? ` Chưa đủ chỗ: ${left}.` : ''}`,
        'Đã xếp tự động',
      );
      const fresh = await reload({ silent: true });
      // Mở ngay lớp còn trẻ chưa xếp để Hiệu trưởng xử lý tiếp
      const todo = classes.map((c) => fresh?.classes.find((x) => x.id === c.id)).find((c) => c && placedOf(c) < c.children.length);
      if (todo) setSelectedId(todo.id);
    } catch (err) {
      setAutoError(err.message);
    }
  };

  if (!canViewYearPlacement(user))
    return (
      <div className="page">
        <Breadcrumb items={placementCrumbs()} />
        <h1 className="page__title">Xếp lớp năm học mới</h1>
        <ScNoAccess />
      </div>
    );

  return (
    <div className="page sc-plc-page">
      <Breadcrumb items={placementCrumbs()} />
      <div className="page__head">
        <div>
          <h1 className="page__title">Xếp lớp năm học mới</h1>
        </div>
      </div>

      {!nextYear ? (
        <div className="card card__body">
          <EmptyState
            icon={CalendarRange}
            title="Chưa có năm học sắp diễn ra"
            description={
              canConfigureSchool(user)
                ? 'Tạo năm học mới và sao chép lớp trước khi xếp trẻ lên lớp.'
                : 'Hiệu trưởng tạo năm học mới và sao chép lớp; sau đó bạn xếp trẻ lên lớp.'
            }
            action={
              canConfigureSchool(user) && (
                <Link className="btn btn--primary" to="/school/years/new">
                  Thêm năm học
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Một thanh: năm học, tiến độ, trạng thái khóa, tab, bộ lọc */}
          <div className="card sc-plc__filters">
            <strong className="nowrap">{plan?.sourceYear ? `${plan.sourceYear.name} → ${nextYear.name}` : nextYear.name}</strong>
            {tab === 'current' && all.length > 0 && (
              <span className="sc-plc__totals">
                <progress className="sc-plc__progress" max={all.length} value={all.length - unplaced} aria-label="Tiến độ xếp lớp" />
                <span className="text-sm nowrap">
                  Đã xếp{' '}
                  <b>
                    {all.length - unplaced}/{all.length}
                  </b>
                </span>
              </span>
            )}
            {/* CFG-YR-03: xếp lớp mở từ ngày kết thúc HK II của năm đang hoạt động; trước đó chỉ xem */}
            {plan && !plan.editable && (
              <span className="chip chip--orange" role="status">
                <Clock size={14} /> {lockedUntil ? `Chỉ xem · mở từ ${formatDate(lockedUntil)}` : 'Chỉ xem'}
              </span>
            )}
            {plan && (
              <span
                className="sc-plc__note"
                tabIndex={0}
                title={`Bản xếp lớp chỉ là dự kiến: trẻ vẫn học lớp cũ tới khi kích hoạt năm học ${plan.year.name}.${lockedUntil ? ' Xếp lớp mở từ ngày kết thúc học kỳ II của năm đang hoạt động.' : ''} Xếp tay được chọn lớp khác nhóm tuổi; xếp tự động theo tuổi; bữa ăn và mục tiêu theo lớp được chọn. Lớp năm mới không vượt sĩ số tối đa. Dùng phím ↑ ↓ để chuyển lớp.`}
                aria-label="Ghi chú về bản xếp lớp dự kiến"
              >
                <Info size={14} />
              </span>
            )}
            {/* Hàng 2 cố định: tab bên trái, bộ lọc bên phải (không lệch ở màn 14 inch) */}
            <span className="sc-plc__break" />
            <Tabs
              className="sc-plc__tabs"
              ariaLabel="Nhóm trẻ cần xếp lớp"
              value={tab}
              onChange={(key) => setParam('tab', key === 'new' ? 'new' : '')}
              items={[
                { key: 'current', label: 'Trẻ đang học' },
                { key: 'new', label: 'Trẻ mới tiếp nhận', count: plan ? admissionsLeft : null },
              ]}
            />
            <div className="sc-plc__controls">
              {/* PHT được giao 1 điểm trường: không cần chọn điểm trường */}
              {(plan?.campuses?.length || 0) > 1 && (
                <select className="select" aria-label="Điểm trường" value={campusId} onChange={(e) => setParam('campus', e.target.value)}>
                  <option value="">Tất cả điểm trường</option>
                  {(plan?.campuses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <select className="select" aria-label="Nhóm tuổi" value={groupId} onChange={(e) => setParam('group', e.target.value)}>
                <option value="">Tất cả nhóm tuổi</option>
                {groupOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.shortName}
                  </option>
                ))}
              </select>
              {/* Nút xếp tự động áp dụng đúng phạm vi đang lọc */}
              {plan?.editable && tab === 'current' && (
                <button className="btn btn--primary" onClick={() => unlessDirty(() => setConfirmAuto(true))}>
                  <Wand2 size={16} /> {autoLabel}
                </button>
              )}
            </div>
          </div>
          {error ? (
            <div className="card card__body">
              <ErrorState error={error} onRetry={reload} />
            </div>
          ) : loading && !plan ? (
            <LoadingState />
          ) : tab === 'new' ? (
            <NewAdmissionPlacementPanel
              yearId={yearId}
              admissions={admissions}
              targets={plan.targets}
              ageGroups={plan.ageGroups}
              campusName={campusName}
              groupName={groupName}
              editable={plan.editable}
              onDirty={onAdmissionDirty}
              onSaved={() => reload({ silent: true })}
            />
          ) : !plan?.sourceYear ? (
            <div className="card card__body">
              <EmptyState icon={Users} title="Không có trẻ cần chuyển" description="Chưa có năm học đang hoạt động để chuyển trẻ." />
            </div>
          ) : !classes.length ? (
            <div className="card card__body">
              <EmptyState
                icon={Users}
                title="Không có lớp"
                description={
                  groupId
                    ? 'Không có lớp nào của nhóm tuổi này trong phạm vi đang lọc.'
                    : 'Điểm trường này chưa có lớp trong năm học đang hoạt động.'
                }
              />
            </div>
          ) : (
            <>
              <div className="sc-plc">
                <nav className="card sc-plc__list" aria-label="Lớp năm học cũ" onKeyDown={onListKey}>
                  {missingTargets.length > 0 && (
                    <p className="sc-plc__missing text-xs" role="note">
                      <AlertTriangle size={14} /> Năm {plan.year.name} chưa có lớp: {missingTargets.join(', ')}.{' '}
                      <Link to={`/school/classes?year=${plan.year.id}`}>Thêm lớp</Link>
                    </p>
                  )}
                  {groups.map((g) => (
                    <div key={g.id || 'none'} className="sc-plc__group" role="group" aria-label={`Nhóm ${groupName(g.id)}`}>
                      <div className="sc-plc__group-head">
                        <span className="sc-plc__group-name">{groupName(g.id)}</span>
                        <span className="muted text-xs">
                          {g.list.length} lớp{g.left ? ` · chưa xếp ${g.left}` : ' · đã xếp hết'}
                        </span>
                        {plan.editable && g.id && g.left > 0 && (g.graduating || g.nextId) && (
                          <button
                            type="button"
                            className="btn btn--sm sc-plc__group-auto"
                            title={
                              g.graduating
                                ? 'Trẻ đã hoàn thành chương trình ra trường; trẻ khác bạn chọn'
                                : 'Trẻ chưa xếp của cả nhóm lên nhóm tuổi kế tiếp'
                            }
                            onClick={() =>
                              unlessDirty(() => {
                                setAutoGroup({
                                  ageGroupId: g.id,
                                  label: g.graduating ? groupAutoLabel(g) : `Cả nhóm ${groupName(g.id)} lên ${groupName(g.nextId)}`,
                                });
                                setConfirmAuto(true);
                              })
                            }
                          >
                            <Wand2 size={14} /> {groupAutoLabel(g)}
                          </button>
                        )}
                      </div>
                      {g.list.map((c) => {
                        const done = placedOf(c);
                        const complete = done === c.children.length;
                        return (
                          <button
                            key={c.id}
                            id={`plc-class-${c.id}`}
                            type="button"
                            className={`sc-plc__class ${c.id === selected?.id ? 'is-active' : ''}`}
                            aria-current={c.id === selected?.id ? 'true' : undefined}
                            onClick={() => pick(c.id)}
                          >
                            <span className="sc-plc__class-name">{c.name}</span>
                            <span className="muted text-xs sc-plc__class-meta">{campusName(c.campusId)}</span>
                            <span className="sc-plc__class-chip" title={`Đã xếp ${done}/${c.children.length} trẻ`}>
                              <StatusBadge
                                tone={complete ? 'green' : done ? 'orange' : 'red'}
                                icon={complete ? CircleCheck : done ? Clock : AlertTriangle}
                                label={`${done}/${c.children.length}`}
                              />
                            </span>
                            {!c.graduating && !c.suggestedTargetId && (
                              <span
                                className="sc-plc__warn-icon"
                                title={`Năm mới chưa có lớp ${groupName(c.nextAgeGroupId)} ở ${campusName(c.campusId)}`}
                                aria-label={`Năm mới chưa có lớp ${groupName(c.nextAgeGroupId)}`}
                              >
                                <AlertTriangle size={14} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>
                <section className="card sc-plc__main" aria-label={selected ? `Trẻ lớp ${selected.name}` : 'Trẻ của lớp'}>
                  {selected && (
                    <>
                      {!selected.children.length && (
                        <div className="sc-plc__head">
                          <h2 className="section-title">
                            {selected.name} · {campusName(selected.campusId)}
                          </h2>
                        </div>
                      )}
                      {selected.children.length ? (
                        <PlacementClassPanel
                          heading={
                            <span className="sc-plc__title">
                              <b>
                                {selected.name} · {campusName(selected.campusId)}
                              </b>
                              <span className="muted text-sm" title={groupName(selected.ageGroupId)}>
                                {selected.children.length} trẻ
                              </span>
                            </span>
                          }
                          key={`${selected.id}:${selected.children.map((ch) => ch.placement?.updatedAt || '').join()}`}
                          yearId={yearId}
                          from={selected}
                          targets={plan.targets}
                          ageGroups={plan.ageGroups}
                          campusName={campusName}
                          groupName={groupName}
                          editable={plan.editable}
                          onDirty={onClassDirty}
                          onSaved={() => reload({ silent: true })}
                        />
                      ) : (
                        <EmptyState icon={Users} title="Lớp không có trẻ đang học" />
                      )}
                    </>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      )}

      <ConfirmationModal
        open={!!pendingId}
        title="Bỏ thay đổi chưa lưu?"
        message="Lớp đang chọn có thay đổi xếp lớp chưa lưu. Chuyển sang lớp khác sẽ bỏ các thay đổi này."
        confirmLabel="Bỏ thay đổi"
        danger
        onConfirm={() => {
          setSelectedId(pendingId);
          setPendingId(null);
          setClassDirty(false);
        }}
        onClose={() => setPendingId(null)}
      />
      <ConfirmationModal
        open={confirmAuto}
        title={`${confirmLabel}?`}
        message={`${autoGroup ? `Chỉ các lớp nhóm ${groupName(autoGroup.ageGroupId)}${campusId ? ` ở ${campusName(campusId)}` : ''}. ` : filtered ? `Chỉ các lớp đang hiện theo bộ lọc (${classes.length} lớp). ` : ''}Trẻ chưa xếp được chuyển cả lớp lên nhóm tuổi kế tiếp (lớp cùng điểm trường còn nhiều chỗ nhất); lớp nhóm tuổi lớn nhất: trẻ đã hoàn thành chương trình ra trường, trẻ chưa hoàn thành để chọn ra trường hoặc ở lại. Trẻ đã xếp giữ nguyên. Lớp mới hết chỗ thì trẻ còn lại để chưa xếp.`}
        confirmLabel="Xếp tự động"
        onConfirm={runAuto}
        error={autoError}
        onClose={() => {
          setConfirmAuto(false);
          setAutoGroup(null);
          setAutoError('');
        }}
      />
      <LeaveConfirmModal
        {...guard.modal}
        canSave={false}
        message="Lớp đang chọn có thay đổi xếp lớp chưa lưu. Rời màn sẽ bỏ các thay đổi này."
      />
    </div>
  );
}
