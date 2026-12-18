import { ClipboardCheck, Layers, ListChecks, Star } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { usePendingApprovals } from '@/hooks/dashboard/useDashboard';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { Shortcuts } from '@/components/dashboard/DashboardWidgets';
import { ApprovalsWidget } from '@/components/dashboard/ApprovalsWidget';
import { ClassTodayPanel } from '@/components/dashboard/ClassTodayPanel';
import { ageGroupById } from '@/models/School';
import '@/styles/modules/dashboard.css';

/**
 * #13 Trang chủ Tổ trưởng — phương án A (plan 2026-11-13-home-day-rhythm): cùng khung lớp hôm nay + tiến độ 5 bước của lớp mình
 * (số cấp nhóm tuổi BE chưa mở cho tổ trưởng), cột phải là việc chờ tổ trưởng: kế hoạch giáo dục ngày chờ duyệt, kế hoạch chủ đề cần hoàn thiện.
 */
export default function TeamLeaderDashboard() {
  const { user } = useAuth();
  const approvals = usePendingApprovals();
  const group = ageGroupById(user.ageGroupId);
  const shortcuts = [
    {
      to: '/education/plan-reviews',
      label: <>Chờ duyệt {approvals.total > 0 && <span className="tab__count">{approvals.total}</span>}</>,
      icon: ListChecks,
    },
    { to: '/education/class', label: 'Kế hoạch chủ đề', icon: Layers },
    { to: '/attendance', label: 'Điểm danh & báo ăn', icon: ClipboardCheck },
    { to: '/assessment/daily', label: 'Đánh giá hằng ngày', icon: Star },
  ];
  return (
    <div className="page">
      <DashboardHeader subtitle={group ? `Tổ trưởng nhóm tuổi ${group.shortName}` : undefined} />
      <Shortcuts links={shortcuts} />
      <ClassTodayPanel aside={<ApprovalsWidget approvals={approvals} />} ageGroupId={user.ageGroupId} />
    </div>
  );
}
