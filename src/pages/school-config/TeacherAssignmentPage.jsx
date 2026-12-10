import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Users, Info, UserCheck, UserMinus, UserPlus, Crown, Search, History, Repeat } from '@/components/ui/icons';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { Pagination, paginate } from '@/components/ui/Pagination';
import { formatDate, normalizeText, todayInput } from '@/utils/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfigYear } from '@/hooks/school-config/useConfigYear';
import { useYearCampuses } from '@/hooks/useYearCampuses';
import { campusOptionLabel } from '@/utils/campusLabel';
import { useMasterData } from '@/hooks/useMasterData';
import { useSchoolYears, useTeacherAssignments, useTeamLeaders } from '@/hooks/school-config/useSchoolConfig';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { RowActions } from '@/components/ui/RowActions';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { UnassignedBadge } from '@/components/school-config/SchoolConfigBadges';
import { ScNoAccess } from '@/components/school-config/ScNoAccess';
import { saveTeamLeader } from '@/services/school-config/schoolConfigService';
import { RemoveTeachersModal } from '@/components/school-config/RemoveTeachersModal';
import { AssignmentHistoryModal } from '@/components/school-config/AssignmentHistoryModal';
import { TEACHERS_PER_CLASS, YEAR_STATUS } from '@/models/school-config/schoolConfigConstants';
import { ROLES } from '@/models/User';
import {
  canAssignClass,
  canAssignTeachers,
  canViewTeacherAssignments,
  canViewTeamLeaders,
  teacherAssignmentAccess,
  isPrincipal,
  teamLeaderActions,
} from '@/utils/school-config/schoolConfigPermissions';
import { teacherCrumbs } from '@/utils/school-config/breadcrumbs';
import { ClassTeachersModal } from '@/components/school-config/ClassTeachersModal';
import { SubstituteTeacherModal } from '@/components/school-config/SubstituteTeacherModal';
import { EndSubstituteModal } from '@/components/school-config/EndSubstituteModal';
import { Button } from '@/components/ui/Button';
import { TeamLeaderModal } from '@/components/school-config/TeamLeaderModal';
import { isLocked, workingTeacherCount } from '@/utils/school-config/classTeachers';
import '@/styles/modules/school-config.css';

const CAMPUS_ALL = 'all';
const CLASS_PAGE_SIZE = 10;

/** Một dòng nhóm tuổi: tổ trưởng hiện tại và nút mở hộp chọn (cùng kiểu Phân công giáo viên). */
function TeamLeaderRow({ group, classCount, current, campusName, readOnly, acts, onOpen, onRemove, onHistory }) {
  const canEdit = !readOnly && (current ? acts.update || acts.delete : acts.create);
  return (
    <tr>
      <td className="fw-600">{group.name}</td>
      <td className="num">{classCount}</td>
      <td>
        {current ? (
          <>
            <span className="fw-600">{current.fullName}</span>
            <span className="muted text-sm"> · {campusName(current.campusId)}</span>
          </>
        ) : (
          <span className="muted">Chưa phân công</span>
        )}
      </td>
      <td className="cell--actions">
        <RowActions
          menu={[
            ...(canEdit ? [{ label: current ? 'Đổi tổ trưởng' : 'Phân công', icon: Crown, onClick: () => onOpen(group) }] : []),
            { label: 'Lịch sử phân công', icon: History, onClick: () => onHistory(group) },
            ...(canEdit && current && acts.delete
              ? [
                  {
                    label: 'Gỡ tổ trưởng',
                    icon: UserMinus,
                    danger: true,
                    onClick: () => onRemove(group),
                    confirm: {
                      title: 'Gỡ tổ trưởng',
                      message: `Gỡ ${current.fullName} khỏi vai trò tổ trưởng ${group.name}?`,
                      confirmLabel: 'Gỡ tổ trưởng',
                    },
                  },
                ]
              : []),
          ]}
          name={group.name}
        />
      </td>
    </tr>
  );
}

/**
 * #26 Teacher Assignment (UC 2.6). Teacher part follows "Phân công giáo viên"; team leaders follow the separate VP area "Phân công tổ trưởng nhóm tuổi":
 * FULL (always the Principal) chooses any campus, RESTRICTED works on the own campus.
 */
// Lọc tình trạng: đủ = từ 2 giáo viên còn hoạt động + phụ trách chính; lớp được lưu với 0–3 giáo viên
const STATUS_MATCH = {
  FULL: (c) => workingTeacherCount(c) >= TEACHERS_PER_CLASS && !!c.homeroomTeacherId && !isLocked(c, c.homeroomTeacherId),
  MISSING: (c) => c.teacherIds.length > 0 && workingTeacherCount(c) < TEACHERS_PER_CLASS,
  NONE: (c) => c.teacherIds.length === 0,
  NO_HOMEROOM: (c) => c.teacherIds.length > 0 && !c.homeroomTeacherId,
};

export default function TeacherAssignmentPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const yearId = useConfigYear();
  const md = useMasterData(yearId);
  // HT: điểm trường của năm đang chọn (BE V151)
  const yearCampuses = useYearCampuses();
  const access = teacherAssignmentAccess(user);
  const fullScope = access.scope === 'ALL';
  // Phạm vi toàn trường: chọn "Toàn trường" (mặc định của Hiệu trưởng, ?campus=all) hoặc 1 điểm trường;
  // phạm vi điểm trường: đúng điểm trường được giao (có thể khác điểm trường của PHT)
  const campusId = fullScope
    ? params.get('campus') || (user?.role === ROLES.PRINCIPAL ? CAMPUS_ALL : user?.campusId || md.campuses[0]?.id)
    : access.campusId || user?.campusId || '';
  const allCampuses = campusId === CAMPUS_ALL;
  // Hai quyền riêng (chốt 14/10/2026): "Phân công giáo viên" theo điểm trường, "Phân công tổ trưởng nhóm tuổi" toàn trường
  const allowed = canViewTeacherAssignments(campusId, user);
  const leaderAllowed = canViewTeamLeaders(user);
  // Chỉ xem: mở được màn hình nhưng ẩn mọi nút phân công
  const canEdit = canAssignTeachers(campusId, user);
  // Tổ trưởng là của cả trường: quyền theo ô Thêm / Sửa / Xóa, không theo điểm trường
  const leaderActs = teamLeaderActions(user);
  const { years } = useSchoolYears();
  const { data, loading, error, reload } = useTeacherAssignments(allowed ? yearId : null, campusId);
  const leaders = useTeamLeaders(leaderAllowed ? yearId : null);
  // Mở từ nút "Phân công tổ trưởng" (#to-truong): cuộn tới phần tổ trưởng khi dữ liệu đã có
  const leadersReady = !!leaders.data;
  useEffect(() => {
    if (leadersReady && window.location.hash === '#to-truong') document.getElementById('to-truong')?.scrollIntoView({ block: 'start' });
  }, [leadersReady]);
  // Tên giáo viên của lớp: BE trả kèm (đúng cả năm đã kết thúc); thiếu thì tra danh sách người dùng
  const teacherName = (c, id) => c.teachers?.find((t) => t.id === id)?.fullName || md.userById(id)?.fullName || '';
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null); // lớp đang chọn giáo viên để gỡ
  const [substituting, setSubstituting] = useState(null); // lớp đang chọn giáo viên dạy thay
  const [endingSubstitute, setEndingSubstitute] = useState(null); // { cls, substitute }
  const [history, setHistory] = useState(null); // { kind: 'class' | 'leader', id, name, schoolYear? }
  const [leaderGroup, setLeaderGroup] = useState(null);

  const classes = useMemo(() => data?.classes || [], [data]);
  // Lọc lớp ngay ở đầu bảng "Giáo viên theo lớp" (?class=); đổi điểm trường thì bỏ lọc lớp
  const groupFilter = params.get('group') || '';
  const classFilter = params.get('class') || '';
  const classOptions = groupFilter ? classes.filter((c) => c.ageGroupId === groupFilter) : classes;
  // Tìm theo tên lớp hoặc tên giáo viên (không dấu); lọc tình trạng phân công; phân trang 10 lớp (?page=)
  const query = params.get('q') || '';
  const statusFilter = params.get('status') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const kw = normalizeText(query.trim());
  const shownClasses = classOptions.filter(
    (c) =>
      (!classFilter || c.id === classFilter) &&
      (!kw || normalizeText(c.name).includes(kw) || c.teacherIds.some((id) => normalizeText(teacherName(c, id) || '').includes(kw))) &&
      (!statusFilter || STATUS_MATCH[statusFilter]?.(c)),
  );
  const pageRows = paginate(shownClasses, page, CLASS_PAGE_SIZE);
  // Đổi bộ lọc thì về trang 1
  const setFilter = (patch) =>
    setParams((prev) => Object.fromEntries(Object.entries({ ...Object.fromEntries(prev), page: '', ...patch }).filter(([, v]) => v)));
  const classesOf = (teacherId) => classes.filter((c) => c.teacherIds.includes(teacherId));

  if (!allowed && !leaderAllowed)
    return (
      <div className="page">
        <Breadcrumb items={teacherCrumbs()} />
        <h1 className="page__title">Phân công giáo viên</h1>
        <ScNoAccess
          description={
            md.loading ? 'Đang tải…' : 'Bạn chưa được Hiệu trưởng giao quyền "Phân công giáo viên" hoặc "Phân công tổ trưởng nhóm tuổi".'
          }
        />
      </div>
    );

  const year = data?.year || years.find((y) => y.id === yearId);
  const closed = year?.status === YEAR_STATUS.CLOSED;
  const readOnly = closed || !canEdit;
  const leaderReadOnly = closed || !Object.values(leaderActs).some(Boolean);
  const teachers = data?.teachers || [];
  const groups = leaders.data?.leaderGroups || [];
  const unassigned = classes.filter((c) => c.teacherIds.length < TEACHERS_PER_CLASS).length;
  const campusName = (id) => md.campusById(id)?.shortName || '—';

  const onSaveLeader = async (group, userId) => {
    try {
      await saveTeamLeader({ schoolYear: yearId, ageGroupId: group.id, userId }, user);
      toast.success(userId ? 'Đã lưu. Tổ trưởng đã nhận thông báo.' : 'Đã bỏ phân công tổ trưởng.', group.name);
      leaders.reload({ silent: true });
      return true;
    } catch (err) {
      return err.message;
    }
  };

  return (
    <div className="page">
      <Breadcrumb items={teacherCrumbs()} />
      <h1 className="page__title">Phân công giáo viên</h1>

      {allowed && !canEdit && (
        <div className="alert alert--warning mb-16">
          <Info size={18} />
          <div>Bạn chỉ có quyền xem phân công giáo viên. Muốn thay đổi, liên hệ Hiệu trưởng để được bật quyền sửa.</div>
        </div>
      )}

      {leaderAllowed &&
        (leaders.error ? (
          <ErrorState error={leaders.error} onRetry={leaders.reload} />
        ) : leaders.loading && !leaders.data ? (
          <LoadingState />
        ) : (
          <section id="to-truong" className="card mb-16 sc-anchor">
            <div className="card__header">
              <h2 className="card__title row gap-2">
                <Crown size={18} /> Tổ trưởng nhóm tuổi
              </h2>
            </div>
            <div className="table-wrap sc-table-flat">
              <table className="table table--grid table--compact">
                <thead>
                  <tr>
                    <th>Nhóm tuổi</th>
                    <th className="num">Số lớp</th>
                    <th className="sc-col-leader">Tổ trưởng</th>
                    <th className="cell--actions">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState
                          title="Năm học này chưa có lớp"
                          description="Tạo lớp ở màn Nhóm tuổi & lớp rồi quay lại phân công giáo viên."
                        />
                      </td>
                    </tr>
                  ) : (
                    groups.map((g) => {
                      const current = leaders.data.teamLeaders.find((a) => a.ageGroupId === g.id);
                      const person = current && (leaders.data.leaderCandidates || []).find((t) => t.id === current.userId);
                      return (
                        <TeamLeaderRow
                          key={`${g.id}-${current?.userId || ''}`}
                          group={g}
                          classCount={g.classCount}
                          current={current && { ...current, fullName: person?.fullName || '—' }}
                          campusName={campusName}
                          readOnly={leaderReadOnly}
                          acts={leaderActs}
                          onOpen={setLeaderGroup}
                          onRemove={(g) => onSaveLeader(g, null)}
                          onHistory={(g) => setHistory({ kind: 'leader', id: g.id, name: g.name, schoolYear: yearId })}
                        />
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ))}

      {allowed &&
        (error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingState />
        ) : (
          <section className="card">
            <div className="card__header sc-head-row">
              <h2 className="card__title row gap-2">
                <Users size={18} /> Giáo viên theo lớp
              </h2>
              <div className="sc-head-filters" role="group" aria-label="Lọc theo điểm trường và lớp">
                {fullScope ? (
                  <select
                    className="select"
                    aria-label="Điểm trường"
                    value={campusId}
                    onChange={(e) => setFilter({ campus: e.target.value, group: '', class: '' })}
                  >
                    <option value={CAMPUS_ALL}>Toàn trường</option>
                    {(yearCampuses || md.campuses).map((c, _i, list) => (
                      <option key={c.id} value={c.id}>
                        {campusOptionLabel(c, list)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="chip chip--gray">{campusName(campusId)}</span>
                )}
                <select
                  className="select"
                  aria-label="Nhóm tuổi"
                  value={groupFilter}
                  onChange={(e) => setFilter({ group: e.target.value, class: '' })}
                >
                  <option value="">Tất cả nhóm tuổi</option>
                  {(data?.ageGroups || []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select className="select" aria-label="Lớp" value={classFilter} onChange={(e) => setFilter({ class: e.target.value })}>
                  <option value="">Tất cả lớp</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {allCampuses ? ` · ${campusName(c.campusId)}` : ''}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Tình trạng phân công"
                  value={statusFilter}
                  onChange={(e) => setFilter({ status: e.target.value })}
                >
                  <option value="">Mọi tình trạng</option>
                  <option value="FULL">Đủ giáo viên</option>
                  <option value="MISSING">Thiếu 1 GV</option>
                  <option value="NONE">Chưa có giáo viên</option>
                  <option value="NO_HOMEROOM">Chưa có GV phụ trách chính</option>
                </select>
                <SearchSubmit
                  className="sc-head-search"
                  value={query}
                  placeholder="Tìm lớp, giáo viên"
                  onSearch={(text) => setFilter({ q: text })}
                />
                {(groupFilter || classFilter || query || statusFilter || (fullScope && campusId !== CAMPUS_ALL)) && (
                  <button
                    className="btn btn--sm"
                    type="button"
                    onClick={() => setFilter({ campus: fullScope ? CAMPUS_ALL : '', group: '', class: '', q: '', status: '' })}
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
              </div>
              {unassigned > 0 && <span className="chip chip--orange sc-head-filters__end">{unassigned} lớp chưa đủ giáo viên</span>}
            </div>
            <div className="table-wrap sc-table-flat">
              <table className="table table--grid table--compact">
                <thead>
                  <tr>
                    <th>Lớp</th>
                    {allCampuses && <th>Điểm trường</th>}
                    <th>Nhóm tuổi</th>
                    <th className="num">Sĩ số</th>
                    <th>Phụ trách chính</th>
                    <th>Giáo viên</th>
                    <th className="cell--actions">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {shownClasses.length === 0 ? (
                    <tr>
                      <td colSpan={allCampuses ? 7 : 6}>
                        {classes.length ? (
                          <EmptyState icon={Search} title="Không có lớp phù hợp" description="Thử đổi từ khóa hoặc bộ lọc." />
                        ) : (
                          <EmptyState
                            icon={Users}
                            title="Chưa có lớp để phân công"
                            description="Hiệu trưởng cần tạo lớp của điểm trường trong năm học này trước."
                            action={
                              isPrincipal(user) ? (
                                <Link className="btn btn--primary" to={`/school/classes${yearId ? `?year=${yearId}` : ''}`}>
                                  Thêm lớp
                                </Link>
                              ) : null
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((c) => (
                      <tr key={c.id}>
                        <td className="fw-600">{c.name}</td>
                        {allCampuses && <td>{campusName(c.campusId)}</td>}
                        <td>{data.ageGroups.find((g) => g.id === c.ageGroupId)?.shortName}</td>
                        <td className="num">
                          {c.childCount}/{c.capacity ?? '—'}
                        </td>
                        <td>{c.homeroomTeacherId ? teacherName(c, c.homeroomTeacherId) : <UnassignedBadge label="Chưa có" />}</td>
                        <td className="text-sm sc-wrap">
                          {c.teacherIds
                            .map((id) => teacherName(c, id))
                            .filter(Boolean)
                            .join(', ') || <span className="muted">Chưa phân công</span>}
                          {(c.substitutes || []).map((s) => (
                            <span key={`${s.id}-${s.validFrom}`}>
                              {' '}
                              <span className="chip chip--blue">
                                {s.fullName} dạy thay {formatDate(s.validFrom)} – {formatDate(s.validTo)}
                              </span>
                              {canAssignClass(c, user) && !readOnly && s.assignmentId && (
                                <Button variant="link" onClick={() => setEndingSubstitute({ cls: c, substitute: s })}>
                                  {s.validFrom > todayInput() ? 'Hủy' : 'Kết thúc'}
                                </Button>
                              )}
                            </span>
                          ))}
                          {c.teacherIds
                            .filter((id) => isLocked(c, id))
                            .map((id) => (
                              <span key={id}>
                                {' '}
                                <span className="chip chip--orange">{teacherName(c, id)} bị khóa tài khoản, cần chọn người thay</span>
                              </span>
                            ))}
                          {c.teacherIds.length > 0 && !c.homeroomTeacherId && (
                            <>
                              {' '}
                              <span className="chip chip--orange">Chưa có GV phụ trách chính</span>
                            </>
                          )}
                          {c.teacherIds.length > 0 && c.teacherIds.length < TEACHERS_PER_CLASS && (
                            <>
                              {' '}
                              {canAssignClass(c, user) && !readOnly ? (
                                <button
                                  type="button"
                                  className="chip chip--orange"
                                  title="Phân công thêm giáo viên"
                                  onClick={() => setEditing({ ...c, addMore: true })}
                                >
                                  Thiếu {TEACHERS_PER_CLASS - c.teacherIds.length} GV
                                </button>
                              ) : (
                                <span className="chip chip--orange">Thiếu {TEACHERS_PER_CLASS - c.teacherIds.length} GV</span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="cell--actions">
                          {readOnly || !canAssignClass(c, user) ? (
                            <RowActions
                              menu={[
                                {
                                  label: 'Lịch sử phân công',
                                  icon: History,
                                  onClick: () => setHistory({ kind: 'class', id: c.id, name: c.name }),
                                },
                              ]}
                              name={c.name}
                            />
                          ) : (
                            <RowActions
                              menu={[
                                ...(c.teacherIds.length === 0
                                  ? [{ label: 'Phân công', icon: UserCheck, onClick: () => setEditing(c) }]
                                  : []),
                                ...(c.teacherIds.length > 0 && c.teacherIds.length < TEACHERS_PER_CLASS
                                  ? [{ label: 'Phân công thêm', icon: UserPlus, onClick: () => setEditing({ ...c, addMore: true }) }]
                                  : []),
                                ...(c.teacherIds.length > 0
                                  ? [{ label: 'Đổi giáo viên', icon: UserCheck, onClick: () => setEditing(c) }]
                                  : []),
                                // Dạy thay khi năm đang học và lớp đã có giáo viên chính (AUTH-16)
                                ...(c.teacherIds.length > 0 && year?.status === YEAR_STATUS.ACTIVE
                                  ? [{ label: 'Dạy thay', icon: Repeat, onClick: () => setSubstituting(c) }]
                                  : []),
                                {
                                  label: 'Lịch sử phân công',
                                  icon: History,
                                  onClick: () => setHistory({ kind: 'class', id: c.id, name: c.name }),
                                },
                                ...(c.teacherIds.length > 0
                                  ? [{ label: 'Gỡ giáo viên', icon: UserMinus, danger: true, onClick: () => setRemoving(c) }]
                                  : []),
                              ]}
                              name={c.name}
                            />
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {shownClasses.length > CLASS_PAGE_SIZE && (
              <Pagination
                page={Math.min(page, Math.ceil(shownClasses.length / CLASS_PAGE_SIZE))}
                total={shownClasses.length}
                pageSize={CLASS_PAGE_SIZE}
                onChange={(p) => setParams((prev) => ({ ...Object.fromEntries(prev), page: String(p) }), { replace: true })}
                unit="lớp"
              />
            )}
          </section>
        ))}

      {leaderGroup && (
        <TeamLeaderModal
          group={leaderGroup}
          current={leaders.data?.teamLeaders.find((x) => x.ageGroupId === leaderGroup.id)}
          teachers={leaders.data?.leaderCandidates || []}
          campuses={md.campuses}
          campusName={campusName}
          acts={leaderActs}
          onSave={onSaveLeader}
          onClose={() => setLeaderGroup(null)}
        />
      )}
      {history && <AssignmentHistoryModal target={history} onClose={() => setHistory(null)} />}
      {substituting && (
        <SubstituteTeacherModal
          cls={substituting}
          // SCH-04: người dạy thay được lấy từ điểm trường khác
          teachers={data?.substituteCandidates || teachers}
          campusName={campusName}
          yearEnd={year?.endDate}
          onClose={(changed) => {
            setSubstituting(null);
            if (changed) reload({ silent: true });
          }}
        />
      )}
      {endingSubstitute && (
        <EndSubstituteModal
          {...endingSubstitute}
          onClose={(changed) => {
            setEndingSubstitute(null);
            if (changed) reload({ silent: true });
          }}
        />
      )}
      {removing && (
        <RemoveTeachersModal
          cls={removing}
          nameOf={(id) => md.userById(id)?.fullName || id}
          yearActive={year?.status === YEAR_STATUS.ACTIVE}
          teachers={teachers.filter((t) => t.campusId === removing.campusId)}
          classesOf={classesOf}
          onClose={(changed) => {
            setRemoving(null);
            if (changed) reload({ silent: true });
          }}
        />
      )}
      {editing && (
        <ClassTeachersModal
          cls={editing}
          // HT xếp GV mọi điểm trường (AUTH-16); PHT chỉ GV điểm trường của lớp
          teachers={isPrincipal(user) ? teachers : teachers.filter((t) => t.campusId === editing.campusId)}
          classesOf={classesOf}
          onClose={(changed) => {
            setEditing(null);
            if (changed) reload({ silent: true });
          }}
        />
      )}
    </div>
  );
}
