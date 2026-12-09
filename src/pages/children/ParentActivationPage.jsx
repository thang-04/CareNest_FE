import { useActivationCode } from '@/components/account/useActivationCode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Check, ChevronDown, Filter, KeyRound, Lock, Unlock, UserPlus, Users } from '@/components/ui/icons';
import { useCampusGuardianChildren } from '@/hooks/account/useGuardians';
import { useGuardianStructure } from '@/hooks/account/useGuardians';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useChildYearLock } from '@/hooks/children/useChildYearLock';
import { YearLockedNotice } from '@/components/children/YearLockedNotice';
import { useToast } from '@/contexts/ToastContext';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { Modal } from '@/components/ui/Modal';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { RowActions } from '@/components/ui/RowActions';
import { Button } from '@/components/ui/Button';
import { AccountStatusBadge } from '@/components/account/AccountStatusBadge';
import { ParentAccountBadge } from '@/components/children/ChildBadges';
import { PhoneChangeReview } from '@/components/account/PhoneChangeReview';
import { GuardianPanel } from '@/components/account/GuardianPanel';
import { PeopleTabs } from '@/components/account/PeopleTabs';
import { StatCard } from '@/components/ui/StatCard';
import { resetParentPassword, updateParentStatus } from '@/services/account/guardianService';
import { getChildDetail } from '@/services/children/childrenService';
import { GUARDIAN_RELATIONSHIP_LABELS } from '@/models/account/guardianConstants';
import {
  groupChildrenByClass,
  missingAccount,
  NO_CLASS,
  sectionClassesByAgeGroup,
  sortMissingFirst,
} from '@/utils/account/guardianCoverage';
import { childrenCrumbs } from '@/utils/children/breadcrumbs';
import { sameId } from '@/services/http/idStrings';
import { formatDate, normalizeText } from '@/utils/format';
import '@/styles/modules/parent-accounts.css';

const TODO = 'todo';
// Ít lớp thì ô lọc lớp chỉ thêm rối
const CLASS_FILTER_MIN = 8;

// UI theo lớp từ G94-209, dữ liệu và phạm vi giữ nguồn legacy.
export default function ParentActivationPage() {
  const { user } = useAuth();
  const toast = useToast();
  const activation = useActivationCode();
  // Năm đã kết thúc hoặc năm sắp diễn ra chưa tới ngày mở chuẩn bị (CFG-YR-01, CHD-12): chỉ xem dù BE cho quản lý
  const yearLocked = useChildYearLock();
  const canManage = (child) => !yearLocked && !!child.canManage;
  const [params] = useSearchParams();
  const targetId = params.get('childId');
  const handledTarget = useRef('');
  // Điểm trường, lớp, trẻ theo năm học chọn ở header (G94-437)
  const { schoolYear } = useSchoolYear();
  const structure = useGuardianStructure(schoolYear);
  const [campusPick, setCampusPick] = useState('');
  // CP-22: xem mọi điểm trường; từng thao tác dùng child.canManage do BE trả.
  const campuses = structure.campuses;
  // Mặc định: điểm trường của tài khoản (PHT một điểm trường), HT nhiều điểm trường lấy đầu danh sách
  const defaultCampus = user?.campusId && campuses.some((c) => sameId(c.id, user.campusId)) ? user.campusId : (campuses[0]?.id ?? '');
  // Điểm trường đã chọn không thuộc năm đang xem hoặc ngoài phạm vi ⇒ về điểm trường mặc định
  const campusId = campusPick && campuses.some((c) => sameId(c.id, campusPick)) ? campusPick : defaultCampus;
  const { data, loading, error, reload } = useCampusGuardianChildren(campusId, {
    enabled: !structure.loading && !!campusId,
    schoolYear,
  });
  const [viewPick, setViewPick] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [openChild, setOpenChild] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const children = useMemo(() => data || [], [data]);
  useEffect(() => {
    if (!targetId || handledTarget.current === targetId || structure.loading || structure.error) return;
    let cancelled = false;
    getChildDetail(targetId, user)
      .then((detail) => {
        if (!cancelled) setCampusPick(detail.child.campusId);
      })
      .catch((err) => {
        if (!cancelled) {
          handledTarget.current = targetId;
          toast.error(err.message || 'Không thể mở hồ sơ phụ huynh.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, user, structure.loading, structure.error, toast]);
  useEffect(() => {
    // id trẻ của BE là số, childId trên URL là chuỗi
    const child = children.find((row) => sameId(row.id, targetId));
    if (!child || handledTarget.current === targetId || loading) return;
    handledTarget.current = targetId;
    setViewPick(child.classroomId || NO_CLASS);
    setOpenChild(child);
  }, [children, targetId, loading]);
  const groups = groupChildrenByClass(
    children,
    structure.classrooms.filter((c) => !campusId || String(c.campusId) === String(campusId)),
    structure.classroomName,
  );
  // Danh sách lớp gom theo nhóm tuổi, trong nhóm lớp còn bé chưa có tài khoản lên đầu (user chốt 09/12/2026)
  const sections = sectionClassesByAgeGroup(groups, structure.classrooms, structure.ageGroups);
  const orderedGroups = sections.flatMap((sec) => sec.classes);
  const missingTotal = children.filter(missingAccount).length;
  const linkedTotal = children.length - missingTotal;
  const stats = [
    { label: 'Tổng số bé', value: children.length, tone: 'blue' },
    { label: 'Đã có tài khoản', value: linkedTotal, tone: 'green' },
    { label: 'Chưa có tài khoản', value: missingTotal, tone: 'orange' },
    { label: 'Lớp có trẻ', value: groups.filter((group) => group.id !== NO_CLASS).length, tone: 'teal' },
  ];
  const view = viewPick === TODO || groups.some((g) => g.id === viewPick) ? viewPick : orderedGroups[0]?.id || '';
  const current = groups.find((g) => g.id === view);
  const classOf = (child) => (child.classroomId ? structure.classroomName(child.classroomId) : '');
  const searching = !!keyword.trim();

  const main = searching
    ? {
        title: 'Kết quả tìm',
        sub: `Trong ${campusId ? structure.campusName(campusId) : 'phạm vi của bạn'}`,
        rows: children.filter((c) => normalizeText(c.fullName).includes(normalizeText(keyword.trim()))),
        showClass: true,
      }
    : view === TODO
      ? {
          title: 'Bé chưa có tài khoản phụ huynh',
          sub: 'Mở từng bé để kích hoạt tài khoản theo phụ huynh trên hồ sơ trẻ',
          rows: children.filter(missingAccount),
          showClass: true,
        }
      : current
        ? { title: current.name, sub: `${current.total} bé`, rows: current.children, showClass: false, group: current }
        : null;
  const rows = main ? sortMissingFirst(main.rows.filter((c) => !onlyMissing || missingAccount(c))) : [];
  const classMatch = (g) => !classFilter.trim() || normalizeText(g.name).includes(normalizeText(classFilter.trim()));
  const shownSections = sections.map((sec) => ({ ...sec, classes: sec.classes.filter(classMatch) })).filter((sec) => sec.classes.length);
  const toggleSection = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pickView = (id) => {
    setViewPick(id);
    setOnlyMissing(false);
    setKeyword('');
  };
  const pickCampus = (id) => {
    setOpenChild(null);
    setCampusPick(id);
    setViewPick('');
    setClassFilter('');
  };
  const openChildProfile = (child) => setOpenChild(child);
  const handleChildRowClick = (event, child) => {
    if (event.target.closest('button, a, input, select, textarea')) return;
    openChildProfile(child);
  };
  const handleChildRowKeyDown = (event, child) => {
    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    openChildProfile(child);
  };

  // Luôn đủ tab điểm trường của năm, kể cả điểm trường đang chọn chưa có trẻ, đang tải hoặc lỗi (G94-436)
  const campusTabs = campuses.length > 1 && (
    <div className="pa-seg" role="group" aria-label="Điểm trường">
      {campuses.map((c) => (
        <button
          key={c.id}
          type="button"
          className="pa-seg__item"
          title={c.name}
          aria-pressed={String(c.id) === String(campusId)}
          onClick={() => pickCampus(c.id)}
        >
          {c.name}
        </button>
      ))}
    </div>
  );

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    const { type, guardian } = confirmModal;
    if (type === 'password') {
      try {
        const result = await resetParentPassword(guardian.userId, user);
        setConfirmModal(null);
        // Mật khẩu tạm gửi qua SMS, không in phiếu (user bỏ màn in phiếu 2026-10-23).
        if (result?.smsStatus === 'SENT') toast.success(`Đã gửi mật khẩu tạm mới qua SMS tới ${result.username}.`);
        else toast.warning(`Chưa xác nhận gửi được SMS mật khẩu tới ${result?.username || 'phụ huynh'}. Thử lại sau.`, 'Gửi SMS lỗi');
        reload({ silent: true });
      } catch (err) {
        setConfirmModal(null);
        toast.error(err.message || 'Không thể cấp lại mật khẩu tạm', 'Lỗi cấp lại mật khẩu tạm');
      }
      return;
    }
    if (type === 'status') {
      const active = guardian.status === 'ACTIVE';
      const nextStatus = active ? 'INACTIVE' : 'ACTIVE';
      try {
        await updateParentStatus(guardian.userId, nextStatus, user);
        toast.success(
          active ? `Đã khóa tài khoản phụ huynh ${guardian.fullName}.` : `Đã mở khóa tài khoản cho phụ huynh ${guardian.fullName}.`,
        );
        setConfirmModal(null);
        reload({ silent: true });
      } catch (err) {
        setConfirmModal(null);
        toast.error(err.message || 'Không thể cập nhật trạng thái', 'Lỗi trạng thái tài khoản');
      }
    }
  };

  return (
    <div className="page">
      <Breadcrumb items={childrenCrumbs('Tài khoản phụ huynh')} />
      <h1 className="page__title">Tài khoản phụ huynh</h1>
      <YearLockedNotice action="Kích hoạt tài khoản phụ huynh" subject="tài khoản phụ huynh" />

      {!error && !structure.error && (
        <div className="stat-grid people-stats" aria-label="Tổng quan tài khoản phụ huynh">
          {stats.map((stat) => (
            <StatCard key={stat.label} tone={stat.tone} label={stat.label} value={stat.value} loading={loading || structure.loading} />
          ))}
        </div>
      )}

      {/* Đang tải: giữ chỗ dải "Cần xử lý" (ẩn) để khi có số liệu, danh sách bên dưới không bị đẩy xuống */}
      {loading || structure.loading ? (
        <div className="pa-todo pa-todo--reserve" aria-hidden="true">
          <AlertCircle size={18} />
          <b>Cần xử lý:</b>
        </div>
      ) : (
        missingTotal > 0 && (
          <div className="pa-todo" role="status">
            <AlertCircle size={18} />
            <b>Cần xử lý:</b>
            <button type="button" className="pa-todo__link" aria-pressed={view === TODO && !searching} onClick={() => pickView(TODO)}>
              {missingTotal} bé chưa có tài khoản phụ huynh
            </button>
          </div>
        )
      )}

      {error || structure.error ? (
        <section className="card pa-state-panel">
          <PeopleTabs embedded />
          {campusTabs && <div className="pa-state-panel__campuses">{campusTabs}</div>}
          <ErrorState error={error || structure.error} onRetry={error ? reload : structure.reload} />
        </section>
      ) : loading || structure.loading ? (
        <section className="card pa-state-panel pa-state-panel--loading">
          <PeopleTabs embedded />
          {campusTabs && <div className="pa-state-panel__campuses">{campusTabs}</div>}
          <LoadingState />
        </section>
      ) : !campuses.length ? (
        <section className="card pa-state-panel">
          <PeopleTabs embedded />
          <EmptyState icon={Users} title="Chưa có điểm trường" description="Năm học này chưa có điểm trường." />
        </section>
      ) : !groups.length ? (
        <section className="card pa-state-panel">
          <PeopleTabs embedded />
          {campusTabs && <div className="pa-state-panel__campuses">{campusTabs}</div>}
          <EmptyState
            icon={Users}
            title="Chưa có bé nào"
            description={campusId ? 'Cơ sở này chưa có trẻ trong năm học đang chọn.' : 'Năm học đang chọn chưa có trẻ.'}
          />
        </section>
      ) : (
        <section className="card people-list-workspace pa-workspace">
          <PeopleTabs embedded />
          <div className="filter-bar">
            {campusTabs}
            <SearchSubmit
              className="flex-1"
              value={keyword}
              maxLength={100}
              placeholder="Tìm bé theo tên"
              label="Tìm bé theo tên"
              onSearch={setKeyword}
            />
          </div>
          <div className="pa-layout">
            <section className="pa-classes" aria-label="Lớp">
              <div className="pa-classes__toolbar">
                {groups.length >= CLASS_FILTER_MIN && (
                  <label className="search-box pa-classes__filter">
                    <Filter size={16} className="muted" />
                    <input
                      placeholder="Lọc lớp"
                      value={classFilter}
                      maxLength={50}
                      onChange={(e) => setClassFilter(e.target.value)}
                      aria-label="Lọc lớp"
                    />
                  </label>
                )}
              </div>
              <div className="pa-classlist">
                {shownSections.map((sec) => {
                  // Đang lọc lớp thì mở hết nhóm để không giấu kết quả
                  const open = !!classFilter.trim() || !collapsed.has(sec.id);
                  return (
                    <div key={sec.id} className="pa-agegroup">
                      <button type="button" className="pa-agegroup__head" aria-expanded={open} onClick={() => toggleSection(sec.id)}>
                        <ChevronDown size={14} className="pa-agegroup__chev" aria-hidden="true" />
                        <span className="pa-agegroup__name">{sec.name}</span>
                        <span className="pa-agegroup__count">{sec.classes.length} lớp</span>
                      </button>
                      {open &&
                        sec.classes.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            className="pa-class"
                            aria-current={!searching && view === g.id}
                            title={g.missing ? `${g.missing} bé chưa có tài khoản phụ huynh` : 'Đủ tài khoản phụ huynh'}
                            onClick={() => pickView(g.id)}
                          >
                            <span className="pa-class__name">{g.name}</span>
                            <span className="pa-class__count">{g.total} bé</span>
                            {g.missing > 0 ? (
                              <span className="pa-class__badge" aria-label={`${g.missing} bé chưa có tài khoản`}>
                                {g.missing}
                              </span>
                            ) : (
                              <Check size={14} className="pa-class__ok" aria-label="Đủ tài khoản" />
                            )}
                          </button>
                        ))}
                    </div>
                  );
                })}
                {!shownSections.length && <p className="text-sm text-2 pa-classes__none">Không có lớp khớp “{classFilter}”.</p>}
              </div>
            </section>

            <section className="pa-main">
              {main && (
                <>
                  <div className="pa-main__head">
                    <div>
                      <h2 className="pa-main__title">{main.title}</h2>
                      <div className="text-sm text-2">{main.sub}</div>
                    </div>
                    {main.group && (
                      <div className="pa-main__progress">
                        <span className="text-sm text-2">Có tài khoản phụ huynh</span>
                        <ProgressBar value={main.group.withAccount} total={main.group.total} />
                      </div>
                    )}
                  </div>

                  {main.group && main.group.missing > 0 && (
                    <div className="pa-chips" role="group" aria-label="Lọc bé">
                      <button type="button" className="pa-chip" aria-pressed={!onlyMissing} onClick={() => setOnlyMissing(false)}>
                        Tất cả · {main.group.total}
                      </button>
                      <button type="button" className="pa-chip" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(true)}>
                        Chưa có tài khoản · {main.group.missing}
                      </button>
                    </div>
                  )}

                  {!rows.length ? (
                    <EmptyState
                      icon={Users}
                      title={searching ? 'Không tìm thấy bé' : 'Không có bé nào'}
                      description={searching ? 'Thử tên khác hoặc đổi điểm trường.' : ''}
                    />
                  ) : (
                    <div className="table-wrap">
                      <table className="table table--grid table--compact pa-table">
                        <thead>
                          <tr>
                            <th>Bé</th>
                            {main.showClass && <th className="pa-col-class">Lớp</th>}
                            <th>Phụ huynh</th>
                            <th className="pa-col-status">Tài khoản</th>
                            <th className="cell--actions pa-col-actions">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((child) => {
                            const guardians = child.guardians || [];
                            return (
                              <tr
                                key={child.id}
                                tabIndex={0}
                                aria-label={`Mở hồ sơ phụ huynh của bé ${child.fullName}`}
                                onClick={(event) => handleChildRowClick(event, child)}
                                onKeyDown={(event) => handleChildRowKeyDown(event, child)}
                              >
                                <td>
                                  <button type="button" className="pa-kid text-left" onClick={() => openChildProfile(child)}>
                                    {child.fullName}
                                  </button>
                                  <div className="text-xs muted">{formatDate(child.dateOfBirth)}</div>
                                </td>
                                {main.showClass && (
                                  <td className="pa-col-class">{classOf(child) || <span className="muted">Chưa xếp lớp</span>}</td>
                                )}
                                {/* Mỗi phụ huynh là một dòng con cùng chiều cao ở 3 cột để trạng thái và nút thẳng hàng */}
                                <td>
                                  {guardians.length > 0 ? (
                                    guardians.map((g) => (
                                      <div key={g.userId} className="pa-line">
                                        <div className="pa-guardian-info">
                                          <button
                                            type="button"
                                            className="pa-guardian-name pa-guardian-name--button"
                                            aria-label={`Mở hồ sơ của bé ${child.fullName}, phụ huynh ${g.fullName}`}
                                            onClick={() => openChildProfile(child)}
                                          >
                                            {g.fullName}
                                          </button>
                                          <div className="pa-guardian-meta">
                                            <span>{GUARDIAN_RELATIONSHIP_LABELS[g.relationship] || 'Phụ huynh'}</span>
                                            <span>Tài khoản: {g.username}</span>
                                          </div>
                                        </div>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="pa-line">
                                      {child.accountRecipient ? (
                                        <div className="pa-guardian-info">
                                          <strong>{child.accountRecipient.fullName}</strong>
                                          <div className="pa-guardian-meta">
                                            {child.accountRecipient.relation} · {child.accountRecipient.phone}
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="muted">Chưa có phụ huynh</span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="pa-col-status">
                                  {guardians.length > 0 ? (
                                    guardians.map((g) => (
                                      <div key={g.userId} className="pa-line">
                                        <AccountStatusBadge status={g.status} />
                                      </div>
                                    ))
                                  ) : (
                                    <div className="pa-line">
                                      <ParentAccountBadge status="NO_ACCOUNT" />
                                    </div>
                                  )}
                                </td>
                                <td className="cell--actions pa-col-actions">
                                  {guardians.length > 0 ? (
                                    guardians.map((g) => {
                                      const active = g.status === 'ACTIVE';
                                      return (
                                        <div key={g.userId} className="pa-line pa-line--actions">
                                          <RowActions
                                            name={g.fullName}
                                            menu={
                                              canManage(child)
                                                ? [
                                                    ...(g.status === 'PENDING_ACTIVATION'
                                                      ? [
                                                          {
                                                            label: 'Gửi lại mã kích hoạt',
                                                            icon: KeyRound,
                                                            onClick: () => activation.resend(g.userId),
                                                          },
                                                        ]
                                                      : []),
                                                    {
                                                      label: 'Cấp lại mật khẩu tạm',
                                                      icon: KeyRound,
                                                      onClick: () => setConfirmModal({ type: 'password', guardian: g }),
                                                    },
                                                    {
                                                      label: active ? 'Khóa tài khoản' : 'Mở khóa tài khoản',
                                                      icon: active ? Lock : Unlock,
                                                      danger: active,
                                                      onClick: () => setConfirmModal({ type: 'status', guardian: g, child }),
                                                    },
                                                  ]
                                                : []
                                            }
                                          />
                                        </div>
                                      );
                                    })
                                  ) : (
                                    <div className="pa-line pa-line--actions">
                                      {/* Nút lặp trên nhiều dòng: viền nhẹ, chữ ngắn (cột Tài khoản đã ghi "Chưa có tài khoản") */}
                                      <Button
                                        size="sm"
                                        variant="outline-primary"
                                        icon={UserPlus}
                                        disabled={!canManage(child)}
                                        aria-label={`Kích hoạt tài khoản phụ huynh của bé ${child.fullName}`}
                                        title="Kích hoạt tài khoản phụ huynh"
                                        onClick={() => openChildProfile(child)}
                                      >
                                        Kích hoạt
                                      </Button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </section>
      )}

      {/* Vẽ sau khi danh sách chính tải xong: khối này hiện trước sẽ bị danh sách đẩy xuống (giật bố cục) */}
      {!(loading || structure.loading) && <PhoneChangeReview onChanged={() => reload({ silent: true })} />}
      {activation.dialog}
      {/* Modal chi tiết phụ huynh */}
      {openChild && (
        <Modal
          open={!!openChild}
          title={`Phụ huynh của bé ${openChild.fullName}`}
          // Đã có tài khoản ⇒ khối thông tin, hộp gọn; chưa có ⇒ bảng chọn người nhận cần hộp rộng theo bảng
          size={openChild.guardians?.length ? 'md' : 'table'}
          className="pa-guardian-modal"
          onClose={() => setOpenChild(null)}
        >
          <fieldset disabled={!canManage(openChild)} className="pa-guard-fieldset">
            <GuardianPanel
              key={openChild.id}
              child={openChild}
              classroomName={classOf(openChild)}
              onChanged={() => reload({ silent: true })}
            />
          </fieldset>
        </Modal>
      )}

      {/* Modal xác nhận thao tác Cấp lại MK hoặc Khóa/Mở */}
      {confirmModal && (
        <ConfirmationModal
          open={!!confirmModal}
          title={
            confirmModal.type === 'password'
              ? `Cấp lại mật khẩu tạm cho ${confirmModal.guardian.fullName}?`
              : confirmModal.guardian.status === 'ACTIVE'
                ? `Khóa tài khoản ${confirmModal.guardian.fullName}?`
                : `Mở khóa tài khoản ${confirmModal.guardian.fullName}?`
          }
          message={
            confirmModal.type === 'password'
              ? `Hệ thống tạo mật khẩu tạm mới, gửi qua SMS tới ${confirmModal.guardian.username} và vô hiệu mật khẩu cũ của phụ huynh ${confirmModal.guardian.fullName}.`
              : confirmModal.guardian.status === 'ACTIVE'
                ? `Khóa tài khoản phụ huynh ${confirmModal.guardian.fullName}? Phụ huynh không đăng nhập được App cho tới khi mở khóa.`
                : `Mở khóa tài khoản cho phụ huynh ${confirmModal.guardian.fullName}?`
          }
          danger={confirmModal.type === 'status' && confirmModal.guardian.status === 'ACTIVE'}
          confirmLabel={
            confirmModal.type === 'password'
              ? 'Cấp lại mật khẩu tạm'
              : confirmModal.guardian.status === 'ACTIVE'
                ? 'Khóa tài khoản'
                : 'Mở khóa'
          }
          onConfirm={handleConfirmAction}
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
}
