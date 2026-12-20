import { ChildAvatar } from '@/components/ChildAvatar';
import { PortraitImage } from '@/components/PortraitImage';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  LayoutGrid,
  HeartPulse,
  LineChart,
  ClipboardList,
  KeyRound,
  AlertTriangle,
  ChevronRight,
  CalendarClock,
} from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { useChildYearLock } from '@/hooks/children/useChildYearLock';
import { YearLockedNotice } from '@/components/children/YearLockedNotice';
import { useMasterData } from '@/hooks/useMasterData';
import { useChildDetail } from '@/hooks/children/useChildRecords';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { AwaitingStartBadge, ChildStatusBadge, PlannedAdmissionBadge } from '@/components/children/ChildBadges';
import { ChildAccessState } from '@/components/children/ChildAccessState';
import { CHILD_STATUS, GENDER_LABELS, ageGroupById, ageLabel } from '@/models/School';
import { formatDate, formatDateTime } from '@/utils/format';
import { canCancelAdmission, canEditChild, canOpenChildEdit, canPlaceChild, canWithdrawChild } from '@/utils/children/childrenPermissions';
import { ChildProfileSummary } from '@/components/children/ChildProfileSummary';
import { ChildInfoTable } from '@/components/children/ChildInfoTable';
import { ChildProfileHistory } from '@/components/children/ChildProfileHistory';
import { canActivateParent, canRecordMeasurement, canViewParentAccounts } from '@/utils/children/childrenPermissions';
import { SMS_STATUS } from '@/models/children/childrenConstants';
import { AllergyStateBadge, ParentAccountBadge, SmsStatusBadge } from '@/components/children/ChildBadges';
import { childrenCrumbs } from '@/utils/children/breadcrumbs';
import { plannedAdmissionNotice } from '@/utils/children/childrenHelpers';
import { hasScheduledTransfer, isAwaitingStart, isNotStarted, notStartedLabel, scheduledTransferLabel } from '@/utils/children/startDate';
import { sameId } from '@/services/http/idStrings';
import { CancelScheduledLeaveModal } from '@/components/children/CancelScheduledLeaveModal';
import { CancelAdmissionModal } from '@/components/children/CancelAdmissionModal';
import '@/styles/modules/children.css';

const missing = <span className="muted">Chưa có thông tin</span>;

// Tổng quan hiện đủ thông tin bằng card; tab chỉ tách phần lịch sử
const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'placements', label: 'Lịch sử xếp lớp' },
  { key: 'history', label: 'Lịch sử sửa hồ sơ' },
];

export default function ChildProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  // Năm đã kết thúc hoặc năm sắp diễn ra chưa tới ngày mở chuẩn bị (CFG-YR-01, CHD-12): hồ sơ chỉ xem
  const yearLocked = useChildYearLock();
  const { schoolYears } = useSchoolYear();
  const { detail, loading, error, reload } = useChildDetail(id);
  const child = detail?.child;
  const md = useMasterData(child?.plannedAdmission?.schoolYearId ?? null);
  const crumbs = childrenCrumbs(child?.fullName || 'Hồ sơ trẻ');
  const [tab, setTab] = useState('overview');
  const [cancelingLeave, setCancelingLeave] = useState(false);
  const [cancelingAdmission, setCancelingAdmission] = useState(false);

  if (loading)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <LoadingState />
      </div>
    );
  if (error || !child)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <ChildAccessState error={error} onRetry={reload} />
      </div>
    );

  const { cls, declaration, placements } = detail;
  // BE trả id số của năm (beId), dữ liệu mẫu dùng tên năm
  const classYearId = child.schoolYearId ?? child.schoolYear;
  const yearStart = schoolYears.find((y) => sameId(y.beId, classYearId) || sameId(y.id, classYearId))?.startDate;
  const profileUpdate = [...(child.history || [])]
    .reverse()
    .find(
      (item) => item.action === 'UPDATED_FROM_EXAM' || (item.changes || []).some((change) => String(change.field).startsWith('profile.')),
    );

  return (
    <div className="page">
      <Breadcrumb items={crumbs} />
      <div className="page__head">
        <div className="row gap-4">
          <ChildAvatar child={child} size="xl" />
          <div className="stack gap-1">
            <div className="row row--wrap gap-3">
              <h1 className="page__title">{child.fullName}</h1>
              {child.plannedAdmission ? (
                <PlannedAdmissionBadge size="lg" />
              ) : isAwaitingStart(child, yearStart) ? (
                <AwaitingStartBadge size="lg" />
              ) : (
                <ChildStatusBadge status={child.status} size="lg" />
              )}
            </div>
            <span className="muted">
              {child.code}
              {cls?.name ? ` · ${cls.name}` : ''}
            </span>
          </div>
        </div>
        <div className="row row--wrap gap-2">
          {/* Trẻ đã đăng ký năm sau xếp, đổi lớp ở Xếp lớp năm học mới (BE 2414), nên ẩn nút Xếp lớp (CHD-11) */}
          {!yearLocked && !child.plannedAdmission && canPlaceChild(child, user) && (
            <Link className="btn" to={`/children/placement?childId=${child.id}`}>
              <LayoutGrid size={16} /> {child.classId ? 'Chuyển lớp' : 'Xếp lớp'}
            </Link>
          )}
          {!yearLocked && canOpenChildEdit(child, user) && (
            <Link className="btn btn--primary" to={`/children/${child.id}/edit`}>
              <Pencil size={16} /> {canEditChild(child, user) ? 'Sửa hồ sơ' : 'Đề xuất sửa hồ sơ'}
            </Link>
          )}
        </div>
      </div>

      <YearLockedNotice action="Sửa hồ sơ, xếp lớp" subject="hồ sơ trẻ" />
      {child.plannedAdmission && (
        <div className="alert alert--info mb-16" role="status">
          <CalendarClock size={18} />
          <div className="row row--wrap gap-3">
            <span>{plannedAdmissionNotice(child.plannedAdmission)}</span>
            {/* Hủy nhập học được cả khi năm sắp diễn ra còn chỉ xem (user chốt 2026-12-18) */}
            {canCancelAdmission(child, user) && (
              <Button size="sm" variant="danger" onClick={() => setCancelingAdmission(true)}>
                Hủy nhập học
              </Button>
            )}
          </div>
        </div>
      )}
      {/* G94-180/CHD-03: có lịch nghỉ thì trẻ vẫn đang học; hủy lịch cùng quyền với "Cho nghỉ học" */}
      {child.scheduledLeaveOn && (
        <div className="alert alert--info mb-16" role="status">
          <CalendarClock size={18} />
          <div className="row row--wrap gap-3">
            <span>
              Lịch nghỉ học: từ {formatDate(child.scheduledLeaveOn)}
              {child.scheduledLeaveReason ? <> · Lý do: {child.scheduledLeaveReason}</> : null}
            </span>
            {!yearLocked && canWithdrawChild(child, user) && (
              <Button size="sm" onClick={() => setCancelingLeave(true)}>
                Hủy lịch nghỉ
              </Button>
            )}
          </div>
        </div>
      )}
      {child.status === CHILD_STATUS.PENDING_PLACEMENT && !child.plannedAdmission && (
        <div className="alert alert--warning mb-16">
          <AlertTriangle size={18} />
          <div>Trẻ chưa được xếp lớp nên việc tiếp nhận chưa hoàn tất.</div>
        </div>
      )}
      {child.status === CHILD_STATUS.LEFT && (
        <div className="alert alert--warning mb-16">
          Trẻ đã nghỉ học{child.leftAt ? ` từ ${formatDate(child.leftAt)}` : ''}
          {child.leftReason ? ` · ${child.leftReason}` : ''}. Hồ sơ được giữ để tra cứu, không chỉnh sửa.
        </div>
      )}

      <Tabs className="mb-16" items={TABS} value={tab} onChange={setTab} ariaLabel="Phần hồ sơ" />

      {tab === 'overview' && (
        <div className="detail-layout" role="tabpanel">
          <div className="detail-layout__main">
            <section className="card">
              <div className="card__header">
                <h2 className="card__title">Thông tin của trẻ</h2>
              </div>
              <div className="card__body">
                <ChildInfoTable
                  label="Thông tin của trẻ"
                  rows={[
                    ['Mã trẻ', child.code],
                    [
                      'Ngày sinh',
                      child.dateOfBirth ? (
                        <>
                          {formatDate(child.dateOfBirth)} <span className="muted">({ageLabel(child.dateOfBirth)})</span>
                        </>
                      ) : (
                        missing
                      ),
                    ],
                    ['Giới tính', GENDER_LABELS[child.gender] || missing],
                    ['Ngày tiếp nhận', child.enrolledAt ? formatDate(child.enrolledAt) : missing],
                    // G94-180/CHD-14: ngày bắt đầu đi học chọn khi tiếp nhận / mở lại hồ sơ (hồ sơ cũ không có)
                    ['Ngày bắt đầu đi học', child.startDate ? formatDate(child.startDate) : missing],
                    [
                      'Dị ứng đã xác nhận',
                      child.mealRegistered === false ? (
                        // CHD-13: không báo ăn thì không khai dị ứng
                        <span className="muted">Không báo ăn</span>
                      ) : child.allergies?.length ? (
                        <span className="row row--wrap gap-1-5">
                          {child.allergies.map((a) => (
                            <span key={a} className="chip chip--red">
                              {a}
                            </span>
                          ))}
                        </span>
                      ) : declaration?.allergies?.state ? (
                        <AllergyStateBadge status={declaration.allergies.state} />
                      ) : (
                        <span className="muted">Chưa có khai báo</span>
                      ),
                    ],
                  ]}
                />
              </div>
            </section>
            <section className="card">
              <div className="card__header">
                <h2 className="card__title">Thông tin hành chính</h2>
              </div>
              <div className="card__body">
                <ChildProfileSummary profile={child.profile} />
                {profileUpdate && (
                  <p className="muted text-xs mt-8">
                    Cập nhật gần nhất: {profileUpdate.action === 'UPDATED_FROM_EXAM' ? profileUpdate.note : 'Sửa hồ sơ'} ·{' '}
                    {profileUpdate.userName || md.userById(profileUpdate.userId)?.fullName || '—'} · {formatDateTime(profileUpdate.at)}
                  </p>
                )}
              </div>
            </section>
            <section className="card">
              <div className="card__header row row--between">
                <h2 className="card__title">Phụ huynh / người giám hộ</h2>
                {!yearLocked && canActivateParent(child, user) && (
                  <Link className="btn btn--sm" to={`/children/activation?childId=${child.id}`}>
                    <KeyRound size={15} /> Tài khoản phụ huynh
                  </Link>
                )}
              </div>
              {child.guardians.length === 0 ? (
                <EmptyState
                  title="Chưa có thông tin phụ huynh"
                  description="Thêm phụ huynh ở màn Sửa hồ sơ để nhà trường liên hệ khi cần."
                />
              ) : (
                <div className="table-wrap tr-table-flat">
                  <table className="table table--grid">
                    <thead>
                      <tr>
                        <th>Họ và tên</th>
                        <th>Quan hệ</th>
                        <th>Số điện thoại</th>
                        <th>Số CCCD</th>
                        <th>Email</th>
                        {canViewParentAccounts(user) && <th className="center">Tài khoản</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {child.guardians.map((g) => (
                        <tr key={`${g.phone}${g.fullName}`}>
                          <td>
                            <span className="row gap-3 fw-600">
                              <PortraitImage
                                source={g.photoUrl}
                                alt={`Ảnh của ${g.fullName}`}
                                className="avatar avatar--lg avatar--photo"
                              />
                              {g.fullName}
                            </span>
                          </td>
                          <td>{g.relation}</td>
                          <td className="nowrap">{g.phone ? <a href={`tel:${g.phone}`}>{g.phone}</a> : missing}</td>
                          <td className="nowrap">{g.idNumber || missing}</td>
                          <td>{g.email || missing}</td>
                          {canViewParentAccounts(user) && (
                            <td className="center">
                              <ParentAccountBadge status={g.accountStatus} />
                              {g.smsStatus === SMS_STATUS.FAILED && (
                                <div className="mt-8">
                                  <SmsStatusBadge status={SMS_STATUS.FAILED} />
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
          <aside className="detail-layout__aside">
            <section className="card">
              <div className="card__header">
                <h2 className="card__title">Lớp & năm học</h2>
              </div>
              <div className="card__body">
                <ChildInfoTable
                  label="Lớp và năm học"
                  rows={[
                    ['Điểm trường', md.campusById(child.campusId)?.name || missing],
                    // BE: tên năm học, nhóm tuổi, giáo viên do adapter thêm (cls.*Name); mock: tra danh mục mẫu
                    ['Năm học', cls?.schoolYearName || cls?.schoolYear || missing],
                    ['Nhóm tuổi', cls?.ageGroupName || ageGroupById(cls?.ageGroupId)?.name || missing],
                    [
                      'Lớp',
                      cls?.name ? (
                        <span className="stack gap-0">
                          <span>
                            <span className="fw-600">{cls.name}</span>
                            {isNotStarted(child) && <span className="muted"> ({notStartedLabel(child)})</span>}
                          </span>
                          {hasScheduledTransfer(child) && <span className="text-sm">{scheduledTransferLabel(child)}</span>}
                        </span>
                      ) : (
                        <span className="muted">Chưa xếp lớp</span>
                      ),
                    ],
                    ['Giáo viên chủ nhiệm', cls?.homeroomTeacherName || md.userById(cls?.homeroomTeacherId)?.fullName || missing],
                  ]}
                />
              </div>
            </section>
            <section className="card">
              <div className="card__header">
                <h2 className="card__title">Sức khỏe & theo dõi</h2>
                {!yearLocked && canRecordMeasurement(child, user, cls) && (
                  <Link className="btn btn--sm" to={`/children/${child.id}/health/new`}>
                    Nhập số đo
                  </Link>
                )}
              </div>
              <div className="card__body tr-quicklinks tr-quicklinks--list">
                {[
                  {
                    to: `/children/${child.id}/health`,
                    icon: HeartPulse,
                    title: 'Sổ sức khỏe',
                  },
                  {
                    to: `/children/health-trends?childId=${child.id}`,
                    icon: LineChart,
                    title: 'Xu hướng sức khỏe',
                  },
                  {
                    to: `/children/${child.id}/health-declaration`,
                    icon: ClipboardList,
                    title: 'Khai báo ăn và sức khỏe',
                  },
                ].map(({ to, icon: Icon, title }) => (
                  <Link key={title} className="tr-quicklink" to={to}>
                    <span className="tr-quicklink__icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <span className="tr-quicklink__text">
                      <span className="fw-600">{title}</span>
                    </span>
                    <ChevronRight size={18} className="tr-quicklink__go" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
      {tab === 'placements' && (
        <div role="tabpanel">
          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Lịch sử xếp lớp</h2>
            </div>
            <div className="card__body">
              {placements.length === 0 ? (
                <EmptyState title="Chưa có thay đổi lớp" description="Mỗi lần xếp lớp hoặc chuyển lớp sẽ được ghi lại ở đây." />
              ) : (
                <ul className="history-list">
                  {placements.map((p) => (
                    <li key={p.id}>
                      <span className="history-list__dot" />
                      <div>
                        <div>
                          {p.fromClassName ? (
                            <>
                              Chuyển từ <b>{p.fromClassName}</b> sang <b>{p.toClassName}</b>
                            </>
                          ) : (
                            <>
                              Xếp vào <b>{p.toClassName}</b>
                            </>
                          )}
                          {/* G94-180/CHD-14: ngày vào lớp mới; lịch chưa tới ngày bị hủy / bị thay vẫn ghi lại */}
                          {p.effectiveFrom && <span> từ {formatDate(p.effectiveFrom)}</span>}
                          {p.cancelledAt && <span className="muted"> · Đã hủy lịch</span>}
                        </div>
                        <div className="muted text-sm">
                          {p.userName} · {formatDateTime(p.at)}
                          {p.reason ? ` · Lý do: ${p.reason}` : ''}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
      {tab === 'history' && (
        <div role="tabpanel">
          <ChildProfileHistory history={child.history} />
        </div>
      )}

      {cancelingLeave && (
        <CancelScheduledLeaveModal child={child} onClose={() => setCancelingLeave(false)} onDone={() => reload({ silent: true })} />
      )}
      {cancelingAdmission && (
        <CancelAdmissionModal child={child} onClose={() => setCancelingAdmission(false)} onDone={() => reload({ silent: true })} />
      )}

      <div className="page-actions">
        <Link className="btn" to="/children">
          <ArrowLeft size={16} /> Về danh sách trẻ
        </Link>
      </div>
    </div>
  );
}
