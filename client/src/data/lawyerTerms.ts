import type { Lang, SiteSettings } from '../types';

export interface LawyerSubItem {
  label: string;
  text: string;
}

export interface LawyerClauseItem {
  num: string;
  text: string;
  subItems?: LawyerSubItem[];
}

export interface LawyerSection {
  id: string;
  heading: string;
  items: LawyerClauseItem[];
}

export interface LawyerAnnexGroup {
  subtitle?: string;
  lines: string[];
}

export interface LawyerAnnex {
  id: string;
  heading: string;
  paragraphs?: string[];
  groups?: LawyerAnnexGroup[];
  copyText?: string;
}

export interface LawyerTermsDocument {
  docTitle: string;
  docSubtitle: string;
  datedLine: string;
  tocTitle: string;
  toc: Array<{ id: string; code: string; label: string }>;
  sections: LawyerSection[];
  annexes: LawyerAnnex[];
}

export function buildWithdrawalFormText(cfg: SiteSettings | null | undefined, lang: Lang): string {
  const company = cfg?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością';
  const addr = cfg?.legal_address?.trim();
  const phone = cfg?.legal_phone?.trim();
  const email = cfg?.legal_email?.trim() || 'info@thenomady.com';

  const addresseeParts = [
    company,
    addr || (lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland'),
    phone ? `${lang === 'pl' ? 'tel.' : 'tel.'} ${phone}` : '',
    `e-mail: ${email}`,
  ].filter(Boolean);

  if (lang === 'pl') {
    return [
      'ZAŁĄCZNIK NR 2 — WZÓR OŚWIADCZENIA O ODSTĄPIENIU OD UMOWY (WZÓR Z USTAWY)',
      '',
      `Adresat (nazwa przedsiębiorcy, adres pocztowy oraz telefon i e-mail): ${addresseeParts.join(', ')} (lub bezpośredni Sprzedawca będący Przedsiębiorcą wskazany przy Zamówieniu) —`,
      'Ja/My(*) niniejszym informuję/informujemy(*) o moim/naszym odstąpieniu od umowy sprzedaży następujących rzeczy(*) / o świadczenie następującej usługi(*): …………………………',
      'Data zawarcia umowy(*) / odbioru(*): …………………………',
      'Imię i nazwisko konsumenta(-ów): …………………………',
      'Adres konsumenta(-ów): …………………………',
      'Podpis konsumenta(-ów) (tylko jeżeli formularz jest przesyłany w wersji papierowej): …………………………',
      'Data: …………………………',
    ].join('\n');
  }

  return [
    'ANNEX 2 — MODEL WITHDRAWAL FORM (STATUTORY FORM)',
    '',
    `To (name of trader, geographical address and telephone number and email): ${addresseeParts.join(', ')} (or directly to the Seller acting as a Trader identified in your Order) —`,
    'I/We hereby give notice that I/we withdraw from my/our contract of sale of the following goods / for the provision of the following service: …………………………',
    'Ordered on / received on: …………………………',
    'Name of consumer(s): …………………………',
    'Address of consumer(s): …………………………',
    'Signature of consumer(s) (only if this form is notified on paper): …………………………',
    'Date: …………………………',
  ].join('\n');
}

export function buildLawyerTerms(cfg: SiteSettings | null | undefined, lang: Lang): LawyerTermsDocument {
  const company = cfg?.legal_name?.trim() || 'Nomady spółka z ograniczoną odpowiedzialnością';
  const addr = cfg?.legal_address?.trim() || (lang === 'pl' ? 'Warszawa, Polska' : 'Warsaw, Poland');
  const krs = cfg?.legal_krs?.trim() || (lang === 'pl' ? 'w trakcie rejestracji' : 'in registration');
  const nip = cfg?.legal_nip?.trim() || (lang === 'pl' ? 'w trakcie rejestracji' : 'in registration');
  const regon = cfg?.legal_regon?.trim() || (lang === 'pl' ? 'w trakcie rejestracji' : 'in registration');
  const email = cfg?.legal_email?.trim() || 'info@thenomady.com';
  const phone = cfg?.legal_phone?.trim() || (lang === 'pl' ? 'kontakt elektroniczny' : 'electronic contact');
  const psp =
    cfg?.payment_provider_name?.trim() ||
    (lang === 'pl'
      ? 'licencjonowany operator płatności wskazany przy zamówieniu'
      : 'licensed payment provider disclosed at checkout');
  const effectiveDate = cfg?.terms_effective_date?.trim() || '2026-01-01';

  if (lang === 'pl') {
    return {
      docTitle: 'REGULAMIN',
      docSubtitle: 'NOMADY SPRZEDAŻ, WYNAJEM I SPOŁECZNOŚĆ',
      datedLine: `Z DNIA ${effectiveDate}`,
      tocTitle: 'I. SPIS TREŚCI',
      toc: [
        { id: 'sec-i', code: 'Rozdział I', label: 'Spis treści' },
        { id: 'sec-ii', code: 'Rozdział II', label: 'Informacje o niniejszym Regulaminie' },
        { id: 'sec-iii', code: 'Rozdział III', label: 'Najważniejsze pojęcia' },
        { id: 'sec-iv', code: 'Rozdział IV', label: 'Rola Nomady i status mikroprzedsiębiorcy' },
        { id: 'sec-v', code: 'Rozdział V', label: 'Konta, weryfikacja i usługi elektroniczne' },
        { id: 'sec-vi', code: 'Rozdział VI', label: 'Sprzedawcy prywatni i Przedsiębiorcy' },
        { id: 'sec-vii', code: 'Rozdział VII', label: 'Oferty i Przedmioty zakazane' },
        { id: 'sec-viii', code: 'Rozdział VIII', label: 'Zamówienie, płatność i zawarcie Umowy sprzedaży (przed wydaniem)' },
        { id: 'sec-ix', code: 'Rozdział IX', label: 'Ceny, Dostawca Usług Płatniczych i opłaty' },
        { id: 'sec-x', code: 'Rozdział X', label: 'Przekazanie, nieprawidłowości na miejscu oraz odmowa przyjęcia / odstąpienie' },
        { id: 'sec-xi', code: 'Rozdział XI', label: 'Odstąpienie od umowy i reklamacje (Sprzedawca oraz Nomady)' },
        { id: 'sec-xii', code: 'Rozdział XII', label: 'Obsługa roszczeń w płatnościach' },
        { id: 'sec-xiii', code: 'Rozdział XIII', label: 'Odpowiedzialność' },
        { id: 'sec-xiv', code: 'Rozdział XIV', label: 'Zakazane działania i moderacja' },
        { id: 'sec-xv', code: 'Rozdział XV', label: 'Opinie i wyświetlanie Ofert' },
        { id: 'sec-xvi', code: 'Rozdział XVI', label: 'Podatki i raportowanie' },
        { id: 'sec-xvii', code: 'Rozdział XVII', label: 'Dane osobowe, Polityka Prywatności i komunikacja elektroniczna' },
        { id: 'sec-xviii', code: 'Rozdział XVIII', label: 'Zamknięcie konta, zmiany Regulaminu i prawo właściwe' },
        { id: 'sec-xix', code: 'Rozdział XIX', label: 'Nomady Najem — elastyczny wynajem i kaucje' },
        { id: 'sec-xx', code: 'Rozdział XX', label: 'Wydarzenia społecznościowe i Żywa Mapa dzielnic' },
        { id: 'annex-a', code: 'Załącznik A', label: 'Przedmioty zakazane' },
        { id: 'annex-b', code: 'Załącznik B', label: 'Wskaźniki działalności gospodarczej (Przedsiębiorca)' },
        { id: 'annex-1', code: 'Załącznik nr 1', label: 'Informacje dotyczące korzystania z prawa odstąpienia od umowy (wzór pouczenia z ustawy)' },
        { id: 'annex-2', code: 'Załącznik nr 2', label: 'Wzór oświadczenia o odstąpieniu od umowy (wzór z ustawy)' },
        { id: 'annex-3', code: 'Załącznik nr 3', label: 'Pakiet informacyjny i wzory dla Sprzedawców będących Przedsiębiorcami' },
      ],
      sections: [
        {
          id: 'sec-ii',
          heading: 'II. INFORMACJE O NINIEJSZYM REGULAMINIE',
          items: [
            {
              num: '1.',
              text: `Niniejszy Regulamin („Regulamin”) określa zasady świadczenia usług drogą elektroniczną przez ${company} z siedzibą w Warszawie („Nomady”, „my”, „nas”), a także zasady sprzedaży oraz wynajmu rzeczy ruchomych zawieranych między Użytkownikami za pośrednictwem Platformy (adres strony internetowej: thenomady.com oraz powiązana aplikacja mobilna lub webowa Nomady).`,
            },
            {
              num: '2.',
              text: 'Regulamin obejmuje używane rzeczy ruchome (artykuły gospodarstwa domowego, meble, wyposażenie do nauki oraz podstawowe wyposażenie przy wprowadzaniu się), w tym ich sprzedaż, elastyczny wynajem (Rozdział XIX) oraz funkcje społecznościowe na Platformie (Rozdział XX).',
            },
            {
              num: '3.',
              text: 'Prawem właściwym jest prawo polskie.',
            },
          ],
        },
        {
          id: 'sec-iii',
          heading: 'III. NAJWAŻNIEJSZE POJĘCIA',
          items: [
            {
              num: '1.',
              text: `Nomady / my / nas: ${company} z siedzibą w Warszawie (adres siedziby: ${addr}, KRS: ${krs}, NIP: ${nip}, REGON: ${regon}, e-mail: ${email}, telefon: ${phone}), prowadząca Platformę.`,
            },
            {
              num: '2.',
              text: 'Platforma: Strona internetowa (adres URL: thenomady.com) oraz powiązana aplikacja mobilna lub webowa Nomady.',
            },
            {
              num: '3.',
              text: 'Użytkownik: Osoba lub organizacja posiadająca konto na Platformie albo korzystająca z ogólnodostępnych funkcji Platformy w dozwolonym zakresie.',
            },
            {
              num: '4.',
              text: 'Sprzedawca: Użytkownik oferujący Przedmiot na sprzedaż na Platformie.',
            },
            {
              num: '5.',
              text: 'Kupujący: Użytkownik składający Zamówienie na zakup Przedmiotu na Platformie.',
            },
            {
              num: '6.',
              text: 'Konsument: Osoba fizyczna dokonująca czynności prawnej niezwiązanej bezpośrednio z jej działalnością gospodarczą lub zawodową (z uwzględnieniem — w zakresie przewidzianym przez prawo — osoby fizycznej prowadzącej jednoosobową działalność gospodarczą zawierającej umowę niezawodową w rozumieniu art. 7aa ustawy z dnia 30 maja 2014 r. o prawach konsumenta).',
            },
            {
              num: '7.',
              text: 'Przedsiębiorca: Sprzedawca działający w celach związanych z jego działalnością gospodarczą lub zawodową. O statusie decyduje rzeczywisty charakter działalności, a nie wyłącznie oznaczenie wybrane przez Sprzedawcę.',
            },
            {
              num: '8.',
              text: 'Przedmiot / Oferta: Rzecz ruchoma oferowana na sprzedaż lub wynajem oraz oferta opisująca ją na Platformie.',
            },
            {
              num: '9.',
              text: 'Zamówienie: wiążące złożenie przez Kupującego oferty zakupu Przedmiotu za pośrednictwem Platformy.',
            },
            {
              num: '10.',
              text: 'Umowa sprzedaży: umowa zawierana bezpośrednio między Kupującym a Sprzedawcą na warunkach opisanych w Rozdziale VIII.',
            },
            {
              num: '11.',
              text: `Dostawca Usług Płatniczych: Licencjonowany podmiot świadczący usługi płatnicze (nazwa i dane podmiotu: ${psp}), obsługujący płatności i zwalnianie środków na zasadach określonych w Regulaminie.`,
            },
            {
              num: '12.',
              text: 'Rejestr Przekazania: Potwierdzenia, zdjęcia, uwagi oraz znaczniki czasu rejestrowane podczas przekazania Przedmiotu.',
            },
            {
              num: '13.',
              text: 'Opłata za Usługę: Każda opłata pobierana przez Nomady za korzystanie z Platformy, wskazywana przed złożeniem Zamówienia.',
            },
            {
              num: '14.',
              text: 'Trwały Nośnik: Materiał lub narzędzie umożliwiające Użytkownikowi lub Nomady przechowywanie informacji kierowanych osobiście do niego w sposób umożliwiający dostęp do informacji w przyszłości przez czas odpowiedni do celów, jakim te informacje służą, i pozwalający na odtworzenie przechowywanych informacji w niezmienionej postaci (wiadomość e-mail lub dokument PDF).',
            },
          ],
        },
        {
          id: 'sec-iv',
          heading: 'IV. ROLA NOMADY I STATUS MIKROPRZEDSIĘBIORCY',
          items: [
            {
              num: '1.',
              text: 'Nomady świadczy usługi drogą elektroniczną polegające na udostępnianiu platformy internetowej, na której Użytkownicy mogą publikować, przeglądać i omawiać Oferty, składać Zamówienia, uzgadniać przekazanie Przedmiotów oraz korzystać z obsługi płatności.',
            },
            {
              num: '2.',
              text: 'Umowa sprzedaży lub najmu jest zawierana bezpośrednio między Sprzedawcą a Kupującym. Nomady nie jest stroną Umów sprzedaży ani najmu.',
            },
            {
              num: '3.',
              text: 'O ile przepisy prawa lub niniejszy Regulamin nie stanowią inaczej, Nomady samodzielnie nie weryfikuje istnienia, stanu, pochodzenia, jakości, bezpieczeństwa ani legalności Przedmiotu oraz prawdziwości oświadczeń Użytkownika.',
            },
            {
              num: '4.',
              text: 'Nomady działa jako mikroprzedsiębiorca (mniej niż 10 pracowników oraz roczny obrót lub suma bilansowa nieprzekraczająca 2 mln EUR). Ustawowe zwolnienia dla mikroprzedsiębiorców wynikające z Aktu o usługach cyfrowych (DSA) oraz Europejskiego Aktu o Dostępności (EAA) mają zastosowanie, dopóki Nomady spełnia kryteria mikroprzedsiębiorcy; niezależnie od tego Nomady stosuje przejrzyste uzasadnianie decyzji, obsługę zgłoszeń oraz obowiązkowe ujawnienia konsumenckie.',
            },
          ],
        },
        {
          id: 'sec-v',
          heading: 'V. KONTA, WERYFIKACJA I USŁUGI ELEKTRONICZNE',
          items: [
            {
              num: '1.',
              text: 'Umowa o świadczenie usług drogą elektroniczną z Nomady zostaje zawarta na czas nieokreślony: (a) w zakresie funkcji niewymagających konta (przeglądanie ogólnodostępnych treści i Ofert) — z chwilą rozpoczęcia korzystania z danej funkcji, oraz (b) w zakresie funkcji wymagających konta (publikowanie Ofert, składanie Zamówień oraz komunikacja) — z chwilą skutecznej rejestracji konta Nomady i akceptacji Regulaminu.',
            },
            {
              num: '2.',
              text: 'Aby korzystać z usług sprzedaży i najmu, Użytkownik musi mieć ukończone 18 lat, posiadać pełną zdolność do czynności prawnych oraz zweryfikowane konto Nomady. Spełnienie warunku pełnoletności Użytkownik potwierdza przy rejestracji konta; w razie uzasadnionych wątpliwości Nomady może zażądać dodatkowego potwierdzenia lub ograniczyć albo zawiesić dostęp do konta. Wymagania techniczne obejmują urządzenie z dostępem do Internetu, aktualną przeglądarkę lub aplikację, aktywny adres e-mail oraz numer telefonu komórkowego.',
            },
            {
              num: '3.',
              text: 'Podstawowa weryfikacja wymaga potwierdzenia adresu e-mail oraz numeru telefonu komórkowego. Ewentualne dodatkowe kontrole potwierdzają wyłącznie wykonanie konkretnych czynności sprawdzających i nie stanowią gwarancji uczciwości, własności ani statusu prawnego Użytkownika.',
            },
            {
              num: '4.',
              text: 'Użytkownicy muszą chronić dane logowania, nie mogą udostępniać kont, tworzyć nieuprawnionych wielokrotnych kont, podawać fałszywych informacji ani używać zautomatyzowanych narzędzi naruszających bezpieczeństwo Platformy, przeciążających infrastrukturę lub obchodzących Regulamin.',
            },
          ],
        },
        {
          id: 'sec-vi',
          heading: 'VI. SPRZEDAWCY PRYWATNI I PRZEDSIĘBIORCY',
          items: [
            {
              num: '1.',
              text: 'Podczas rejestracji oraz publikowania Oferty Sprzedawca oświadcza, czy działa jako osoba prywatna, czy jako Przedsiębiorca. Status ten jest wyraźnie widoczny dla Kupujących przed złożeniem Zamówienia.',
            },
            {
              num: '2.',
              text: 'O statusie decyduje rzeczywisty charakter działalności (z uwzględnieniem wskaźników z Załącznika B: skali, częstotliwości, celu odsprzedaży oraz regularności). Jeżeli Nomady ma uzasadnione powody sądzić, że osoba deklarująca status prywatny faktycznie działa jako Przedsiębiorca, wzywa do wyjaśnienia lub korekty w terminie 14 dni oraz może ograniczyć nowe Oferty do czasu wyjaśnienia. Jeżeli w wyznaczonym terminie 14 dni nie wpłyną wystarczające wyjaśnienia ani nie zostanie dokonana odpowiednia korekta statusu, Nomady może utrzymać ograniczenie nowych Ofert albo zawiesić konto lub możliwość publikacji do czasu wyjaśnienia sprawy, z zachowaniem zasady proporcjonalności.',
            },
            {
              num: '3.',
              text: 'Gdy sprzedaje Przedsiębiorca, ponosi on pełną odpowiedzialność za wykonanie swoich ustawowych obowiązków wobec Konsumentów (w tym obowiązków informacyjnych przed zawarciem umowy, zasad informowania o obniżkach cen, prawa odstąpienia od umowy oraz odpowiedzialności za brak zgodności towaru z umową); pomocnicze wzory i wskazówki zawarto w Załącznikach nr 1, 2 i 3. Gdy sprzedaje osoba prywatna albo gdy Konsument sprzedaje Przedsiębiorcy, przepisy właściwe dla sprzedaży przedsiębiorca–konsument nie mają zastosowania do samej umowy sprzedaży.',
            },
          ],
        },
        {
          id: 'sec-vii',
          heading: 'VII. OFERTY I PRZEDMIOTY ZAKAZANE',
          items: [
            {
              num: '1.',
              text: 'Sprzedawca musi być właścicielem Przedmiotu lub posiadać prawo do jego sprzedaży, dokładnie go opisać, ujawnić znane wady lub uszkodzenia oraz podać co najmniej trzy wyraźne, nieedytowane zdjęcia faktycznego Przedmiotu (bez zdjęć katalogowych), kategorię, poziom stanu, wymiary (dla mebli i dużych rzeczy), przybliżony rok zakupu oraz markę (jeśli są znane), dzielnicę Warszawy i cenę.',
            },
            {
              num: '2.',
              text: 'Przedmioty wskazane w Załączniku A (zakazane, podrobione, kradzione lub niebezpieczne) są zabronione. Sprzedawca niezwłocznie aktualizuje lub usuwa Ofertę, gdy Przedmiot przestaje być dostępny.',
            },
          ],
        },
        {
          id: 'sec-viii',
          heading: 'VIII. ZAMÓWIENIE, PŁATNOŚĆ I ZAWARCIE UMOWY SPRZEDAŻY (PRZED WYDANIEM)',
          items: [
            {
              num: '1.',
              text: 'Na Platformie udostępnia się główne cechy Przedmiotu, łączną cenę w PLN (w tym należne podatki oraz ewentualne koszty przekazania lub dostawy), ewentualną Opłatę za Usługę, status Sprzedawcy, warunki płatności i przekazania oraz zasady odstąpienia i reklamacji.',
            },
            {
              num: '2.',
              text: 'Kupujący wybiera Przedmiot i składa Zamówienie poprzez kliknięcie w okienku przycisku „Złóż zamówienie z obowiązkiem zapłaty”. Samo złożenie Zamówienia nie oznacza jeszcze zawarcia Umowy sprzedaży — Umowa sprzedaży zostaje zawarta z chwilą łącznego spełnienia dwóch przesłanek: potwierdzenia Zamówienia przez Sprzedawcę i zapłaty przez Kupującego.',
            },
            {
              num: '3.',
              text: 'Sprzedawca ma 48 godzin na zaakceptowanie lub odrzucenie Zamówienia. Akceptacja jest wysyłana pocztą elektroniczną i potwierdza odpowiednie szczegóły Zamówienia. Jeżeli płatność nie nastąpiła wcześniej przy składaniu Zamówienia, termin płatności wynosi maksymalnie 48 godzin od chwili wysłania potwierdzenia przez Sprzedawcę. Jeżeli Sprzedawca nie potwierdzi Zamówienia w terminie 48 godzin lub je odrzuci, Zamówienie wygasa, a Kupujący nie zostaje obciążony opłatą, zaś w przypadku wcześniejszego wpłacenia środków - podlegają one zwrotowi.',
            },
            {
              num: '4.',
              text: 'Umowa sprzedaży zostaje zawarta wyłącznie wtedy, gdy Kupujący złożył Zamówienie, Sprzedawca je potwierdził, a Kupujący dokonał płatności w określonym terminie. W razie bezskutecznego upływu terminu na płatność potwierdzenie Sprzedawcy traci ważność, Zamówienie wygasa, a Umowa sprzedaży nie dochodzi do skutku.',
            },
          ],
        },
        {
          id: 'sec-ix',
          heading: 'IX. CENY, DOSTAWCA USŁUG PŁATNICZYCH I OPŁATY',
          items: [
            {
              num: '1.',
              text: 'Ceny podaje się w złotych polskich (PLN). Cena Przedsiębiorcy musi obejmować należne podatki oraz zasady informowania o obniżkach cen (podawanie najniższej ceny, która obowiązywała w okresie 30 dni przed wprowadzeniem obniżki, a dla towarów oferowanych krócej niż 30 dni — najniższej ceny od dnia rozpoczęcia oferowania do dnia obniżki; dla towarów szybko psujących się lub z krótkim terminem przydatności — ceny sprzed pierwszego zastosowania obniżki).',
            },
            {
              num: '2.',
              text: `Płatności obsługuje Dostawca Usług Płatniczych ${psp}. Nomady nie przechowuje danych kart płatniczych ani nie świadczy usług płatniczych.`,
            },
            {
              num: '3.',
              text: 'Ewentualna Opłata za Usługę jest wyraźnie wskazywana przed złożeniem Zamówienia. Wprowadzenie lub zmiana Opłaty za Usługę wymaga uprzedniej publikacji i poinformowania z co najmniej 30-dniowym wyprzedzeniem oraz nie dotyczy już zawartych Umów sprzedaży.',
            },
          ],
        },
        {
          id: 'sec-x',
          heading: 'X. PRZEKAZANIE, NIEPRAWIDŁOWOŚCI NA MIEJSCU ORAZ ODMOWA PRZYJĘCIA / ODSTĄPIENIE',
          items: [
            {
              num: '1.',
              text: 'Kupujący i Sprzedawca uzgadniają termin i miejsce osobistego przekazania Przedmiotu za pośrednictwem Platformy. Polecane punkty przekazania mają charakter pomocniczy. Nomady nie odpowiada za zdarzenia podczas spotkań.',
            },
            {
              num: '2.',
              text: 'Kupujący powinien dokładnie sprawdzić Przedmiot przy odbiorze, jeszcze przed dokonaniem potwierdzenia przekazania na stronie lub w aplikacji. Jeżeli w chwili odbioru okaże się, że Przedmiot nie odpowiada istotnym cechom Oferty — w szczególności odbiega od jej opisu, wykazuje istotne braki lub uszkodzenia — Kupujący może odmówić jego przyjęcia, zgłaszając ten fakt za pośrednictwem Platformy oraz załączając odpowiednią dokumentację, w tym zdjęcia i opis stwierdzonych rozbieżności. W takim przypadku zgłoszenie podlega rozpatrzeniu przez Nomady. Po dokonaniu oceny zgłoszenia i jego potwierdzeniu przez Nomady, Dostawca Usług Płatniczych uruchamia zwrot środków na rzecz Kupującego, z uwzględnieniem zasad rozliczania opłat oraz ewentualnych kosztów płatniczych, o których Kupujący został poinformowany przed zawarciem transakcji.',
            },
            {
              num: '3.',
              text: 'W trakcie odbioru obie strony potwierdzają na Platformie datę, godzinę oraz sam fakt przekazania Przedmiotu, przy czym Kupujący może dodatkowo zamieścić zdjęcia oraz uwagi odnoszące się do stanu Przedmiotu. Brak zgodnego potwierdzenia przez obie strony nie oznacza automatycznej akceptacji stanowiska ani roszczeń którejkolwiek ze stron. Nomady archiwizuje elektroniczny zapis zdarzeń w Rejestrze Przekazania w celu obsługi reklamacji i sporów, prawidłowego rozliczania płatności oraz realizacji obowiązków wynikających z przepisów prawa.',
            },
            {
              num: '4.',
              text: 'O ile zamówienie zostało potwierdzone, a płatność została dokonana w całości za pośrednictwem Platformy, potwierdzenie odbioru złożone przez Kupującego stanowi dla Nomady oraz Dostawcy Usług Płatniczych dyspozycję do uruchomienia wypłaty środków na rzecz Sprzedawcy. Dokonanie takiego potwierdzenia nie wyłącza ani nie ogranicza odpowiedzialności stron wynikającej z bezwzględnie obowiązujących przepisów prawa.',
            },
            {
              num: '5.',
              text: 'W przypadku gdy którakolwiek ze stron nie uzupełni Rejestru Przekazania, Nomady kieruje do niej przypomnienie za pośrednictwem Platformy oraz wiadomości e-mail. Jeżeli pomimo wezwania Rejestr pozostanie nieuzupełniony przez 48 godzin, Dostawca Usług Płatniczych może zwolnić środki na rzecz Sprzedawcy, pod warunkiem że nie zgłoszono sporu oraz nie występują przeszkody techniczne lub operacyjne wynikające z zasad działania usługi płatniczej.',
            },
            {
              num: '6.',
              text: 'Ryzyko przypadkowej utraty lub uszkodzenia Przedmiotu przechodzi na Kupującego z chwilą objęcia go w posiadanie.',
            },
          ],
        },
        {
          id: 'sec-xi',
          heading: 'XI. ODSTĄPIENIE OD UMOWY I REKLAMACJE (SPRZEDAWCA ORAZ NOMADY)',
          items: [
            {
              num: '1.',
              text: 'Zakup od osoby prywatnej: Ustawowe 14-dniowe konsumenckie prawo odstąpienia od umowy zawartej na odległość nie przysługuje przy sprzedaży między osobami prywatnymi. Ewentualny zwrot zależy od uzgodnień stron; nie ogranicza to prawa Kupującego do odmowy przyjęcia Przedmiotu na miejscu, jeżeli coś odbiega od ustaleń lub opisu (Rozdział X pkt 2), ani uprawnień związanych z wadami na podstawie przepisów prawa.',
            },
            {
              num: '2.',
              text: 'Zakup od Przedsiębiorcy: Konsument (oraz przedsiębiorca na prawach konsumenta z art. 7aa ustawy o prawach konsumenta) ma 14 dni (a w przypadku umowy zawartej podczas nieumówionej wizyty w miejscu zamieszkania lub zwykłego pobytu konsumenta albo wycieczki — 30 dni) na odstąpienie od umowy bez podania jakiejkolwiek przyczyny, na zasadach określonych w Załączniku nr 1 (pouczenie ustawowe) oraz z wykorzystaniem wzoru z Załącznika nr 2, w tym również wtedy, gdy nieprawidłowość zostanie zauważona przy odbiorze lub wkrótce po nim, chyba że zachodzi wyjątek ustawowy z art. 38 ustawy o prawach konsumenta.',
            },
            {
              num: '3.',
              text: 'Umowa o usługi elektroniczne z Nomady: Konsument zawierający na odległość umowę o usługi elektroniczne z Nomady może od niej odstąpić w terminie 14 dni od zawarcia bez podania jakiejkolwiek przyczyny, chyba że usługa została w pełni wykonana za wyraźną zgodą Konsumenta i po poinformowaniu go przed rozpoczęciem świadczenia o utracie prawa odstąpienia. Niezależnie od odstąpienia Użytkownik zamyka konto w każdym czasie na zasadach z Rozdziału XVIII.',
            },
            {
              num: '4.',
              text: 'Wady i reklamacje wobec Sprzedawcy: Zasady odpowiedzialności za wady lub brak zgodności Przedmiotu z Umową sprzedaży zależą od statusu stron transakcji.',
              subItems: [
                {
                  label: '4.1.',
                  text: 'W przypadku gdy Sprzedawca działa jako Przedsiębiorca, a Kupujący jest Konsumentem (w tym osobą fizyczną zawierającą Umowę sprzedaży bezpośrednio związaną z jej działalnością gospodarczą, lecz nieposiadającą dla niej charakteru zawodowego), Sprzedawca odpowiada za brak zgodności Przedmiotu z Umową sprzedaży przez 2 lata od dnia jego dostarczenia na podstawie przepisów ustawy o prawach konsumenta (przy czym w przypadku Przedmiotów używanych strony mogą uzgodnić skrócenie tego okresu do nie mniej niż 1 roku) oraz udziela odpowiedzi na reklamację Konsumenta w terminie 14 dni od jej otrzymania na Trwałym Nośniku, a brak odpowiedzi w tym terminie oznacza uznanie reklamacji zgodnie z art. 7a ustawy o prawach konsumenta.',
                },
                {
                  label: '4.2.',
                  text: 'W przypadku gdy Sprzedawca jest osobą prywatną (niebędącą Przedsiębiorcą), niezależnie od statusu Kupującego, odpowiedzialność Sprzedawcy za wady Przedmiotu regulują przepisy Kodeksu cywilnego o rękojmi, przy czym odpowiedzialność ta może zostać ograniczona lub wyłączona w granicach dopuszczalnych przez prawo i przy wyraźnym zastrzeżeniu, z wyjątkiem wad podstępnie zatajonych przez Sprzedawcę, a 14-dniowy termin na uznanie reklamacji z ustawy o prawach konsumenta nie ma zastosowania.',
                },
                {
                  label: '4.3.',
                  text: 'W przypadku transakcji pomiędzy Przedsiębiorcami (gdy zakup ma dla Kupującego charakter zawodowy), odpowiedzialność za wady Przedmiotu regulują przepisy Kodeksu cywilnego o rękojmi, o ile strony nie ograniczyły jej lub nie wyłączyły na zasadach dopuszczalnych przez prawo.',
                },
              ],
            },
            {
              num: '5.',
              text: `Reklamacje dotyczące usług Nomady: Reklamacje dotyczące usług elektronicznych Nomady składa się na adres e-mail: ${email} (podając dane konta, opis nieprawidłowości, datę zdarzenia oraz żądanie). Nomady odpowiada na Trwałym Nośniku w terminie 14 dni; brak odpowiedzi w ciągu 14 dni na reklamację złożoną przez Konsumenta (lub podmiot z art. 7aa) oznacza uznanie reklamacji. Konsument może również skorzystać z pozasądowej pomocy (w tym rzecznika konsumentów lub Inspekcji Handlowej).`,
            },
          ],
        },
        {
          id: 'sec-xii',
          heading: 'XII. OBSŁUGA ROSZCZEŃ W PŁATNOŚCIACH',
          items: [
            {
              num: '1.',
              text: 'Jeżeli Przedmiot nie został przekazany lub istotnie odbiega od Oferty (albo przy odbiorze na miejscu ujawniono nieprawidłowości) albo strona nie wykonuje obowiązków przy przekazaniu, zgłoszenie składa się w ciągu 48 godzin od przekazania lub uzgodnionego terminu przekazania (spóźnione zgłoszenie może zostać rozpatrzone, o ile nie uniemożliwia rzetelnej oceny; nie ogranicza to praw ustawowych).',
            },
            {
              num: '2.',
              text: 'Nomady udostępnia dowody drugiej stronie (wyznaczając 48 godziny na odpowiedź) i ocenia materiały wyłącznie w celu dyspozycji płatniczych u Dostawcy Usług Płatniczych. Operacyjna ocena Nomady nie zastępuje postępowania sądowego ani nie przesądza o odpowiedzialności prawnej stron.',
            },
          ],
        },
        {
          id: 'sec-xiii',
          heading: 'XIII. ODPOWIEDZIALNOŚĆ',
          items: [
            {
              num: '1.',
              text: 'Strony Umowy sprzedaży ponoszą wyłączną odpowiedzialność za należyte wykonanie swoich zobowiązań wynikających z tej umowy; w szczególności Sprzedawca odpowiada za stan, legalność pochodzenia, bezpieczeństwo oraz zgodność Przedmiotu z Ofertą i Umową sprzedaży, a Kupujący za zapłatę ceny i odbiór Przedmiotu. Nomady nie jest stroną Umowy sprzedaży i ponosi odpowiedzialność wyłącznie za prawidłowe świadczenie własnych usług drogą elektroniczną w ramach Platformy.',
            },
            {
              num: '2.',
              text: 'Żadne postanowienie Regulaminu nie wyłącza ani nie ogranicza odpowiedzialności, której wyłączenie lub ograniczenie jest niedopuszczalne na mocy bezwzględnie obowiązujących przepisów prawa, w tym w szczególności odpowiedzialności za szkodę wyrządzoną umyślnie oraz praw przysługujących Konsumentom.',
            },
          ],
        },
        {
          id: 'sec-xiv',
          heading: 'XIV. ZAKAZANE DZIAŁANIA I MODERACJA',
          items: [
            {
              num: '1.',
              text: 'Użytkownikom nie wolno wystawiać zakazanych lub niebezpiecznych Przedmiotów, błędnie opisywać Przedmiotów, sprzedawać podróbek lub rzeczy kradzionych, naruszać praw, przekazywać treści bezprawnych, przenosić transakcji poza Platformę w celu obejścia zasad, tworzyć fałszywych kont, manipulować ocenami ani nękać innych osób.',
            },
            {
              num: '2.',
              text: `Każdy może zgłosić Nomady treść uznawaną za bezprawną. Usuwając Ofertę lub ograniczając konto, Nomady podaje przyczyny i fakty stanowiące podstawę decyzji, a Użytkownik może zakwestionować decyzję, pisząc na adres e-mail: ${email}. Nomady rozpatruje odwołania bez zbędnej zwłoki i cofa nieuzasadnione działania.`,
            },
          ],
        },
        {
          id: 'sec-xv',
          heading: 'XV. OPINIE I WYŚWIETLANIE OFERT',
          items: [
            {
              num: '1.',
              text: 'Opinie publikowane na Platformie muszą być rzetelne, rzeczowe oraz dotyczyć wyłącznie rzeczywistej transakcji zawartej przez Użytkownika za pośrednictwem Platformy. Zabrania się publikowania opinii fałszywych, wprowadzających w błąd, nieodnoszących się do przedmiotu transakcji, a także zawierających treści bezprawne, obraźliwe, wulgarne, zniesławiające, naruszające dobra osobiste innych osób lub stanowiące czyn nieuczciwej konkurencji. Nomady zapewnia weryfikację autentyczności opinii poprzez powiązanie możliwości ich wystawienia wyłącznie ze sfinalizowaną transakcją na Platformie oraz publikuje wszystkie opinie spełniające wymogi Regulaminu (zarówno pozytywne, jak i negatywne), a szczegółowe zasady publikowania i weryfikacji opinii udostępnia bezpośrednio na Platformie. Nomady ma prawo odmówić publikacji, usunąć lub odpowiednio oznaczyć opinię naruszającą prawo lub Regulamin, informując o tym jej autora wraz z uzasadnieniem oraz pouczeniem o możliwości złożenia odwołania.',
            },
            {
              num: '2.',
              text: 'Główne parametry decydujące o plasowaniu (kolejności wyświetlania) Ofert przedstawianych Użytkownikowi w wyniku wyszukiwania na Platformie oraz ich względne znaczenie są opisane w sposób jasny i zrozumiały bezpośrednio w interfejsie Platformy (w sekcji dotyczącej zasad wyszukiwania i plasowania Ofert). Domyślnie o kolejności prezentowanych Ofert decydują w pierwszej kolejności trafność dopasowania do kryteriów wyszukiwania oraz aktualność (data publikacji lub odświeżenia) Oferty, a w dalszej kolejności lokalizacja oraz kompletność opisu Oferty, przy czym Użytkownik może samodzielnie zmieniać porządek wyświetlania za pomocą dostępnych opcji sortowania i filtrowania (np. według ceny, daty dodania lub odległości). W przypadku wprowadzenia przez Nomady odpłatnych usług promowania lub wyróżniania Ofert, uiszczenie wynagrodzenia przez Sprzedawcę będzie wpływać na wyższą pozycję promowanej Oferty w wynikach wyszukiwania lub w wyznaczonych sekcjach Platformy, a każda taka Oferta zostanie wyraźnie i jednoznacznie oznaczona jako promowana lub sponsorowana.',
            },
          ],
        },
        {
          id: 'sec-xvi',
          heading: 'XVI. PODATKI I RAPORTOWANIE',
          items: [
            {
              num: '1.',
              text: 'Każdy Sprzedawca samodzielnie odpowiada za ocenę obowiązków podatkowych i rejestracji działalności, zapłatę należnych podatków oraz realizację wymogów VAT i KSeF, o ile mają zastosowanie.',
            },
            {
              num: '2.',
              text: 'Jeżeli przepisy prawa dotyczące wymiany informacji podatkowych (w tym przepisy implementujące dyrektywę DAC7) zobowiązują Nomady do pozyskania, weryfikacji lub przekazania właściwym organom podatkowym informacji o Sprzedawcach lub zawartych przez nich transakcjach (w szczególności po przekroczeniu przez Sprzedawcę ustawowych progów liczby transakcji lub wysokości wynagrodzenia), Sprzedawca jest zobowiązany do niezwłocznego przekazania Nomady wymaganych prawem danych i dokumentów na wezwanie Nomady. W przypadku nieprzekazania wymaganych danych w wyznaczonym terminie mimo ponownych wezwań, Nomady jest uprawnione i zobowiązane zgodnie z przepisami prawa do wstrzymania wypłaty środków należnych Sprzedawcy z tytułu transakcji lub ograniczenia funkcjonalności Konta (w tym zablokowania możliwości wystawiania Ofert) do czasu ich uzupełnienia. Nomady przekazuje Sprzedawcy podlegającemu raportowaniu informację o zakresie danych przekazanych organom podatkowym w terminie i na zasadach określonych w przepisach prawa.',
            },
          ],
        },
        {
          id: 'sec-xvii',
          heading: 'XVII. DANE OSOBOWE, POLITYKA PRYWATNOŚCI I KOMUNIKACJA ELEKTRONICZNA',
          items: [
            {
              num: '1.',
              text: 'Nomady przetwarza dane osobowe zgodnie z RODO oraz Polityką Prywatności Nomady (opublikowaną na Platformie), określającą dane administratora, cele, podstawy prawne, odbiorców, okresy przechowywania, prawa osób, których dane dotyczą, zasady plików cookies i podobnych technologii zgodnie z Prawem komunikacji elektronicznej oraz prawo wniesienia skargi do Prezesa UODO.',
            },
            {
              num: '2.',
              text: 'Dane udostępnione na potrzeby przekazania mogą być wykorzystywane wyłącznie do uzgodnienia i przeprowadzenia przekazania. Przed przekazaniem urządzenia zdolnego do przechowywania danych osobowych Sprzedawca usuwa dane osobowe i odłącza powiązane konta.',
            },
            {
              num: '3.',
              text: 'Korzystanie z usług internetowych wiąże się z zagrożeniami technicznymi (złośliwe oprogramowanie, phishing, nieuprawniony dostęp); zaleca się aktualne oprogramowanie i silne hasła. Komunikacja handlowa jest kierowana wyłącznie za uprzednią zgodą, gdy wymaga tego prawo, i można ją w każdej chwili cofnąć.',
            },
          ],
        },
        {
          id: 'sec-xviii',
          heading: 'XVIII. ZAMKNIĘCIE KONTA, ZMIANY REGULAMINU I PRAWO WŁAŚCIWE',
          items: [
            {
              num: '1.',
              text: 'Użytkownik może w każdym czasie wypowiedzieć umowę o świadczenie usług Platformy i zamknąć swoje Konto (za pośrednictwem odpowiedniej funkcji w ustawieniach Konta lub przesyłając oświadczenie drogą elektroniczną na adres kontaktowy Nomady) ze skutkiem natychmiastowym, pod warunkiem zakończenia i rozliczenia wszystkich rozpoczętych przez niego transakcji oraz uregulowania należności wobec Nomady. Zamknięcie Konta przez Użytkownika powoduje automatyczne wygaśnięcie aktywnych usług dodatkowych przypisanych do Konta lub Ofert (w tym płatnego promowania) bez prawa do zwrotu opłaty za niewykorzystany okres, nie wpływa natomiast na zawarte już Umowy sprzedaży, trwające dostawy lub przekazania ani zgłoszone roszczenia.',
            },
            {
              num: '2.',
              text: 'Nomady może wypowiedzieć Użytkownikowi umowę o świadczenie usług Platformy:',
              subItems: [
                {
                  label: 'a)',
                  text: 'z zachowaniem 14-dniowego okresu wypowiedzenia — wyłącznie z ważnych przyczyn, którymi są: zakończenie działalności Platformy lub określonej usługi, zmiana przepisów prawa lub wydanie decyzji organu bądź orzeczenia sądu uniemożliwiających dalsze świadczenie usług na dotychczasowych zasadach, brak jakiejkolwiek aktywności na Koncie przez nieprzerwany okres co najmniej 24 miesięcy pomimo uprzedniego wezwania do potwierdzenia chęci utrzymania Konta, bądź powtarzające się naruszanie Regulaminu pomimo wezwania do zaprzestania naruszeń;',
                },
                {
                  label: 'b)',
                  text: 'ze skutkiem natychmiastowym — gdy Użytkownik dopuszcza się zakazanych działań określonych w Rozdziale XIV, w szczególności publikuje treści bezprawne, oferuje przedmioty zakazane prawem, dopuszcza się oszustwa lub działań zagrażających bezpieczeństwu Platformy i Użytkowników, obchodzi system płatności Platformy, zakłada kolejne Konta w celu obejścia nałożonej blokady albo nie przekazuje danych wymaganych przepisami prawa (w tym dotyczących raportowania podatkowego DAC7 lub weryfikacji przez dostawcę usług płatniczych) pomimo dwukrotnego wezwania i upływu wyznaczonego ustawowo terminu.',
                },
              ],
            },
            {
              num: '3.',
              text: 'Oświadczenie Nomady o wypowiedzeniu umowy przekazywane jest Użytkownikowi na Trwałym Nośniku (wiadomością e-mail) wraz ze wskazaniem przyczyny i uzasadnieniem decyzji oraz informacją o możliwości złożenia odwołania na zasadach określonych w Rozdziale XIV, przy czym wobec Użytkownika będącego Przedsiębiorcą korzystającym z Platformy jako sprzedawca zastosowanie mają terminy powiadomienia i zasady wynikające z rozporządzenia (UE) 2019/1150 (P2B), o ile nie zachodzą ustawowe wyjątki. Rozwiązanie umowy przez Nomady nie wpływa na ważność i wykonanie zawartych wcześniej Umów sprzedaży, trwające dostawy lub przekazania ani rozliczenie należnych środków.',
            },
            {
              num: '4.',
              text: 'Nomady może zmienić Regulamin z ważnych przyczyn (w szczególności w razie zmiany funkcjonalności lub zakresu usług Platformy, zmiany opłat lub prowizji, zmiany przepisów prawa albo wydania wiążącej decyzji organu lub orzeczenia sądu), powiadamiając o tym Użytkowników na Trwałym Nośniku (wiadomością e-mail) z co najmniej 15-dniowym wyprzedzeniem. Użytkownik, który nie akceptuje zmian, może przed dniem ich wejścia w życie wypowiedzieć umowę o świadczenie usług Platformy i zamknąć Konto; Umowy sprzedaży zawarte przed dniem wejścia w życie zmian podlegają dotychczasowej wersji Regulaminu.',
            },
            {
              num: '5.',
              text: 'Regulamin oraz Umowy sprzedaży podlegają prawu polskiemu. Wybór prawa polskiego nie pozbawia Konsumenta bezwzględnie obowiązującej ochrony przyznanej mu na podstawie przepisów prawa państwa jego zwykłego pobytu, a spory z udziałem Konsumentów rozstrzygają sądy właściwe według przepisów o ochronie konsumenta; w relacjach z podmiotami niebędącymi Konsumentami sądem wyłącznie właściwym jest sąd właściwy dla siedziby Nomady.',
            },
          ],
        },
        {
          id: 'sec-xix',
          heading: 'XIX. NOMADY NAJEM — ELASTYCZNY WYNAJEM I KAUCJE',
          items: [
            {
              num: '1.',
              text: 'W ramach usługi najmu Najemca może zarezerwować ruchomy Przedmiot na wskazany przedział dni w Warszawie według przejrzystej taryfy (stawka dzienna, 7-dniowy rabat tygodniowy oraz 28-dniowa stawka miesięczna) prezentowanej przed złożeniem Zamówienia.',
            },
            {
              num: '2.',
              text: 'Właściciel może określić zwrotną kaucję zabezpieczającą (w PLN), uwidocznioną w podsumowaniu koszyka przed potwierdzeniem Zamówienia. Kaucja służy wyłącznie zabezpieczeniu zwrotu Przedmiotu w stanie niepogorszonym ponad normalne zużycie wynikające z prawidłowego używania.',
            },
            {
              num: '3.',
              text: 'Przy wydaniu oraz zwrocie Przedmiotu strony potwierdzają jego stan w Rejestrze Przekazania (zalecane zdjęcia przy odbiorze i zwrocie). Zwrot kaucji następuje niezwłocznie po potwierdzeniu prawidłowego zwrotu, o ile w ciągu 48 godzin od ustalonego terminu zwrotu nie zgłoszono udokumentowanej szkody lub braku zwrotu.',
            },
            {
              num: '4.',
              text: 'Najemca odpowiada za terminowy zwrot Przedmiotu i należytą pieczę nad nim w czasie pobytu w Warszawie; przedłużenie okresu najmu wymaga akceptacji Właściciela na Platformie.',
            },
          ],
        },
        {
          id: 'sec-xx',
          heading: 'XX. WYDARZENIA SPOŁECZNOŚCIOWE I ŻYWA MAPA DZIELNIC',
          items: [
            {
              num: '1.',
              text: 'Zweryfikowani Użytkownicy mogą publikować lokalne wydarzenia i spotkania w Warszawie (coworking, wymiany sprzętu, spotkania sąsiedzkie). Za organizację, bezpieczeństwo w miejscu spotkania, zgodność z prawem oraz ewentualne warunki udziału odpowiada wyłącznie Organizator wskazany w opisie wydarzenia.',
            },
            {
              num: '2.',
              text: 'Zapis (RSVP) i kod biletu mają charakter informacyjny oraz organizacyjny; Użytkownik może anulować swój udział przed rozpoczęciem wydarzenia za pośrednictwem Platformy.',
            },
            {
              num: '3.',
              text: 'Udostępnienie swojej przybliżonej obecności w dzielnicy na Żywej Mapie Warszawy jest całkowicie dobrowolne (wymaga aktywnego włączenia przez Użytkownika w Paszporcie Nomada). Publiczna mapa prezentuje wyłącznie przybliżony punkt na siatce dzielnicy (~500 m) i nigdy nie ujawnia dokładnego adresu zamieszkania.',
            },
          ],
        },
      ],
      annexes: [
        {
          id: 'annex-a',
          heading: 'ZAŁĄCZNIK A — PRZEDMIOTY ZAKAZANE',
          paragraphs: [
            'Towary podrobione lub naruszające prawa własności intelektualnej, znaki towarowe lub prawa autorskie; rzeczy kradzione lub takie, którymi Użytkownik nie ma prawa rozporządzać; broń palna, amunicja, materiały wybuchowe i niebezpieczne ostrza objęte ograniczeniami; leki, wyroby medyczne, suplementy oraz produkty z apteki lub na receptę; alkohol, tytoń, produkty nikotynowe i e-papierosy; żywe zwierzęta i gatunki chronione; produkty krytyczne dla bezpieczeństwa o niepewnej historii (foteliki samochodowe, kaski, sprzęt wspinaczkowy, środki ochrony indywidualnej); urządzenia przechowujące dane bez resetu i odłączenia kont; produkty wycofane lub niebezpieczne (naruszające GPSR lub przepisy o bezpieczeństwie produktów); usługi, treści cyfrowe, subskrypcje, bilety, konta lub vouchery; oraz przedmioty wymagające licencji przez Nomady.',
          ],
        },
        {
          id: 'annex-b',
          heading: 'ZAŁĄCZNIK B — WSKAŹNIKI DZIAŁALNOŚCI GOSPODARCZEJ (PRZEDSIĘBIORCA)',
          paragraphs: [
            'Żaden pojedynczy czynnik nie przesądza o ocenie; Nomady bierze pod uwagę całokształt okoliczności i umożliwia złożenie wyjaśnień. Wskaźniki obejmują liczbę i częstotliwość Ofert oraz sprzedaży w czasie, nabywanie rzeczy w celu odsprzedaży zamiast sprzedaży własnych rzeczy używanych, oferowanie wielu sztuk lub podobnych modeli, nowy, nieużywany lub fabrycznie zapakowany stan, oferowanie dostawy, faktur, gwarancji lub obsługi posprzedażowej, łączną wartość sprzedaży oraz zorganizowany, ciągły i zarobkowy charakter aktywności.',
          ],
        },
        {
          id: 'annex-1',
          heading: 'ZAŁĄCZNIK NR 1 — INFORMACJE DOTYCZĄCE KORZYSTANIA Z PRAWA ODSTĄPIENIA OD UMOWY (WZÓR POUCZENIA Z USTAWY)',
          paragraphs: [
            'Prawo odstąpienia od umowy — W przypadku umów zawieranych z Przedsiębiorcą lub umów o usługi elektroniczne Nomady mają Państwo prawo odstąpić od umowy w terminie 14 dni bez podania jakiejkolwiek przyczyny (a w przypadku umowy zawartej podczas nieumówionej wizyty lub wycieczki — w terminie 30 dni). Termin do odstąpienia wygasa po upływie 14 dni od dnia objęcia rzeczy w posiadanie przez Państwa lub wskazaną osobę trzecią inną niż przewoźnik, a w przypadku umów o świadczenie usług — od dnia zawarcia umowy.',
            `Sposób i termin wykonania prawa odstąpienia — Aby skorzystać z prawa odstąpienia, należy poinformować Przedsiębiorcę-Sprzedawcę wskazanego w Zamówieniu (lub Nomady w odniesieniu do usług elektronicznych Platformy: ${company}, ${addr}, e-mail: ${email}) o swojej decyzji w drodze jednoznacznego oświadczenia (np. pismo wysłane pocztą lub wiadomość e-mail z potwierdzeniem na trwałym nośniku). Mogą Państwo skorzystać ze wzoru z Załącznika nr 2, jednak nie jest to obowiązkowe. Do zachowania terminu wystarczy wysłanie informacji przed jego upływem.`,
            'Skutki odstąpienia od umowy — W przypadku odstąpienia zwracamy wszystkie otrzymane płatności, w tym koszty dostarczenia rzeczy (z wyjątkiem dodatkowych kosztów wynikających z wybranego sposobu dostarczenia innego niż najtańszy zwykły sposób dostarczenia), niezwłocznie, nie później niż 14 dni od dnia otrzymania informacji o decyzji o odstąpieniu. Zwrot następuje przy użyciu takiego samego sposobu zapłaty bez żadnych opłat z tytułu zwrotu; przy umowach sprzedaży Przedsiębiorca może wstrzymać się ze zwrotem płatności do chwili otrzymania rzeczy z powrotem lub dostarczenia dowodu jej odesłania. Rzeczy należy odesłać lub przekazać na adres zwrotu wskazany w Zamówieniu w terminie 14 dni; bezpośrednie koszty zwrotu i ewentualne zmniejszenie wartości rzeczy wynikające z korzystania wykraczającego poza sprawdzenie jej charakteru, cech i funkcjonowania regulują szczegółowe warunki Przedsiębiorcy (Załącznik nr 3) oraz art. 34 ustawy o prawach konsumenta.',
          ],
        },
        {
          id: 'annex-2',
          heading: 'ZAŁĄCZNIK NR 2 — WZÓR OŚWIADCZENIA O ODSTĄPIENIU OD UMOWY (WZÓR Z USTAWY)',
          paragraphs: [
            'Adresat (nazwa przedsiębiorcy, adres pocztowy oraz telefon i e-mail): …………….……………………— Ja/My niniejszym informuję/informujemy o moim/naszym odstąpieniu od umowy sprzedaży następujących rzeczy / o świadczenie następującej usługi: …………….……………………',
            'Data zawarcia umowy / odbioru: …………….……………………',
            'Imię i nazwisko konsumenta(-ów): …………….……………………',
            'Adres konsumenta(-ów): …………….……………………',
            'Podpis konsumenta(-ów) (tylko jeżeli formularz jest przesyłany w wersji papierowej): …………….……………………,',
            'Data: …………….……………………',
          ],
          copyText: buildWithdrawalFormText(cfg, 'pl'),
        },
        {
          id: 'annex-3',
          heading: 'ZAŁĄCZNIK NR 3 — PAKIET INFORMACYJNY I WZORY DLA SPRZEDAWCÓW BĘDĄCYCH PRZEDSIĘBIORCĄ',
          groups: [
            {
              subtitle: 'Wzór karty informacji przedumowowej Sprzedawcy-Przedsiębiorcy',
              lines: [
                'Firma / imię i nazwisko Przedsiębiorcy-Sprzedawcy: …………….……………………',
                'Adres działalności/siedziby: ………….……………………;',
                'E-mail i telefon kontaktowy………….……………………',
                'Numer rejestrowy / CEIDG / KRS oraz NIP: ………….……………………',
                'Główne cechy towaru/usługi: ………….……………………',
                'Łączna cena z podatkami (PLN) i koszty dostawy/przekazania: ………….……………………',
                'Informacja o obniżce ceny (najniższa cena z 30 dni przed obniżką): ………….……………………',
                'Sposób i termin płatności oraz dostarczenia/przekazania: ………….……………………',
                'Prawo odstąpienia (14/30 dni, warunki i koszty zwrotu z Załączników nr 1 i 2 lub wyjątek z art. 38): ………….……………………',
                'Odpowiedzialność za zgodność towaru z umową (2 lata od dostarczenia) oraz rozpatrywanie reklamacji (termin odpowiedzi: 14 dni): ………….……………………',
              ],
            },
            {
              subtitle: 'Wzór odpowiedzi Przedsiębiorcy-Sprzedawcy na reklamację Konsumenta (na Trwałym Nośniku w terminie do 14 dni)',
              lines: [
                'Data i numer reklamacji: ………….……………………',
                'Dane Przedsiębiorcy-Sprzedawcy (nazwa, adres, e-mail, telefon): ………….……………………',
                'Dane Konsumenta: ………….……………………',
                'Rozstrzygnięcie reklamacji (uznanie w całości / uznanie w części / odmowa wraz z uzasadnieniem faktycznym i prawnym): ………….……………………',
                'Sposób i termin realizacji uznanego roszczenia (naprawa / wymiana / obniżenie ceny / odstąpienie / zwrot środków): ………….……………………',
                'Pouczenie o pozasądowym rozwiązywaniu sporów konsumenckich lub pomocy rzecznika konsumentów: ………….……………………',
              ],
            },
            {
              subtitle: 'Wzór informacji Przedsiębiorcy-Sprzedawcy o warunkach zwrotu towaru przy odstąpieniu od umowy',
              lines: [
                'Adres zwrotu towaru: ………….……………………',
                'Termin odesłania towaru przez Kupującego (nie później niż 14 dni od poinformowania o odstąpieniu): 14 dni;',
                'Bezpośrednie koszty zwrotu towaru ponosi: ………….…………………… (Kupujący / Przedsiębiorca, a gdy towar nie może być odesłany w zwykły sposób pocztą — kwota lub szacowana kwota maksymalna w PLN: ………….……………………);',
                'Odpowiedzialność za zmniejszenie wartości towaru: wyłącznie za korzystanie w sposób inny niż konieczny do stwierdzenia charakteru, cech i funkcjonowania towaru.',
              ],
            },
          ],
        },
      ],
    };
  }

  return {
    docTitle: 'TERMS AND CONDITIONS',
    docSubtitle: 'NOMADY SELL & BUY, RENTALS & COMMUNITY',
    datedLine: `DATED ${effectiveDate}`,
    tocTitle: 'I. TABLE OF CONTENTS',
    toc: [
      { id: 'sec-i', code: 'Section I', label: 'Table of Contents' },
      { id: 'sec-ii', code: 'Section II', label: 'About These Terms' },
      { id: 'sec-iii', code: 'Section III', label: 'Key Definitions' },
      { id: 'sec-iv', code: 'Section IV', label: 'Role of Nomady and Micro-Enterprise Scope' },
      { id: 'sec-v', code: 'Section V', label: 'Accounts, Verification and Electronic Services' },
      { id: 'sec-vi', code: 'Section VI', label: 'Private Sellers and Traders' },
      { id: 'sec-vii', code: 'Section VII', label: 'Listings and Prohibited Items' },
      { id: 'sec-viii', code: 'Section VIII', label: 'Order, Payment and Conclusion of Sale Contract (Before Handover)' },
      { id: 'sec-ix', code: 'Section IX', label: 'Prices, Payment Provider and Fees' },
      { id: 'sec-x', code: 'Section X', label: 'Handover, Issues Found on Site and Refusal / Withdrawal' },
      { id: 'sec-xi', code: 'Section XI', label: 'Withdrawal and Complaints (Seller & Nomady)' },
      { id: 'sec-xii', code: 'Section XII', label: 'Claims Administration' },
      { id: 'sec-xiii', code: 'Section XIII', label: 'Liability' },
      { id: 'sec-xiv', code: 'Section XIV', label: 'Prohibited Conduct and Moderation' },
      { id: 'sec-xv', code: 'Section XV', label: 'Reviews and Ranking' },
      { id: 'sec-xvi', code: 'Section XVI', label: 'Taxes and Reporting' },
      { id: 'sec-xvii', code: 'Section XVII', label: 'Personal Data, Privacy Policy and Electronic Communications' },
      { id: 'sec-xviii', code: 'Section XVIII', label: 'Account Closure, Amendments and Governing Law' },
      { id: 'sec-xix', code: 'Section XIX', label: 'Nomady Rent — Flexible Rentals & Security Deposits' },
      { id: 'sec-xx', code: 'Section XX', label: 'Community Events & Live Neighborhood Map' },
      { id: 'annex-a', code: 'Annex A', label: 'Prohibited Items' },
      { id: 'annex-b', code: 'Annex B', label: 'Indicators of Trader Activity' },
      { id: 'annex-1', code: 'Annex 1', label: 'Information on Exercising the Right of Withdrawal (Statutory Model Notice)' },
      { id: 'annex-2', code: 'Annex 2', label: 'Model Withdrawal Form (Statutory Form)' },
      { id: 'annex-3', code: 'Annex 3', label: 'Information Pack and Templates for Sellers Acting as Traders' },
    ],
    sections: [
      {
        id: 'sec-ii',
        heading: 'II. ABOUT THESE TERMS',
        items: [
          {
            num: '1.',
            text: `These Terms and Conditions ("Terms") govern electronic services provided by ${company} with its registered office in Warsaw, Poland ("Nomady", "we", "us"), as well as sales and rentals of movable items arranged between Users through the Platform (website URL: thenomady.com and any associated Nomady mobile or web application).`,
          },
          {
            num: '2.',
            text: 'These Terms apply to second-hand movable items (household goods, furniture, study equipment and move-in essentials), including peer-to-peer sales, flexible rentals (Section XIX) and community features on the Platform (Section XX).',
          },
          {
            num: '3.',
            text: 'Polish law is the governing law.',
          },
        ],
      },
      {
        id: 'sec-iii',
        heading: 'III. KEY DEFINITIONS',
        items: [
          {
            num: '1.',
            text: `Nomady / we / us: ${company} with its registered office in Warsaw, Poland (registered address: ${addr}, KRS: ${krs}, NIP: ${nip}, REGON: ${regon}, email: ${email}, phone: ${phone}), operating the Platform.`,
          },
          {
            num: '2.',
            text: 'Platform: The website (URL: thenomady.com) and any associated Nomady mobile or web application.',
          },
          {
            num: '3.',
            text: 'User: Any person or organisation with an account on the Platform or using publicly available Platform features where permitted.',
          },
          {
            num: '4.',
            text: 'Seller: A User offering an Item for sale on the Platform.',
          },
          {
            num: '5.',
            text: 'Buyer: A User placing an Order to buy an Item on the Platform.',
          },
          {
            num: '6.',
            text: 'Consumer: A natural person entering into a legal transaction not directly related to their business or professional activity (including, where statutory conditions apply, a natural person running a sole proprietorship under Art. 7aa of the Polish Consumer Rights Act of 30 May 2014).',
          },
          {
            num: '7.',
            text: 'Trader: A Seller acting for purposes related to their business or professional activity. Actual activity determines status, not merely the label chosen.',
          },
          {
            num: '8.',
            text: 'Item / Listing: A movable object offered for sale or rental and the listing describing it on the Platform.',
          },
          {
            num: '9.',
            text: "Order: the Buyer's binding purchase offer for an Item submitted through the Platform.",
          },
          {
            num: '10.',
            text: 'Sale Contract: the sales agreement concluded directly between the Buyer and the Seller as set out in Section VIII.',
          },
          {
            num: '11.',
            text: `Payment Provider: The licensed payment service provider (entity name and details: ${psp}) processing payments and releasing funds under these Terms.`,
          },
          {
            num: '12.',
            text: 'Handover Record: Confirmations, photos, notes and timestamps recorded when an Item is handed over.',
          },
          {
            num: '13.',
            text: 'Service Fee: Any fee charged by Nomady for use of the Platform, clearly displayed before placing an Order.',
          },
          {
            num: '14.',
            text: 'Durable Medium: Any instrument enabling a User or Nomady to store information addressed personally to them in a way accessible for future reference and unchanged reproduction (an email message or a PDF document).',
          },
        ],
      },
      {
        id: 'sec-iv',
        heading: 'IV. ROLE OF NOMADY AND MICRO-ENTERPRISE SCOPE',
        items: [
          {
            num: '1.',
            text: 'Nomady provides electronic services consisting of operating an online platform where Users can publish, browse and discuss Listings, place Orders, arrange handovers and use payment administration.',
          },
          {
            num: '2.',
            text: 'The Sale Contract or rental agreement is concluded directly between the Seller and the Buyer. Nomady is not a party to Sale Contracts or rentals.',
          },
          {
            num: '3.',
            text: "Unless required otherwise by law or these Terms, Nomady does not independently verify an Item's existence, condition, origin, quality, safety or legality, or the truth of a User's statements.",
          },
          {
            num: '4.',
            text: 'Nomady operates as a micro-enterprise (fewer than 10 employees and annual turnover or balance sheet total not exceeding EUR 2 million). Statutory micro-enterprise exemptions under the EU Digital Services Act (DSA) and the European Accessibility Act (EAA) apply while Nomady meets micro-enterprise thresholds; Nomady nonetheless applies transparent moderation reasoning, notice handling and consumer-law disclosures.',
          },
        ],
      },
      {
        id: 'sec-v',
        heading: 'V. ACCOUNTS, VERIFICATION AND ELECTRONIC SERVICES',
        items: [
          {
            num: '1.',
            text: 'An agreement with Nomady for electronic services is concluded for an indefinite period: (a) for non-account features (browsing public content and Listings) — upon starting use of the feature, and (b) for account features (publishing Listings, placing Orders and messaging) — upon registration of a Nomady account and acceptance of these Terms.',
          },
          {
            num: '2.',
            text: 'To use marketplace and rental services, a User must be at least 18 years old, have full legal capacity and hold a verified Nomady account. The User confirms meeting the minimum age requirement upon account registration; where there are reasonable doubts, Nomady may request additional confirmation or restrict or suspend access to the account. Technical requirements include an internet-connected device, an up-to-date browser or app, an active email address and a mobile number.',
          },
          {
            num: '3.',
            text: 'Basic verification requires confirming an email address and a mobile phone number. Optional additional checks (where offered) confirm only the specific checks carried out and do not guarantee honesty, ownership or legal status.',
          },
          {
            num: '4.',
            text: 'Users must keep login credentials secure, must not share accounts, create unauthorised multiple accounts, submit false information or use automated tools that disrupt Platform security, overload infrastructure or circumvent these Terms.',
          },
        ],
      },
      {
        id: 'sec-vi',
        heading: 'VI. PRIVATE SELLERS AND TRADERS',
        items: [
          {
            num: '1.',
            text: 'When registering and publishing a Listing, the Seller declares whether they act as a private individual or as a Trader. This status is clearly displayed to Buyers before placing an Order.',
          },
          {
            num: '2.',
            text: 'Actual activity determines status (using the indicators in Annex B: volume, frequency, resale purpose and regularity). Where Nomady has reasonable grounds to believe a private Seller actually acts as a Trader, it requests clarification or correction within 14 days and may restrict new Listings until resolved. If sufficient explanations are not received or an appropriate status correction is not made within the specified 14-day period, Nomady may maintain the restriction on new Listings or suspend the account or publishing capability until the matter is resolved, while observing the principle of proportionality.',
          },
          {
            num: '3.',
            text: 'Where a Trader sells, that Trader bears full responsibility for fulfilling its statutory obligations towards Consumers (including pre-contractual information duties, price-reduction notice rules, right of withdrawal and liability for lack of conformity); supporting templates and guidance are provided in Annexes 1, 2 and 3. Where a private individual sells or where a Consumer sells to a Trader, statutory trader-to-consumer rules do not apply to the sale itself.',
          },
        ],
      },
      {
        id: 'sec-vii',
        heading: 'VII. LISTINGS AND PROHIBITED ITEMS',
        items: [
          {
            num: '1.',
            text: 'The Seller must own the Item or be legally entitled to sell it, describe it accurately, disclose known defects or damage, and include at least three clear, unedited photos of the actual Item (no stock photos), category, condition level, dimensions for bulky items and furniture, approximate purchase year and brand (if known), Warsaw district and asking price.',
          },
          {
            num: '2.',
            text: 'Items listed in Annex A (prohibited, counterfeit, stolen or unsafe products) are forbidden. Sellers promptly update or remove unavailable Listings.',
          },
        ],
      },
      {
        id: 'sec-viii',
        heading: 'VIII. ORDER, PAYMENT AND CONCLUSION OF SALE CONTRACT (BEFORE HANDOVER)',
        items: [
          {
            num: '1.',
            text: 'The Platform displays the main characteristics of the Item, total price in PLN (including applicable taxes and any handover or delivery costs), any Service Fee, Seller status, payment and handover terms and applicable withdrawal and complaint rules.',
          },
          {
            num: '2.',
            text: 'The Buyer selects the Item and submits an Order by clicking the "Place order with obligation to pay" button in the dialog window. Submitting the Order alone does not yet mean the conclusion of a Sale Contract — the Sale Contract is concluded upon the cumulative fulfilment of two conditions: confirmation of the Order by the Seller and payment by the Buyer.',
          },
          {
            num: '3.',
            text: 'The Seller has 48 hours to accept or reject the Order. Acceptance is sent by email and confirms the relevant details of the Order. If payment was not made earlier when submitting the Order, the payment deadline is a maximum of 48 hours from the moment the Seller sends the confirmation. If the Seller does not confirm the Order within 48 hours or rejects it, the Order expires and the Buyer is not charged, while if funds have already been paid, they are refunded.',
          },
          {
            num: '4.',
            text: "The Sale Contract is formed only when the Buyer has submitted the Order, the Seller has confirmed it and the Buyer has paid within the stated deadline. If the Buyer does not pay in time, the Order expires and no Sale Contract is formed. If the payment deadline expires without effect, the Seller's confirmation ceases to be valid, the Order expires, and no Sale Contract is concluded.",
          },
        ],
      },
      {
        id: 'sec-ix',
        heading: 'IX. PRICES, PAYMENT PROVIDER AND FEES',
        items: [
          {
            num: '1.',
            text: "Prices are stated in Polish złoty (PLN). A Trader's price must include applicable taxes and comply with price-reduction rules (displaying the lowest price in force during the 30 days prior to the reduction, or since offering began if offered for less than 30 days; and for perishable goods or goods with a short shelf life, the price prior to the first reduction).",
          },
          {
            num: '2.',
            text: `Payments are processed by the Payment Provider ${psp}. Nomady does not store payment card data and does not provide payment services.`,
          },
          {
            num: '3.',
            text: "Any applicable Service Fee is clearly shown before placing an Order. Any introduction or change of a Service Fee requires prior publication and at least 30 days' notice and does not apply to already concluded Sale Contracts.",
          },
        ],
      },
      {
        id: 'sec-x',
        heading: 'X. HANDOVER, ISSUES FOUND ON SITE AND REFUSAL / WITHDRAWAL',
        items: [
          {
            num: '1.',
            text: 'Buyer and Seller agree the time and place for in-person handover via the Platform. Recommended handover points are provided for convenience. Nomady is not responsible for events during meetings.',
          },
          {
            num: '2.',
            text: 'The Buyer should thoroughly inspect the Item upon collection, before confirming handover in the website or app. If, at the time of collection, the Item does not correspond to the essential features of the Offer — in particular where it deviates from its description, or shows material omissions or damage — the Buyer may refuse to accept it by reporting this via the Platform and attaching relevant documentation, including photographs and a description of the discrepancies identified. In such a case, the report is reviewed by Nomady. Once Nomady has assessed and confirmed the report, the Payment Provider initiates a refund of the funds to the Buyer, taking into account the rules on settling fees and any payment costs of which the Buyer was informed prior to concluding the transaction.',
          },
          {
            num: '3.',
            text: "Upon collection, both parties confirm on the Platform the date, time and fact of handover of the Item, and the Buyer may also upload photographs and comments regarding the condition of the Item. A lack of mutual confirmation by both parties does not mean automatic acceptance of either party's position or claims. Nomady retains an electronic record of events in the Handover Record for the purpose of handling complaints and disputes, settling payments properly and complying with statutory obligations.",
          },
          {
            num: '4.',
            text: "Provided that the order has been confirmed and the payment has been made in full through the Platform, confirmation of receipt submitted by the Buyer serves as an instruction to the Nomady and Payment Provider to trigger the payout of funds to the Seller. Submitting such confirmation does not exclude or limit the parties' liability arising under mandatory provisions of law.",
          },
          {
            num: '5.',
            text: 'If either party fails to complete the Handover Record, Nomady sends a reminder via the Platform and by email. If, despite the reminder, the Handover Record remains incomplete for 48 hours, the Payment Provider may release the funds to the Seller, provided no dispute has been raised and there are no technical or operational obstacles arising from the rules of the payment service.',
          },
          {
            num: '6.',
            text: 'The risk of accidental loss or damage to the Item passes to the Buyer upon taking possession of it.',
          },
        ],
      },
      {
        id: 'sec-xi',
        heading: 'XI. WITHDRAWAL AND COMPLAINTS (SELLER & NOMADY)',
        items: [
          {
            num: '1.',
            text: "Purchase from a private individual: The statutory 14-day consumer right of withdrawal from a distance contract does not apply to sales between private individuals. Any voluntary return depends on agreement between the parties; this does not limit the Buyer's right to refuse an Item at handover if something on site is not as agreed or described (Section X point 2) or rights regarding defects under applicable law.",
          },
          {
            num: '2.',
            text: "Purchase from a Trader: A Consumer (and a sole proprietor making a non-professional purchase under Art. 7aa of the Consumer Rights Act) has 14 days (or 30 days for a contract concluded during an unsolicited visit to the consumer's home or habitual residence or an excursion) to withdraw from the contract without giving any reason, under Annex 1 (statutory notice) and using the form in Annex 2, including where an issue is noticed upon handover or shortly after, unless a statutory exception under Art. 38 of the Consumer Rights Act applies.",
          },
          {
            num: '3.',
            text: "Electronic services contract with Nomady: A Consumer concluding a distance contract for Nomady's electronic services may withdraw within 14 days of conclusion without giving any reason, unless the service was fully performed with the Consumer's express consent and prior notice of loss of the withdrawal right. Independently of withdrawal, a User closes their account at any time under Section XVIII.",
          },
          {
            num: '4.',
            text: 'Defects and complaints against the Seller: Rules on liability for defects or lack of conformity of the Item with the Sale Contract depend on the status of the parties to the transaction.',
            subItems: [
              {
                label: '4.1.',
                text: "If the Seller acts as a Trader and the Buyer is a Consumer (including a natural person concluding a Sale Contract directly related to their business activity, where the contract is not of a professional nature for them), the Seller is liable for any lack of conformity of the Item with the Sale Contract for 2 years from the date of delivery pursuant to the Consumer Rights Act (provided that for second-hand Items, the parties may agree to shorten this period to no less than 1 year) and must respond to the Consumer's complaint within 14 days of receipt on a Durable Medium, with failure to respond within that period constituting acceptance of the complaint in accordance with Art. 7a of the Consumer Rights Act.",
              },
              {
                label: '4.2.',
                text: "If the Seller is a private individual (not acting as a Trader), regardless of the Buyer's status, the Seller's liability for defects in the Item is governed by the statutory warranty provisions of the Polish Civil Code, which may be limited or excluded to the extent permitted by law and by explicit stipulation, except for defects fraudulently concealed by the Seller, and the 14-day period for automatic acceptance of a complaint under the Consumer Rights Act does not apply.",
              },
              {
                label: '4.3.',
                text: 'If a transaction is concluded between Traders (where the purchase is of a professional nature for the Buyer), liability for defects in the Item is governed by the statutory warranty provisions of the Polish Civil Code, unless the parties have limited or excluded it as permitted by law.',
              },
            ],
          },
          {
            num: '5.',
            text: `Complaints about Nomady's services: Complaints regarding Nomady's electronic services are submitted to email: ${email} (including account details, description, date and request). Nomady responds on a Durable Medium within 14 days; failure to respond within 14 days to a complaint by a Consumer (or Art. 7aa sole proprietor) means the complaint is deemed accepted. Consumers may also use out-of-court consumer assistance (including the consumer ombudsman or Trade Inspection Authority).`,
          },
        ],
      },
      {
        id: 'sec-xii',
        heading: 'XII. CLAIMS ADMINISTRATION',
        items: [
          {
            num: '1.',
            text: 'If an Item is not handed over or materially differs from the Listing (or something is found wrong at handover), or a party fails to perform handover obligations, a claim is submitted within 48 hours of handover or the agreed handover time (late claims may still be considered where fair assessment remains possible, without removing statutory rights).',
          },
          {
            num: '2.',
            text: "Nomady shares evidence with the other party (giving 48 hours to respond) and reviews information solely to administer payment instructions with the Payment Provider. Nomady's operational review does not replace court proceedings or determine legal liability.",
          },
        ],
      },
      {
        id: 'sec-xiii',
        heading: 'XIII. LIABILITY',
        items: [
          {
            num: '1.',
            text: 'The parties to a Sale Contract are solely responsible for the proper performance of their respective obligations under that contract; in particular, the Seller is responsible for the condition, lawful origin, safety, and conformity of the Item with the Offer and the Sale Contract, while the Buyer is responsible for paying the price and collecting the Item. Nomady is not a party to the Sale Contract and is liable solely for the proper provision of its own electronic services within the Platform.',
          },
          {
            num: '2.',
            text: 'Nothing in these Terms excludes or limits any liability that cannot be excluded or limited under mandatory provisions of law, including in particular liability for intentional damage and statutory rights of Consumers.',
          },
        ],
      },
      {
        id: 'sec-xiv',
        heading: 'XIV. PROHIBITED CONDUCT AND MODERATION',
        items: [
          {
            num: '1.',
            text: 'Users must not list prohibited or unsafe Items, misdescribe Items, sell counterfeits or stolen goods, infringe rights, transmit unlawful content, move transactions off-Platform to circumvent rules, create fake accounts, manipulate ratings or harass others.',
          },
          {
            num: '2.',
            text: `Anyone may report allegedly unlawful content to Nomady. Where Nomady removes a Listing or restricts an account, it provides a clear statement of reasons and facts relied upon, and the User may challenge the decision by emailing ${email}. Nomady reviews appeals without undue delay and reverses unjustified measures.`,
          },
        ],
      },
      {
        id: 'sec-xv',
        heading: 'XV. REVIEWS AND RANKING',
        items: [
          {
            num: '1.',
            text: 'Reviews published on the Platform must be reliable, factual, and relate solely to an actual transaction concluded by the User via the Platform. It is prohibited to publish reviews that are false, misleading, unrelated to the subject of the transaction, or that contain unlawful, offensive, vulgar, or defamatory content, infringe the personal rights of others, or constitute an act of unfair competition. Nomady ensures the authenticity of reviews by linking the ability to submit a review exclusively to a completed transaction on the Platform and publishes all reviews complying with these Terms (both positive and negative), while making detailed rules on the publication and verification of reviews available directly on the Platform. Nomady reserves the right to refuse publication of, remove, or appropriately flag a review that violates the law or these Terms, notifying the author thereof together with a statement of reasons and information on the right to appeal.',
          },
          {
            num: '2.',
            text: "The main parameters determining the ranking (order of display) of Listings presented to a User as a result of a search on the Platform, as well as their relative importance compared to other parameters, are described clearly and comprehensibly directly within the Platform's interface (in the section dedicated to search and ranking rules). By default, the order of displayed Listings is determined primarily by relevance to the search query and recency (date of publication or refresh), and secondarily by location and completeness of the Listing description, while the User may independently change the display order using the available sorting and filtering options (e.g., by price, date added, or distance). If Nomady introduces paid promotion or highlighting services for Listings, the payment of remuneration by a Seller will result in a higher placement of the promoted Listing in search results or designated sections of the Platform, and every such Listing will be clearly and unambiguously labelled as promoted or sponsored.",
          },
        ],
      },
      {
        id: 'sec-xvi',
        heading: 'XVI. TAXES AND REPORTING',
        items: [
          {
            num: '1.',
            text: 'Each Seller is solely responsible for assessing tax and business-registration obligations, paying taxes due and complying with VAT and KSeF rules where applicable.',
          },
          {
            num: '2.',
            text: "If statutory provisions on the exchange of tax information (including regulations implementing Directive DAC7) require Nomady to collect, verify, or report to the competent tax authorities information concerning Sellers or transactions concluded by them (in particular upon a Seller exceeding the statutory thresholds for the number of transactions or total consideration), the Seller is obliged to promptly provide Nomady with the legally required data and documents upon Nomady's request. If the Seller fails to provide the required data within the specified deadline despite reminders, Nomady is entitled and obliged under applicable law to withhold the payout of funds due to the Seller from transactions or restrict Account functionality (including blocking the ability to publish Listings) until the data is provided. Nomady provides a reportable Seller with information on the scope of data reported to the tax authorities within the deadline and on the terms prescribed by law.",
          },
        ],
      },
      {
        id: 'sec-xvii',
        heading: 'XVII. PERSONAL DATA, PRIVACY POLICY AND ELECTRONIC COMMUNICATIONS',
        items: [
          {
            num: '1.',
            text: "Nomady processes personal data in accordance with the GDPR and Nomady's Privacy Policy (published on the Platform), which sets out controller details, purposes, legal bases, recipients, retention periods, data-subject rights, cookies and similar technologies under Electronic Communications Law and the right to lodge a complaint with the President of UODO.",
          },
          {
            num: '2.',
            text: 'Users may use contact details shared for handover solely for arranging and completing handover. Before handing over any device capable of storing personal data, the Seller erases personal data and unlinks accounts.',
          },
          {
            num: '3.',
            text: 'Technical risks of internet services (malware, phishing, unauthorised interception) exist; Users should use up-to-date software and strong passwords. Commercial communications are sent only with prior consent where required by law and can be withdrawn at any time.',
          },
        ],
      },
      {
        id: 'sec-xviii',
        heading: 'XVIII. ACCOUNT CLOSURE, AMENDMENTS AND GOVERNING LAW',
        items: [
          {
            num: '1.',
            text: "A User may terminate the Platform services agreement and close their Account at any time (via the relevant functionality in Account settings or by sending a notice electronically to Nomady's contact address) with immediate effect, provided that all transactions initiated by the User have been completed and settled and any amounts due to Nomady have been paid. Closure of the Account by the User automatically terminates any active additional services assigned to the Account or Listings (including paid promotion) without any right to a refund for the unused period, without affecting already concluded Sale Contracts, pending deliveries or handovers, or submitted claims.",
          },
          {
            num: '2.',
            text: 'Nomady may terminate the Platform services agreement with a User:',
            subItems: [
              {
                label: 'a)',
                text: "upon 14 days' notice — solely for important reasons, which are: discontinuation of the Platform or a specific service, a change in applicable law or the issuance of a public authority decision or court ruling preventing continued provision of services on the existing terms, complete inactivity on the Account for an uninterrupted period of at least 24 months despite a prior reminder to confirm the intention to maintain the Account, or repeated breaches of these Terms despite a notice to cease such breaches;",
              },
              {
                label: 'b)',
                text: "with immediate effect — where the User engages in prohibited activities specified in Section XIV, in particular publishes unlawful content, lists legally prohibited items, commits fraud or acts threatening the security of the Platform and Users, circumvents the Platform's payment system, creates additional Accounts to bypass an imposed block, or fails to provide data required by applicable law (including tax reporting regulations under DAC7 or verification required by the payment service provider) despite two reminders and the expiry of the statutory deadline.",
              },
            ],
          },
          {
            num: '3.',
            text: "Nomady's notice of termination is delivered to the User on a Durable Medium (by e-mail) specifying the reason and a statement of reasons for the decision as well as information on the right to appeal on the terms set out in Section XIV, whereby for a User acting as a Trader selling on the Platform, the notice periods and rules set out in Regulation (EU) 2019/1150 (P2B) apply, unless statutory exceptions apply. Termination of the agreement by Nomady does not affect the validity or performance of previously concluded Sale Contracts, pending deliveries or handovers, or the settlement of due funds.",
          },
          {
            num: '4.',
            text: "Nomady may amend these Terms for valid reasons (in particular in the event of changes to the functionality or scope of Platform services, changes to fees or commissions, changes in applicable law, or the issuance of a binding authority decision or court ruling), notifying Users thereof on a Durable Medium (by e-mail) with at least 15 days' notice. A User who does not accept the amendments may terminate the Platform services agreement and close their Account before the effective date of the amendments; Sale Contracts concluded prior to the effective date remain governed by the prior version of these Terms.",
          },
          {
            num: '5.',
            text: "These Terms and Sale Contracts are governed by Polish law. The choice of Polish law does not deprive a Consumer of the mandatory protection afforded to them under the laws of their country of habitual residence, and disputes involving Consumers are resolved by the courts competent under consumer protection laws; in relations with entities other than Consumers, the courts competent for Nomady's registered office have exclusive jurisdiction.",
          },
        ],
      },
      {
        id: 'sec-xix',
        heading: 'XIX. NOMADY RENT — FLEXIBLE RENTALS & SECURITY DEPOSITS',
        items: [
          {
            num: '1.',
            text: 'Under Nomady Rent, a Renter may book a movable Item for selected dates in Warsaw at transparent pricing (daily rate, 7-day weekly discount and 28-day monthly tier) displayed clearly prior to submitting an Order.',
          },
          {
            num: '2.',
            text: 'The Owner may require a refundable security deposit (in PLN), displayed in the checkout summary prior to Order confirmation. The security deposit serves solely to secure return of the Item in the same functional condition, fair wear and tear excepted.',
          },
          {
            num: '3.',
            text: 'Upon handover and return, both parties confirm the condition of the Item in the Handover Record (handover and return photos recommended). Deposit release takes place without undue delay after return confirmation, provided no documented damage or non-return claim is submitted within 48 hours of the scheduled return date.',
          },
          {
            num: '4.',
            text: 'The Renter is responsible for timely return and reasonable care of the Item during their stay in Warsaw; any extension of a rental period requires confirmation through the Platform.',
          },
        ],
      },
      {
        id: 'sec-xx',
        heading: 'XX. COMMUNITY EVENTS & LIVE NEIGHBORHOOD MAP',
        items: [
          {
            num: '1.',
            text: 'Verified Users may host local Warsaw gatherings and community events (coworking sessions, gear swaps, neighborhood mixers). The Organizer named on the event page is solely responsible for venue arrangements, on-site safety, legal compliance and any applicable attendance terms.',
          },
          {
            num: '2.',
            text: 'Event RSVPs and ticket codes serve organizational purposes; Users may cancel their RSVP prior to the start time via the Platform.',
          },
          {
            num: '3.',
            text: 'Sharing approximate district presence on the Live Warsaw Map is strictly opt-in (controlled by the User in Nomad Passport). Public map pins are snapped to an approximate district grid (~500m) and never disclose exact street addresses.',
          },
        ],
      },
    ],
    annexes: [
      {
        id: 'annex-a',
        heading: 'ANNEX A — PROHIBITED ITEMS',
        paragraphs: [
          'Counterfeit goods or items infringing intellectual property rights, trademarks or copyright; stolen goods or items the User has no right to sell or rent; firearms, ammunition, explosives or restricted bladed weapons; medicines, medical devices, supplements or pharmacy or prescription-only products; alcohol, tobacco, nicotine products or e-cigarettes; live animals or protected species; safety-critical items with unverified history (child car seats, helmets, climbing equipment, personal protective equipment); data-storing devices not reset with accounts unlinked; recalled or unsafe products (breaching GPSR or product-safety rules); services, digital content, subscriptions, tickets, accounts or vouchers; and items requiring a licence from Nomady.',
        ],
      },
      {
        id: 'annex-b',
        heading: 'ANNEX B — INDICATORS OF TRADER ACTIVITY',
        paragraphs: [
          'No single factor is decisive; Nomady assesses overall circumstances and allows explanation. Indicators include the number and frequency of Listings and sales over time, purchasing Items for resale rather than selling personal used belongings, offering multiple units or similar models, new, unused or sealed condition, offering delivery, invoices, guarantees or after-sales support, total sales value, and organised, continuous profit-oriented activity.',
        ],
      },
      {
        id: 'annex-1',
        heading: 'ANNEX 1 — INFORMATION ON EXERCISING THE RIGHT OF WITHDRAWAL (STATUTORY MODEL NOTICE)',
        paragraphs: [
          'Right of withdrawal — Where you conclude a contract with a Trader-Seller or a distance contract for Nomady electronic services, you have the right to withdraw within 14 days without giving any reason (or within 30 days for contracts concluded during an unsolicited visit or excursion). The withdrawal period expires 14 days from the day you (or a third party indicated by you other than the carrier) acquire physical possession of the goods, or for electronic services from the day of concluding the contract.',
          `How and when to exercise the right of withdrawal — To exercise your right of withdrawal, inform the Trader-Seller identified in your Order (or Nomady for Platform electronic services: ${company}, ${addr}, email: ${email}) of your decision by an unequivocal statement (letter or email acknowledged on a Durable Medium). You may use the Model Withdrawal Form in Annex 2, though it is not obligatory. Sending your communication before the withdrawal period expires is sufficient.`,
          "Effects of withdrawal — Upon valid withdrawal, payments received (including standard delivery costs, excluding supplementary costs of choosing a non-standard delivery method) are reimbursed without undue delay and within 14 days of notice using the original payment method without fees. For Trader-Seller goods, reimbursement may be withheld until receipt of returned goods or proof of dispatch; goods must be returned within 14 days to the return address stated in the Order, subject to return-cost and diminished-value rules under Annex 3 and Art. 34 of the Polish Consumer Rights Act.",
        ],
      },
      {
        id: 'annex-2',
        heading: 'ANNEX 2 — MODEL WITHDRAWAL FORM (STATUTORY FORM)',
        paragraphs: [
          'To (name of trader, geographical address and telephone number and email): …………………………… —',
          'I/We hereby give notice that I/we withdraw from my/our contract of sale of the following goods / for the provision of the following service: …………………………',
          'Ordered on / received on: …………………………',
          'Name of consumer(s): …………………………',
          'Address of consumer(s): …………………………',
          'Signature of consumer(s) (only if this form is notified on paper): ………………………… Date: …………………………',
        ],
        copyText: buildWithdrawalFormText(cfg, 'en'),
      },
      {
        id: 'annex-3',
        heading: 'ANNEX 3 — INFORMATION PACK AND TEMPLATES FOR SELLERS ACTING AS TRADERS',
        groups: [
          {
            subtitle: 'Pre-contractual information sheet template for Trader-Seller',
            lines: [
              'Business name / full name of Trader-Seller: …………………………',
              'Business/registered address: …………………………',
              'Contact email and phone: …………………………',
              'Register / CEIDG / KRS number and NIP: …………………………',
              'Main characteristics of goods/service: …………………………',
              'Total price including taxes (PLN) and delivery/handover costs: …………………………',
              'Price-reduction notice (lowest price in 30 days prior to reduction): …………………………',
              'Payment method/deadline and delivery/handover method/deadline: …………………………',
              'Withdrawal right (14/30 days, return terms and costs under Annexes 1 and 2 or Art. 38 exception): …………………………',
              'Liability for conformity of goods (2 years from delivery) and complaint handling (14-day response deadline): …………………………',
            ],
          },
          {
            subtitle: 'Template response of Trader-Seller to a Consumer complaint (on a Durable Medium within 14 days)',
            lines: [
              'Complaint date and reference number: …………………………',
              'Trader-Seller details (name, address, email, phone): …………………………',
              'Consumer details: …………………………',
              'Complaint outcome (accepted in full / accepted in part / rejected with factual and legal reasoning): …………………………',
              'Method and deadline for fulfilling accepted claim (repair / replacement / price reduction / withdrawal / refund): …………………………',
              'Notice on out-of-court consumer dispute resolution or consumer ombudsman assistance: …………………………',
            ],
          },
          {
            subtitle: 'Template information of Trader-Seller on return conditions upon withdrawal',
            lines: [
              'Return address: …………………………',
              'Return deadline for Buyer (no later than 14 days from notifying withdrawal): 14 days; Direct return costs borne by: …………………………(Buyer / Trader, and where goods cannot normally be returned by post — exact or estimated maximum PLN amount: …………………………',
              'Liability for diminished value: solely for handling beyond what is necessary to establish the nature, characteristics and functioning of the goods.',
            ],
          },
        ],
      },
    ],
  };
}
