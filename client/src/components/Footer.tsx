import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Globe, Mail } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { localizeImprintValue } from '../i18n/translations';
import { NomadyLogo } from './NomadyLogo';

export const Footer: React.FC = () => {
  const { lang, setLang, currency, setCurrency, districts, siteSettings, t } = useApp();

  return (
    <footer className="bg-[#F5F7F5] text-[#222222] border-t border-[#E3EAE5] mobile-bottom-pad">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-8 sm:space-y-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-8">
          <div className="space-y-3 sm:space-y-4 col-span-2 md:col-span-1">
            <NomadyLogo darkText />
            <p className="text-sm text-[#6A6A6A] leading-relaxed">
              {lang === 'pl'
                ? 'Cyrkularna platforma dla studentów, ekspatów i nomadów w Warszawie. Kupuj, wynajmuj, spotykaj się na żywo.'
                : 'Circular marketplace, flexible rentals & community radar for Warsaw students, expats & digital nomads.'}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#DDDDDD] text-xs text-nomad-emerald font-semibold">
              <ShieldCheck className="w-4 h-4" />
              {t.home.zeroFeeBadge}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-xs uppercase tracking-wider text-[#222222] mb-4">
              {lang === 'pl' ? 'Platforma' : 'Platform'}
            </h4>
            <ul className="space-y-2.5 text-sm text-[#6A6A6A]">
              <li><Link to="/marketplace" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.marketplace}</Link></li>
              <li><Link to="/marketplace?mode=rent" className="hover:text-[#222222] hover:underline underline-offset-2">{t.home.modeRent}</Link></li>
              <li><Link to="/map" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.map}</Link></li>
              <li><Link to="/events" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.events}</Link></li>
              <li><Link to="/journal" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.journal}</Link></li>
              <li><Link to="/sell" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.sellRent}</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-xs uppercase tracking-wider text-[#222222] mb-4">
              {lang === 'pl' ? 'Konto i Pomoc' : 'Account'}
            </h4>
            <ul className="space-y-2.5 text-sm text-[#6A6A6A]">
              <li><Link to="/dashboard" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.dashboard}</Link></li>
              <li><Link to="/messages" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.messages}</Link></li>
              <li><Link to="/contact" className="hover:text-[#222222] hover:underline underline-offset-2">{t.nav.contact}</Link></li>
              <li><Link to="/refunds" className="hover:text-[#222222] hover:underline underline-offset-2">{lang === 'pl' ? 'Bezpieczeństwo i zwroty' : 'Safety & Handover'}</Link></li>
              <li className="pt-2">
                <a
                  href={`mailto:${siteSettings?.contact_email || 'hello@thenomady.com'}`}
                  className="inline-flex items-center gap-2 text-[#6A6A6A] hover:text-[#222222] text-xs transition"
                >
                  <Mail className="w-3.5 h-3.5" /> {siteSettings?.contact_email || 'hello@thenomady.com'}
                </a>
              </li>
            </ul>
          </div>

          <div className="col-span-2 md:col-span-1">
            <h4 className="font-semibold text-xs uppercase tracking-wider text-[#222222] mb-3 sm:mb-4">
              {lang === 'pl' ? 'Dzielnice Warszawy' : 'Warsaw Districts'}
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {(districts.length
                ? districts.slice(0, 12)
                : [
                    { name: 'Mokotów' },
                    { name: 'Śródmieście' },
                    { name: 'Wola' },
                    { name: 'Powiśle' },
                    { name: 'Ochota' },
                    { name: 'Praga-Północ' },
                    { name: 'Ursynów' },
                    { name: 'Żoliborz' },
                  ]
              ).map((d) => (
                <Link
                  key={d.name}
                  to={`/marketplace?district=${encodeURIComponent(d.name)}`}
                  className="px-3 py-1 rounded-full bg-white border border-[#DDDDDD] hover:border-nomad-green hover:text-nomad-green text-xs text-[#222222] font-medium transition"
                >
                  {d.name}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-[#E2E2E2] space-y-4 text-xs text-[#6A6A6A]">
          <div className="text-[11px] text-[#6A6A6A]">
            {[
              `© 2026 ${siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością'}`,
              localizeImprintValue(
                siteSettings?.legal_address,
                lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland',
                lang
              ),
              siteSettings?.legal_court?.trim() || '',
              siteSettings?.legal_krs?.trim() ? `KRS: ${siteSettings.legal_krs.trim()}` : '',
              siteSettings?.legal_nip?.trim() ? `NIP: ${siteSettings.legal_nip.trim()}` : '',
              siteSettings?.legal_regon?.trim() ? `REGON: ${siteSettings.legal_regon.trim()}` : '',
              siteSettings?.legal_capital?.trim()
                ? `${lang === 'pl' ? 'Kapitał zakładowy' : 'Share capital'}: ${siteSettings.legal_capital.trim()}`
                : '',
              siteSettings?.legal_phone?.trim() ? `Tel.: ${siteSettings.legal_phone.trim()}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
              <Link to="/terms" className="hover:text-[#222222] underline-offset-2 hover:underline">
                {lang === 'pl' ? 'Regulamin' : 'Terms'}
              </Link>
              <Link to="/privacy" className="hover:text-[#222222] underline-offset-2 hover:underline">
                {lang === 'pl' ? 'Prywatność (RODO)' : 'Privacy (RODO)'}
              </Link>
              <Link to="/cookies" className="hover:text-[#222222] underline-offset-2 hover:underline">
                Cookies
              </Link>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('nomady:open-cookies'))}
                className="hover:text-[#222222] underline-offset-2 hover:underline"
              >
                {lang === 'pl' ? 'Ustawienia cookies' : 'Cookie Preferences'}
              </button>
              <Link to="/refunds" className="hover:text-[#222222] underline-offset-2 hover:underline">
                {lang === 'pl' ? 'Zwroty i reklamacje' : 'Withdrawals & Claims'}
              </Link>
              <Link to="/dsa" className="hover:text-[#222222] underline-offset-2 hover:underline">
                {lang === 'pl' ? 'DSA (Art. 16)' : 'DSA'}
              </Link>
              <Link to="/accessibility" className="hover:text-[#222222] underline-offset-2 hover:underline">
                {lang === 'pl' ? 'Dostępność (EAA)' : 'Accessibility'}
              </Link>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'pl' : 'en')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#DDDDDD] hover:border-[#222222] text-[#222222] font-semibold transition"
              >
                <Globe className="w-3.5 h-3.5" />
                {lang === 'en' ? 'English' : 'Polski'}
              </button>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'PLN' ? 'EUR' : 'PLN')}
                className="px-3.5 py-1.5 rounded-full bg-white border border-[#DDDDDD] hover:border-[#222222] text-[#222222] font-semibold transition"
              >
                {currency === 'PLN' ? 'PLN (zł)' : 'EUR (€)'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
