import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Flag, Mail, Search, ShieldAlert, Star, Trash2 } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { translateOrderOrListingStatus } from '../../i18n/translations';
import { AdminPagination, EmptyState, PageHeader, StatusBadge } from '../components/AdminUi';

type ModSubTab = 'dsa' | 'reports' | 'contact' | 'reviews' | 'logs';
const PAGE_SIZE = 15;

export const AdminModerationPage: React.FC = () => {
  const { lang, refreshBadges, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [subTab, setSubTab] = useState<ModSubTab>('dsa');
  const [dsaNotices, setDsaNotices] = useState<Array<Record<string, any>>>([]);
  const [reports, setReports] = useState<Array<Record<string, any>>>([]);
  const [contactMessages, setContactMessages] = useState<Array<Record<string, any>>>([]);
  const [reviews, setReviews] = useState<Array<Record<string, any>>>([]);
  const [logs, setLogs] = useState<Array<Record<string, any>>>([]);
  const [dsaNotes, setDsaNotes] = useState<Record<number, string>>({});
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewPage, setReviewPage] = useState(1);

  const loadAll = useCallback(async () => {
    try {
      const [repRes, revRes, logRes, contactRes] = await Promise.all([
        api<{ reports: any[]; dsaNotices: any[] }>('/api/admin/reports'),
        api<{ reviews: any[] }>('/api/admin/reviews'),
        api<{ logs: any[] }>('/api/admin/moderation-logs'),
        api<{ messages: any[] }>('/api/admin/contact-messages'),
      ]);
      setReports(repRes.reports || []);
      setDsaNotices(repRes.dsaNotices || []);
      setReviews(revRes.reviews || []);
      setLogs(logRes.logs || []);
      setContactMessages(contactRes.messages || []);
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
    const handler = () => loadAll();
    window.addEventListener('nomady:admin-refresh', handler);
    return () => window.removeEventListener('nomady:admin-refresh', handler);
  }, [loadAll]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return reviews.filter(
      (rv) => !q || `${rv.author_name} ${rv.author_email || ''} ${rv.comment}`.toLowerCase().includes(q)
    );
  }, [reviews, reviewSearch]);

  const pagedReviews = filteredReviews.slice((reviewPage - 1) * PAGE_SIZE, reviewPage * PAGE_SIZE);

  const openDsaCount = dsaNotices.filter((d) => d.status === 'open').length;
  const openRepCount = reports.filter((r) => r.status === 'open').length;
  const openContactCount = contactMessages.filter((m) => m.status === 'open').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? 'Moderacja, Zgłoszenia DSA i Opinie' : 'Moderation, EU DSA & Trust'}
        description={
          isPl
            ? 'Rozpatruj zgłoszenia DSA Art. 16, flagi społeczności, opinie oraz logi automatycznej ochrony.'
            : 'Resolve EU DSA Art. 16 notices, community flags, user reviews, and automated safety logs.'
        }
      />

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'dsa' as ModSubTab, label: `${isPl ? 'Zgłoszenia DSA' : 'EU DSA Notices'} (${openDsaCount}/${dsaNotices.length})` },
          { id: 'reports' as ModSubTab, label: `${isPl ? 'Zgłoszenia treści' : 'Community Reports'} (${openRepCount}/${reports.length})` },
          { id: 'contact' as ModSubTab, label: `${isPl ? 'Wiadomości kontaktowe' : 'Contact Inbox'} (${openContactCount}/${contactMessages.length})` },
          { id: 'reviews' as ModSubTab, label: `${isPl ? 'Moderacja opinii' : 'Reviews'} (${reviews.length})` },
          { id: 'logs' as ModSubTab, label: `${isPl ? 'Dziennik bezpieczeństwa' : 'Safety Logs'} (${logs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
              subTab === t.id
                ? 'bg-[#121419] text-white border-[#121419]'
                : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* EU DSA Art. 16 Notices */}
      {subTab === 'dsa' && (
        <div className="space-y-3">
          {dsaNotices.length === 0 ? (
            <EmptyState icon={Flag} title={isPl ? 'Brak zgłoszeń DSA' : 'No EU DSA Art. 16 notices'} />
          ) : (
            dsaNotices.map((dn) => (
              <div key={dn.id} className="p-4 rounded-xl bg-white border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">DSA-{dn.id}</span>
                      <StatusBadge status={dn.status} label={translateOrderOrListingStatus(dn.status, lang)} />
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-600">{dn.category}</span>
                    </div>
                    <div className="font-medium text-slate-800 break-all">{dn.target_url}</div>
                    <p className="text-slate-600">{dn.reason}</p>
                    <div className="text-slate-400">
                      {dn.reporter_name} ({dn.reporter_email}) · {dn.created_at}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api(`/api/admin/reports/dsa/${dn.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'resolved', admin_note: dsaNotes[dn.id] ?? dn.admin_note ?? '' }),
                          });
                          notify(isPl ? 'Zgłoszenie DSA rozwiązane.' : 'DSA notice resolved.');
                          await Promise.all([loadAll(), refreshBadges()]);
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2D6A4F] text-white font-bold"
                    >
                      {isPl ? 'Rozwiąż' : 'Resolve'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api(`/api/admin/reports/dsa/${dn.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'dismissed', admin_note: dsaNotes[dn.id] ?? dn.admin_note ?? '' }),
                          });
                          notify(isPl ? 'Zgłoszenie odrzucone.' : 'DSA notice dismissed.', 'info');
                          await Promise.all([loadAll(), refreshBadges()]);
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700"
                    >
                      {isPl ? 'Odrzuć' : 'Dismiss'}
                    </button>
                    <button
                      type="button"
                      aria-label={isPl ? `Usuń zgłoszenie DSA-${dn.id}` : `Delete DSA-${dn.id}`}
                      onClick={async () => {
                        if (!window.confirm(isPl ? `Usunąć zgłoszenie DSA-${dn.id}?` : `Delete DSA-${dn.id}?`)) return;
                        try {
                          await api(`/api/admin/reports/dsa/${dn.id}`, { method: 'DELETE' });
                          await Promise.all([loadAll(), refreshBadges()]);
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  value={dsaNotes[dn.id] ?? dn.admin_note ?? ''}
                  onChange={(e) => setDsaNotes((prev) => ({ ...prev, [dn.id]: e.target.value }))}
                  placeholder={isPl ? 'Notatka moderatora / uzasadnienie decyzji...' : 'Moderator note / statement of reasons...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                />
              </div>
            ))
          )}
        </div>
      )}

      {/* Community Reports */}
      {subTab === 'reports' && (
        <div className="space-y-2.5">
          {reports.length === 0 ? (
            <EmptyState icon={Flag} title={isPl ? 'Brak zgłoszeń społeczności' : 'No community reports'} />
          ) : (
            reports.map((rp) => (
              <div key={rp.id} className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{rp.target_type} #{rp.target_id}</span>
                    <StatusBadge status={rp.status} />
                  </div>
                  <div className="text-slate-700">{rp.reason}</div>
                  <div className="text-slate-400">
                    {isPl ? 'Zgłosił:' : 'Reported by:'} {rp.reporter_name} ({rp.reporter_email}) · {rp.created_at}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api(`/api/admin/reports/${rp.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'resolved' }),
                        });
                        await Promise.all([loadAll(), refreshBadges()]);
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2D6A4F] text-white font-bold"
                  >
                    {isPl ? 'Rozwiąż' : 'Resolve'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await api(`/api/admin/reports/${rp.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'dismissed' }),
                        });
                        await Promise.all([loadAll(), refreshBadges()]);
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700"
                  >
                    {isPl ? 'Odrzuć' : 'Dismiss'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(isPl ? 'Usunąć zgłoszenie?' : 'Delete report?')) return;
                      try {
                        await api(`/api/admin/reports/${rp.id}`, { method: 'DELETE' });
                        await Promise.all([loadAll(), refreshBadges()]);
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Contact Inbox */}
      {subTab === 'contact' && (
        <div className="space-y-3">
          {contactMessages.length === 0 ? (
            <EmptyState icon={Mail} title={isPl ? 'Brak wiadomości kontaktowych' : 'No contact messages yet'} />
          ) : (
            contactMessages.map((cm) => (
              <div key={cm.id} className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">MSG-{cm.id}</span>
                    <StatusBadge status={cm.status} label={translateOrderOrListingStatus(cm.status, lang)} />
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-600">{cm.topic}</span>
                    {cm.email_sent ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                        {isPl ? 'Wysłano SMTP' : 'SMTP sent'}
                      </span>
                    ) : null}
                  </div>
                  <div className="font-semibold text-slate-800">
                    {cm.name} ({cm.email})
                  </div>
                  <p className="text-slate-600 whitespace-pre-wrap">{cm.message}</p>
                  <div className="text-slate-400">{cm.created_at}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const nextStatus = cm.status === 'resolved' ? 'open' : 'resolved';
                      try {
                        await api(`/api/admin/contact-messages/${cm.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: nextStatus }),
                        });
                        notify(isPl ? 'Zaktualizowano status wiadomości.' : 'Contact message updated.');
                        await loadAll();
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2D6A4F] text-white font-bold"
                  >
                    {cm.status === 'resolved' ? (isPl ? 'Otwórz' : 'Reopen') : (isPl ? 'Rozwiąż' : 'Resolve')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(isPl ? `Usunąć wiadomość MSG-${cm.id}?` : `Delete MSG-${cm.id}?`)) return;
                      try {
                        await api(`/api/admin/contact-messages/${cm.id}`, { method: 'DELETE' });
                        notify(isPl ? 'Wiadomość usunięta.' : 'Contact message deleted.', 'info');
                        await loadAll();
                      } catch (err) {
                        notify((err as Error).message, 'err');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Reviews Moderation */}
      {subTab === 'reviews' && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-white border border-slate-200 relative max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-6 top-1/2 -translate-y-1/2" />
            <input
              value={reviewSearch}
              onChange={(e) => {
                setReviewSearch(e.target.value);
                setReviewPage(1);
              }}
              placeholder={isPl ? 'Filtruj opinie...' : 'Filter reviews by author or text...'}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
            />
          </div>

          {pagedReviews.length === 0 ? (
            <EmptyState icon={Star} title={isPl ? 'Brak opinii' : 'No reviews found'} />
          ) : (
            <div className="space-y-2">
              {pagedReviews.map((rv) => (
                <div key={rv.id} className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{rv.author_name}</span>
                      <span className="text-amber-600 font-bold">{rv.rating} ★</span>
                      <span className="text-[11px] text-slate-400">{rv.target_type} #{rv.target_id}</span>
                      <StatusBadge status={rv.status} />
                    </div>
                    <p className="text-slate-600">{rv.comment}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api(`/api/admin/reviews/${rv.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: rv.status === 'published' ? 'hidden' : 'published' }),
                          });
                          notify(isPl ? 'Status opinii zmieniony.' : 'Review visibility updated.');
                          await loadAll();
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {rv.status === 'published' ? (isPl ? 'Ukryj' : 'Hide') : (isPl ? 'Opublikuj' : 'Publish')}
                    </button>
                    <button
                      type="button"
                      aria-label={isPl ? 'Usuń opinię' : 'Delete review'}
                      onClick={async () => {
                        if (!window.confirm(isPl ? 'Trwale usunąć opinię?' : 'Permanently delete this review?')) return;
                        try {
                          await api(`/api/admin/reviews/${rv.id}`, { method: 'DELETE' });
                          notify(isPl ? 'Opinia usunięta.' : 'Review deleted.', 'info');
                          await loadAll();
                        } catch (err) {
                          notify((err as Error).message, 'err');
                        }
                      }}
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <AdminPagination page={reviewPage} pageSize={PAGE_SIZE} total={filteredReviews.length} lang={lang} onChange={setReviewPage} />
        </div>
      )}

      {/* Automated Safety Logs */}
      {subTab === 'logs' && (
        <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              {isPl ? 'Dziennik blokad moderacji' : 'Automated Trust & Safety Log'}
            </h2>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(isPl ? 'Wyczyścić dziennik moderacji?' : 'Clear all moderation logs?')) return;
                  try {
                    await api('/api/admin/moderation-logs', { method: 'DELETE' });
                    notify(isPl ? 'Dziennik wyczyszczony.' : 'Moderation logs cleared.', 'info');
                    await Promise.all([loadAll(), refreshBadges()]);
                  } catch (err) {
                    notify((err as Error).message, 'err');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-bold"
              >
                {isPl ? 'Wyczyść logi' : 'Clear Logs'}
              </button>
            )}
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">{isPl ? 'Brak zablokowanych prób.' : 'No blocked attempts logged.'}</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {logs.map((ml) => (
                <div key={ml.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-rose-600">
                      {ml.violation_type} · <span className="text-slate-900">{ml.action_type}</span>
                    </div>
                    <div className="text-slate-600 truncate">
                      {ml.detail} {ml.snippet ? `(${ml.snippet})` : ''}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">
                    {ml.user_email || ml.ip} · {String(ml.created_at).slice(0, 16)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
