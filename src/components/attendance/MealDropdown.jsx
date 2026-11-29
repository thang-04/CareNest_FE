import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Checkbox } from '@/components';
import { ChevronDown } from '@/components/ui/icons';
import { MEAL_SHORT, mealChoiceOf, mealChoiceOptions, toggleMeal, toggleNone } from '@/utils/attendance/mealChoice';

const GAP = 4;
const OFFSCREEN = { top: -9999, left: 0 };

/** Ô xổ xuống tích từng bữa: sessions = bữa còn được chọn, classSessions = mọi bữa của lớp. */
export function MealDropdown({ meals, sessions, classSessions, onChange, disabled, 'aria-label': label }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const panelRef = useRef(null);
  const summary = mealChoiceOptions(sessions).find((option) => option.value === mealChoiceOf(meals, sessions))?.label;
  const close = useCallback((focusButton = false) => {
    setOpen(false);
    if (focusButton) boxRef.current?.querySelector('button')?.focus();
  }, []);

  // Panel render ra body (position: fixed) để khung cuộn của bảng không cắt; không đủ chỗ phía dưới thì lật lên
  const place = useCallback(() => {
    const panel = panelRef.current;
    const box = boxRef.current;
    if (!panel || !box) return;
    const b = box.getBoundingClientRect();
    const h = panel.offsetHeight;
    const top = b.bottom + GAP + h <= window.innerHeight ? b.bottom + GAP : Math.max(GAP, b.top - GAP - h);
    const left = Math.max(GAP, Math.min(b.left, window.innerWidth - panel.offsetWidth - GAP));
    Object.assign(panel.style, { top: `${top}px`, left: `${left}px`, minWidth: `${b.width}px` });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    panelRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(true);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, close, place]);

  return (
    <div ref={boxRef} className="dd-reception__meals">
      <Button
        className="dd-reception__meal-select"
        disabled={disabled}
        aria-label={`${label}. Đang chọn: ${summary}`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{summary}</span>
        <ChevronDown size={16} />
      </Button>
      {open &&
        !disabled &&
        createPortal(
          <div ref={panelRef} className="dd-reception__mealpanel" role="group" aria-label={label} style={OFFSCREEN}>
            {sessions.map((session) => (
              <label key={session} className="dd-reception__mealoption">
                <Checkbox checked={!!meals?.[session]} onChange={() => onChange(toggleMeal(meals, session, sessions, classSessions))} />
                {MEAL_SHORT[session]}
              </label>
            ))}
            <label className="dd-reception__mealoption dd-reception__mealoption--none">
              <Checkbox
                checked={!sessions.some((session) => meals?.[session])}
                onChange={() => onChange(toggleNone(meals, sessions, classSessions))}
              />
              Không ăn
            </label>
          </div>,
          document.body,
        )}
    </div>
  );
}
