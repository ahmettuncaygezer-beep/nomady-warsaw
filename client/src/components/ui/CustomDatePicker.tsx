import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import type { Lang } from '../../types';

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const MONTHS_PL = [
  'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
  'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];
const MONTHS_SHORT_PL = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

const WEEKDAYS_EN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAYS_PL = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(y: number, m0: number, d: number): string {
  return `${y}-${pad2(m0 + 1)}-${pad2(d)}`;
}

function parseIsoDate(iso: string): { y: number; m0: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  return { y: Number(m[1]), m0: Number(m[2]) - 1, d: Number(m[3]) };
}

function addDaysIso(iso: string, days: number): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const dt = new Date(Date.UTC(p.y, p.m0, p.d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function formatDisplayDate(iso: string, lang: Lang): string {
  const p = parseIsoDate(iso);
  if (!p) return iso || '—';
  const months = lang === 'pl' ? MONTHS_SHORT_PL : MONTHS_SHORT_EN;
  return `${p.d} ${months[p.m0] || ''} ${p.y}`;
}

function buildMonthCells(year: number, month0: number): Array<{ iso: string; day: number; inMonth: boolean }> {
  const firstDay = new Date(Date.UTC(year, month0, 1));
  const mondayBasedStart = (firstDay.getUTCDay() + 6) % 7; // 0 = Monday ... 6 = Sunday
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, month0, 0)).getUTCDate();

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = mondayBasedStart - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevY = month0 === 0 ? year - 1 : year;
    const prevM = month0 === 0 ? 11 : month0 - 1;
    cells.push({ iso: toIsoDate(prevY, prevM, d), day: d, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: toIsoDate(year, month0, d), day: d, inMonth: true });
  }
  const trailing = Math.ceil(cells.length / 7) * 7 - cells.length;
  for (let d = 1; d <= trailing; d++) {
    const nextY = month0 === 11 ? year + 1 : year;
    const nextM = month0 === 11 ? 0 : month0 + 1;
    cells.push({ iso: toIsoDate(nextY, nextM, d), day: d, inMonth: false });
  }
  return cells;
}

interface RentalRangePickerProps {
  startDate: string;
  endDate: string;
  minDate: string;
  bookedRanges?: Array<{ rent_start: string; rent_end: string }>;
  onChange: (start: string, end: string) => void;
  lang: Lang;
}

export const RentalRangePicker: React.FC<RentalRangePickerProps> = ({
  startDate,
  endDate,
  minDate,
  bookedRanges = [],
  onChange,
  lang,
}) => {
  const [open, setOpen] = useState(false);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [rangeError, setRangeError] = useState('');
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));

  const fallbackIso = new Date().toISOString().slice(0, 10);
  const initialParsed = parseIsoDate(startDate) || parseIsoDate(minDate) || parseIsoDate(fallbackIso)!;
  const [viewYear, setViewYear] = useState(initialParsed.y);
  const [viewMonth0, setViewMonth0] = useState(initialParsed.m0);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 340,
    maxHeight: 440,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraftStart(startDate);
      setDraftEnd(endDate);
      setRangeError('');
      const p = parseIsoDate(startDate) || parseIsoDate(minDate);
      if (p) {
        setViewYear(p.y);
        setViewMonth0(p.m0);
      }
    }
  }, [open, startDate, endDate, minDate]);

  const isDateBooked = (iso: string) =>
    bookedRanges.some((b) => iso >= String(b.rent_start).slice(0, 10) && iso < String(b.rent_end).slice(0, 10));

  const rangeHitsBooked = (s: string, e: string) =>
    bookedRanges.some((b) => s < String(b.rent_end).slice(0, 10) && String(b.rent_start).slice(0, 10) < e);

  const updatePosition = () => {
    const mobileNow = window.innerWidth < 640;
    setIsMobile(mobileNow);
    if (mobileNow) return;
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(vw - 16, Math.max(rect.width, 336));
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 390 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(220, Math.min(460, openUp ? spaceAbove : spaceBelow));
    const left = Math.max(8, Math.min(rect.right - width, vw - width - 8));
    setCoords({
      top: openUp ? undefined : rect.bottom + 8,
      bottom: openUp ? vh - rect.top + 8 : undefined,
      left,
      width,
      maxHeight,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onReposition = () => updatePosition();
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  const prevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth0), [viewYear, viewMonth0]);
  const monthsFull = lang === 'pl' ? MONTHS_PL : MONTHS_EN;
  const weekdays = lang === 'pl' ? WEEKDAYS_PL : WEEKDAYS_EN;

  const daysCount = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const s = new Date(startDate).getTime();
    const e = new Date(endDate).getTime();
    return Math.max(1, Math.ceil((e - s) / 86400000));
  }, [startDate, endDate]);

  const handleDayClick = (iso: string) => {
    setRangeError('');
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(iso);
      setDraftEnd('');
      return;
    }
    if (iso <= draftStart) {
      setDraftStart(iso);
      setDraftEnd('');
      return;
    }
    if (rangeHitsBooked(draftStart, iso)) {
      setRangeError(
        lang === 'pl'
          ? 'Wybrany zakres zahacza o zajęty termin.'
          : 'Selected dates overlap an existing booking.'
      );
      setDraftStart(iso);
      setDraftEnd('');
      return;
    }
    setDraftEnd(iso);
    onChange(draftStart, iso);
    setOpen(false);
  };

  const applyPresetDays = (n: number) => {
    setRangeError('');
    const base = draftStart || startDate || minDate;
    const nextEnd = addDaysIso(base, n);
    if (rangeHitsBooked(base, nextEnd)) {
      setRangeError(
        lang === 'pl'
          ? 'Ten okres koliduje z istniejącą rezerwacją.'
          : 'Preset overlaps an existing booking.'
      );
      return;
    }
    setDraftStart(base);
    setDraftEnd(nextEnd);
    onChange(base, nextEnd);
    setOpen(false);
  };

  const effectiveEnd = draftEnd || (draftStart && hoverIso && hoverIso > draftStart ? hoverIso : '');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={`w-full rounded-2xl border bg-surface-bg hover:bg-white transition grid grid-cols-2 divide-x divide-surface-border text-left overflow-hidden ${
          open ? 'border-nomad-green ring-2 ring-nomad-green/25 bg-white' : 'border-surface-border'
        }`}
      >
        <div className="p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted flex items-center justify-between">
            <span>{lang === 'pl' ? 'DATA ODBIORU' : 'PICKUP DATE'}</span>
            <Calendar className="w-3 h-3 text-nomad-green" />
          </div>
          <div className="text-xs sm:text-sm font-bold text-ink-primary mt-0.5 truncate">
            {formatDisplayDate(startDate, lang)}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted flex items-center justify-between">
            <span>{lang === 'pl' ? 'DATA ZWROTU' : 'RETURN DATE'}</span>
            {daysCount > 0 && (
              <span className="text-[10px] font-extrabold text-nomad-emerald">
                {daysCount} {lang === 'pl' ? 'dni' : 'd'}
              </span>
            )}
          </div>
          <div className="text-xs sm:text-sm font-bold text-ink-primary mt-0.5 truncate">
            {formatDisplayDate(endDate, lang)}
          </div>
        </div>
      </button>

      {open &&
        createPortal(
          <div
            onMouseDown={(e) => {
              if (isMobile) e.stopPropagation();
            }}
            onClick={(e) => {
              if (isMobile) {
                e.stopPropagation();
                setOpen(false);
              }
            }}
            className={isMobile ? 'fixed inset-0 z-[160] bg-black/50 backdrop-blur-[2px] flex items-end' : ''}
          >
            <div
              ref={popRef}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={
                isMobile
                  ? undefined
                  : {
                      position: 'fixed',
                      top: coords.top,
                      bottom: coords.bottom,
                      left: coords.left,
                      width: coords.width,
                      maxHeight: coords.maxHeight,
                      zIndex: 160,
                    }
              }
              className={
                isMobile
                  ? 'w-full rounded-t-[28px] bg-white border-t border-surface-border shadow-cinema p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 max-h-[86vh] overflow-y-auto'
                  : 'rounded-3xl bg-white border border-surface-border shadow-[0_24px_60px_rgba(20,19,17,0.22)] p-4 space-y-3 overflow-y-auto'
              }
            >
              {isMobile && <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1" />}
              {/* Header & Month Navigation */}
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-nomad-green">
                  {draftStart && !draftEnd
                    ? lang === 'pl' ? 'Wybierz datę zwrotu' : 'Select return date'
                    : lang === 'pl' ? 'Okres wynajmu' : 'Rental dates'}
                </div>
                <div className="font-display font-bold text-base text-ink-primary">
                  {monthsFull[viewMonth0]} {viewYear}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="p-2 rounded-full hover:bg-surface-muted border border-surface-border text-ink-primary transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="p-2 rounded-full hover:bg-surface-muted border border-surface-border text-ink-primary transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Duration Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[3, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => applyPresetDays(d)}
                  className="px-2.5 py-1 rounded-full bg-surface-bg hover:bg-ink-primary hover:text-white border border-surface-border text-[11px] font-bold text-ink-secondary transition"
                >
                  {d} {lang === 'pl' ? 'dni' : 'days'}
                </button>
              ))}
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekdays.map((w) => (
                <div key={w} className="text-[11px] font-bold text-ink-muted py-1">
                  {w}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {cells.map((c) => {
                const disabledPast = c.iso < minDate;
                const booked = isDateBooked(c.iso);
                const disabled = disabledPast || booked || !c.inMonth;
                const isStart = c.iso === draftStart;
                const isEnd = c.iso === draftEnd;
                const inRange =
                  Boolean(draftStart && effectiveEnd && c.iso > draftStart && c.iso < effectiveEnd);

                return (
                  <button
                    key={c.iso}
                    type="button"
                    disabled={disabled}
                    onMouseEnter={() => {
                      if (!disabled && draftStart && !draftEnd) setHoverIso(c.iso);
                    }}
                    onMouseLeave={() => setHoverIso(null)}
                    onClick={() => handleDayClick(c.iso)}
                    className={`${isMobile ? 'h-10 text-sm' : 'h-9 text-xs'} font-semibold flex items-center justify-center transition ${
                      !c.inMonth
                        ? 'text-ink-muted/25 cursor-default'
                        : booked
                          ? 'text-ink-muted/40 line-through bg-surface-muted/50 rounded-lg cursor-not-allowed'
                          : disabledPast
                            ? 'text-ink-muted/35 cursor-not-allowed'
                            : isStart || isEnd
                              ? 'bg-ink-primary text-white rounded-full font-extrabold shadow-sm'
                              : inRange
                                ? 'bg-nomad-green/15 text-ink-primary rounded-none'
                                : 'text-ink-primary hover:bg-surface-muted rounded-full'
                    }`}
                  >
                    {c.day}
                  </button>
                );
              })}
            </div>

            {rangeError && (
              <div className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                {rangeError}
              </div>
            )}

            <div className="pt-2 border-t border-surface-border flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setDraftStart('');
                  setDraftEnd('');
                  setRangeError('');
                  onChange('', '');
                }}
                className="font-bold text-ink-secondary hover:text-ink-primary underline underline-offset-2"
              >
                {lang === 'pl' ? 'Wyczyść' : 'Reset'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!draftStart && !draftEnd) onChange('', '');
                  setOpen(false);
                }}
                className="px-4 py-1.5 rounded-full bg-ink-primary text-white font-bold hover:bg-cinema-elevated transition"
              >
                {lang === 'pl' ? 'Gotowe' : 'Done'}
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

interface CustomDateTimePickerProps {
  value: string;
  onChange: (val: string) => void;
  minDate?: string;
  lang: Lang;
  placeholder?: string;
  timeLabel?: string;
}

const TIME_SLOTS = Array.from({ length: 34 }, (_, idx) => {
  const totalMin = 7 * 60 + idx * 30;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${pad2(h)}:${pad2(m)}`;
});

export const CustomDateTimePicker: React.FC<CustomDateTimePickerProps> = ({
  value,
  onChange,
  minDate,
  lang,
  placeholder,
  timeLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  const todayIso = new Date().toISOString().slice(0, 10);
  const datePart = (value || '').slice(0, 10) || minDate || todayIso;
  const timePart = (value || '').slice(11, 16) || '18:00';

  const initP = parseIsoDate(datePart) || parseIsoDate(todayIso)!;
  const [viewYear, setViewYear] = useState(initP.y);
  const [viewMonth0, setViewMonth0] = useState(initP.m0);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 340,
    maxHeight: 440,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    const mobileNow = window.innerWidth < 640;
    setIsMobile(mobileNow);
    if (mobileNow) return;
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(vw - 16, Math.max(rect.width, 332));
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 380 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(220, Math.min(480, openUp ? spaceAbove : spaceBelow));
    const left = Math.max(8, Math.min(rect.left, vw - width - 8));
    setCoords({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? vh - rect.top + 6 : undefined,
      left,
      width,
      maxHeight,
    });
  };

  useEffect(() => {
    if (!open) return;
    const p = parseIsoDate(datePart);
    if (p) {
      setViewYear(p.y);
      setViewMonth0(p.m0);
    }
    updatePosition();
    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onReposition = () => updatePosition();
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth0), [viewYear, viewMonth0]);
  const monthsFull = lang === 'pl' ? MONTHS_PL : MONTHS_EN;
  const weekdays = lang === 'pl' ? WEEKDAYS_PL : WEEKDAYS_EN;

  const prevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-left flex items-center justify-between gap-2 transition ${
          open ? 'border-nomad-green ring-2 ring-nomad-green/25' : 'border-surface-border hover:border-ink-primary/30'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate text-xs sm:text-sm font-medium text-ink-primary">
          <Calendar className="w-4 h-4 text-nomad-green shrink-0" />
          <span className="truncate">
            {value ? `${formatDisplayDate(datePart, lang)} · ${timePart}` : placeholder || '—'}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-muted text-[11px] font-bold text-ink-secondary shrink-0">
          <Clock className="w-3 h-3" /> {timePart}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            onMouseDown={(e) => {
              if (isMobile) e.stopPropagation();
            }}
            onClick={(e) => {
              if (isMobile) {
                e.stopPropagation();
                setOpen(false);
              }
            }}
            className={isMobile ? 'fixed inset-0 z-[160] bg-black/50 backdrop-blur-[2px] flex items-end' : ''}
          >
            <div
              ref={popRef}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={
                isMobile
                  ? undefined
                  : {
                      position: 'fixed',
                      top: coords.top,
                      bottom: coords.bottom,
                      left: coords.left,
                      width: coords.width,
                      maxHeight: coords.maxHeight,
                      zIndex: 160,
                    }
              }
              className={
                isMobile
                  ? 'w-full rounded-t-[28px] bg-white border-t border-surface-border shadow-cinema p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 max-h-[86vh] overflow-y-auto'
                  : 'rounded-3xl bg-white border border-surface-border shadow-[0_24px_60px_rgba(20,19,17,0.22)] p-4 space-y-3 overflow-y-auto'
              }
            >
              {isMobile && <div className="w-10 h-1 rounded-full bg-surface-border mx-auto -mt-1" />}
              <div className="flex items-center justify-between">
              <div className="font-display font-bold text-sm text-ink-primary">
                {monthsFull[viewMonth0]} {viewYear}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="p-1.5 rounded-full hover:bg-surface-muted border border-surface-border"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="p-1.5 rounded-full hover:bg-surface-muted border border-surface-border"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-full hover:bg-surface-muted text-ink-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {weekdays.map((w) => (
                <div key={w} className="text-[10px] font-bold text-ink-muted">
                  {w}
                </div>
              ))}
              {cells.map((c) => {
                const disabled = !c.inMonth || (minDate ? c.iso < minDate : false);
                const isSel = c.iso === datePart;
                return (
                  <button
                    key={c.iso}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(`${c.iso}T${timePart}`)}
                    className={`${isMobile ? 'h-9' : 'h-8'} text-xs font-semibold rounded-full flex items-center justify-center transition ${
                      !c.inMonth
                        ? 'text-ink-muted/25 cursor-default'
                        : disabled
                          ? 'text-ink-muted/35 cursor-not-allowed'
                          : isSel
                            ? 'bg-ink-primary text-white font-bold'
                            : 'hover:bg-surface-muted text-ink-primary'
                    }`}
                  >
                    {c.day}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-surface-border">
              <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {timeLabel || (lang === 'pl' ? 'Godzina' : 'Time')}
              </div>
              <div className="grid grid-cols-4 gap-1.5 max-h-28 overflow-y-auto pr-1">
                {TIME_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onChange(`${datePart}T${slot}`)}
                    className={`py-1 rounded-lg text-xs font-bold border transition ${
                      slot === timePart
                        ? 'bg-nomad-green text-white border-nomad-green'
                        : 'bg-surface-bg border-surface-border text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-4 py-1.5 rounded-full bg-ink-primary text-white text-xs font-bold"
              >
                {lang === 'pl' ? 'Gotowe' : 'Done'}
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
