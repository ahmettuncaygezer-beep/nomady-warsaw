import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Lang } from '../../types';

export const AdminModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-2xl', footer, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[140] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export const AdminPagination: React.FC<{
  page: number;
  pageSize?: number;
  total: number;
  lang: Lang;
  onChange: (next: number) => void;
}> = ({ page, pageSize = 15, total, lang, onChange }) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="flex items-center justify-between pt-3 text-xs text-slate-500">
      <span>
        {lang === 'pl'
          ? `Strona ${page} z ${totalPages} · ${total} pozycji`
          : `Page ${page} of ${totalPages} · ${total} items`}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {lang === 'pl' ? 'Poprzednia' : 'Prev'}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
        >
          {lang === 'pl' ? 'Następna' : 'Next'}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

const TONE_MAP: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  released: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  released_to_seller: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  confirmed: 'bg-sky-50 text-sky-700 border-sky-200',
  held_in_escrow: 'bg-emerald-50 text-[#1F6B4E] border-emerald-200',
  held_awaiting_seller_payout: 'bg-amber-50 text-amber-700 border-amber-200',
  awaiting_seller_onboarding: 'bg-amber-50 text-amber-700 border-amber-200',
  awaiting_payment: 'bg-amber-50 text-amber-700 border-amber-200',
  awaiting_seller_approval: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  open: 'bg-amber-50 text-amber-700 border-amber-200',
  hidden: 'bg-slate-100 text-slate-600 border-slate-200',
  draft: 'bg-slate-100 text-slate-600 border-slate-200',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
  pay_on_handover: 'bg-slate-100 text-slate-600 border-slate-200',
  cash_direct: 'bg-slate-100 text-slate-600 border-slate-200',
  not_funded: 'bg-slate-100 text-slate-600 border-slate-200',
  sold: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  admin: 'bg-emerald-50 text-[#1F6B4E] border-emerald-200',
  suspended: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  disputed: 'bg-red-50 text-red-700 border-red-200',
  disputed_held: 'bg-red-50 text-red-700 border-red-200',
  frozen: 'bg-red-50 text-red-700 border-red-200',
  refunded: 'bg-purple-50 text-purple-700 border-purple-200',
};

export const StatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const cls = TONE_MAP[status.toLowerCase()] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${cls}`}>
      {label || status}
    </span>
  );
};

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  accent?: 'default' | 'green' | 'coral' | 'emerald' | 'amber' | 'rose';
}> = ({ label, value, hint, icon: Icon, accent = 'default' }) => {
  const iconCls =
    accent === 'green' || accent === 'coral'
      ? 'bg-emerald-50 text-[#1F6B4E]'
      : accent === 'rose'
        ? 'bg-rose-50 text-rose-600'
        : accent === 'emerald'
          ? 'bg-emerald-50 text-[#2D6A4F]'
          : accent === 'amber'
            ? 'bg-amber-50 text-[#B58342]'
            : 'bg-slate-100 text-slate-700';

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-2 sm:gap-3">
      <div className="min-w-0">
        <div className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 leading-tight">{label}</div>
        <div className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 mt-1 tracking-tight whitespace-nowrap">{value}</div>
        {hint && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{hint}</div>}
      </div>
      {Icon && (
        <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 ${iconCls}`}>
          <Icon className="w-4 h-4" />
        </div>
      )}
    </div>
  );
};

export const PageHeader: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ title, description, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
    <div>
      <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
      {description && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
}> = ({ title, description, icon: Icon }) => (
  <div className="p-10 rounded-xl bg-white border border-slate-200 text-center space-y-2">
    {Icon && <Icon className="w-8 h-8 text-slate-300 mx-auto" />}
    <div className="text-sm font-bold text-slate-700">{title}</div>
    {description && <p className="text-xs text-slate-500 max-w-md mx-auto">{description}</p>}
  </div>
);
