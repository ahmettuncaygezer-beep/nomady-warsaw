import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  triggerClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  ariaLabel?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  minMenuWidth?: number;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  searchable,
  searchPlaceholder = 'Search...',
  emptyText = 'No options found',
  triggerClassName = '',
  menuClassName = '',
  align = 'left',
  ariaLabel,
  disabled = false,
  icon,
  minMenuWidth = 220,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 220, maxHeight: 280, openUp: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showSearch = searchable ?? options.length >= 9;

  const selected = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.description && o.description.toLowerCase().includes(q)) ||
        o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const updatePosition = () => {
    const mobileNow = window.innerWidth < 640;
    setIsMobile(mobileNow);
    if (mobileNow) return;
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(vw - 16, Math.max(rect.width, minMenuWidth));
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(320, openUp ? spaceAbove : spaceBelow));
    const desiredLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(8, Math.min(desiredLeft, vw - width - 8));

    setCoords({
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? vh - rect.top + 6 : undefined,
      left,
      width,
      maxHeight,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    updatePosition();
    const selIdx = filtered.findIndex((o) => o.value === value);
    setActiveIdx(selIdx >= 0 ? selIdx : 0);
    if (showSearch && window.innerWidth >= 640) {
      setTimeout(() => searchRef.current?.focus(), 20);
    }

    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(filtered.length - 1, 0), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && document.activeElement !== triggerRef.current) {
        if (filtered[activeIdx]) {
          e.preventDefault();
          onChange(filtered[activeIdx].value);
          setOpen(false);
          triggerRef.current?.focus();
        }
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
  }, [open, filtered, activeIdx, onChange, showSearch, value]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-between gap-2 text-left transition focus:outline-none focus:ring-2 focus:ring-nomad-green/35 disabled:opacity-50 ${
          open ? 'ring-2 ring-nomad-green/30 border-nomad-green/50' : ''
        } ${triggerClassName || 'w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-white text-sm font-medium text-ink-primary hover:border-ink-primary/30'}`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {(selected?.icon || icon) && <span className="shrink-0">{selected?.icon || icon}</span>}
          <span className={`truncate ${selected ? 'text-ink-primary' : 'text-ink-muted'}`}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-150 ${open ? 'rotate-180 text-nomad-green' : ''}`}
        />
      </button>

      {open &&
        createPortal(
          isMobile ? (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className="fixed inset-0 z-[160] bg-black/50 backdrop-blur-[2px] flex items-end"
            >
              <div
                ref={menuRef}
                role="listbox"
                onClick={(e) => e.stopPropagation()}
                className={`w-full rounded-t-[28px] bg-white border-t border-surface-border shadow-cinema flex flex-col max-h-[78vh] pb-[max(0.75rem,env(safe-area-inset-bottom))] overflow-hidden ${menuClassName}`}
              >
                <div className="w-10 h-1 rounded-full bg-surface-border mx-auto mt-2.5 shrink-0" />
                <div className="flex items-center justify-between px-5 py-3 border-b border-surface-border shrink-0">
                  <span className="font-display font-bold text-base text-ink-primary truncate pr-3">
                    {ariaLabel || placeholder}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close selector"
                    className="w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {showSearch && (
                  <div className="px-4 py-2.5 border-b border-surface-border bg-surface-bg/70 shrink-0">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-surface-border">
                      <Search className="w-4 h-4 text-ink-muted shrink-0" />
                      <input
                        ref={searchRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setActiveIdx(0);
                        }}
                        placeholder={searchPlaceholder}
                        className="w-full bg-transparent text-base sm:text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="overflow-y-auto p-2.5 space-y-1">
                  {filtered.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-ink-muted">{emptyText}</div>
                  ) : (
                    filtered.map((opt) => {
                      const isSel = opt.value === value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={isSel}
                          onClick={() => {
                            onChange(opt.value);
                            setOpen(false);
                          }}
                          className={`w-full min-h-[46px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-left transition ${
                            isSel
                              ? 'bg-nomad-green/10 text-ink-primary font-bold'
                              : 'text-ink-secondary active:bg-surface-muted'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                            <div className="min-w-0">
                              <div className="text-sm font-semibold truncate text-ink-primary">{opt.label}</div>
                              {opt.description && (
                                <div className="text-xs text-ink-muted truncate">{opt.description}</div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {opt.badge && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-muted text-[10px] font-bold text-ink-secondary">
                                {opt.badge}
                              </span>
                            )}
                            {isSel && <Check className="w-4 h-4 text-nomad-green shrink-0" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={menuRef}
              role="listbox"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                width: coords.width,
                maxHeight: coords.maxHeight,
                zIndex: 160,
              }}
              className={`flex flex-col rounded-2xl bg-white border border-surface-border shadow-[0_20px_50px_rgba(20,19,17,0.18)] overflow-hidden ${menuClassName}`}
            >
              {showSearch && (
                <div className="p-2 border-b border-surface-border bg-surface-bg/70 shrink-0">
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-surface-border">
                    <Search className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <input
                      ref={searchRef}
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActiveIdx(0);
                      }}
                      placeholder={searchPlaceholder}
                      className="w-full bg-transparent text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="overflow-y-auto p-1.5 space-y-0.5">
                {filtered.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-ink-muted">{emptyText}</div>
                ) : (
                  filtered.map((opt, idx) => {
                    const isSel = opt.value === value;
                    const isActive = idx === activeIdx;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSel}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition ${
                          isSel
                            ? 'bg-nomad-green/10 text-ink-primary font-bold'
                            : isActive
                              ? 'bg-surface-bg text-ink-primary'
                              : 'text-ink-secondary hover:bg-surface-bg hover:text-ink-primary'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                          <div className="min-w-0">
                            <div className="text-xs sm:text-[13px] font-semibold truncate text-ink-primary">
                              {opt.label}
                            </div>
                            {opt.description && (
                              <div className="text-[11px] text-ink-muted truncate">{opt.description}</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {opt.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-surface-muted text-[10px] font-bold text-ink-secondary">
                              {opt.badge}
                            </span>
                          )}
                          {isSel && <Check className="w-4 h-4 text-nomad-green shrink-0" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ),
          document.body
        )}
    </>
  );
};
