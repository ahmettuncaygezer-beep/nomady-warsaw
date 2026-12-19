import type { HandoverHub } from '../types';

export type HowItWorksTabId = 'steps' | 'rent' | 'safety' | 'movein' | 'fees' | 'faq';

export interface HowItWorksTabMeta {
  id: HowItWorksTabId;
  labelEn: string;
  labelPl: string;
  footerLabelEn: string;
  footerLabelPl: string;
  subtitleEn: string;
  subtitlePl: string;
}

export const HOW_IT_WORKS_TABS: HowItWorksTabMeta[] = [
  {
    id: 'steps',
    labelEn: 'How It Works',
    labelPl: 'Jak to działa',
    footerLabelEn: 'How Nomady Works',
    footerLabelPl: 'Jak działa Nomady',
    subtitleEn: '4-step peer-to-peer flow built for the rhythm of Warsaw',
    subtitlePl: '4-etapowy obieg sąsiedzki stworzony pod rytm życia w Warszawie',
  },
  {
    id: 'rent',
    labelEn: 'Buy & Rent',
    labelPl: 'Kupno i wynajem',
    footerLabelEn: 'Buying & Renting',
    footerLabelPl: 'Kupno i wynajem',
    subtitleEn: 'Own for 50–70% less or rent flexibly by day, week, or month',
    subtitlePl: 'Kupuj 50–70% taniej lub wynajmuj na dni, tygodnie albo miesiące',
  },
  {
    id: 'safety',
    labelEn: 'Verification & Safety',
    labelPl: 'Weryfikacja i bezpieczeństwo',
    footerLabelEn: 'Verification & Safety',
    footerLabelPl: 'Weryfikacja i bezpieczeństwo',
    subtitleEn: 'OTP verification, ~500m privacy zones, 48h protection & 6 campus hubs',
    subtitlePl: 'Kody OTP, strefa prywatności ~500 m, ochrona 48h i 6 punktów kampusowych',
  },
  {
    id: 'movein',
    labelEn: 'Move-in & Move-out',
    labelPl: 'Przeprowadzka',
    footerLabelEn: 'Move-in & Move-out Guide',
    footerLabelPl: 'Poradnik przeprowadzkowy',
    subtitleEn: 'Furnish a room in 48 hours or pass on a whole setup in one weekend',
    subtitlePl: 'Urządź pokój w 48 godzin lub sprzedaj cały zestaw w jeden weekend',
  },
  {
    id: 'fees',
    labelEn: 'Fees & Pricing',
    labelPl: 'Cennik i opłaty',
    footerLabelEn: 'Fees & Pricing',
    footerLabelPl: 'Cennik i opłaty',
    subtitleEn: 'Free listings, very low transparent fees, and interactive savings calculator',
    subtitlePl: 'Darmowe ogłoszenia, bardzo niska przejrzysta prowizja i kalkulator',
  },
  {
    id: 'faq',
    labelEn: 'Moving & FAQ',
    labelPl: 'Pytania i FAQ',
    footerLabelEn: 'Moving & Transport FAQ',
    footerLabelPl: 'Pytania i odpowiedzi (FAQ)',
    subtitleEn: 'ZTM Metro transport, Stripe Escrow, rentals & Warsaw logistics',
    subtitlePl: 'Transport metrem ZTM, depozyt Stripe, wynajem i logistyka w Warszawie',
  },
];

export function resolveHowItWorksTab(tabParam: string | null, hash: string): HowItWorksTabId {
  const normalizedTab = (tabParam || '').trim().toLowerCase();
  const normalizedHash = (hash || '').replace(/^#/, '').trim().toLowerCase();
  const candidate = normalizedTab || normalizedHash;

  switch (candidate) {
    case 'steps':
      return 'steps';
    case 'rent':
    case 'buy-rent':
    case 'rentals':
      return 'rent';
    case 'safety':
    case 'verification':
    case 'hubs':
      return 'safety';
    case 'movein':
    case 'movein-guide':
    case 'move-in':
    case 'moveout':
      return 'movein';
    case 'fees':
    case 'pricing':
      return 'fees';
    case 'faq':
      return 'faq';
    default:
      return 'steps';
  }
}

export interface StudioStep {
  num: string;
  tagEn: string;
  tagPl: string;
  titleEn: string;
  titlePl: string;
  descEn: string;
  descPl: string;
  previewBadgeEn: string;
  previewBadgePl: string;
}

export const HOW_IT_WORKS_STEPS: StudioStep[] = [
  {
    num: '01',
    tagEn: 'Verification',
    tagPl: 'Weryfikacja',
    titleEn: 'Verify your Warsaw profile',
    titlePl: 'Zweryfikuj profil w Warszawie',
    descEn:
      'A quick 6-digit email or SMS OTP check confirms you are a real resident, student, or expat — keeping every listing authentic.',
    descPl:
      'Szybkie potwierdzenie 6-cyfrowym kodem e-mail lub SMS potwierdza, że jesteś realnym mieszkańcem, studentem lub ekspatem w Warszawie.',
    previewBadgeEn: 'Email & Phone OTP Verified',
    previewBadgePl: 'Weryfikacja OTP · Aktywna',
  },
  {
    num: '02',
    tagEn: 'Catalog',
    tagPl: 'Katalog',
    titleEn: 'Browse, filter & reserve',
    titlePl: 'Przeglądaj, filtruj i rezerwuj',
    descEn:
      'Filter across 18 Warsaw districts by Buy or Rent, Metro M1/M2 portability ("Fits in Metro"), and add items to your cart or Instant Book.',
    descPl:
      'Filtruj oferty w 18 dzielnicach według kupna lub wynajmu, transportu metrem („Mieści się w metrze”) i dodaj do koszyka lub rezerwuj od razu.',
    previewBadgeEn: '18 Districts · Fits in Metro',
    previewBadgePl: '18 dzielnic · Mieści się w metrze',
  },
  {
    num: '03',
    tagEn: 'Meetup',
    tagPl: 'Spotkanie',
    titleEn: 'Chat & meet at a safe hub',
    titlePl: 'Napisz i spotkaj się bezpiecznie',
    descEn:
      'Coordinate pickup in private in-app chat without sharing your phone number or flat address. Meet at one of 6 daylight campus or Metro hubs.',
    descPl:
      'Ustal odbiór w bezpiecznym czacie bez podawania numeru telefonu ani dokładnego adresu. Spotkaj się w jednym z 6 punktów kampusowych lub przy metrze.',
    previewBadgeEn: 'Encrypted Chat · Public Hub',
    previewBadgePl: 'Prywatny czat · Bezpieczny punkt',
  },
  {
    num: '04',
    tagEn: 'Circular Loop',
    tagPl: 'Obieg cyrkularny',
    titleEn: 'Inspect, pay & pass it on',
    titlePl: 'Sprawdź, zapłać i puść w obieg',
    descEn:
      'Inspect the item in person, confirm the Handover Record (low transparent fee via Card or BLIK Escrow), and resell it when you move out.',
    descPl:
      'Obejrzyj przedmiot na miejscu, potwierdź Rejestr Przekazania (bardzo niska prowizja kartą lub BLIK-iem w depozycie Escrow) i sprzedaj dalej przy wyprowadzce.',
    previewBadgeEn: 'Escrow Protected · Handover Confirmed',
    previewBadgePl: 'Ochrona Escrow · Przekazanie OK',
  },
];

export const STUDIO_DISTRICTS = [
  { name: 'Mokotów', metro: 'Metro Pole Mokotowskie (M1)' },
  { name: 'Śródmieście', metro: 'Metro Świętokrzyska (M1/M2)' },
  { name: 'Ochota (PW)', metro: 'Metro Politechnika (M1)' },
  { name: 'Wola', metro: 'Metro Rondo Daszyńskiego (M2)' },
];

export const LIFECYCLE_STAGES = [
  {
    step: '01',
    titleEn: 'Browse & Filter',
    titlePl: 'Przeglądaj i filtruj',
    descEn: 'Search by district, Metro fit & price',
    descPl: 'Filtruj po dzielnicy, metrze i cenie',
  },
  {
    step: '02',
    titleEn: 'Reserve or Buy Now',
    titlePl: 'Zarezerwuj lub Kup teraz',
    descEn: 'Lock in purchase or rental dates',
    descPl: 'Zabezpiecz zakup lub termin najmu',
  },
  {
    step: '03',
    titleEn: 'Meet in Warsaw',
    titlePl: 'Spotkaj się w Warszawie',
    descEn: 'Inspect at a safe campus or Metro hub',
    descPl: 'Sprawdź przy odbiorze na kampusie lub metrze',
  },
  {
    step: '04',
    titleEn: 'Resell Before Moving',
    titlePl: 'Sprzedaj przed wyprowadzką',
    descEn: 'List in 60s or bundle your whole room',
    descPl: 'Wystaw w 60 s lub sprzedaj cały pokój',
  },
];

export const BUY_VS_RENT_CARDS = {
  buy: {
    badgeEn: 'Own · Save 50–70%',
    badgePl: 'Zakup · Taniej o 50–70%',
    titleEn: 'Buy Direct from Warsaw Neighbours',
    titlePl: 'Kupuj bezpośrednio od sąsiadów',
    descEn:
      'Skip retail markups and multi-week delivery delays. Pick up solid desks, chairs, bikes, and kitchenware from verified locals and departing students.',
    descPl:
      'Omiń marże sklepowe i długie terminy dostaw. Odbierz solidne biurka, fotele, rowery i sprzęt kuchenny od zweryfikowanych mieszkańców i studentów.',
    bulletsEn: [
      'Save 50–70% compared to new retail prices in Warsaw',
      'Private sellers (C2C) and verified local traders (B2C) clearly labeled',
      'Inspect item condition in person before confirming Handover Record',
      'Resell it back on Nomady with a very low fee when your stay ends',
    ],
    bulletsPl: [
      'Oszczędzaj 50–70% względem cen nowych produktów w sklepach',
      'Jasne oznaczenie sprzedawców prywatnych (C2C) i firm (B2C)',
      'Sprawdź stan przedmiotu na żywo przed potwierdzeniem odbioru',
      'Odsprzedaj sprzęt na Nomady z bardzo niską prowizją pod koniec pobytu',
    ],
  },
  rent: {
    badgeEn: 'Flexible Rentals · Day / Week / Month',
    badgePl: 'Elastyczny wynajem · Dzień / Tydzień / Miesiąc',
    titleEn: 'Nomady Rent — Only While You Stay',
    titlePl: 'Nomady Najem — płać tylko za czas pobytu',
    descEn:
      'In Warsaw for a semester, remote work sprint, or internship? Rent 4K USB-C monitors, ergonomic chairs, city bikes, or projectors without cluttering your return flight.',
    descPl:
      'Jesteś w Warszawie na semestr, projekt zdalny lub staż? Wynajmij monitor 4K USB-C, fotel ergonomiczny, rower miejski albo projektor bez nadbagażu przy powrocie.',
    bulletsEn: [
      'Transparent daily, weekly, and monthly pricing in PLN or EUR',
      'Clear refundable security deposit displayed upfront before checkout',
      'Condition logged in the Handover Record at both pickup and return',
      'Extend or convert seamlessly by messaging the owner directly',
    ],
    bulletsPl: [
      'Przejrzyste stawki dzienne, tygodniowe i miesięczne w PLN lub EUR',
      'Jawna, zwrotna kaucja widoczna w podsumowaniu przed rezerwacją',
      'Stan przedmiotu potwierdzany w Rejestrze Przekazania przy odbiorze i zwrocie',
      'Wygodny kontakt z właścicielem w czacie w razie przedłużenia najmu',
    ],
  },
};

export const ORDER_TIMELINE = [
  {
    code: '1',
    titleEn: 'Place Order / Rental Request',
    titlePl: 'Złóż zamówienie / rezerwację',
    descEn: 'Select pickup or rental dates and choose Stripe Escrow or Pay on Pickup.',
    descPl: 'Wybierz termin i formę rozliczenia: depozyt Stripe lub płatność przy odbiorze.',
    tagEn: 'Instant',
    tagPl: 'Od razu',
  },
  {
    code: '2',
    titleEn: 'Seller Confirms (up to 48h)',
    titlePl: 'Potwierdzenie sprzedawcy (do 48h)',
    descEn: 'The seller has 48 hours to accept. Unconfirmed orders expire automatically with full refund.',
    descPl: 'Sprzedawca ma 48h na akceptację. Brak potwierdzenia automatycznie zwraca środki.',
    tagEn: 'Max 48h',
    tagPl: 'Maks. 48h',
  },
  {
    code: '3',
    titleEn: 'Inspect at Campus or Metro Hub',
    titlePl: 'Oględziny w bezpiecznym punkcie',
    descEn: 'Meet in daylight, test electronics or check dimensions before confirming handover.',
    descPl: 'Spotkaj się za dnia, przetestuj sprzęt i sprawdź zgodność z opisem przed odbiorem.',
    tagEn: 'In Person',
    tagPl: 'Na żywo',
  },
  {
    code: '4',
    titleEn: 'Handover Record & 48h Protection',
    titlePl: 'Rejestr Przekazania i ochrona 48h',
    descEn: 'Confirm handover to release funds — or refuse pickup / file a 48h claim if anything differs.',
    descPl: 'Potwierdź odbiór, aby zwolnić wypłatę — lub odmów i zgłoś niezgodność w 48h.',
    tagEn: 'Protected',
    tagPl: 'Ochrona 48h',
  },
];

export const VERIFICATION_PILLARS = [
  {
    titleEn: 'Email & Phone OTP Verification',
    titlePl: 'Weryfikacja kodem OTP (E-mail i SMS)',
    badgeEn: '6-digit code',
    badgePl: 'Kod 6-cyfrowy',
    descEn:
      'Every seller and renter verifies their email address (and mobile number where required) with a 6-digit security code before publishing or transacting.',
    descPl:
      'Każdy użytkownik potwierdza adres e-mail (a przy wymogach bezpieczeństwa również telefon) 6-cyfrowym kodem przed wystawieniem ogłoszenia.',
  },
  {
    titleEn: '~500m Neighborhood Privacy Zone',
    titlePl: 'Strefa prywatności (~500 m)',
    badgeEn: 'Privacy by design',
    badgePl: 'Ochrona adresu',
    descEn:
      'Listings show a 500-meter Warsaw district zone and nearest Metro/campus hub. Exact street or apartment details are never exposed publicly.',
    descPl:
      'Ogłoszenia pokazują przybliżoną strefę ~500 m w dzielnicy i najbliższy punkt odbioru. Dokładny adres mieszkania nigdy nie jest publiczny.',
  },
  {
    titleEn: 'Nomad Passport & Mutual Reviews',
    titlePl: 'Paszport Nomady i wzajemne oceny',
    badgeEn: 'Verified trades',
    badgePl: 'Zweryfikowane transakcje',
    descEn:
      'Check verified badges, response rates, and post-handover ratings covering accuracy, communication, handover punctuality, and value.',
    descPl:
      'Sprawdzaj odznaki weryfikacji, szybkość odpowiedzi oraz oceny po transakcji: zgodność z opisem, kontakt, punktualność i wartość.',
  },
];

export const SAFETY_RULES = [
  {
    num: '01',
    titleEn: 'Verified Neighbours Only',
    titlePl: 'Tylko zweryfikowani sąsiedzi',
    descEn: 'No anonymous guest posting. Every active user has a verified Nomad Passport account.',
    descPl: 'Brak anonimowych kont. Każdy aktywny użytkownik ma zweryfikowane konto Paszportu Nomady.',
  },
  {
    num: '02',
    titleEn: 'Public & Daylight Meetups',
    titlePl: 'Miejsca publiczne w ciągu dnia',
    descEn: 'Use our 6 Safe Campus & Metro Handover Hubs — well-lit, busy, and easy to reach by ZTM.',
    descPl: 'Korzystaj z 6 bezpiecznych punktów przy kampusach i metrze — dobrze oświetlonych i dogodnych komunikacyjnie.',
  },
  {
    num: '03',
    titleEn: 'Inspect Before Confirming',
    titlePl: 'Sprawdź przed potwierdzeniem',
    descEn: 'Always check condition, cables, and dimensions before confirming handover or paying.',
    descPl: 'Zawsze zweryfikuj stan sprzętu, okablowanie i wymiary przed zatwierdzeniem przekazania.',
  },
  {
    num: '04',
    titleEn: '48h Claims & Direct Reporting',
    titlePl: 'Zgłoszenia 48h i szybka moderacja',
    descEn: 'Refuse damaged/misdescribed items on-site or open a 48h dispute so funds stay frozen during review.',
    descPl: 'Odmów odbioru przy niezgodności lub zgłoś spór w 48h — środki w depozycie pozostają bezpiecznie zamrożone.',
  },
];

export const FALLBACK_HUBS: HandoverHub[] = [
  {
    id: 'hub-uw',
    name: 'UW Main Campus Gate',
    name_pl: 'Brama Główna Uniwersytetu Warszawskiego',
    district: 'Śródmieście',
    address: 'Krakowskie Przedmieście 26/28',
    lat: 52.2403,
    lng: 21.0186,
    hours: '08:00 – 21:00',
    transit: 'Metro Nowy Świat–Uniwersytet (M2)',
  },
  {
    id: 'hub-pw',
    name: 'Politechnika Warszawska Main Hall',
    name_pl: 'Gmach Główny Politechniki Warszawskiej',
    district: 'Śródmieście',
    address: 'Plac Politechniki 1',
    lat: 52.2205,
    lng: 21.0103,
    hours: '07:30 – 21:30',
    transit: 'Metro Politechnika (M1)',
  },
  {
    id: 'hub-sgh',
    name: 'SGH Mokotów Campus Rotunda',
    name_pl: 'Kampus SGH Mokotów (Aula Spadochronowa)',
    district: 'Mokotów',
    address: 'Al. Niepodległości 162',
    lat: 52.2088,
    lng: 21.0086,
    hours: '08:00 – 20:30',
    transit: 'Metro Pole Mokotowskie (M1)',
  },
  {
    id: 'hub-swietokrzyska',
    name: 'Metro Świętokrzyska Concourse',
    name_pl: 'Pasaż Metro Świętokrzyska (M1/M2)',
    district: 'Śródmieście',
    address: 'ul. Świętokrzyska / Marszałkowska',
    lat: 52.2353,
    lng: 21.0084,
    hours: '06:00 – 23:00',
    transit: 'Metro M1 + M2 Interchange',
  },
  {
    id: 'hub-swps',
    name: 'SWPS University Courtyard',
    name_pl: 'Dziedziniec Uniwersytetu SWPS',
    district: 'Praga-Południe',
    address: 'ul. Chodakowska 19/31',
    lat: 52.2484,
    lng: 21.0658,
    hours: '08:00 – 20:00',
    transit: 'Tram 3, 22, 26 · Kamionek',
  },
  {
    id: 'hub-sggw',
    name: 'SGGW Ursynów Campus Plaza',
    name_pl: 'Plac Główny Kampusu SGGW',
    district: 'Ursynów',
    address: 'ul. Nowoursynowska 166',
    lat: 52.1619,
    lng: 21.0468,
    hours: '08:00 – 20:00',
    transit: 'Metro Stokłosy / Służew (M1)',
  },
];

export const ROOM_BUDGET_ITEMS = [
  {
    itemEn: 'Solid Study Desk (120×80)',
    itemPl: 'Biurko do nauki i pracy (120×80)',
    nomadyPln: 210,
    retailPln: 649,
  },
  {
    itemEn: 'Ergonomic Swivel Chair',
    itemPl: 'Fotel ergonomiczny obrotowy',
    nomadyPln: 240,
    retailPln: 699,
  },
  {
    itemEn: 'Warm Desk Lamp & Shelf',
    itemPl: 'Lampa biurkowa i półka',
    nomadyPln: 85,
    retailPln: 249,
  },
  {
    itemEn: 'Induction Kitchen Starter Kit',
    itemPl: 'Zestaw kuchenny na indukcję',
    nomadyPln: 135,
    retailPln: 399,
  },
  {
    itemEn: 'Bedroom & Room Essentials',
    itemPl: 'Tekstylia i dodatki do pokoju',
    nomadyPln: 120,
    retailPln: 340,
  },
];

export const MOVEIN_TIPS = {
  in: {
    badgeEn: 'Save 50–70% · Under 48h',
    badgePl: 'Oszczędność 50–70% · W 48h',
    titleEn: 'Moving In? Furnish Smart Without Retail Wait Times',
    titlePl: 'Wprowadzasz się? Urządź pokój szybko i za ułamek ceny',
    pointsEn: [
      'Pick up room bundle kits from departing Erasmus & degree students at 20–40% combined discount.',
      'Turn on the "Fits in Metro" filter to bring desks, lamps, and monitors home free on Warsaw ZTM Metro & trams.',
      'Rent high-ticket gear (4K monitors, espresso machines, city bikes) first before deciding to buy.',
      'Message verified sellers directly to bundle items and agree on a campus or Metro pickup slot.',
    ],
    pointsPl: [
      'Kupuj gotowe zestawy pokojowe od wyjeżdżających studentów z rabatem 20–40% w pakiecie.',
      'Włącz filtr „Mieści się w metrze”, aby przewieźć biurko, lampę czy monitor bezpłatnie komunikacją ZTM.',
      'Wynajmij droższy sprzęt (monitor 4K, ekspres, rower) zanim zdecydujesz się na zakup na stałe.',
      'Pisz bezpośrednio do zweryfikowanych sąsiadów, łącz przedmioty i odbieraj przy kampusie lub metrze.',
    ],
  },
  out: {
    badgeEn: 'Sell in 1 Weekend · Low Fee',
    badgePl: 'Sprzedaż w 1 weekend · Niska prowizja',
    titleEn: 'Moving Out? Clear Your Flat in One Weekend',
    titlePl: 'Wyprowadzasz się? Sprzedaj wyposażenie w jeden weekend',
    pointsEn: [
      'List your furniture and tech 2–3 weeks before your lease end or flight departure.',
      'Publish a Room Bundle listing so a single incoming student or nomad picks up everything at once.',
      'Free to list with only a very low, transparent service fee on completed escrow trades.',
      'Pass on unsold kitchenware or small items for free ("Free" badge) to fellow newcomers in your district.',
    ],
    pointsPl: [
      'Wystaw meble i elektronikę na 2–3 tygodnie przed końcem najmu lub wylotem.',
      'Utwórz zestaw („Room Bundle”), aby jeden nowy student lub nomada odebrał całość za jednym razem.',
      'Darmowe wystawianie i tylko bardzo niska, przejrzysta prowizja przy zrealizowanych transakcjach.',
      'Drobne naczynia czy lampki możesz oddać za darmo innym przyjezdnym w swojej dzielnicy.',
    ],
  },
};

export const WARSAW_LIFECYCLE_STEPS = [
  {
    num: '01',
    titleEn: 'Arrival & ZTM Transit',
    titlePl: 'Przylot i transport ZTM',
    descEn: 'Land at Chopin (WAW) or Modlin, grab Jakdojade, and reach your district via SKM or Metro M1/M2.',
    descPl: 'Przylot na Lotnisko Chopina lub Modlin, aplikacja Jakdojade i dojazd SKM lub metrem M1/M2.',
  },
  {
    num: '02',
    titleEn: 'District & Housing',
    titlePl: 'Dzielnica i mieszkanie',
    descEn: 'Settle in Mokotów, Ochota, Śródmieście, Wola, or Ursynów — check our Journal for Metro line guides.',
    descPl: 'Zamieszkaj na Mokotowie, Ochocie, w Śródmieściu, na Woli lub Ursynowie — sprawdź przewodniki w Magazynie.',
  },
  {
    num: '03',
    titleEn: 'Meldunek & PESEL',
    titlePl: 'Meldunek i numer PESEL',
    descEn: 'Register locally at your Urząd Dzielnicy (0 PLN) to unlock Polish banking, ePUAP, and student perks.',
    descPl: 'Zamelduj się w Urzędzie Dzielnicy (0 zł), aby łatwo załatwić konto bankowe i formalności.',
  },
  {
    num: '04',
    titleEn: 'ZTM Pass (50% Student)',
    titlePl: 'Karta Miejska ZTM (50% ulgi)',
    descEn: 'Students under 26 with valid legitymacja ride all Warsaw buses, trams, and Metro for 55 PLN / 30 days.',
    descPl: 'Studenci ze zniżką 50% podróżują autobusami, tramwajami i metrem za 55 zł / 30 dni.',
  },
  {
    num: '05',
    titleEn: '48h Second-Hand Setup',
    titlePl: 'Urządzenie pokoju w 48h',
    descEn: 'Equip your room for ~790 PLN instead of ~2,336 PLN new retail — saving ~66% with local pickup.',
    descPl: 'Wyposaż pokój za ok. 790 zł zamiast ~2 336 zł w sklepie — oszczędzasz ~66% i odbierasz od ręki.',
  },
  {
    num: '06',
    titleEn: 'Pass It On at Departure',
    titlePl: 'Odsprzedaj przy wyjeździe',
    descEn: 'List as a bundle 2–3 weeks before leaving and hand keys + gear off to the next Warsaw arrival.',
    descPl: 'Wystaw zestaw 2–3 tygodnie przed wyjazdem i przekaż wyposażenie kolejnemu przyjezdnemu.',
  },
];

export const FEE_CARDS = [
  {
    titleEn: 'Listing Items',
    titlePl: 'Wystawianie ogłoszeń',
    priceEn: 'Free',
    pricePl: 'Bezpłatnie',
    badgeEn: 'Free to publish',
    badgePl: 'Darmowe dodanie',
    descEn: 'Publish unlimited buy, rent, or bundle listings with photos and district zone pins at no upfront cost.',
    descPl: 'Publikuj nielimitowaną liczbę ofert kupna, wynajmu lub zestawów ze zdjęciami bez opłaty za dodanie.',
  },
  {
    titleEn: 'Platform Commission',
    titlePl: 'Prowizja platformy',
    priceEn: 'Very Low',
    pricePl: 'Niska',
    badgeEn: 'vs 10–15% elsewhere',
    badgePl: 'vs 10–15% gdzie indziej',
    descEn: 'Only a tiny, transparent fee shown upfront at checkout to fund Stripe Escrow protection and platform safety — never hidden markups.',
    descPl: 'Tylko niewielka, przejrzysta prowizja widoczna przed płatnością, finansująca ochronę Stripe Escrow — bez ukrytych opłat.',
  },
  {
    titleEn: 'Chat & Negotiations',
    titlePl: 'Czat i negocjacje',
    priceEn: 'Free',
    pricePl: 'Bezpłatnie',
    badgeEn: 'No subscriptions',
    badgePl: 'Bez abonamentu',
    descEn: 'Direct messaging, offer proposals, Handover Record tracking, and Safe Hub directions included for all members.',
    descPl: 'Bezpośredni czat, negocjacje ceny, Rejestr Przekazania i wskazówki do punktów odbioru w cenie konta.',
  },
];

export const CALCULATOR_PRESETS = [
  { labelEn: 'Study Desk', labelPl: 'Biurko', pricePln: 150, kgCo2: 22 },
  { labelEn: '4K Monitor', labelPl: 'Monitor 4K', pricePln: 650, kgCo2: 38 },
  { labelEn: 'City Bike', labelPl: 'Rower miejski', pricePln: 900, kgCo2: 65 },
  { labelEn: 'Room Bundle', labelPl: 'Zestaw pokoju', pricePln: 1600, kgCo2: 110 },
];

export type FaqCategory = 'all' | 'transit' | 'safety' | 'payments' | 'rentals';

export interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabelEn: string;
  categoryLabelPl: string;
  questionEn: string;
  questionPl: string;
  answerEn: string;
  answerPl: string;
}

export const FAQ_CATEGORIES: Array<{ id: FaqCategory; labelEn: string; labelPl: string }> = [
  { id: 'all', labelEn: 'All Questions', labelPl: 'Wszystkie' },
  { id: 'transit', labelEn: 'ZTM & Moving', labelPl: 'Transport ZTM' },
  { id: 'safety', labelEn: 'Safety & Hubs', labelPl: 'Bezpieczeństwo' },
  { id: 'payments', labelEn: 'Fees & Escrow', labelPl: 'Opłaty i płatności' },
  { id: 'rentals', labelEn: 'Rentals & Claims', labelPl: 'Wynajem i zwroty' },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'ztm-transit',
    category: 'transit',
    categoryLabelEn: 'ZTM Transit & Metro',
    categoryLabelPl: 'Transport ZTM i Metro',
    questionEn: 'How do I transport furniture on Warsaw ZTM Metro, trams & buses without a car?',
    questionPl: 'Jak przewieźć meble komunikacją miejską ZTM (Metro, tramwaje, autobusy) bez samochodu?',
    answerEn:
      'Under Warsaw ZTM rules, passengers can carry luggage and disassembled flat-pack items free of charge on Metro M1/M2, trams, and buses as long as doors and aisles are not blocked. Use our "Fits in Metro" filter to spot portable items. Central stations like Centrum, Świętokrzyska, Politechnika, and Pole Mokotowskie have wide street-to-platform elevators. For bulky sofas or mattresses, locals often book a Traficar cargo van or Panek for 30–60 minutes.',
    answerPl:
      'Zgodnie z regulaminem ZTM w Warszawie pasażerowie mogą bezpłatnie przewozić bagaż i rozłożone meble w metrze M1/M2, tramwajach i autobusach, jeśli nie blokują przejść i drzwi. Włącz filtr „Mieści się w metrze”, aby znaleźć łatwe w transporcie rzeczy. Stacje Centrum, Świętokrzyska, Politechnika i Pole Mokotowskie mają szerokie windy. Przy większych gabarytach (materace, sofy) mieszkańcy korzystają z aut dostawczych Traficar lub Panek.',
  },
  {
    id: 'campus-hubs',
    category: 'safety',
    categoryLabelEn: 'Campus Hubs & Safety',
    categoryLabelPl: 'Kampusy i bezpieczeństwo',
    questionEn: 'Where are the safest public handover points for meetups in Warsaw?',
    questionPl: 'Gdzie najlepiej i najbezpieczniej umówić się na odbiór przedmiotu w Warszawie?',
    answerEn:
      'We highlight 6 illuminated, high-footfall Safe Campus & Transit Handover Hubs: UW Main Campus Gate (Krakowskie Przedmieście), Politechnika Warszawska Main Hall (Plac Politechniki), SGH Mokotów Campus Rotunda, Metro Świętokrzyska Concourse (M1/M2), SWPS University Courtyard (Praga-Południe), and SGGW Ursynów Campus Plaza. Always meet during daylight or hub opening hours and verify items before confirming handover.',
    answerPl:
      'Polecamy 6 dobrze oświetlonych, ruchliwych punktów odbioru: Brama Główna UW (Krakowskie Przedmieście), Gmach Główny Politechniki (Plac Politechniki), Kampus SGH Mokotów, Pasaż Metro Świętokrzyska (M1/M2), Dziedziniec SWPS (Praga-Południe) oraz Plac Główny SGGW (Ursynów). Spotykaj się za dnia lub w godzinach otwarcia i sprawdź przedmiot przed potwierdzeniem przekazania.',
  },
  {
    id: 'safety-measures',
    category: 'safety',
    categoryLabelEn: 'Account & Trade Safety',
    categoryLabelPl: 'Ochrona transakcji',
    questionEn: 'How does Nomady keep transactions and personal addresses safe?',
    questionPl: 'W jaki sposób Nomady dba o bezpieczeństwo transakcji i ochronę prywatności?',
    answerEn:
      'Nomady combines 6-digit email/phone OTP verification, ~500m approximate district pins (hiding exact flat addresses publicly), private on-platform messaging, and the Handover Record. When you pay online via Stripe Escrow, funds remain held until pickup is confirmed — and if an item deviates from the listing, you can refuse acceptance or file a claim within 48 hours.',
    answerPl:
      'Łączymy weryfikację 6-cyfrowym kodem OTP (e-mail/SMS), przybliżoną strefę ~500 m na mapie (dokładny adres nie jest publiczny), wewnętrzny czat oraz Rejestr Przekazania. Przy płatności online w depozycie Stripe środki są chronione do chwili potwierdzenia odbioru, a w razie niezgodności możesz odmówić przyjęcia lub zgłosić sprawę w ciągu 48 godzin.',
  },
  {
    id: 'platform-fees',
    category: 'payments',
    categoryLabelEn: 'Fees & Pricing',
    categoryLabelPl: 'Opłaty i prowizje',
    questionEn: 'Are there any fees for listing, buying, or selling items on Nomady?',
    questionPl: 'Czy wystawienie ogłoszenia, zakup lub sprzedaż na Nomady wiążą się z opłatami?',
    answerEn:
      'Listing items, direct chat, and browsing all 18 districts are completely free with no subscription. Completed escrow transactions carry only a very low, transparent platform fee shown clearly before you pay — far lower than typical 10–15% marketplace fees.',
    answerPl:
      'Wystawianie ogłoszeń, czat i przeglądanie ofert we wszystkich 18 dzielnicach są darmowe i bez abonamentu. Od zrealizowanych transakcji w depozycie Escrow pobieramy jedynie bardzo niską, przejrzystą prowizję widoczną przed płatnością — znacznie niższą niż typowe 10–15% na innych platformach.',
  },
  {
    id: 'payments-escrow',
    category: 'payments',
    categoryLabelEn: 'Payments & Escrow',
    categoryLabelPl: 'Płatności i depozyt',
    questionEn: 'How do online payments, BLIK, and Stripe Escrow work?',
    questionPl: 'Jak działają płatności online, BLIK i depozyt Stripe Escrow?',
    answerEn:
      'You can pay securely online via Stripe (Card, Apple Pay, Google Pay, BLIK) or arrange direct payment on pickup where supported. Nomady never stores payment card numbers. For online orders, the seller has 48 hours to confirm; after payment, funds are held safely in escrow and released to the seller only once handover is confirmed.',
    answerPl:
      'Możesz zapłacić bezpiecznie online przez Stripe (karta, Apple Pay, Google Pay, BLIK) lub rozliczyć się przy odbiorze, jeśli oferta to wspiera. Nomady nigdy nie przechowuje danych kart płatniczych. Po złożeniu zamówienia sprzedawca ma 48h na akceptację, a środki w depozycie trafiają do niego dopiero po potwierdzeniu przekazania.',
  },
  {
    id: 'rentals-deposits',
    category: 'rentals',
    categoryLabelEn: 'Nomady Rent',
    categoryLabelPl: 'Nomady Najem',
    questionEn: 'How do flexible rentals and refundable security deposits work?',
    questionPl: 'Jak działa elastyczny wynajem i zwrotna kaucja zabezpieczająca?',
    answerEn:
      'Listings marked "Rent" or "Buy · Rent" let you pick exact start and end dates with daily, weekly, or monthly rates. If the owner specifies a refundable security deposit (in PLN), it is shown clearly before checkout. Both parties log the item condition in the Handover Record at pickup and return so deposits are returned cleanly.',
    answerPl:
      'Oferty z opcją „Wynajem” lub „Kup · Wynajmij” pozwalają wybrać konkretne daty według stawki dziennej, tygodniowej lub miesięcznej. Ewentualna zwrotna kaucja (w PLN) jest widoczna przed płatnością. Stan sprzętu potwierdza się w Rejestrze Przekazania przy odbiorze i zwrocie.',
  },
  {
    id: 'movein-timeline',
    category: 'transit',
    categoryLabelEn: 'Moving Logistics',
    categoryLabelPl: 'Logistyka przeprowadzki',
    questionEn: 'What is the smartest timeline for move-in and move-out in Warsaw?',
    questionPl: 'Kiedy najlepiej kupować przy wprowadzce i wystawiać rzeczy przed wyprowadzką?',
    answerEn:
      'For move-in, you can furnish a full student or remote-work room in under 48 hours and save 50–70% versus new retail by buying bundles near Metro M1/M2. For move-out, post your items 2–3 weeks before your lease ends or flight date, and group desk + chair + lamp into a single Room Bundle to sell everything in one weekend.',
    answerPl:
      'Przy wprowadzce urządzisz cały pokój w mniej niż 48 godzin, oszczędzając 50–70% względem cen sklepowych dzięki zestawom przy linii metra M1/M2. Przed wyprowadzką dodaj ogłoszenia 2–3 tygodnie wcześniej i połącz biurko, fotel oraz lampę w jeden zestaw pokojowy, aby sprzedać całość w jeden weekend.',
  },
  {
    id: 'eligibility-disputes',
    category: 'rentals',
    categoryLabelEn: 'Eligibility & Claims',
    categoryLabelPl: 'Kto może korzystać i spory',
    questionEn: 'Who can join Nomady, and what if an item differs from its listing?',
    questionPl: 'Kto może korzystać z Nomady i co zrobić, jeśli przedmiot różni się od opisu?',
    answerEn:
      'Anyone 18+ living in, studying in, or visiting Warsaw (students, expats, digital nomads, and local residents) can join. If an item arrives damaged or materially differs from its listing description, refuse acceptance at pickup and submit photos in the Handover Record within 48 hours — Nomady reviews evidence and initiates a refund for verified claims.',
    answerPl:
      'Dołączyć może każda pełnoletnia osoba (18+) mieszkająca, studiująca lub przebywająca w Warszawie — studenci, ekspaci, nomadzi i lokalni mieszkańcy. Jeśli przedmiot jest uszkodzony lub odbiega od opisu, odmów przyjęcia przy odbiorze i zgłoś to ze zdjęciami w ciągu 48 godzin, aby wstrzymać wypłatę i uzyskać zwrot.',
  },
];
