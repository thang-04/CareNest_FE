import { Fragment, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Info, Copy, UserCheck, History, UserMinus } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useConfigYear } from '@/hooks/school-config/useConfigYear';
import { useYearCampuses } from '@/hooks/useYearCampuses';
import { useMasterData } from '@/hooks/useMasterData';
import { useSchoolStructure, useSchoolYears, useTeamLeaders } from '@/hooks/school-config/useSchoolConfig';
import { TeamLeaderModal } from '@/components/school-config/TeamLeaderModal';
import { AssignmentHistoryModal } from '@/components/school-config/AssignmentHistoryModal';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { RowActions } from '@/components/ui/RowActions';
import { ScNoAccess } from '@/components/school-config/ScNoAccess';
import { ClassFormModal } from '@/components/school-config/ClassFormModal';
import { AgeGroupFormModal } from '@/components/school-config/AgeGroupFormModal';
import { CopyClassesModal, copySourcesFor } from '@/components/school-config/CopyClassesModal';
import { ClassListSection } from '@/components/school-config/ClassListSection';
import { deleteAgeGroup, deleteClass, saveTeamLeader } from '@/services/school-config/schoolConfigService';
import {
  canManageClasses,
  canViewSchoolStructure,
  canViewTeamLeaders,
  teamLeaderActions,
  isPrincipal,
  teacherAssignmentAccess,
} from '@/utils/school-config/schoolConfigPermissions';
import { classCrumbs } from '@/utils/school-config/breadcrumbs';
import {
  PERMISSION_ACCESS,
  YEAR_STATUS,
  ageRangeLabel,
  mealSessionsLabel,
  groupByAgeBlock,
} from '@/models/school-config/schoolConfigConstants';
import '@/styles/modules/school-config.css';

/**
 * #18 Age Groups & Classes (SRS 4.1.3, UC 2.2). Principal configures; VP / team leader / teacher view their scope.
 * Teachers and team leaders are assigned on Teacher Assignment and only shown here.
 */
/** embedded: nằm trong Thiết lập năm học, bỏ nút dẫn sang màn phân công (đã là bước kế tiếp) */
export default function AgeGroupsClassesPage({ embedded = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const yearId = useConfigYear();
  // Bộ lọc nằm trên URL để tải lại trang vẫn giữ (?campus=&q=&group=&status=); năm học theo header
  const campusId = params.get('campus') || '';
  const md = useMasterData(yearId);
  const { years, error: yearsError } = useSchoolYears();
  const { structure, loading, error, reload } = useSchoolStructure(yearId, campusId);
  const [classModal, setClassModal] = useState(null); // { cls, defaults }
  const [groupModal, setGroupModal] = useState(null); // { group }
  const [copyOpen, setCopyOpen] = useState(false);
  const [removing, setRemoving] = useState(null); // { kind, item }
  const [removeError, setRemoveError] = useState('');
  const [leaderGroup, setLeaderGroup] = useState(null);
  const [history, setHistory] = useState(null);

  const year = structure?.year;
  const ageGroups = useMemo(() => structure?.ageGroups || [], [structure]);
  const classes = useMemo(() => structure?.classes || [], [structure]);
  const teamLeaders = useMemo(() => structure?.teamLeaders || [], [structure]);
  // Năm học đã kết thúc: chỉ xem, ẩn Thêm / Sửa / Xóa / Sao chép (SRS 4.1.3)
  const editable = canManageClasses(year, user);
  // Danh sách nhóm tuổi được chốt trước khai giảng; năm đang hoạt động chỉ được mở thêm lớp trong nhóm đã có.
  const canAddAgeGroup = editable && year?.status === YEAR_STATUS.PLANNED;
  // Nút sang màn Phân công giáo viên: theo từng quyền (phân công giáo viên / phân công tổ trưởng)
  const canAssignTeacherArea = teacherAssignmentAccess(user).access !== PERMISSION_ACCESS.NONE;
  const canLeaders = canViewTeamLeaders(user);
  // Phân công tổ trưởng ngay tại cột Tổ trưởng (không phải sang màn Phân công giáo viên)
  const leaderActs = teamLeaderActions(user);
  const canPickLeader = canLeaders && Object.values(leaderActs).some(Boolean) && structure?.year?.status !== YEAR_STATUS.CLOSED;
  const leaders = useTeamLeaders(canPickLeader ? yearId : null);
  const assignUrl = (hash = '') => `/school/teachers${yearId ? `?year=${yearId}` : ''}${hash}`;
  const principal = isPrincipal(user);
  const canCopy = editable && copySourcesFor(years, year).length > 0;
  // Danh mục lọc khớp phạm vi cấu hình BE trả về, không suy từ điểm trường làm việc của PHT.
  const yearCampuses = useYearCampuses();
  const campuses = yearCampuses || md.campuses;

  if (!canViewSchoolStructure(user))
    return (
      <div className="page">
        <Breadcrumb items={classCrumbs()} />
        <h1 className="page__title">Nhóm tuổi & lớp</h1>
        <ScNoAccess />
      </div>
    );

  const confirmRemove = async () => {
    try {
      if (removing.kind === 'class') await deleteClass(removing.item.id, user);
      else await deleteAgeGroup(removing.item.id, user, yearId);
      toast.success('Đã xóa bản ghi.');
      setRemoving(null);
      reload({ silent: true });
    } catch (err) {
      setRemoveError(err.message);
    }
  };

  const removeLeader = async (g) => {
    try {
      await saveTeamLeader({ schoolYear: yearId, ageGroupId: g.id, userId: null }, user);
      toast.success('Đã bỏ phân công tổ trưởng.', g.name);
      leaders.reload({ silent: true });
      reload({ silent: true });
    } catch (err) {
      toast.error(err, 'Không gỡ được tổ trưởng');
    }
  };

  const closeModal = (setter) => (changed) => {
    setter(null);
    if (changed) reload({ silent: true });
  };
  const closeCopy = (changed) => {
    setCopyOpen(false);
    if (changed) reload({ silent: true });
  };

  const addClass = (ageGroupId) => setClassModal({ cls: null, defaults: { campusId, ageGroupId } });

  return (
    <div className="page">
      <Breadcrumb items={classCrumbs()} />
      <div className="page__head">
        <h1 className="page__title">Nhóm tuổi & lớp</h1>
        {editable && (
          <div className="row row--wrap">
            {canCopy && (
              <button className="btn btn--lg" onClick={() => setCopyOpen(true)}>
                <Copy size={18} /> Sao chép từ năm khác
              </button>
            )}
            <button className="btn btn--primary btn--lg" onClick={() => addClass('')}>
              <Plus size={18} /> Thêm lớp
            </button>
          </div>
        )}
      </div>

      {yearsError && <ErrorState error={yearsError} />}
      {year?.status === YEAR_STATUS.CLOSED && (
        <div className="alert alert--info mb-16">
          <Info size={18} />
          <div>Năm học {year.name} đã kết thúc: lớp và nhóm tuổi chỉ còn xem.</div>
        </div>
      )}

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !structure ? (
        <LoadingState />
      ) : (
        <>
          <section className="card mb-16">
            <div className="card__header">
              <h2 className="card__title">Nhóm tuổi</h2>
              <div className="row row--wrap">
                {/* Giáo viên và tổ trưởng cùng ở màn Phân công giáo viên ⇒ một nút (Cần 30/10/2026); nhãn theo quyền đang có */}
                {!embedded && (canAssignTeacherArea || canLeaders) && (
                  <Link className="btn btn--sm" to={canAssignTeacherArea ? assignUrl() : assignUrl('#to-truong')}>
                    <UserCheck size={15} />{' '}
                    {canAssignTeacherArea && canLeaders
                      ? 'Phân công giáo viên & tổ trưởng'
                      : canAssignTeacherArea
                        ? 'Phân công giáo viên'
                        : 'Phân công tổ trưởng'}
                  </Link>
                )}
                {canAddAgeGroup && (
                  <button className="btn btn--sm" onClick={() => setGroupModal({ group: null })}>
                    <Plus size={15} /> Chọn nhóm tuổi áp dụng
                  </button>
                )}
              </div>
            </div>
            <div className="table-wrap sc-table-flat">
              <table className="table table--grid table--compact">
                <thead>
                  <tr>
                    <th>Nhóm tuổi</th>
                    <th>Độ tuổi</th>
                    <th>Bữa trong ngày</th>
                    <th className="num">Sĩ số tối đa/lớp</th>
                    <th>Tổ trưởng</th>
                    <th className="num">Số lớp</th>
                    {editable && <th className="cell--actions">Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {groupByAgeBlock(ageGroups).map((ageBlock) => (
                    <Fragment key={ageBlock.key}>
                      <tr>
                        <th colSpan={editable ? 7 : 6} scope="colgroup">
                          {ageBlock.label}
                        </th>
                      </tr>
                      {ageBlock.groups.map((g) => {
                        const count = classes.filter((c) => c.ageGroupId === g.id).length;
                        const leader = teamLeaders.find((a) => a.ageGroupId === g.id);
                        const leaderName = leader && (leader.fullName || md.userById(leader.userId)?.fullName);
                        return (
                          <tr key={g.id}>
                            <td className="fw-600">{g.name}</td>
                            <td>{ageRangeLabel(g)}</td>
                            <td>{mealSessionsLabel(g)}</td>
                            <td className="num">{g.maxClassSize ?? '—'}</td>
                            <td>
                              {teamLeaders
                                .filter((a) => a.ageGroupId === g.id)
                                .map(
                                  (a) =>
                                    `${a.fullName || md.userById(a.userId)?.fullName || '—'} (${md.campusById(a.campusId)?.shortName || '—'})`,
                                )
                                .join(', ') || <span className="muted">Chưa có</span>}
                              {canPickLeader && leaders.data && (
                                <button type="button" className="btn btn--sm btn--ghost" onClick={() => setLeaderGroup(g)}>
                                  <UserCheck size={14} /> {teamLeaders.some((a) => a.ageGroupId === g.id) ? 'Đổi' : 'Phân công'}
                                </button>
                              )}
                            </td>
                            <td className="num">{count}</td>
                            {editable && (
                              <td className="cell--actions">
                                <RowActions
                                  edit={{ onClick: () => setGroupModal({ group: g }), label: 'Sửa nhóm tuổi' }}
                                  menu={[
                                    { label: 'Thêm lớp', icon: Plus, onClick: () => addClass(g.id) },
                                    // Cùng thao tác như màn Phân công giáo viên & tổ trưởng; đổi tổ trưởng dùng nút Đổi ở cột Tổ trưởng (Cần 18/11/2026)
                                    ...(canLeaders
                                      ? [
                                          {
                                            label: 'Lịch sử phân công',
                                            icon: History,
                                            onClick: () => setHistory({ kind: 'leader', id: g.id, name: g.name, schoolYear: yearId }),
                                          },
                                        ]
                                      : []),
                                    ...(leader && canPickLeader && leaderActs.delete
                                      ? [
                                          {
                                            label: 'Gỡ tổ trưởng',
                                            icon: UserMinus,
                                            danger: true,
                                            onClick: () => removeLeader(g),
                                            confirm: {
                                              title: 'Gỡ tổ trưởng',
                                              message: `Gỡ ${leaderName || 'tổ trưởng'} khỏi vai trò tổ trưởng ${g.name}?`,
                                              confirmLabel: 'Gỡ tổ trưởng',
                                            },
                                          },
                                        ]
                                      : []),
                                    ...(count === 0
                                      ? [
                                          {
                                            label: 'Xóa nhóm tuổi',
                                            icon: Trash2,
                                            danger: true,
                                            onClick: () => setRemoving({ kind: 'group', item: g }),
                                          },
                                        ]
                                      : []),
                                  ]}
                                  name={g.shortName}
                                />
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <ClassListSection
            year={year}
            campuses={campuses}
            ageGroups={ageGroups}
            classes={classes}
            groupStats={structure?.groupStats}
            loading={loading}
            editable={editable}
            principal={principal}
            canCopy={canCopy}
            onAdd={addClass}
            onEdit={(c) => setClassModal({ cls: c, defaults: null })}
            onDelete={(c) => setRemoving({ kind: 'class', item: c })}
            onCopy={() => setCopyOpen(true)}
            onChanged={() => reload({ silent: true })}
          />
        </>
      )}

      <ClassFormModal
        open={!!classModal}
        // Thêm lớp xong chỉ lưu lớp, không mở luôn chọn giáo viên: mỗi cơ sở có thể do HT hoặc PHT được giao phân công
        // (Cần chốt 10/11/2026); phân công sau ở thẻ lớp hoặc màn Phân công giáo viên
        onClose={closeModal(setClassModal)}
        cls={classModal?.cls}
        defaults={classModal?.defaults}
        schoolYear={yearId}
        yearName={year?.name}
        campuses={md.campuses}
        ageGroups={ageGroups}
        locations={md.locations}
        existing={classes}
      />
      <AgeGroupFormModal
        open={!!groupModal}
        onClose={closeModal(setGroupModal)}
        group={groupModal?.group}
        existing={ageGroups}
        classes={classes}
        yearId={yearId}
        yearName={year?.name}
      />
      <CopyClassesModal open={copyOpen} onClose={closeCopy} target={year} years={years} />
      {history && <AssignmentHistoryModal target={history} onClose={() => setHistory(null)} />}
      {leaderGroup && (
        <TeamLeaderModal
          group={leaderGroup}
          current={leaders.data?.teamLeaders.find((x) => x.ageGroupId === leaderGroup.id)}
          teachers={leaders.data?.leaderCandidates || []}
          campuses={md.campuses}
          campusName={(id) => md.campusById(id)?.shortName || ''}
          acts={leaderActs}
          onSave={async (group, userId) => {
            try {
              await saveTeamLeader({ schoolYear: yearId, ageGroupId: group.id, userId }, user);
              toast.success(userId ? 'Đã lưu. Tổ trưởng đã nhận thông báo.' : 'Đã bỏ phân công tổ trưởng.', group.name);
              leaders.reload({ silent: true });
              reload({ silent: true });
              return true;
            } catch (err) {
              return err.message;
            }
          }}
          onClose={() => setLeaderGroup(null)}
        />
      )}
      <ConfirmationModal
        open={!!removing}
        title={removing?.kind === 'class' ? 'Xóa lớp' : 'Xóa nhóm tuổi'}
        message={
          removing && (
            <>
              {/* Tên lớp thường đã bắt đầu bằng "Lớp": không lặp lại chữ đó */}
              Xóa {removing.kind !== 'class' ? 'nhóm tuổi ' : /^lớp\s/i.test(removing.item.name) ? '' : 'lớp '}
              <b>{removing.item.name}</b>?{' '}
              {removing.kind === 'class'
                ? `Lớp đã có trẻ hoặc dữ liệu điểm danh, suất ăn, đánh giá sẽ không xóa được.${
                    removing.item.teachers?.length
                      ? ` Phân công của ${removing.item.teachers.map((t) => t.fullName).join(', ')} ở lớp này cũng bị xóa.`
                      : ''
                  }`
                : 'Nhóm tuổi đã có lớp ở bất kỳ năm học nào sẽ không xóa được.'}
            </>
          )
        }
        confirmLabel={removing?.kind === 'class' ? 'Xóa lớp' : 'Xóa nhóm tuổi'}
        danger
        onConfirm={confirmRemove}
        error={removeError}
        onClose={() => {
          setRemoving(null);
          setRemoveError('');
        }}
      />
    </div>
  );
}
