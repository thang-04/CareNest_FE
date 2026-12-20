import { Breadcrumb, EmptyState, ErrorState, LoadingState } from '@/components';
import { Navigate, useSearchParams } from 'react-router-dom';
import { SchoolForecastWorkspace } from '@/components/kitchen/SchoolForecastWorkspace';
import { isIsoDate } from '@/utils/format';
import { addDays, mondayOf } from '@/utils/week';
import { FreshForecastDetail } from '@/components/kitchen/FreshForecastDetail';
import { FreshForecastList } from '@/components/kitchen/FreshForecastList';
import { useStockCampus } from '@/hooks/kitchen/useDryStock';
import { kitchenCrumbs, KITCHEN_PAGES } from '@/utils/kitchen/breadcrumbs';
import { ALL_CAMPUSES } from '@/models/kitchen/kitchenConstants';
import { forecastScopePath } from '@/utils/kitchen/forecastScope';
import '@/styles/modules/kitchen.css';

const VIEWS = { list: FreshForecastList, detail: FreshForecastDetail };

/**
 * Bản dự trù hàng tươi trên BE: `/kitchen/forecast` (mặc định màn Cả trường của tuần; `?campusId=` = danh sách bản của một cơ sở),
 * `/new` (chuyển sang màn Cả trường), `/:id` (xem, in, xóa). Dự trù luôn lập cho cả trường; số lượng do BE tính.
 */
export default function FreshForecastPage({ mode = 'list' }) {
  const [params] = useSearchParams();
  // Vào từ menu hoặc đường dẫn lập mới (chưa chọn cơ sở) ⇒ mở màn Cả trường, giữ tuần/ngày nếu link có gửi kèm
  if (mode === 'new' || (mode === 'list' && !params.get('scope') && !params.get('campusId'))) {
    const week = params.get('week');
    return <Navigate replace to={forecastScopePath(ALL_CAMPUSES, { week, date: params.get('date') || week })} />;
  }
  if (mode === 'list' && params.get('scope') === 'school') {
    const date = params.get('date');
    const week = params.get('week');
    if (!isIsoDate(date) || !isIsoDate(week) || mondayOf(week) !== week || date < week || date > addDays(week, 4)) {
      return <EmptyState title="Ngày dự trù không hợp lệ" description="Mở lại dự trù từ ngày đang xem trên màn Cân đối khẩu phần." />;
    }
    return <SchoolForecastWorkspace key={`${date}|${week}`} date={date} week={week} campusId={params.get('campusId') || ALL_CAMPUSES} />;
  }
  return <CampusForecastPage mode={mode} />;
}

function CampusForecastPage({ mode }) {
  const campus = useStockCampus();
  const View = VIEWS[mode] || FreshForecastList;

  if (campus.error || campus.loading || !campus.campusId) {
    let body = <LoadingState />;
    if (campus.error) body = <ErrorState error={campus.error} onRetry={campus.reload} />;
    else if (!campus.loading)
      body = <EmptyState title="Chưa có điểm trường" description="Tài khoản chưa được gán điểm trường để xem bản dự trù." />;
    return (
      <div className="page">
        <Breadcrumb items={kitchenCrumbs(KITCHEN_PAGES.forecast)} />
        {body}
      </div>
    );
  }
  return <View key={campus.campusId} campus={campus} />;
}
