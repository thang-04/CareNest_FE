import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck } from '@/components/ui/icons';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { DevelopmentProfileView } from '@/components/assessment/DevelopmentProfileView';
import { evaluationPath } from '@/utils/assessment/assessmentPeriods';
import { assessmentCrumbs, SECTIONS } from '@/utils/assessment/breadcrumbs';
import { useAuth } from '@/contexts/AuthContext';
import { canOpenClassWorkPage } from '@/utils/bePermissions';
import { PERMISSIONS } from '@/models/bePermissions';
import '@/styles/modules/assessment.css';

/** #53 Child Development Profile (UC 4.8) – teacher / team leader of the child's class. */
export default function ChildDevelopmentProfilePage() {
  const { childId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  // Đánh giá hằng ngày là màn của GV, tổ trưởng: người khác không có nút và link ngày
  const classWork = canOpenClassWorkPage(user, PERMISSIONS.ASSESSMENT_VIEW);
  return (
    <div className="page">
      <Breadcrumb items={assessmentCrumbs(SECTIONS.children, 'Hồ sơ phát triển')} />
      <div className="page__head">
        <h1 className="page__title">Hồ sơ phát triển của trẻ</h1>
        {classWork && (
          <button className="btn dg-head-action" onClick={() => navigate('/assessment/daily')}>
            <ClipboardCheck size={16} /> Đánh giá hằng ngày
          </button>
        )}
      </div>
      <DevelopmentProfileView childId={childId} mode="profile" evaluationLink={evaluationPath} linkDays={classWork} />
      <div className="page-actions">
        <button className="btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Quay lại
        </button>
      </div>
    </div>
  );
}
