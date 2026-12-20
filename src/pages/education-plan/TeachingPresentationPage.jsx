import { ResponsiveToolbar } from '@/components/ui/ResponsiveToolbar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { useClassPlanContext } from '@/components/education-plan/planUi';
import { PageHead, Notice } from '@/components/education-plan/eduUi';
import { LoadingState } from '@/components/ui/States';
import { StatusPage } from '@/components/ui/StatusPage';
import { LearningResourceViewer } from '@/components/education-plan/LearningResourceViewer';
import { dayDraftFromWeek } from '@/models/education-plan/classPlan';
import { teachingAccess, teachingSlides, teachingWeek } from '@/models/education-plan/teachingSlides.mjs';
import { TeachingNotes } from '@/components/education-plan/TeachingNotes';
import { learningResourceService } from '@/services/education-plan/learningResourceService';
import { teachingNavigation } from '@/components/education-plan/ClassPlanPicker';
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
export default function TeachingPresentationPage() {
  const { classId, themeId } = useParams();
  const [query] = useSearchParams();
  return <Presentation key={`${classId}/${themeId}/${query.get('date')}/${query.get('plan') || ''}`} />;
}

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
  const access = teachingAccess(doc, date, ctx.legacyDayAuthor);
  const dayContent = doc?.days?.find((d) => d.date === date);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const controls = useRef(null);
  const stage = useRef(null);
  const [fullError, setFullError] = useState('');
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const sync = () => setIsFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const { activities, slides } = useMemo(() => {
    if (!access.allowed || !dayContent) return { activities: [], slides: [] };
    const week = teachingWeek(doc, weekPlans);
    const day = doc.days.findIndex((d) => d.date === date);
    return teachingSlides(dayContent, week && day >= 0 ? dayDraftFromWeek(week, day) : null, items);
  }, [access.allowed, items, dayContent, weekPlans, doc, date]);
  useEffect(() => {
    if (!doc || !access.allowed) return undefined;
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
  }, [doc, user, access.allowed]);
  const safeIndex = Math.min(index, Math.max(0, slides.length - 1));
  const { activity, resource } = slides[safeIndex] || {};
  const go = (i) => {
    setIndex(i);
    setFullError('');
    setListOpen(false);
  };
  const move = (delta) => go(Math.min(slides.length - 1, Math.max(0, safeIndex + delta)));
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.current.requestFullscreen();
      setFullError('');
    } catch {
      setFullError('Trình duyệt chưa cho mở toàn màn hình. Bạn vẫn có thể dạy học trong trang này.');
    }
  };
  useEffect(() => {
    if (!activity) return;
    const bar = controls.current;
    let timer;
    const wake = () => {
      bar?.classList.remove('is-idle');
      clearTimeout(timer);
      if (isFull && !listOpen) timer = setTimeout(() => bar?.classList.add('is-idle'), 3200);
    };
    const key = (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.target.closest?.('input,textarea,select,[contenteditable],audio,video,.ga-document'))
        return;
      wake();
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        move(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key.toLowerCase() === 'f' && !e.repeat) toggleFull();
      else if (e.key === 'Escape') setListOpen(false);
      else if (e.code === 'Space' && !e.target.closest?.('button,a') && !e.repeat) {
        const player = stage.current?.querySelector('video,audio');
        if (player) {
          e.preventDefault();
          if (player.paused) player.play().catch(() => setFullError('Bấm nút phát trên học liệu để tiếp tục.'));
          else player.pause();
        }
      }
    };
    wake();
    window.addEventListener('keydown', key);
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  });
  if (ctx.loading) return <LoadingState />;
  if (!cls || !theme) return <StatusPage kind="404" title="Không tìm thấy lớp hoặc chủ đề" />;
  const { title, back } = teachingNavigation(
    classId,
    weekKey,
    date,
    doc?.days,
    ctx.superseded ? yearPlan.id : query.get('plan'),
    ctx.releaseId,
  );
  if (dayContent && !access.allowed) return <StatusPage kind="403" title="Chỉ người soạn kế hoạch ngày của lớp được mở trang Dạy học" />;
  if (!date || !doc || !dayContent)
    return (
      <div className="page ga-page ga-teaching">
        <PageHead title={title} desc={cls.name} />
        <Notice tone="info">
          Dạy học theo từng ngày: mở trang Kế hoạch giáo dục ngày, chọn một ngày đã lưu rồi bấm "Dạy học ngày này".{' '}
          <Link to={back}>Quay lại kế hoạch</Link>
        </Notice>
      </div>
    );
  if (loading) return <LoadingState />;
  if (!activity)
    return (
      <div className="page ga-page ga-teaching">
        <PageHead title={title} />
        <Notice>{error || 'Ngày này chưa có hoạt động để trình chiếu.'}</Notice>
        <Link to={back}>Quay lại kế hoạch</Link>
      </div>
    );
  const look = lookOf(activity.key);
  const StageIcon = look.icon;
  return (
    <div className="page ga-page ga-teaching ga-class-editor ga-year-page" ref={stage}>
      <div className="ga-sticky-head">
        <PageHead title={title} desc={access.preview ? 'Xem thử bản đã lưu · Chưa ban hành' : undefined} />
        <ResponsiveToolbar className="ga-year-toolbar" role="group" aria-label="Thao tác dạy học">
          <Link className="btn btn--sm btn--outline-primary" to={back}>
            Quay lại kế hoạch
          </Link>
          <Button variant="primary" size="sm" icon={Maximize} onClick={toggleFull}>
            Bắt đầu trình chiếu
          </Button>
        </ResponsiveToolbar>
      </div>
      {error && <Notice>Chưa tải được học liệu. {error}</Notice>}
      {fullError && <Notice>{fullError}</Notice>}
      <div className="ga-teaching-layout">
        {(!isFull || listOpen) && (
          <nav className="ga-teaching-nav" aria-label="Danh sách hoạt động">
            {activities.map((a) => {
              const { icon: Icon, tone } = lookOf(a.key);
              const selected = a.key === activity.key;
              return (
                <div key={a.key} data-tone={tone}>
                  <Button
                    className={selected ? 'is-selected' : ''}
                    aria-current={selected ? 'step' : undefined}
                    onClick={() => go(a.start)}
                    icon={Icon}
                  >
                    {a.label}
                  </Button>
                  {selected && a.media.length > 0 && (
                    <div className="ga-teaching-files">
                      {a.media.map((r, i) => (
                        <Button
                          key={r.id}
                          size="sm"
                          variant={safeIndex === a.start + i + 1 ? 'primary' : 'ghost'}
                          onClick={() => go(a.start + i + 1)}
                        >
                          {i + 1}. {r.title || r.fileName || 'Học liệu'}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        )}
        <section className="ga-teaching-stage" data-tone={look.tone} aria-label="Nội dung trình chiếu">
          <div className="ga-slide" key={resource?.id ?? activity.key}>
            {resource ? (
              <LearningResourceViewer presentation user={user} docKey={doc.id} resource={resource} />
            ) : (
              <div className="ga-slide-cover">
                <StageIcon size={52} aria-hidden />
                {(activity.text || activity.combined) && <strong>{activity.label}</strong>}
                <h1>{activity.text || activity.combined || activity.label}</h1>
                {activity.text && activity.combined && <p>{activity.combined}</p>}
                <p>{[theme.name, cls.name].filter(Boolean).join(' · ')}</p>
              </div>
            )}
          </div>
          <nav ref={controls} className="ga-teaching-controls" aria-label="Điều khiển trình chiếu">
            {isFull && (
              <Button size="sm" variant="ghost" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
                Danh sách
              </Button>
            )}
            <TeachingNotes
              activity={activity}
              activities={activities}
              section={dayContent.sections?.[activity.key]}
              classLabel={cls.name}
              themeName={theme.name}
              date={date}
              onGo={go}
              index={safeIndex}
              total={slides.length}
            />
            <Button size="sm" variant="ghost" icon={ArrowLeft} aria-label="Trang trước" disabled={!safeIndex} onClick={() => move(-1)} />
            <span aria-live="polite">
              {safeIndex + 1} / {slides.length}
            </span>
            <Button
              size="sm"
              variant="primary"
              icon={ArrowRight}
              aria-label="Trang tiếp"
              disabled={safeIndex === slides.length - 1}
              onClick={() => move(1)}
            />
            <Button
              size="sm"
              variant="ghost"
              icon={isFull ? Minimize : Maximize}
              aria-label={isFull ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
              onClick={toggleFull}
            />
          </nav>
        </section>
      </div>
    </div>
  );
}
