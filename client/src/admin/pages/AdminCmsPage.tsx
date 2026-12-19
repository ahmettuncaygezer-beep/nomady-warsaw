import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, Megaphone, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { PageHeader } from '../components/AdminUi';
import type { HandoverHub, SiteSettings } from '../../types';

type CmsSubTab = 'hero' | 'scenes' | 'legal' | 'hubs';

export const AdminCmsPage: React.FC = () => {
  const { lang, siteSettings, hubs, districts, refreshConfig, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [subTab, setSubTab] = useState<CmsSubTab>('hero');
  const [cms, setCms] = useState<SiteSettings | null>(siteSettings);
  const [hubDrafts, setHubDrafts] = useState<HandoverHub[]>(hubs);
  const [savingCms, setSavingCms] = useState(false);
  const [savingHubs, setSavingHubs] = useState(false);

  useEffect(() => {
    if (siteSettings) setCms(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (hubs.length) setHubDrafts(hubs);
  }, [hubs]);

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cms) return;
    setSavingCms(true);
    try {
      await api('/api/admin/site-settings', {
        method: 'PUT',
        body: JSON.stringify({ ...cms, chapters: (cms.chapters || []).slice(0, 4) }),
      });
      await refreshConfig();
      notify(isPl ? 'Ustawienia CMS zapisane na żywo.' : 'Site CMS settings published live.');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSavingCms(false);
    }
  };

  const handleSaveHubs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHubs(true);
    try {
      await api('/api/admin/handover-hubs', {
        method: 'PUT',
        body: JSON.stringify({ hubs: hubDrafts }),
      });
      await refreshConfig();
      notify(isPl ? 'Punkty odbioru zaktualizowane.' : 'Safe handover hubs updated.');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSavingHubs(false);
    }
  };

  const handleResetHubs = async () => {
    if (!window.confirm(isPl ? 'Przywrócić domyślne punkty odbioru w Warszawie?' : 'Reset handover hubs to Warsaw defaults?')) return;
    setSavingHubs(true);
    try {
      const res = await api<{ hubs: HandoverHub[] }>('/api/admin/handover-hubs/reset', { method: 'POST' });
      setHubDrafts(res.hubs || []);
      await refreshConfig();
      notify(isPl ? 'Przywrócono domyślne punkty.' : 'Default hubs restored.', 'info');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSavingHubs(false);
    }
  };

  if (!cms) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? 'CMS Strony Głównej, Prawa i Punkty Odbioru' : 'Site CMS, Legal Imprint & Handover Hubs'}
        description={
          isPl
            ? 'Edytuj komunikaty na żywo, teksty hero, 4 sceny strony głównej, dane spółki oraz punkty odbioru na mapie.'
            : 'Control the live announcement banner, hero copy, 4 showcase scenes, corporate legal fields, and safe handover hubs.'
        }
        actions={
          subTab !== 'hubs' ? (
            <button
              type="submit"
              form="admin-cms-form"
              disabled={savingCms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingCms ? '...' : (isPl ? 'Zapisz zmiany CMS' : 'Publish CMS Changes')}
            </button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'hero' as CmsSubTab, label: isPl ? 'Pasek i Hero' : 'Banner & Hero' },
          { id: 'scenes' as CmsSubTab, label: isPl ? '4 Sceny Strony Głównej' : '4 Homepage Scenes' },
          { id: 'legal' as CmsSubTab, label: isPl ? 'Prowizje i Dane Spółki' : 'Commerce & Legal Imprint' },
          { id: 'hubs' as CmsSubTab, label: `${isPl ? 'Punkty Odbioru' : 'Handover Hubs'} (${hubDrafts.length})` },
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

      {subTab !== 'hubs' ? (
        <form id="admin-cms-form" onSubmit={handleSaveCms} className="space-y-5 text-xs">
          {subTab === 'hero' && (
            <div className="space-y-5">
              {/* Announcement Banner */}
              <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-display font-bold text-sm text-slate-900 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#1F6B4E]" />
                    {isPl ? 'Pasek ogłoszeń na górze serwisu' : 'Top Site Announcement Banner'}
                  </div>
                  <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(cms.announcement_enabled)}
                      onChange={(e) => setCms({ ...cms, announcement_enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#1F6B4E]"
                    />
                    <span>{isPl ? 'Włączony' : 'Enabled'}</span>
                  </label>
                </div>

                {cms.announcement_enabled && (
                  <div className="px-4 py-2 rounded-lg bg-[#141311] text-white flex items-center gap-2 text-xs font-semibold">
                    <Megaphone className="w-3.5 h-3.5 text-[#B58342]" />
                    <span className="truncate">
                      {isPl ? (cms.announcement_pl || cms.announcement_en) : (cms.announcement_en || cms.announcement_pl)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <label className="flex flex-col justify-between h-full gap-1">
                    <span className="font-semibold text-slate-600 leading-tight">{isPl ? 'Tekst (EN)' : 'Banner Text (EN)'}</span>
                    <input
                      value={cms.announcement_en || ''}
                      onChange={(e) => setCms({ ...cms, announcement_en: e.target.value })}
                      className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
                    />
                  </label>
                  <label className="flex flex-col justify-between h-full gap-1">
                    <span className="font-semibold text-slate-600 leading-tight">{isPl ? 'Tekst (PL)' : 'Banner Text (PL)'}</span>
                    <input
                      value={cms.announcement_pl || ''}
                      onChange={(e) => setCms({ ...cms, announcement_pl: e.target.value })}
                      className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
                    />
                  </label>
                </div>
              </div>

              {/* Hero Copy */}
              <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-4">
                <h2 className="font-display font-bold text-sm text-slate-900">
                  {isPl ? 'Sekcja Hero Strony Głównej' : 'Homepage Hero Copy'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Eyebrow (EN)</span>
                    <input value={cms.hero_eyebrow_en || ''} onChange={(e) => setCms({ ...cms, hero_eyebrow_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Eyebrow (PL)</span>
                    <input value={cms.hero_eyebrow_pl || ''} onChange={(e) => setCms({ ...cms, hero_eyebrow_pl: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Title (EN)</span>
                    <input value={cms.hero_title_en} onChange={(e) => setCms({ ...cms, hero_title_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Title (PL)</span>
                    <input value={cms.hero_title_pl} onChange={(e) => setCms({ ...cms, hero_title_pl: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Subtitle (EN)</span>
                    <textarea rows={3} value={cms.hero_subtitle_en} onChange={(e) => setCms({ ...cms, hero_subtitle_en: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-600">Hero Subtitle (PL)</span>
                    <textarea rows={3} value={cms.hero_subtitle_pl} onChange={(e) => setCms({ ...cms, hero_subtitle_pl: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {subTab === 'scenes' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(cms.chapters || []).slice(0, 4).map((ch, idx) => (
                <div key={ch.id} className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1F6B4E]">
                    {isPl ? `Scena 0${ch.id}` : `Showcase Scene 0${ch.id}`}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={ch.eyebrow_en}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, eyebrow_en: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="Eyebrow (EN)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      value={ch.eyebrow_pl}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, eyebrow_pl: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="Eyebrow (PL)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      value={ch.title_en}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, title_en: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="Title (EN)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold"
                    />
                    <input
                      value={ch.title_pl}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, title_pl: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="Title (PL)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={ch.body_en}
                    onChange={(e) => {
                      const next = [...cms.chapters];
                      next[idx] = { ...ch, body_en: e.target.value };
                      setCms({ ...cms, chapters: next });
                    }}
                    placeholder="Body (EN)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                  <textarea
                    rows={2}
                    value={ch.body_pl}
                    onChange={(e) => {
                      const next = [...cms.chapters];
                      next[idx] = { ...ch, body_pl: e.target.value };
                      setCms({ ...cms, chapters: next });
                    }}
                    placeholder="Body (PL)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                  <div className="grid grid-cols-3 gap-2.5">
                    <input
                      value={ch.cta_en}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, cta_en: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="CTA (EN)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      value={ch.cta_pl}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, cta_pl: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="CTA (PL)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                    <input
                      value={ch.href}
                      onChange={(e) => {
                        const next = [...cms.chapters];
                        next[idx] = { ...ch, href: e.target.value };
                        setCms({ ...cms, chapters: next });
                      }}
                      placeholder="/marketplace"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {subTab === 'legal' && (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-white border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Prowizja platformy (%)' : 'Platform Commission (%)'}</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={20}
                    value={cms.commission_rate}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') return;
                      setCms({ ...cms, commission_rate: Number(raw) });
                    }}
                    className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
                  />
                </label>
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Kurs EUR (PLN za 1 EUR)' : 'EUR Exchange Rate (PLN per 1 EUR)'}</span>
                  <input
                    type="number"
                    step="0.05"
                    min={1}
                    max={20}
                    value={cms.eur_rate}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') return;
                      setCms({ ...cms, eur_rate: Number(raw) });
                    }}
                    className="w-full h-[34px] px-3 rounded-lg border border-slate-200"
                  />
                </label>
              </div>

              <div className="p-5 rounded-xl bg-white border border-slate-200 space-y-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-slate-900">
                    {isPl ? 'Dane Spółki i Pola Regulaminu' : 'Corporate Details & Legal Imprint'}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isPl
                      ? 'Puste pola rejestrowe wyświetlają się w Regulaminie jako „w trakcie rejestracji”.'
                      : 'Blank registry fields display as "in registration" in the legal pages until filled in.'}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  {[
                    { key: 'legal_name', label: isPl ? 'Nazwa spółki' : 'Company Name', ph: 'Nomady spółka z ograniczoną odpowiedzialnością' },
                    { key: 'terms_effective_date', label: isPl ? 'Data obowiązywania Regulaminu' : 'Terms Effective Date', ph: '2026-01-01' },
                    { key: 'legal_address', label: isPl ? 'Adres siedziby' : 'Registered Office Address', ph: 'Warsaw, Poland' },
                    { key: 'legal_court', label: isPl ? 'Sąd rejestrowy' : 'Registry Court', ph: '' },
                    { key: 'legal_krs', label: 'KRS', ph: '' },
                    { key: 'legal_nip', label: 'NIP', ph: '' },
                    { key: 'legal_regon', label: 'REGON', ph: '' },
                    { key: 'legal_capital', label: isPl ? 'Kapitał zakładowy' : 'Share Capital', ph: '' },
                    { key: 'legal_phone', label: isPl ? 'Telefon' : 'Phone', ph: '' },
                    { key: 'legal_email', label: isPl ? 'E-mail wsparcia' : 'Legal / Support Email', ph: 'info@thenomady.com' },
                    { key: 'dsa_email', label: isPl ? 'E-mail DSA' : 'DSA Contact Email', ph: 'info@thenomady.com' },
                    { key: 'contact_email', label: isPl ? 'E-mail kontaktowy (/contact)' : 'Contact Form Email (/contact)', ph: 'hello@thenomady.com' },
                    { key: 'partners_email', label: isPl ? 'E-mail dla partnerów' : 'Partnerships Email', ph: 'partners@thenomady.com' },
                    { key: 'support_hours', label: isPl ? 'Godziny odpowiedzi' : 'Support Hours', ph: 'Mon – Fri, 09:00 – 18:00 CET' },
                    { key: 'social_instagram', label: 'Instagram URL', ph: 'https://www.instagram.com/thenomady.pl/' },
                    { key: 'social_facebook', label: 'Facebook URL', ph: 'https://www.facebook.com/share/1dTUL1PSf6/?mibextid=wwXIfr' },
                    { key: 'payment_provider_name', label: isPl ? 'Dostawca płatności' : 'Payment Provider', ph: 'Stripe Technology Europe, Ltd.' },
                  ].map((f) => (
                    <label key={f.key} className="block space-y-1">
                      <span className="font-semibold text-slate-700">{f.label}</span>
                      <input
                        type={f.key.includes('email') ? 'email' : f.key.startsWith('social_') ? 'url' : 'text'}
                        value={String((cms as unknown as Record<string, unknown>)[f.key] || '')}
                        onChange={(e) => setCms({ ...cms, [f.key]: e.target.value })}
                        placeholder={f.ph}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </form>
      ) : (
        <form onSubmit={handleSaveHubs} className="space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-600">
              <MapPin className="w-4 h-4 text-[#1F6B4E]" />
              <span>
                {isPl
                  ? 'Punkty te pojawiają się na Żywej Mapie, w formularzu dodawania oferty i przy zamawianiu.'
                  : 'These safe handover points power the Live Map, Sell form, and Checkout picker.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetHubs}
                disabled={savingHubs}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isPl ? 'Przywróć domyślne' : 'Reset Defaults'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setHubDrafts((prev) => [
                    ...prev,
                    {
                      id: `hub-${Date.now().toString(36)}`,
                      name: '',
                      name_pl: '',
                      district: districts[0]?.name || 'Śródmieście',
                      address: '',
                      lat: districts[0]?.lat || 52.2319,
                      lng: districts[0]?.lng || 21.0067,
                      hours: '08:00 – 20:00',
                      transit: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                {isPl ? 'Dodaj punkt' : 'Add Hub'}
              </button>
              <button
                type="submit"
                disabled={savingHubs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F6B4E] text-white font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {savingHubs ? '...' : (isPl ? 'Zapisz punkty' : 'Save Hubs')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {hubDrafts.map((h, idx) => (
              <div key={`${h.id}-${idx}`} className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[11px] text-slate-400">#{idx + 1} · {h.id}</span>
                  <button
                    type="button"
                    disabled={hubDrafts.length <= 1}
                    onClick={() => setHubDrafts((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    value={h.name}
                    onChange={(e) => {
                      const next = [...hubDrafts];
                      next[idx] = { ...h, name: e.target.value };
                      setHubDrafts(next);
                    }}
                    placeholder="Hub Name (EN) *"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold"
                  />
                  <input
                    value={h.name_pl}
                    onChange={(e) => {
                      const next = [...hubDrafts];
                      next[idx] = { ...h, name_pl: e.target.value };
                      setHubDrafts(next);
                    }}
                    placeholder="Nazwa punktu (PL)"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                  <CustomSelect
                    value={h.district}
                    triggerClassName="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                    options={districts.map((d) => ({ value: d.name, label: d.name }))}
                    onChange={(v) => {
                      const distObj = districts.find((d) => d.name === v);
                      const next = [...hubDrafts];
                      next[idx] = {
                        ...h,
                        district: v,
                        lat: distObj?.lat || h.lat,
                        lng: distObj?.lng || h.lng,
                      };
                      setHubDrafts(next);
                    }}
                  />
                  <input
                    required
                    value={h.address}
                    onChange={(e) => {
                      const next = [...hubDrafts];
                      next[idx] = { ...h, address: e.target.value };
                      setHubDrafts(next);
                    }}
                    placeholder="Street Address *"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                  <input
                    value={h.hours}
                    onChange={(e) => {
                      const next = [...hubDrafts];
                      next[idx] = { ...h, hours: e.target.value };
                      setHubDrafts(next);
                    }}
                    placeholder="08:00 – 20:00"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                  <input
                    value={h.transit}
                    onChange={(e) => {
                      const next = [...hubDrafts];
                      next[idx] = { ...h, transit: e.target.value };
                      setHubDrafts(next);
                    }}
                    placeholder="Metro / Tram info"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>
              </div>
            ))}
          </div>
        </form>
      )}
    </div>
  );
};
