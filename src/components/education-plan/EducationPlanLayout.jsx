import { useEffect, useRef, useState } from 'react';
import { Outlet, useMatch, useSearchParams } from 'react-router-dom';
import { EducationPlanProvider, useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { EduStatusBadge } from '@/components/education-plan/eduUi';
import { DeadlineBadge, ExtendDeadlineAction } from '@/components/education-plan/DeadlineWidgets';
import { overdueClassTarget } from '@/models/education-plan/overdue.mjs';
import '@/styles/modules/education-plan.css';

/** Route wrapper: every /education page shares one data provider. */
export default function EducationPlanLayout() {
  const settings = useMatch('/education/settings');
  const curriculum = useMatch('/education/curriculum-sources');
  const reviews = useMatch('/education/plan-reviews');
  const [params] = useSearchParams();
  const reviewView = !!reviews || params.get('review') === '1';
  // Trang danh sách dạng bảng tự tải danh sách gọn có phân trang (edu-list-paging) ⇒ không tải cả gói tài liệu lớp
  // Trang của một lớp chỉ tải tài liệu (đủ nội dung) của lớp đó; trang khác chỉ cần lớp/nhân sự (Tiền 25/11/2026)
  const themePlans = useMatch('/education/theme-plans/:classId');
  const dayPlans = useMatch('/education/day-plans/:classId');
  const branches = useMatch('/education/branches/:classId');
  const branchIndex = useMatch('/education/branches');
  const classPage = useMatch('/education/class/:classId/*');
  const teaching = useMatch('/education/class/:classId/themes/:themeId/teach');
  const releaseKind = dayPlans || teaching ? 'dossier' : themePlans || classPage ? 'semester' : null;
  const themeDetail = useMatch('/education/class/:classId/themes/:themeId');
  const classId = (themePlans || dayPlans || branches || classPage)?.params?.classId ?? null;
  const lightDocs = classId == null;
  // Hiệu trưởng xem hồ sơ quá hạn của một lớp (mở từ Kế hoạch quá hạn): chỉ đọc. Giữ chế độ khi đi qua lại các trang lớp
  // (đường dẫn trong trang không mang ?overdue=1); rời trang lớp thì thoát
  const askedOverdue = classId != null && params.get('overdue') === '1';
  const [overdueMode, setOverdueMode] = useState(askedOverdue);
  useEffect(() => {
    if (askedOverdue) setOverdueMode(true);
    else if (classId == null) setOverdueMode(false);
  }, [askedOverdue, classId]);
  const overdueView = classId != null && (askedOverdue || overdueMode);
  const deadlineKind = dayPlans ? 'dossier' : themePlans || themeDetail ? 'semester' : null;
  // Hàng chờ duyệt, quá hạn tự tải danh sách của mình ⇒ không tải danh sách kế hoạch năm/tổ (size=200, 2 cấp)
  const overdue = useMatch('/education/overdue');
  const skipGoals = !!(reviews || overdue);
  // Bảng kế hoạch giáo dục: bấm chuột vào ô không tô khung; chỉ hiện khung ô đang nhập khi đi bằng phím Tab (Tiền 11/11/2026).
  // Đổi class thẳng trên DOM để không vẽ lại cả trang mỗi lần bấm chuột
  const scope = useRef(null);
  useEffect(() => {
    const set = (on) => scope.current?.classList.toggle('ga-keyboard-nav', on);
    const onKey = (event) => event.key === 'Tab' && set(true);
    const onPointer = () => set(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    // Tiêu đề bảng bám sát mép dưới thanh thao tác, kể cả khi thanh đổi chiều cao hoặc trang cuộn trong khung riêng.
    let barH = '';
    let toolbar = null;
    const measure = () => {
      const bar = scope.current?.querySelector('.ga-sticky-head > .ga-year-toolbar');
      if (bar !== toolbar) {
        if (toolbar) resize.unobserve(toolbar);
        if (bar) resize.observe(bar);
        toolbar = bar;
      }
      const next = `${bar?.getBoundingClientRect().height ?? 0}px`;
      if (next !== barH) scope.current?.style.setProperty('--ga-bar-h', (barH = next));
    };
    const resize = new ResizeObserver(measure);
    if (scope.current) resize.observe(scope.current);
    measure();
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
      resize.disconnect();
    };
  }, []);
  return (
    <EducationPlanProvider
      yearScoped={!settings && !curriculum}
      reviewView={reviewView}
      overdueView={overdueView}
      lightDocs={lightDocs}
      branchView={!!(branches || branchIndex) && !overdueView}
      classId={classId}
      skipGoals={skipGoals}
      releaseId={releaseKind ? params.get('release') : null}
      releaseKind={releaseKind}
      releasePlanId={params.get('plan')}
    >
      <div ref={scope} className="ga-edu">
        {/* Tách nút Mở hạn khỏi fieldset để nội dung hồ sơ lớp vẫn chỉ đọc. */}
        {overdueView ? (
          <>
            {askedOverdue && deadlineKind && <OverdueClassDeadline kind={deadlineKind} classId={classId} params={params} />}
            {/* Trang ngày khóa phần soạn trong WeekPlanInner, giữ các tab xem hồ sơ hoạt động. */}
            <fieldset disabled={!(dayPlans && (params.get('week') || params.get('theme')))} className="ga-overdue-fieldset">
              <Outlet />
            </fieldset>
          </>
        ) : (
          <Outlet />
        )}
      </div>
    </EducationPlanProvider>
  );
}

function OverdueClassDeadline({ kind, classId, params }) {
  const { user, schoolYearId, semesterPackages, themeDossiers, actOnClassDoc } = useEducationPlan();
  const doc = overdueClassTarget(kind === 'semester' ? semesterPackages : themeDossiers, {
    docKey: params.get('deadlineDoc'),
    classId,
    planId: params.get('plan'),
    semesterNo: kind === 'semester' ? params.get('hk') : null,
    themeId: kind === 'dossier' ? params.get('theme') : null,
  });
  if (!doc) return null;

  return (
    <div className="ga-sticky-head ga-overdue-detail-actions">
      <div className="ga-year-toolbar" role="group" aria-label="Thao tác kế hoạch quá hạn">
        <div className="ga-year-toolbar__group">
          <EduStatusBadge status={doc.status} doc={doc} />
          <DeadlineBadge doc={doc} />
        </div>
        <div className="ga-year-toolbar__group ga-year-toolbar__group--end">
          <ExtendDeadlineAction
            key={JSON.stringify([user.id, schoolYearId, kind, classId, doc.yearPlanId, doc.id])}
            title={kind === 'semester' ? `Mở hạn: Kế hoạch giáo dục chủ đề học kỳ ${doc.semesterNo}` : 'Mở hạn: Kế hoạch giáo dục ngày'}
            canExtend={doc.canExtend}
            extensionBefore={doc.extensionBefore}
            onExtend={async (input) => {
              let failure;
              const saved = await actOnClassDoc(kind, doc.id, { action: 'extend', ...input }, user, {
                version: doc.version,
                onError: (err) => (failure = err),
              });
              if (!saved) throw failure || new Error('Không mở hạn được');
            }}
          />
        </div>
      </div>
    </div>
  );
}
