import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Copy, FileText, Flag, Printer, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildLawyerTerms, buildWithdrawalFormText } from '../data/lawyerTerms';
import { localizeImprintValue } from '../i18n/translations';
import { CustomSelect } from '../components/ui/CustomSelect';
import { api } from '../lib/api';
import type { SiteSettings } from '../types';

export type LegalTopic = 'terms' | 'privacy' | 'cookies' | 'refunds' | 'dsa' | 'accessibility';

interface LegalSection {
  headingEn: string;
  headingPl: string;
  bodyEn: string;
  bodyPl: string;
}

function buildLegalContent(cfg: SiteSettings | null | undefined, lang: 'en' | 'pl'): Record<
  Exclude<LegalTopic, 'terms'>,
  {
    titleEn: string;
    titlePl: string;
    subtitleEn: string;
    subtitlePl: string;
    sections: LegalSection[];
  }
> {
  const company = cfg?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością';
  const address = localizeImprintValue(
    cfg?.legal_address,
    lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland',
    lang
  );
  const legalEmail = cfg?.legal_email?.trim() || 'info@thenomady.com';
  const dsaEmail = cfg?.dsa_email?.trim() || legalEmail;

  return {
    privacy: {
      titleEn: 'Privacy Policy — RODO / GDPR Art. 13 Notice',
      titlePl: 'Polityka Prywatności — Klauzula Informacyjna RODO (art. 13)',
      subtitleEn:
        'Aligned with Section XVII of the Terms, Regulation (EU) 2016/679 (GDPR/RODO), Polish Act of 10 May 2018 & Polish Electronic Communications Law (PKE).',
      subtitlePl:
        'Zgodna z Rozdziałem XVII Regulaminu, Rozporządzeniem (UE) 2016/679 (RODO), ustawą z 10.05.2018 r. oraz Prawem komunikacji elektronicznej (PKE).',
      sections: [
        {
          headingEn: '1. Data Controller & Contact Details',
          headingPl: '1. Administrator Danych Osobowych',
          bodyEn:
            `The controller of your personal data is ${company} with its registered office in Warsaw, Poland (${address}; contact email: ${legalEmail}). Any additional corporate register details provided appear in the Company Identification block above.`,
          bodyPl:
            `Administratorem Twoich danych osobowych jest ${company} z siedzibą w Warszawie (${address}; e-mail kontaktowy: ${legalEmail}). Udostępnione dane rejestrowe znajdują się w ramce identyfikacyjnej powyżej.`,
        },
        {
          headingEn: '2. Purposes & Legal Bases (Art. 6 RODO)',
          headingPl: '2. Cele i podstawy prawne przetwarzania (art. 6 RODO)',
          bodyEn:
            'We process your data to: (a) operate your Account, listings, Orders, Handover Records, and messaging — Art. 6(1)(b) (contract performance); (b) fulfill tax, accounting, DAC7 reporting & DSA legal duties — Art. 6(1)(c); (c) protect platform security, administer Claims Administration, prevent fraud & assert legal claims — Art. 6(1)(f) (legitimate interest); (d) display opt-in Live Map district pins and send optional commercial/event communications under PKE — Art. 6(1)(a) (prior explicit consent, withdrawable anytime).',
          bodyPl:
            'Przetwarzamy dane w celu: (a) prowadzenia Konta, Ofert, Zamówień, Rejestru Przekazania i czatu — art. 6 ust. 1 lit. b RODO (wykonanie umowy); (b) wypełnienia obowiązków podatkowych, księgowych, raportowania DAC7 oraz DSA — art. 6 ust. 1 lit. c; (c) zapewnienia bezpieczeństwa IT, obsługi roszczeń w płatnościach, moderacji i dochodzenia roszczeń — art. 6 ust. 1 lit. f (prawnie uzasadniony interes); (d) dobrowolnego udostępnienia pinezki dzielnicy na Żywej Mapie oraz wysyłki komunikacji handlowej po wyrażeniu uprzedniej zgody zgodnie z PKE — art. 6 ust. 1 lit. a (zgoda, którą można cofnąć w dowolnej chwili).',
        },
        {
          headingEn: '3. Recipients, Handover Data Hygiene & Non-EEA Transfers',
          headingPl: '3. Odbiorcy danych, dane przy przekazaniu i transfer poza EOG',
          bodyEn:
            'Transaction counterparties receive only the contact and Item details reasonably necessary to arrange handover and may use them solely for that purpose. Under Section XVII.2 of the Terms, Sellers must erase all personal data and unlink accounts before handing over any data-storing device. Licensed Payment Providers process payments directly — Nomady never stores payment card data. If you choose Google Sign-In, authentication tokens are verified with Google LLC under the EU-US Data Privacy Framework / Standard Contractual Clauses.',
          bodyPl:
            'Strony transakcji otrzymują wyłącznie dane kontaktowe oraz informacje o Przedmiocie racjonalnie niezbędne do uzgodnienia i przeprowadzenia przekazania i mogą wykorzystywać je wyłącznie w tym celu. Zgodnie z Rozdziałem XVII ust. 2 Regulaminu przed przekazaniem urządzenia zdolnego do przechowywania danych osobowych Sprzedawca usuwa dane osobowe i odłącza powiązane konta. Licencjonowany Dostawca Usług Płatniczych obsługuje płatności bezpośrednio — Nomady nie przechowuje danych kart płatniczych. W razie wyboru logowania przez Google LLC transfer chronią ramy UE-USA Data Privacy Framework oraz standardowe klauzule umowne.',
        },
        {
          headingEn: '4. Exact Retention Periods',
          headingPl: '4. Okresy przechowywania danych',
          bodyEn:
            'Account & profile data: while your Account remains active (or deleted upon Art. 17 erasure request once initiated transactions and due amounts are settled). Handover Records, Order & DAC7 tax records: up to 5 years from the end of the tax year (Polish Ordynacja podatkowa) and statutory civil claim limitation periods (Art. 118 Polish Civil Code). Security & moderation logs: up to 12 months. Commercial communication consent records: until withdrawn.',
          bodyPl:
            'Dane konta i profilu: przez czas aktywności Konta (lub do usunięcia na żądanie z art. 17 RODO po zakończeniu i rozliczeniu rozpoczętych transakcji). Rejestry Przekazania, dokumentacja zamówień i raportowania DAC7: do 5 lat od końca roku podatkowego zgodnie z polską Ordynacją podatkową oraz okres przedawnienia roszczeń (art. 118 KC). Logi bezpieczeństwa i moderacji: do 12 miesięcy. Dane zgód na komunikację handlową: do czasu wycofania zgody.',
        },
        {
          headingEn: '5. Approximate Location Privacy (~500m) & Voluntary Provision',
          headingPl: '5. Ochrona lokalizacji (~500 m) i dobrowolność podania danych',
          bodyEn:
            'Providing email, name, mobile verification where required, and password is contractually required to open an Account and use marketplace/rental features. Precise street/apartment addresses are never published publicly; listings display a ~500m Warsaw district zone, and Live Map presence is strictly opt-in. Nomady does not conduct solely automated legal decision-making (Art. 22 GDPR).',
          bodyPl:
            'Podanie adresu e-mail, imienia i nazwiska, potwierdzenia telefonu (w wymaganym zakresie) oraz hasła jest warunkiem zawarcia umowy o Konto i korzystania z funkcji sprzedaży i wynajmu. Dokładny adres zamieszkania nigdy nie jest publiczny — ogłoszenia wskazują przybliżoną strefę (~500 m) w dzielnicy, a widoczność na Żywej Mapie jest dobrowolna. Nie podejmujemy zautomatyzowanych decyzji wywołujących skutki prawne w rozumieniu art. 22 RODO.',
        },
        {
          headingEn: '6. Your RODO Rights & Supervisory Authority (Prezes UODO)',
          headingPl: '6. Prawa RODO oraz Organ Nadzorczy (Prezes UODO)',
          bodyEn:
            `Under Articles 15–21 and 7(3) GDPR, you may access, rectify, export (JSON), withdraw consent, restrict, object, or erase your account directly in Nomad Passport → Account & Security or via ${legalEmail}. You hold the right to lodge a complaint with the Polish Data Protection Authority: Prezes Urzędu Ochrony Danych Osobowych (UODO), ul. Stanisława Moniuszki 1A, 00-014 Warszawa, Poland (uodo.gov.pl).`,
          bodyPl:
            `Przysługuje Ci prawo dostępu do danych, ich sprostowania, przenoszenia (eksport JSON), ograniczenia przetwarzania, sprzeciwu, wycofania zgody w dowolnym momencie (art. 7 ust. 3 RODO) oraz żądania usunięcia konta (art. 17 RODO) — bezpośrednio w zakładce Paszport Nomada → Konto i bezpieczeństwo lub przez ${legalEmail}. Masz również prawo wniesienia skargi do organu nadzorczego: Prezesa Urzędu Ochrony Danych Osobowych (UODO), ul. Stanisława Moniuszki 1A, 00-014 Warszawa (uodo.gov.pl).`,
        },
      ],
    },
    cookies: {
      titleEn: 'Cookie Policy (Polish PKE Art. 399–400)',
      titlePl: 'Polityka Plików Cookie (PKE art. 399–400)',
      subtitleEn:
        'Transparent disclosure under Section XVII.1 of the Terms, Polish Electronic Communications Law (PKE) & GDPR.',
      subtitlePl:
        'Przejrzysta informacja zgodnie z Rozdziałem XVII ust. 1 Regulaminu, Prawem komunikacji elektronicznej (PKE) oraz RODO.',
      sections: [
        {
          headingEn: '1. Strictly Necessary Session Cookies (nomady_token & OAuth/Admin)',
          headingPl: '1. Niezbędne pliki cookie sesji (nomady_token oraz OAuth/Admin)',
          bodyEn:
            'Nomady uses strictly necessary HttpOnly, SameSite=Lax cookies: nomady_token (member session, up to 7 days), nomady_admin_token (isolated administrator session when using the admin console), and short-lived Google OAuth state cookies (nomady_g_state, nomady_g_pending) only during sign-in. No third-party ad tracking, analytics cookies, or cross-site beacons are loaded.',
          bodyPl:
            'Nomady używa wyłącznie technicznych plików cookie HttpOnly (SameSite=Lax): nomady_token (sesja użytkownika do 7 dni), nomady_admin_token (izolowana sesja administratora) oraz krótkotrwałych ciasteczek OAuth Google (nomady_g_state, nomady_g_pending) podczas logowania. Serwis nie instaluje reklamowych ani śledzących skryptów zewnętrznych.',
        },
        {
          headingEn: '2. Browser Local Storage Keys & Browser Controls (Art. 399 PKE)',
          headingPl: '2. Pamięć lokalna przeglądarki i zarządzanie ustawieniami (art. 399 PKE)',
          bodyEn:
            'Your chosen interface language (nomady_lang, nomady_admin_lang), display currency (nomady_currency, nomady_admin_currency), active shopping cart (nomady_cart), and consent state (nomady_cookie_consent) are stored locally on your device. You may clear or block cookies/storage anytime through your browser settings (Chrome, Firefox, Safari, Edge) or click "Update Cookie Choice" below.',
          bodyPl:
            'Wybrany język (nomady_lang, nomady_admin_lang), waluta (nomady_currency, nomady_admin_currency), koszyk (nomady_cart) i wybór zgody (nomady_cookie_consent) zapisujemy lokalnie w Twojej przeglądarce. W każdej chwili możesz zmienić warunki ich przechowywania w ustawieniach przeglądarki (Chrome, Firefox, Safari, Edge) lub przyciskiem poniżej.',
        },
      ],
    },
    refunds: {
      titleEn: 'Withdrawals, Handover Refusal & Claims (Sections VIII, X, XI & XII)',
      titlePl: 'Odstąpienie, odmowa przyjęcia i reklamacje (Rozdziały VIII, X, XI i XII)',
      subtitleEn:
        'Summary of Order conclusion, on-site inspection, Consumer withdrawal rights, Seller defects & Claims Administration under our Terms.',
      subtitlePl:
        'Zasady zawarcia umowy, oględzin przy odbiorze, odstąpienia od umowy, odpowiedzialności Sprzedawcy oraz obsługi roszczeń.',
      sections: [
        {
          headingEn: '1. Order, 48h Confirmation & Sale Contract Formation (Section VIII)',
          headingPl: '1. Zamówienie, potwierdzenie w 48h i zawarcie Umowy sprzedaży (Rozdział VIII)',
          bodyEn:
            'Clicking "Place order with obligation to pay" submits a binding purchase offer; it does not conclude a Sale Contract yet. The Seller has 48 hours to accept or reject the Order. A Sale Contract is concluded directly between Buyer and Seller only upon both Seller confirmation and timely payment (within max. 48 hours of Seller confirmation). If the Seller does not confirm or rejects, or if payment is not made on time, the Order expires and any paid funds are refunded.',
          bodyPl:
            'Kliknięcie przycisku „Złóż zamówienie z obowiązkiem zapłaty” oznacza złożenie wiążącej oferty zakupu, lecz samo w sobie nie zawiera jeszcze Umowy sprzedaży. Sprzedawca ma 48 godzin na akceptację lub odrzucenie Zamówienia. Umowa sprzedaży zawierana jest bezpośrednio między Kupującym a Sprzedawcą z chwilą łącznego potwierdzenia przez Sprzedawcę i dokonania zapłaty (maksymalnie w ciągu 48 godzin od potwierdzenia). Brak potwierdzenia, odrzucenie lub brak płatności w terminie powoduje wygaśnięcie Zamówienia i zwrot ew. wpłaconych środków.',
        },
        {
          headingEn: '2. On-Site Inspection, Refusal & 48h Claims Administration (Sections X & XII)',
          headingPl: '2. Oględziny przy odbiorze, odmowa przyjęcia i zgłoszenia 48h (Rozdziały X i XII)',
          bodyEn:
            'Inspect the Item thoroughly at collection before confirming handover on the Platform. Under Section X.2, if the Item deviates from its Offer description or shows material omissions or damage, you may refuse acceptance and report it on the Platform with photos and details — once Nomady confirms the report, the Payment Provider initiates a refund. Under Section XII, handover claims should be filed within 48 hours of handover or the agreed handover time (Nomady gives the other party 48 hours to respond and administers Payment Provider instructions; if a Handover Record remains incomplete for 48 hours after reminder without dispute, funds may release to the Seller).',
          bodyPl:
            'Dokładnie sprawdź Przedmiot przy odbiorze jeszcze przed potwierdzeniem przekazania na Platformie. Zgodnie z Rozdziałem X ust. 2, jeżeli Przedmiot odbiega od opisu Oferty lub wykazuje istotne braki albo uszkodzenia, możesz odmówić przyjęcia, zgłaszając to przez Platformę wraz ze zdjęciami i opisem — po potwierdzeniu zgłoszenia przez Nomady Dostawca Usług Płatniczych uruchamia zwrot środków. Zgodnie z Rozdziałem XII zgłoszenie dotyczące przekazania składa się w ciągu 48 godzin (Nomady wyznacza drugiej stronie 48 godzin na odpowiedź w celu dyspozycji płatniczych; przy braku uzupełnienia Rejestru Przekazania przez 48h po przypomnieniu i braku sporu środki mogą zostać zwolnione Sprzedawcy).',
        },
        {
          headingEn: '3. Private Sellers (C2C) vs. Traders (B2C) Withdrawal & Conformity (Section XI)',
          headingPl: '3. Sprzedawcy prywatni (C2C) a Przedsiębiorcy (B2C) — odstąpienie i wady (Rozdział XI)',
          bodyEn:
            'Private Seller (Section XI.1 & XI.4.2): The statutory 14-day distance withdrawal right does NOT apply to sales between private individuals (though on-site refusal under Section X.2 and Polish Civil Code warranty — rękojmia, unless validly limited/excluded except for fraudulently concealed defects — still apply). Trader Seller (Section XI.2 & XI.4.1): Consumers (and Art. 7aa sole proprietors) have 14 days (or 30 days for unsolicited visits/excursions) to withdraw without reason using Annex 1 & Annex 2 unless an Art. 38 exception applies, and Traders are liable for lack of conformity for 2 years from delivery (or at least 1 year for second-hand goods if agreed) with a mandatory 14-day Durable Medium response deadline.',
          bodyPl:
            'Osoba prywatna (Rozdział XI ust. 1 i 4.2): Ustawowe 14-dniowe prawo odstąpienia od umowy na odległość NIE przysługuje przy sprzedaży między osobami prywatnymi (z zachowaniem prawa odmowy na miejscu z Rozdziału X ust. 2 oraz przepisów KC o rękojmi, o ile nie została skutecznie ograniczona/wyłączona — z wyjątkiem wad podstępnie zatajonych). Przedsiębiorca (Rozdział XI ust. 2 i 4.1): Konsumentom (i przedsiębiorcom z art. 7aa) przysługuje 14 dni (lub 30 dni przy nieumówionej wizycie/wycieczce) na odstąpienie bez podania przyczyny (Załączniki nr 1 i 2), chyba że zachodzi wyjątek z art. 38 ustawy o prawach konsumenta, oraz 2-letnia odpowiedzialność za brak zgodności towaru (dla rzeczy używanych min. 1 rok za zgodą stron) z obowiązkiem odpowiedzi na reklamację w 14 dni na Trwałym Nośniku.',
        },
        {
          headingEn: '4. Nomady Electronic Services: Withdrawal, 14-Day Complaints & ADR',
          headingPl: '4. Usługi elektroniczne Nomady: odstąpienie, reklamacje (14 dni) i ADR',
          bodyEn:
            `Consumers concluding a distance contract for Nomady's electronic services may withdraw within 14 days without reason (Section XI.3) and may close their Account at any time (Section XVIII.1). Complaints about Nomady's electronic services are submitted to ${legalEmail} (include account details, description, date, and request) and answered on a Durable Medium within 14 days (failure to respond within 14 days to a Consumer or Art. 7aa sole proprietor complaint means it is deemed accepted). Consumers may also use out-of-court dispute resolution (consumer ombudsman, Trade Inspection Authority / Inspekcja Handlowa, UOKiK ADR at polubowne.uokik.gov.pl).`,
          bodyPl:
            `Konsument zawierający na odległość umowę o usługi elektroniczne z Nomady może odstąpić w terminie 14 dni bez podania przyczyny (Rozdział XI ust. 3) oraz zamknąć Konto w każdym czasie (Rozdział XVIII ust. 1). Reklamacje usług elektronicznych Nomady składa się na ${legalEmail} (dane konta, opis nieprawidłowości, data, żądanie) — odpowiadamy na Trwałym Nośniku w ciągu 14 dni (brak odpowiedzi na reklamację Konsumenta lub podmiotu z art. 7aa w 14 dni oznacza jej uznanie). Konsumenci mogą korzystać z pomocy rzecznika konsumentów, Inspekcji Handlowej oraz rejestru ADR Prezesa UOKiK (polubowne.uokik.gov.pl).`,
        },
      ],
    },
    dsa: {
      titleEn: 'EU Digital Services Act (DSA) — Contact, Micro-Enterprise Scope & Art. 16 Notice',
      titlePl: 'Akt o Usługach Cyfrowych (DSA) — Kontakt, status mikroprzedsiębiorcy i zgłoszenia Art. 16',
      subtitleEn:
        'Aligned with Section IV.4 & XIV of the Terms and Regulation (EU) 2022/2065 · Enforcement in Poland by Prezes UKE & Prezes UOKiK.',
      subtitlePl:
        'Zgodnie z Rozdziałem IV ust. 4 i Rozdziałem XIV Regulaminu oraz Rozporządzeniem (UE) 2022/2065 · Nadzór w Polsce: Prezes UKE i Prezes UOKiK.',
      sections: [
        {
          headingEn: '1. Micro-Enterprise Scope & Electronic Point of Contact (Section IV.4)',
          headingPl: '1. Status mikroprzedsiębiorcy i Punkt Kontaktowy (Rozdział IV ust. 4)',
          bodyEn:
            `Nomady operates as a micro-enterprise (fewer than 10 employees and annual turnover or balance sheet total not exceeding EUR 2 million). Statutory micro-enterprise exemptions under the EU Digital Services Act (DSA) apply while Nomady meets micro-enterprise thresholds; Nomady nonetheless applies transparent moderation reasoning, notice handling, and consumer-law disclosures. Electronic contact for authorities, users, and unlawful-content notices (English & Polish): ${dsaEmail}.`,
          bodyPl:
            `Nomady działa jako mikroprzedsiębiorca (mniej niż 10 pracowników oraz roczny obrót lub suma bilansowa nieprzekraczająca 2 mln EUR). Ustawowe zwolnienia dla mikroprzedsiębiorców wynikające z DSA mają zastosowanie, dopóki Nomady spełnia kryteria mikroprzedsiębiorcy; niezależnie od tego Nomady stosuje przejrzyste uzasadnianie decyzji, obsługę zgłoszeń oraz obowiązkowe ujawnienia konsumenckie. Elektroniczny kontakt dla organów i użytkowników (PL/EN): ${dsaEmail}.`,
        },
        {
          headingEn: '2. Notices, Statements of Reasons & Appeals (Section XIV.2)',
          headingPl: '2. Zgłoszenia, uzasadnienie decyzji moderacyjnych i odwołania (Rozdział XIV ust. 2)',
          bodyEn:
            `Anyone may report allegedly unlawful content to Nomady via the form below or by email. Where Nomady removes a Listing or restricts an account, it provides a clear statement of reasons and facts relied upon, and the User may challenge the decision by emailing ${dsaEmail} (and ${legalEmail}). Nomady reviews appeals without undue delay and reverses unjustified measures.`,
          bodyPl:
            `Każdy może zgłosić Nomady treść uznawaną za bezprawną za pomocą formularza poniżej lub wiadomości e-mail. Usuwając Ofertę lub ograniczając konto, Nomady podaje przyczyny i fakty stanowiące podstawę decyzji, a Użytkownik może zakwestionować decyzję, pisząc na adres ${dsaEmail}${dsaEmail !== legalEmail ? ` (lub ${legalEmail})` : ''}. Nomady rozpatruje odwołania bez zbędnej zwłoki i cofa nieuzasadnione działania.`,
        },
      ],
    },
    accessibility: {
      titleEn: 'Digital Accessibility Statement (Polish Accessibility Act / EAA)',
      titlePl: 'Deklaracja Dostępności Cyfrowej (Polski Akt o Dostępności / EAA)',
      subtitleEn:
        'Aligned with Section IV.4 of the Terms, Polish Act of 26 April 2024 (EAA — Directive (EU) 2019/882) & WCAG 2.1 Level AA.',
      subtitlePl:
        'Zgodnie z Rozdziałem IV ust. 4 Regulaminu, polską ustawą z dnia 26 kwietnia 2024 r. (EAA) oraz wytycznymi WCAG 2.1 AA.',
      sections: [
        {
          headingEn: '1. Accessibility Standards & Implemented Features',
          headingPl: '1. Standardy dostępności i wdrożone ułatwienia',
          bodyEn:
            'Nomady Warsaw strives to ensure full usability for all residents, students, and visitors in Warsaw, following WCAG 2.1 AA principles (Perceivable, Operable, Understandable, Robust). Features include high-contrast typography, semantic landmark regions, Escape-key dismissal on all modals/drawers, and alternative text attributes on photos.',
          bodyPl:
            'Nomady Warszawa dąży do zapewnienia pełnej dostępności serwisu zgodnie ze standardem WCAG 2.1 AA (postrzegalność, funkcjonalność, zrozumiałość, kompatybilność). Wdrożyliśmy m.in. wysoki kontrast tekstu, strukturę semantyczną nagłówków i przycisków, zamykanie okien dialogowych klawiszem Escape oraz opisy alternatywne grafik.',
        },
        {
          headingEn: '2. Micro-Enterprise Scope (Section IV.4) & Reporting Accessibility Barriers',
          headingPl: '2. Status mikroprzedsiębiorcy (Rozdział IV ust. 4) i zgłaszanie barier',
          bodyEn:
            `Nomady operates as a micro-enterprise (<10 employees and ≤EUR 2 million annual turnover/balance sheet). Statutory micro-enterprise exemptions under the European Accessibility Act (EAA / Art. 3(2) Polish Act of 26 April 2024) apply while Nomady meets micro-enterprise thresholds; nevertheless, Nomady maintains continuous accessibility improvements voluntarily. If you encounter any barrier while using our platform, please write to ${legalEmail} (subject: Accessibility / Dostępność) — we respond within 14 calendar days.`,
          bodyPl:
            `Nomady działa jako mikroprzedsiębiorca (<10 pracowników oraz roczny obrót lub suma bilansowa nieprzekraczająca 2 mln EUR). Ustawowe zwolnienia dla mikroprzedsiębiorców wynikające z Europejskiego Aktu o Dostępności (EAA / art. 3 ust. 2 ustawy z 26 kwietnia 2024 r.) mają zastosowanie, dopóki Nomady spełnia kryteria mikroprzedsiębiorcy; niezależnie od tego Nomady dobrowolnie rozwija dostępność serwisu. Wszelkie bariery prosimy zgłaszać na ${legalEmail} (temat: Dostępność) — odpowiadamy w ciągu 14 dni kalendarzowych.`,
        },
      ],
    },
  };
}

export const LegalPage: React.FC<{ topic: LegalTopic }> = ({ topic }) => {
  const { lang, user, siteSettings, notify } = useApp();
  const location = useLocation();
  const otherContent = topic !== 'terms' ? buildLegalContent(siteSettings, lang)[topic] : null;
  const lawyerDoc = topic === 'terms' ? buildLawyerTerms(siteSettings, lang) : null;

  // DSA Art. 16 Public Form state
  const [dsaUrl, setDsaUrl] = useState('');
  const [dsaCat, setDsaCat] = useState('Counterfeit or IP infringement');
  const [dsaReason, setDsaReason] = useState('');
  const [dsaName, setDsaName] = useState(user?.name || '');
  const [dsaEmail, setDsaEmail] = useState(user?.email || '');
  const [dsaGoodFaith, setDsaGoodFaith] = useState(false);
  const [dsaSending, setDsaSending] = useState(false);
  const [dsaReceipt, setDsaReceipt] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name && !dsaName) setDsaName(user.name);
    if (user?.email && !dsaEmail) setDsaEmail(user.email);
  }, [user?.name, user?.email]);

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [location.hash, topic]);

  const handleDsaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dsaGoodFaith) {
      notify(lang === 'pl' ? 'Potwierdź oświadczenie dobrej wiary.' : 'Confirm the good-faith statement.', 'err');
      return;
    }
    setDsaSending(true);
    try {
      const res = await api<{ confirmation_id: string }>('/api/reports/dsa', {
        method: 'POST',
        body: JSON.stringify({
          target_type: 'general',
          target_url: dsaUrl,
          category: dsaCat,
          reason: dsaReason,
          reporter_name: dsaName,
          reporter_email: dsaEmail,
          good_faith: true,
        }),
      });
      setDsaReceipt(res.confirmation_id);
      setDsaReason('');
      setDsaGoodFaith(false);
      notify(
        lang === 'pl'
          ? `Zgłoszenie DSA zarejestrowane: ${res.confirmation_id}`
          : `DSA Art. 16 Notice submitted: ${res.confirmation_id}`
      );
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setDsaSending(false);
    }
  };

  const withdrawalTemplate = buildWithdrawalFormText(siteSettings, lang);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(lang === 'pl' ? 'Skopiowano formularz odstąpienia' : 'Withdrawal form copied to clipboard');
    } catch {
      notify('Copy not permitted by browser', 'info');
    }
  };

  const companyName = siteSettings?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością';
  const legalAddress = localizeImprintValue(
    siteSettings?.legal_address,
    lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland',
    lang
  );
  const legalCourt = siteSettings?.legal_court?.trim() || '';
  const legalKrs = siteSettings?.legal_krs?.trim() || '';
  const legalNip = siteSettings?.legal_nip?.trim() || '';
  const legalRegon = siteSettings?.legal_regon?.trim() || '';
  const legalCapital = siteSettings?.legal_capital?.trim() || '';
  const legalPhone = siteSettings?.legal_phone?.trim() || '';
  const legalEmail = siteSettings?.legal_email?.trim() || 'info@thenomady.com';
  const dsaEmailDisplay = siteSettings?.dsa_email?.trim() || legalEmail;
  const pspDisplay = siteSettings?.payment_provider_name?.trim() || '';

  return (
    <div className="pt-24 pb-24 bg-surface-bg text-ink-primary min-h-screen mobile-bottom-pad">
      <div className={`${topic === 'terms' ? 'max-w-4xl' : 'max-w-3xl'} mx-auto px-4 sm:px-6 space-y-6`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary hover:text-ink-primary">
            <ArrowLeft className="w-4 h-4" /> {lang === 'pl' ? 'Wróć na stronę główną' : 'Back to Home'}
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-surface-border text-xs font-bold hover:bg-surface-muted transition print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            {lang === 'pl' ? 'Drukuj / Zapisz PDF (Trwały nośnik)' : 'Print / Save PDF (Durable Medium)'}
          </button>
        </div>

        <div className="p-6 sm:p-10 rounded-3xl bg-white border border-surface-border shadow-sm space-y-6">
          {/* Header */}
          <div className="space-y-2 border-b border-surface-border pb-5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-nomad-emerald">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {companyName} · {lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland'}
            </div>
            {topic === 'terms' && lawyerDoc ? (
              <>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                  {lawyerDoc.docTitle}
                </h1>
                <p className="text-sm sm:text-base font-bold text-ink-secondary">
                  {lawyerDoc.docSubtitle}
                </p>
                <p className="text-xs font-semibold text-ink-muted">
                  {lawyerDoc.datedLine} · thenomady.com
                </p>
              </>
            ) : (
              otherContent && (
                <>
                  <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                    {lang === 'pl' ? otherContent.titlePl : otherContent.titleEn}
                  </h1>
                  <p className="text-xs sm:text-sm text-ink-muted">
                    {lang === 'pl' ? otherContent.subtitlePl : otherContent.subtitleEn}
                  </p>
                </>
              )
            )}
          </div>

          {/* Dynamic Company Identification Block (Zero fabricated fields) */}
          <div className="p-4 rounded-2xl bg-surface-bg border border-surface-border text-xs space-y-1">
            <div className="font-bold uppercase tracking-wider text-ink-muted text-[10px]">
              {lang === 'pl' ? 'Dane identyfikacyjne usługodawcy' : 'Service Provider Identification'}
            </div>
            <div className="font-bold text-ink-primary">
              {companyName} · {legalAddress}
            </div>
            {legalCourt && <div className="text-ink-secondary">{legalCourt}</div>}
            {(legalKrs || legalNip || legalRegon || legalCapital) ? (
              <div className="text-ink-secondary flex flex-wrap gap-x-4 gap-y-0.5">
                {legalKrs && <span><strong>KRS:</strong> {legalKrs}</span>}
                {legalNip && <span><strong>NIP:</strong> {legalNip}</span>}
                {legalRegon && <span><strong>REGON:</strong> {legalRegon}</span>}
                {legalCapital && (
                  <span><strong>{lang === 'pl' ? 'Kapitał zakładowy' : 'Share capital'}:</strong> {legalCapital}</span>
                )}
              </div>
            ) : (
              <div className="text-ink-secondary">
                {lang === 'pl'
                  ? 'Status rejestrowy: spółka w trakcie rejestracji / dane rejestrowe publikowane po wpisie.'
                  : 'Corporate registry status: in registration / registry numbers published upon entry.'}
              </div>
            )}
            <div className="text-ink-secondary flex flex-wrap gap-x-4 gap-y-0.5">
              <span><strong>E-mail:</strong> {legalEmail}</span>
              {legalPhone && (
                <span><strong>{lang === 'pl' ? 'Telefon' : 'Phone'}:</strong> {legalPhone}</span>
              )}
              <span>
                <strong>{lang === 'pl' ? 'Punkt kontaktowy DSA:' : 'DSA Point of Contact:'}</strong> {dsaEmailDisplay}
              </span>
              {pspDisplay && (
                <span>
                  <strong>{lang === 'pl' ? 'Dostawca Usług Płatniczych:' : 'Payment Provider:'}</strong> {pspDisplay}
                </span>
              )}
            </div>
          </div>

          {/* Verbatim Lawyer Terms & Conditions / Regulamin */}
          {topic === 'terms' && lawyerDoc && (
            <div className="space-y-8">
              {/* Section I — Interactive Table of Contents */}
              <nav
                id="sec-i"
                aria-label={lawyerDoc.tocTitle}
                className="p-5 rounded-2xl bg-surface-bg border border-surface-border space-y-3 scroll-mt-24"
              >
                <h2 className="font-display font-bold text-base sm:text-lg text-ink-primary flex items-center gap-2">
                  <FileText className="w-4 h-4 text-nomad-green shrink-0" />
                  {lawyerDoc.tocTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  {lawyerDoc.toc.map((entry) => (
                    <a
                      key={entry.id}
                      href={`#${entry.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(entry.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="flex items-baseline gap-2 py-1 px-2 rounded-lg hover:bg-white text-ink-secondary hover:text-ink-primary transition"
                    >
                      <span className="font-bold text-ink-primary shrink-0">{entry.code}</span>
                      <span className="truncate">{entry.label}</span>
                    </a>
                  ))}
                </div>
              </nav>

              {/* Sections II – XIX */}
              <div className="space-y-7">
                {lawyerDoc.sections.map((sec) => (
                  <section key={sec.id} id={sec.id} className="space-y-3 scroll-mt-24">
                    <h2 className="font-display font-bold text-base sm:text-lg text-ink-primary border-b border-surface-border pb-1.5">
                      {sec.heading}
                    </h2>
                    <ol className="space-y-2.5 text-sm text-ink-secondary leading-relaxed">
                      {sec.items.map((item) => (
                        <li key={`${sec.id}-${item.num}`} className="space-y-2">
                          <div className="flex gap-2.5">
                            <span className="font-bold text-ink-primary shrink-0 min-w-[1.5rem]">{item.num}</span>
                            <span>{item.text}</span>
                          </div>
                          {item.subItems && item.subItems.length > 0 && (
                            <ul className="pl-7 space-y-2 border-l-2 border-surface-border ml-2">
                              {item.subItems.map((sub) => (
                                <li key={`${sec.id}-${sub.label}`} className="flex gap-2 text-sm text-ink-secondary">
                                  <span className="font-bold text-ink-primary shrink-0">{sub.label}</span>
                                  <span>{sub.text}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>

              {/* Annexes A, B, 1, 2, 3 */}
              <div className="space-y-5 pt-4 border-t border-surface-border">
                {lawyerDoc.annexes.map((annex) => (
                  <section
                    key={annex.id}
                    id={annex.id}
                    className="p-5 sm:p-6 rounded-2xl bg-surface-bg border border-surface-border space-y-3 scroll-mt-24"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h2 className="font-display font-bold text-base sm:text-lg text-ink-primary">
                        {annex.heading}
                      </h2>
                      {annex.copyText && (
                        <button
                          type="button"
                          onClick={() => copyText(annex.copyText!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-surface-border text-xs font-bold hover:bg-surface-muted transition print:hidden"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {lang === 'pl' ? 'Kopiuj wzór' : 'Copy Form'}
                        </button>
                      )}
                    </div>

                    {annex.paragraphs && (
                      <div className="space-y-2.5 text-sm text-ink-secondary leading-relaxed">
                        {annex.paragraphs.map((p, idx) => (
                          <p key={idx}>{p}</p>
                        ))}
                      </div>
                    )}

                    {annex.groups && (
                      <div className="space-y-4">
                        {annex.groups.map((grp, gIdx) => (
                          <div key={gIdx} className="p-4 rounded-xl bg-white border border-surface-border space-y-1.5">
                            {grp.subtitle && (
                              <h3 className="font-display font-bold text-sm text-ink-primary mb-2">
                                {grp.subtitle}
                              </h3>
                            )}
                            <ul className="space-y-1 text-xs sm:text-sm text-ink-secondary leading-relaxed">
                              {grp.lines.map((line, lIdx) => (
                                <li key={lIdx}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            </div>
          )}

          {/* Other Legal Topics (Privacy, Cookies, Refunds, DSA, Accessibility) */}
          {topic !== 'terms' && otherContent && (
            <div className="space-y-6">
              {otherContent.sections.map((sec) => (
                <section key={sec.headingEn} className="space-y-2">
                  <h2 className="font-display font-bold text-lg text-ink-primary">
                    {lang === 'pl' ? sec.headingPl : sec.headingEn}
                  </h2>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {lang === 'pl' ? sec.bodyPl : sec.bodyEn}
                  </p>
                </section>
              ))}
            </div>
          )}

          {/* Cross-reference & Model Withdrawal Form on Refunds page */}
          {topic === 'refunds' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs font-bold print:hidden">
                <Link
                  to="/terms#annex-1"
                  className="px-3.5 py-1.5 rounded-full bg-surface-bg border border-surface-border hover:border-ink-primary transition"
                >
                  {lang === 'pl' ? 'Załącznik nr 1 — Pouczenie o odstąpieniu →' : 'Annex 1 — Statutory Withdrawal Notice →'}
                </Link>
                <Link
                  to="/terms#annex-2"
                  className="px-3.5 py-1.5 rounded-full bg-surface-bg border border-surface-border hover:border-ink-primary transition"
                >
                  {lang === 'pl' ? 'Załącznik nr 2 — Wzór odstąpienia →' : 'Annex 2 — Model Withdrawal Form →'}
                </Link>
                <Link
                  to="/terms#annex-3"
                  className="px-3.5 py-1.5 rounded-full bg-surface-bg border border-surface-border hover:border-ink-primary transition"
                >
                  {lang === 'pl' ? 'Załącznik nr 3 — Wzory dla Przedsiębiorców →' : 'Annex 3 — Trader Seller Templates →'}
                </Link>
              </div>
              <div className="p-5 rounded-2xl bg-surface-bg border border-surface-border space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-display font-bold text-sm">
                    {lang === 'pl'
                      ? 'Wzór oświadczenia o odstąpieniu od umowy (Załącznik nr 2)'
                      : 'Model Withdrawal Form (Annex 2)'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText(withdrawalTemplate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-surface-border text-xs font-bold hover:bg-surface-muted"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {lang === 'pl' ? 'Kopiuj wzór' : 'Copy Form'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-ink-secondary leading-relaxed bg-white p-4 rounded-xl border border-surface-border">
                  {withdrawalTemplate}
                </pre>
              </div>
            </div>
          )}

          {/* Embedded EU DSA Art. 16 Notice-and-Action Form (guest-accessible) */}
          {topic === 'dsa' && (
            <form onSubmit={handleDsaSubmit} className="p-5 sm:p-6 rounded-2xl bg-surface-bg border border-surface-border space-y-3.5">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Flag className="w-4 h-4 text-nomad-green" />
                {lang === 'pl'
                  ? 'Formularz zgłoszenia nielegalnych treści (Art. 16 DSA)'
                  : 'Submit Notice of Illegal Content (EU DSA Art. 16)'}
              </h3>
              {dsaReceipt && (
                <div className="p-3 rounded-xl bg-nomad-emerald/15 border border-nomad-emerald/30 text-xs font-bold text-nomad-emerald">
                  {lang === 'pl'
                    ? `Otrzymaliśmy Twoje zgłoszenie. Numer referencyjny: ${dsaReceipt}`
                    : `Notice logged under Art. 16 DSA. Reference ID: ${dsaReceipt}`}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-xs font-bold text-ink-secondary leading-tight">
                    {lang === 'pl' ? 'Dokładny adres URL treści *' : 'Exact URL of Reported Content *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={dsaUrl}
                    onChange={(e) => setDsaUrl(e.target.value)}
                    placeholder="https://thenomady.com/listing/..."
                    className="w-full h-9 px-3.5 rounded-xl border border-surface-border bg-white text-xs"
                  />
                </label>
                <label className="flex flex-col justify-between h-full gap-1">
                  <span className="text-xs font-bold text-ink-secondary leading-tight">
                    {lang === 'pl' ? 'Podstawa prawna / Kategoria *' : 'Violation Category *'}
                  </span>
                  <CustomSelect
                    value={dsaCat}
                    onChange={setDsaCat}
                    searchable={false}
                    triggerClassName="w-full h-9 px-3.5 rounded-xl border border-surface-border bg-white text-xs font-medium text-ink-primary"
                    options={[
                      {
                        value: 'Counterfeit or IP infringement',
                        label: lang === 'pl' ? 'Podróbka lub naruszenie praw autorskich / znaków' : 'Counterfeit or IP infringement',
                      },
                      {
                        value: 'Prohibited item under Polish/EU law',
                        label: lang === 'pl' ? 'Towar zakazany w Polsce / UE' : 'Prohibited item under Polish / EU law',
                      },
                      {
                        value: 'GPSR product safety hazard',
                        label: lang === 'pl' ? 'Zagrożenie bezpieczeństwa produktu (GPSR)' : 'Unsafe / recalled product (GPSR)',
                      },
                      {
                        value: 'Fraud or deceptive listing',
                        label: lang === 'pl' ? 'Oszustwo lub wprowadzanie w błąd' : 'Fraud or deceptive listing',
                      },
                    ]}
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  value={dsaName}
                  onChange={(e) => setDsaName(e.target.value)}
                  placeholder={lang === 'pl' ? 'Imię i nazwisko zgłaszającego *' : 'Reporter Full Name *'}
                  className="px-3.5 py-2 rounded-xl border border-surface-border bg-white text-xs"
                />
                <input
                  type="email"
                  required
                  value={dsaEmail}
                  onChange={(e) => setDsaEmail(e.target.value)}
                  placeholder={lang === 'pl' ? 'E-mail kontaktowy *' : 'Contact Email *'}
                  className="px-3.5 py-2 rounded-xl border border-surface-border bg-white text-xs"
                />
              </div>
              <textarea
                rows={3}
                required
                minLength={10}
                maxLength={1500}
                value={dsaReason}
                onChange={(e) => setDsaReason(e.target.value)}
                placeholder={lang === 'pl' ? 'Uzasadnij powód uznania treści za nielegalną (min. 10 znaków)...' : 'Explain why this content is unlawful under Polish or EU law (10+ chars)...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-border bg-white text-sm"
              />
              <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={dsaGoodFaith}
                  onChange={(e) => setDsaGoodFaith(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-nomad-green shrink-0"
                />
                <span>
                  {lang === 'pl'
                    ? 'Potwierdzam w dobrej wierze, że informacje i zarzuty zawarte w zgłoszeniu są dokładne i kompletne (art. 16 ust. 2 lit. d DSA). *'
                    : 'I confirm in good faith that the information and allegations contained in this notice are accurate and complete (Art. 16(2)(d) DSA). *'}
                </span>
              </label>
              <button
                type="submit"
                disabled={dsaSending}
                className="px-5 py-2.5 rounded-full bg-nomad-green text-white text-xs font-bold disabled:opacity-50"
              >
                {dsaSending ? '...' : lang === 'pl' ? 'Wyślij zgłoszenie DSA' : 'Submit Art. 16 DSA Notice'}
              </button>
            </form>
          )}

          <div className="pt-5 border-t border-surface-border flex flex-wrap items-center gap-2 text-xs font-bold print:hidden">
            {(['terms', 'privacy', 'cookies', 'refunds', 'dsa', 'accessibility'] as const).map((tKey) => (
              <Link
                key={tKey}
                to={`/${tKey}`}
                className={`px-3.5 py-1.5 rounded-full border transition ${
                  tKey === topic
                    ? 'bg-ink-primary text-white border-ink-primary'
                    : 'bg-surface-bg text-ink-secondary border-surface-border hover:text-ink-primary'
                }`}
              >
                {tKey === 'terms'
                  ? lang === 'pl' ? 'Regulamin' : 'Terms'
                  : tKey === 'privacy'
                    ? lang === 'pl' ? 'RODO' : 'Privacy / RODO'
                    : tKey === 'cookies'
                      ? 'Cookies'
                      : tKey === 'refunds'
                        ? lang === 'pl' ? 'Zwroty i reklamacje' : 'Withdrawals & Claims'
                        : tKey === 'dsa'
                          ? 'DSA'
                          : lang === 'pl' ? 'Dostępność' : 'Accessibility'}
              </Link>
            ))}
            {topic === 'cookies' && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('nomady:open-cookies'))}
                className="ml-auto px-3.5 py-1.5 rounded-full bg-nomad-green text-white hover:bg-nomad-greenDark transition"
              >
                {lang === 'pl' ? 'Zmień ustawienia cookies' : 'Update Cookie Choice'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
