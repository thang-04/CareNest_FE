import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { useClassPlanContext } from '@/components/education-plan/planUi';
import { PageHead, Notice } from '@/components/education-plan/eduUi';
import { LoadingState } from '@/components/ui/States';
import { StatusPage } from '@/components/ui/StatusPage';
import { LearningResourceViewer } from '@/components/education-plan/LearningResourceViewer';
import { DAY_SECTIONS, dayDraftFromWeek } from '@/models/education-plan/classPlan';
import { resourcesOf } from '@/models/education-plan/learningResources.mjs';
import { learningResourceService } from '@/services/education-plan/learningResourceService';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';
import { Button } from '@/components/ui/Button';
import { ArrowLeft, ArrowRight, BookOpen, Maximize, Minimize, Palette, Sun, Sunset } from '@/components/ui/icons';

// Mỗi mục một màu và biểu tượng để trẻ và cô nhận ra ngay đang ở hoạt động nào (Tiền 07/12/2026)
const SECTION_LOOK = {
  hoc: { icon: BookOpen, tone: 'info' },
  ngoai_troi: { icon: Sun, tone: 'success' },
  goc: { icon: Palette, tone: 'warning' },
  chieu: { icon: Sunset, tone: 'rose' },
};
const lookOf = (key) => SECTION_LOOK[key] || SECTION_LOOK.hoc;
// Bỏ số thứ tự "1. " ở nhãn mục: số đã có ở hàng chấm tiến trình
const plainLabel = (label) => label.replace(/^\d+\.\s*/, '');

export default function TeachingPresentationPage() {
  const { classId, themeId } = useParams();
  const [query] = useSearchParams();
  return <Presentation key={`${classId}/${themeId}/${query.get('date')}/${query.get('plan') || ''}`} />;
}

/**
 * Trình chiếu chỉ cần tên hoạt động (từ kế hoạch tuần, như ô "Hoạt động chính/kết hợp" của trang soạn) và tên các bước
 * tiến hành; không hiện mục đích yêu cầu, việc của trẻ, ghi chú, mã MT (Tiền 07/12/2026).
 */
const activitiesOf = (dayContent, fromWeek) =>
  DAY_SECTIONS.map((s) => {
    const fw = fromWeek?.[s.key];
    return {
      key: s.key,
      label: s.label,
      text: (s.key === 'hoc' ? fw?.main || fw?.name : fw?.name)?.trim() || '',
      combined: s.key === 'hoc' ? fw?.combined?.trim() || '' : '',
      steps: (dayContent.sections?.[s.key]?.rows || []).map((r) => (r.title || r.name || '').trim()).filter(Boolean),
    };
  });

// Dạy học/trình chiếu chỉ theo một ngày (nghiệp vụ 12/11/2026); học liệu theo mục của kế hoạch giáo dục ngày (BE:EDU-81)
function Presentation() {
  const { classId, themeId } = useParams();
  const [query] = useSearchParams();
  const { user, dayPlans, weekPlans } = useEducationPlan();
  const ctx = useClassPlanContext(classId);
  const { cls, yearPlan } = ctx;
  const theme = yearPlan?.themes.find((t) => t.id === themeId);
  const weekKey = query.get('week');
  const date = query.get('date');
  const doc = dayPlans.find(
    (d) => d.classId === classId && d.yearPlanId === yearPlan?.id && d.themeId === themeId && d.weekStart === weekKey,
  );
  const dayContent = doc?.days?.find((d) => d.date === date);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);
  const stage = useRef(null);
  const [fullError, setFullError] = useState('');
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const sync = () => setIsFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const activities = useMemo(() => {
    if (!dayContent) return [];
    const week = weekPlans.find((w) => w.classId === classId && w.yearPlanId === yearPlan?.id && w.weekStart === weekKey && w.grid);
    const day = doc.days.findIndex((d) => d.date === date);
    return activitiesOf(dayContent, week && day >= 0 ? dayDraftFromWeek(week, day) : null);
  }, [dayContent, weekPlans, classId, yearPlan?.id, weekKey, doc, date]);
  useEffect(() => {
    if (!doc) return undefined;
    let alive = true;
    setLoading(true);
    learningResourceService
      .list(user, doc.id)
      .then((rows) => {
        if (alive) {
          setItems(rows);
          setError('');
        }
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [doc, user]);
  const safeIndex = Math.min(index, Math.max(0, activities.length - 1));
  const activity = activities[safeIndex];
  const media = activity ? resourcesOf(items, date, activity.key) : [];
  const chosen = media[Math.min(mediaIndex, Math.max(0, media.length - 1))] || null;
  const move = (delta) => {
    setIndex((i) => Math.max(0, Math.min(activities.length - 1, i + delta)));
    setMediaIndex(0);
  };
  useEffect(() => {
    const key = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,select,textarea,video,iframe,[contenteditable="true"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        move(e.key === 'ArrowRight' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities.length]);
  if (ctx.loading) return <LoadingState />;
  if (!cls || !theme) return <StatusPage kind="404" title="Không tìm thấy lớp hoặc chủ đề" />;
  const back = classPlanVersionPath(
    `/education/day-plans/${classId}${weekKey ? `?week=${weekKey}` : ''}`,
    ctx.superseded ? yearPlan.id : null,
  );
  if (!date || !doc || !dayContent)
    return (
      <div className="page ga-page ga-teaching">
        <PageHead title={theme.name} desc={cls.name} />
        <Notice tone="info">
          Dạy học theo từng ngày: mở trang Kế hoạch giáo dục ngày, chọn một ngày đã lưu rồi bấm "Dạy học ngày này".{' '}
          <Link to={back}>Quay lại kế hoạch</Link>
        </Notice>
      </div>
    );
  const go = (i) => {
    setIndex(i);
    setMediaIndex(0);
  };
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.current.requestFullscreen();
      setFullError('');
    } catch {
      setFullError('Trình duyệt chưa cho mở toàn màn hình. Bạn vẫn có thể dạy học trong trang này.');
    }
  };
  const look = lookOf(activity.key);
  const StageIcon = look.icon;
  return (
    <div className="page ga-page ga-teaching ga-class-editor ga-year-page" ref={stage}>
      <div className="ga-sticky-head">
        <PageHead title={theme.name} />
        <ResponsiveToolbar className="ga-year-toolbar" role="group" aria-label="Thao tác dạy học">
          <div className="ga-year-toolbar__group">
            <Link className="btn btn--sm btn--outline-primary" to={back}>
              Quay lại kế hoạch
            </Link>
          </div>
          <div className="ga-year-toolbar__group ga-year-toolbar__group--end">
            <Button size="sm" variant="outline-primary" icon={isFull ? Minimize : Maximize} onClick={toggleFull}>
              {isFull ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            </Button>
          </div>
        </ResponsiveToolbar>
      </div>
      <div className="ga-teaching-meta">
        {doc.status !== 'approved' && doc.status !== 'APPROVED' && (
          <Notice tone="info">Đây là bản chưa hoàn tất phê duyệt. Chế độ dạy học không thay đổi trạng thái hồ sơ.</Notice>
        )}
      </div>
      {fullError && <Notice>{fullError}</Notice>}
      <div className="ga-teaching-layout">
        <nav className="ga-teaching-nav" aria-label="Hoạt động dạy học">
          {activities.map((a, i) => {
            const { icon: Icon, tone } = lookOf(a.key);
            return (
              <Button
                key={a.key}
                className={`ga-teaching-activity ${i === safeIndex ? 'is-selected' : ''}`}
                data-tone={tone}
                aria-current={i === safeIndex ? 'step' : undefined}
                onClick={() => go(i)}
              >
                <span className="ga-teaching-icon" aria-hidden>
                  <Icon size={24} />
                </span>
                <span className="ga-teaching-mt">{plainLabel(a.label)}</span>
              </Button>
            );
          })}
        </nav>
        <section className="ga-teaching-stage" data-tone={look.tone} aria-label="Nội dung trình chiếu">
          <ol className="ga-teaching-steps" aria-label="Tiến trình hoạt động">
            {activities.map((a, i) => (
              <li key={a.key} className={i === safeIndex ? 'is-current' : i < safeIndex ? 'is-done' : ''} data-tone={lookOf(a.key).tone}>
                <span className="sr-only">
                  {a.label}
                  {i === safeIndex ? ' (đang dạy)' : ''}
                </span>
                <span aria-hidden>{i + 1}</span>
              </li>
            ))}
          </ol>
          <div className="ga-teaching-hero">
            <span className="ga-teaching-icon ga-teaching-icon--lg" aria-hidden>
              <StageIcon size={40} />
            </span>
            <div>
              <p className="ga-teaching-mt">{plainLabel(activity.label)}</p>
              <h1 className="ga-teaching-title">{activity.text || plainLabel(activity.label)}</h1>
              {activity.combined && <p className="ga-teaching-combined">Kết hợp: {activity.combined}</p>}
            </div>
          </div>
          {activity.steps.length > 0 && (
            <ol className="ga-teaching-flow" aria-label="Các bước tiến hành">
              {activity.steps.map((step, i) => (
                <li key={`${i}-${step}`}>
                  <span className="ga-teaching-flow__no" aria-hidden>
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}
          {error ? (
            <Notice>Chưa tải được học liệu: {error}</Notice>
          ) : loading ? (
            <p role="status">Đang tải danh sách học liệu…</p>
          ) : (
            <>
              {media.length > 1 && (
                <div className="ga-teaching-files" role="group" aria-label="Chọn học liệu">
                  {media.map((r, i) => (
                    <Button key={r.id} variant={chosen?.id === r.id ? 'primary' : 'ghost'} onClick={() => setMediaIndex(i)}>
                      {i + 1}. {r.fileName}
                    </Button>
                  ))}
                </div>
              )}
              <LearningResourceViewer key={chosen?.id || activity.key} user={user} docKey={doc.id} resource={chosen} />
            </>
          )}
          {/* Bám góc dưới phải trong khung trình chiếu (không đè chân trang), cỡ nút thường; toàn màn hình thì nút thoát nằm ở đây vì thanh đầu trang ẩn (Tiền 07/12/2026) */}
          <nav className="ga-teaching-controls" aria-label="Điều hướng hoạt động">
            {isFull && (
              <Button size="sm" icon={Minimize} onClick={toggleFull}>
                Thoát toàn màn hình
              </Button>
            )}
            <Button size="sm" icon={ArrowLeft} disabled={safeIndex === 0} onClick={() => move(-1)} title="Phím ←">
              Hoạt động trước
            </Button>
            <Button size="sm" variant="primary" disabled={safeIndex >= activities.length - 1} onClick={() => move(1)} title="Phím →">
              Hoạt động tiếp <ArrowRight size={15} aria-hidden />
            </Button>
          </nav>
        </section>
      </div>
    </div>
  );
}
