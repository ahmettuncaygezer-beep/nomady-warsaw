import type { Currency, Lang } from '../types';

export function pickLang<T extends string>(en: T, pl: T | undefined | null, lang: Lang): string {
  if (lang === 'pl' && pl && pl.trim()) return pl;
  return en;
}

export function formatMoney(plnAmount: number, currency: Currency, eurRate = 4.3, freeLabel?: string): string {
  const num = Number(plnAmount) || 0;
  if (num === 0) {
    if (freeLabel) return freeLabel;
    return currency === 'EUR' ? '€0' : '0 zł';
  }
  if (currency === 'EUR') {
    const eur = num / (eurRate || 4.3);
    if (eur > 0 && eur < 10) return `€${eur.toFixed(2)}`;
    return `€${Math.round(eur)}`;
  }
  const rounded = Math.round(num * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? rounded.toLocaleString('en-US')
    : rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${formatted} zł`;
}

const CATEGORY_PL: Record<string, string> = {
  'Study & Office': 'Biuro i nauka',
  Furniture: 'Meble',
  Electronics: 'Elektronika',
  'Kitchen & Dining': 'Kuchnia i jadalnia',
  Mobility: 'Rowery i mobilność',
  'Bedroom & Sleep': 'Sypialnia',
  'Décor & Small Items': 'Dekoracje i dodatki',
};

const CONDITION_PL: Record<string, string> = {
  'Like New': 'Jak nowy',
  Excellent: 'Doskonały',
  'Very Good': 'Bardzo dobry',
  Good: 'Dobry',
  Fair: 'Zadowalający',
};

const EVENT_CATEGORY_PL: Record<string, string> = {
  'Rooftop Party': 'Impreza na dachu',
  'Gear Swap': 'Wymiana sprzętu',
  Coworking: 'Coworking',
  'Social Mixer': 'Spotkanie towarzyskie',
  Outdoor: 'Plener',
};

const JOURNAL_CATEGORY_PL: Record<string, string> = {
  'Circular Living': 'Życie cyrkularne',
  Districts: 'Dzielnice',
  Relocation: 'Przeprowadzka',
  'Budget & Food': 'Budżet i jedzenie',
  'Student Life': 'Życie studenckie',
};

const NOMAD_STATUS_PL: Record<string, string> = {
  'Open for coffee': 'Chętny na kawę',
  'Coworking nearby': 'Coworking w pobliżu',
  'Selling / swapping gear': 'Sprzedaję / wymieniam sprzęt',
  'Looking for events': 'Szukam wydarzeń',
  'Just landed in Warsaw': 'Dopiero przyleciałem do Warszawy',
  'Hosting Nomady Warsaw Ops': 'Zespół Nomady Warszawa',
  'Moving out soon': 'Wkrótce się wyprowadzam',
};

const STATUS_EN: Record<string, string> = {
  buy: 'Buy',
  rent: 'Rent',
  both: 'Buy · Rent',
  active: 'Active',
  paused: 'Paused',
  sold: 'Sold',
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  disputed: '48h Claim',
  going: 'Going',
  attended: 'Attended',
  awaiting_payment: 'Awaiting Payment',
  awaiting_seller_approval: 'Awaiting Seller Approval',
  held_in_escrow: 'Held in Escrow',
  held_awaiting_seller_payout: 'Awaiting Seller Payout Setup',
  released_to_seller: 'Paid to Seller',
  disputed_held: 'Dispute · Funds Frozen',
  partially_refunded: 'Partially Refunded',
  refund_required: 'Refund Required',
  awaiting_seller_onboarding: 'Awaiting Seller Setup',
  pay_on_handover: 'Pay on Pickup',
  cash_direct: 'Cash on Pickup',
  not_funded: 'Not Funded',
  frozen: 'Frozen',
  released: 'Released',
  refunded: 'Refunded',
};

const STATUS_PL: Record<string, string> = {
  buy: 'Kupno',
  rent: 'Wynajem',
  both: 'Kup · Wynajmij',
  active: 'Aktywne',
  paused: 'Wstrzymane',
  sold: 'Sprzedane',
  pending: 'Oczekuje',
  confirmed: 'Potwierdzone',
  completed: 'Zakończone',
  cancelled: 'Anulowane',
  disputed: 'Zgłoszenie 48h',
  going: 'Biorę udział',
  attended: 'Uczestniczył',
  awaiting_payment: 'Oczekuje na płatność',
  awaiting_seller_approval: 'Oczekuje na akceptację sprzedawcy',
  held_in_escrow: 'Środki w depozycie Nomady',
  held_awaiting_seller_payout: 'Czeka na konto sprzedawcy',
  released_to_seller: 'Wypłacono sprzedawcy',
  disputed_held: 'Spór · Środki zamrożone',
  partially_refunded: 'Częściowy zwrot',
  refund_required: 'Wymaga zwrotu',
  awaiting_seller_onboarding: 'Czeka na konfigurację wypłat',
  pay_on_handover: 'Płatność przy odbiorze',
  cash_direct: 'Gotówka przy odbiorze',
  not_funded: 'Nieopłacone',
  frozen: 'Zamrożone',
  released: 'Wypłacono',
  refunded: 'Zwrócono',
};

const TAG_PL: Record<string, string> = {
  'Fits in Metro': 'Mieści się w metrze',
  'Solid Wood': 'Lite drewno',
  'Easy Disassembly': 'Łatwy montaż',
  'Verified Seller': 'Zweryfikowany sprzedawca',
  Ergonomic: 'Ergonomiczny',
  'Fits in Uber': 'Zmieści się w Uberze',
  '4K IPS': '4K IPS',
  'Instant Book': 'Szybka rezerwacja',
  '160x200': '160×200 cm',
  'Linen Included': 'Pościel w zestawie',
  'Save 62%': 'Taniej o 62%',
  'U-Lock Included': 'Zapięcie U-Lock w cenie',
  '8-Speed': '8 biegów',
  'Vistula Ready': 'Gotowy nad Wisłę',
  Barista: 'Barista',
  'Cups Included': 'Filiżanki w zestawie',
  '18 Pieces': '18 elementów',
  'Induction Ready': 'Na indukcję',
  'Designer Pick': 'Wybór projektanta',
  'Warm 2700K': 'Ciepłe światło 2700K',
  'Save 60%': 'Taniej o 60%',
  'Movie Night': 'Kino domowe',
  'Room Bundle': 'Zestaw do pokoju',
  'Save 68%': 'Taniej o 68%',
  'Top Value': 'Najlepsza wartość',
  'Student Deal': 'Studencka okazja',
  Free: 'Bezpłatnie',
  'Mac & Win': 'Mac i Windows',
  'Acacia Wood': 'Drewno akacjowe',
};

const COUNTRY_PL: Record<string, string> = {
  Poland: 'Polska',
  Portugal: 'Portugalia',
  Germany: 'Niemcy',
  Spain: 'Hiszpania',
  France: 'Francja',
  Italy: 'Włochy',
  Netherlands: 'Holandia',
  UK: 'Wielka Brytania',
  'United Kingdom': 'Wielka Brytania',
  USA: 'USA',
  'United States': 'USA',
  Turkey: 'Turcja',
};

export function translateCategory(cat: string, lang: Lang): string {
  return lang === 'pl' ? CATEGORY_PL[cat] || cat : cat;
}

export function translateCondition(cond: string, lang: Lang): string {
  return lang === 'pl' ? CONDITION_PL[cond] || cond : cond;
}

export function translateEventCategory(cat: string, lang: Lang): string {
  return lang === 'pl' ? EVENT_CATEGORY_PL[cat] || cat : cat;
}

export function translateJournalCategory(cat: string, lang: Lang): string {
  return lang === 'pl' ? JOURNAL_CATEGORY_PL[cat] || cat : cat;
}

export function translateNomadStatus(status: string, lang: Lang): string {
  return lang === 'pl' ? NOMAD_STATUS_PL[status] || status : status;
}

export function translateOrderOrListingStatus(status: string, lang: Lang): string {
  const key = String(status || '').toLowerCase();
  if (lang === 'pl') return STATUS_PL[key] || status;
  return STATUS_EN[key] || status;
}

export function translateTag(tag: string, lang: Lang): string {
  return lang === 'pl' ? TAG_PL[tag] || tag : tag;
}

const CITY_PL: Record<string, string> = {
  Warsaw: 'Warszawa',
  Madrid: 'Madryt',
  Lisbon: 'Lizbona',
  Paris: 'Paryż',
  London: 'Londyn',
  Istanbul: 'Stambuł',
  Barcelona: 'Barcelona',
  Berlin: 'Berlin',
  Kraków: 'Kraków',
};

export function translateCountry(country: string, lang: Lang): string {
  return lang === 'pl' ? COUNTRY_PL[country] || country : country;
}

export function translateHomeCity(value: string | undefined | null, lang: Lang): string {
  const raw = String(value || '').trim();
  if (lang !== 'pl' || !raw) return raw;
  return raw
    .split(',')
    .map((part) => {
      const p = part.trim();
      return CITY_PL[p] || COUNTRY_PL[p] || p;
    })
    .join(', ');
}

const IMPRINT_PL: Record<string, string> = {
  'Warsaw, Poland': 'Warszawa, Polska',
};

export function localizeImprintValue(val: string | undefined | null, fallback: string, lang: Lang): string {
  const raw = (val && val.trim()) || fallback;
  return lang === 'pl' ? IMPRINT_PL[raw] || raw : raw;
}

export const dict = {
  en: {
    brandTag: 'Warsaw · Circular Nomad Commerce',
    nav: {
      explore: 'Explore',
      marketplace: 'Marketplace',
      map: 'Live Map',
      events: 'Events',
      journal: 'Journal',
      contact: 'Contact',
      sellRent: 'Sell / Rent',
      dashboard: 'Nomad Passport',
      messages: 'Messages',
      admin: 'Admin Panel',
      signIn: 'Sign in',
      signOut: 'Sign out',
      language: 'Language',
      currency: 'Currency',
      menuTitle: 'Navigate Nomady Warsaw',
      hostTitle: 'Turn unused gear into cash',
      hostDesc: 'List desks, monitors, bikes or whole room bundles in 60s.',
      startListing: 'Create a listing',
    },
    home: {
      searchPlaceholder: 'Search desks, monitors, bikes...',
      allDistricts: 'All 18 Districts',
      modeAll: 'All',
      modeBuy: 'Buy',
      modeRent: 'Rent',
      modeEvents: 'Events',
      searchBtn: 'Search',
      scrollDown: 'Scroll to experience Warsaw',
      curatedTitle: 'Curated Warsaw Finds',
      curatedSubtitle: 'Verified second-hand essentials & flexible rentals across Warsaw Metro lines.',
      viewAll: 'View all',
      eventsTitle: 'Upcoming Nomady Circles & Events',
      eventsSubtitle: 'Meet remote builders, Erasmus arrivals & Warsaw locals in person.',
      journalTitle: 'The Nomady Warsaw Journal',
      journalSubtitle: 'Bilingual field guides on Warsaw neighborhoods, ZTM transit & circular living.',
      hubsTitle: 'Safe Campus & Transit Handover Hubs',
      hubsSubtitle: 'Daylight public exchange points across Warsaw universities & metro interchanges.',
      districtsTitle: 'Explore All 18 Warsaw Districts',
      liveNomadsLabel: 'Nomads Live Now',
      liveListingsLabel: 'Active Listings',
      liveEventsLabel: 'Upcoming Events',
      zeroFeeBadge: 'Safe Handover Protection',
    },
    market: {
      title: 'Warsaw Marketplace',
      filters: 'Filters',
      allCategories: 'All Items',
      fitsMetro: 'Fits in Metro',
      instantBook: 'Instant Book',
      verifiedOnly: 'Verified Sellers',
      showMap: 'Show Map',
      showList: 'Show List',
      allFeesIncluded: 'Transparent pricing',
      resultsCount: 'listings in Warsaw',
      noResults: 'No listings match these filters yet.',
      clearFilters: 'Clear all filters',
      sortFeatured: 'Featured',
      sortPriceAsc: 'Price: Low to High',
      sortPriceDesc: 'Price: High to Low',
      sortRating: 'Top Rated',
      sortNewest: 'Newest',
      perDay: '/day',
      perWeek: '/wk',
      perMonth: '/mo',
      saveVsRetail: 'vs retail',
      rentBadge: 'Rent',
      buyBadge: 'Buy',
      bothBadge: 'Buy · Rent',
      condition: 'Condition',
      priceRange: 'Max Price (PLN)',
      applyFilters: 'Show results',
    },
    detail: {
      backToMarket: 'Back to Marketplace',
      photos: 'Photos',
      details: 'Details',
      reviews: 'Reviews',
      location: 'Location',
      buyOption: 'Buy Outright',
      rentOption: 'Rent Flexible',
      startDate: 'Start Date',
      endDate: 'Return Date',
      addToCart: 'Add to Cart',
      reserveNow: 'Buy / Reserve Now',
      messageSeller: 'Message Seller',
      reportListing: 'Report this listing',
      priceBreakdown: 'Transparent Price Breakdown',
      itemTotal: 'Item / Rental subtotal',
      refundableDeposit: 'Refundable security deposit',
      platformFee: 'Service fee',
      totalDue: 'Total due (incl. taxes)',
      noChargeYet: 'Seller confirms within 48h; payout releases after handover confirmation.',
      sellerPassport: 'Meet your Nomad Seller',
      verifiedMember: 'Verified Nomady Member',
      responseRate: 'Response rate',
      leaveReview: 'Rate & Review this Experience',
      accuracy: 'Accuracy',
      communication: 'Communication',
      handover: 'Handover',
      value: 'Value',
      submitReview: 'Publish Review',
      helpful: 'Helpful',
      safeHubsNearby: 'Recommended Handover Hub',
      approxPrivacy: 'Exact flat address shared after reservation confirmation.',
    },
    map: {
      title: 'Live Warsaw Radar',
      subtitle: 'Discover active Buy & Rent items, upcoming events, Safe Hubs, and Nomads live on the map.',
      layerBuy: 'For Sale',
      layerRent: 'Rentals',
      layerNomads: 'Nomads Here Now',
      layerEvents: 'Events',
      layerHubs: 'Safe Hubs',
      shareYours: 'Toggle your live status',
      goDashboard: 'Manage in Passport',
      messageNomad: 'Message Nomad',
      rsvpEvent: 'Quick RSVP',
      viewListing: 'Open Listing',
    },
    events: {
      title: 'Warsaw Events & Gatherings',
      subtitle: 'Connect offline at rooftop vinyl nights, Sunday gear swaps, and morning coffee sprints.',
      hostEvent: 'Host an Event',
      going: 'Going',
      rsvpNow: 'Reserve Spot',
      cancelRsvp: 'Cancel RSVP',
      spotsLeft: 'spots left',
      attendees: 'Nomads Attending',
      pollTitle: 'Community Vote · Next Gathering',
      upvote: 'Upvote',
      ticketCode: 'Your Pass',
    },
    journal: {
      title: 'The Warsaw Journal',
      subtitle: 'Local field guides written by Warsaw students, expats & long-term nomads.',
      minRead: 'min read',
      comments: 'Community Notes',
      addComment: 'Add your Warsaw tip or comment...',
      postComment: 'Post Note',
      backJournal: 'All Journal Guides',
    },
    dash: {
      title: 'Nomad Passport & Dashboard',
      subtitle: 'Your Warsaw journey: live presence, orders, rentals, listings, events & visited cities.',
      whereAmITitle: 'Where am I right now?',
      whereAmIDesc: 'When active, other verified Nomads in Warsaw can spot your neighborhood pin on the Live Map and message you for coffee or handovers.',
      liveOn: 'Visible on Live Warsaw Map',
      liveOff: 'Hidden from Live Map',
      districtLabel: 'Current Warsaw District',
      statusLabel: 'Current Status',
      saveLocation: 'Update Live Presence',
      tabPassport: 'Passport & Cities',
      tabOrders: 'Bought & Rented',
      tabListings: 'My Listings',
      tabEvents: 'Events & Parties',
      tabSaved: 'Saved & Reviews',
      visitedCities: 'Cities Visited',
      addCity: 'Add City to Passport',
      savingsLabel: 'Saved vs Retail',
      confirmHandover: 'Confirm Handover',
      leaveReviewBtn: 'Write Review',
    },
    auth: {
      welcomeBack: 'Welcome to Nomady Warsaw',
      subtitle: 'Sign in to buy, rent, message sellers, RSVP to events & share your live Warsaw pin.',
      continueGoogle: 'Continue with Google',
      signInGoogle: 'Sign in with Google',
      signUpGoogle: 'Sign up with Google',
      orEmail: 'or with email',
      loginTab: 'Sign In',
      registerTab: 'Create Account',
      nameLabel: 'Full Name',
      emailLabel: 'Email Address',
      passwordLabel: 'Password',
      homeCityLabel: 'Home City',
      submitLogin: 'Sign In',
      submitRegister: 'Create Verified Account',
    },
    cart: {
      title: 'Your Nomady Cart',
      empty: 'Your cart is empty. Explore Warsaw finds!',
      handoverMethod: 'Handover Method',
      hubPickup: 'Safe Campus / Metro Hub (Free)',
      districtMeet: 'Neighborhood Meetup (Free)',
      courierWarsaw: 'Same-Day Warsaw Van (+35 PLN)',
      paymentMethod: 'Protected Payment',
      checkoutBtn: 'Place order with obligation to pay',
      successTitle: 'Order Request Sent!',
      successDesc: 'Your order request was sent to the seller (48h approval) and a chat thread is open.',
    },
    admin: {
      title: 'Nomady Warsaw Admin',
      subtitle: 'Full real-time control over Warsaw inventory, orders, users, events, journal & homepage CMS.',
      overview: 'Overview & KPIs',
      listings: 'Listings',
      orders: 'Orders & Handovers',
      users: 'Users & Trust',
      events: 'Events',
      journal: 'Journal CMS',
      siteCms: 'Homepage & Site CMS',
      reports: 'Reviews & Reports',
      saveSettings: 'Publish Live Site Changes',
    },
  },
  pl: {
    brandTag: 'Warszawa · Cyrkularny Rynek Nomadów',
    nav: {
      explore: 'Odkrywaj',
      marketplace: 'Rynek',
      map: 'Żywa Mapa',
      events: 'Wydarzenia',
      journal: 'Magazyn',
      contact: 'Kontakt',
      sellRent: 'Sprzedaj / Wynajmij',
      dashboard: 'Paszport Nomady',
      messages: 'Wiadomości',
      admin: 'Panel Admina',
      signIn: 'Zaloguj się',
      signOut: 'Wyloguj',
      language: 'Język',
      currency: 'Waluta',
      menuTitle: 'Nawigacja Nomady Warszawa',
      hostTitle: 'Zamień nieużywany sprzęt w gotówkę',
      hostDesc: 'Wystaw biurko, monitor, rower lub cały zestaw pokoju w 60s.',
      startListing: 'Dodaj ogłoszenie',
    },
    home: {
      searchPlaceholder: 'Szukaj biurek, monitorów...',
      allDistricts: 'Wszystkie 18 dzielnic',
      modeAll: 'Wszystko',
      modeBuy: 'Kup',
      modeRent: 'Wynajmij',
      modeEvents: 'Wydarzenia',
      searchBtn: 'Szukaj',
      scrollDown: 'Przewiń, aby odkryć Warszawę',
      curatedTitle: 'Wyselekcjonowane oferty w Warszawie',
      curatedSubtitle: 'Sprawdzone wyposażenie i elastyczny wynajem przy liniach warszawskiego metra.',
      viewAll: 'Zobacz wszystkie',
      eventsTitle: 'Nadchodzące spotkania i wydarzenia',
      eventsSubtitle: 'Poznaj twórców zdalnych, studentów Erasmusa i mieszkańców Warszawy na żywo.',
      journalTitle: 'Magazyn Nomady Warszawa',
      journalSubtitle: 'Dwujęzyczne przewodniki po dzielnicach, komunikacji ZTM i życiu bez marnowania.',
      hubsTitle: 'Bezpieczne punkty odbioru (Kampusy i Metro)',
      hubsSubtitle: 'Publiczne punkty spotkań w dzień przy warszawskich uczelniach i stacjach metra.',
      districtsTitle: 'Odkryj wszystkie 18 dzielnic Warszawy',
      liveNomadsLabel: 'Nomadzi na żywo',
      liveListingsLabel: 'Aktywne oferty',
      liveEventsLabel: 'Nadchodzące wydarzenia',
      zeroFeeBadge: 'Bezpieczny Rejestr Przekazania',
    },
    market: {
      title: 'Rynek Warszawski',
      filters: 'Filtry',
      allCategories: 'Wszystkie',
      fitsMetro: 'Mieści się w metrze',
      instantBook: 'Szybka rezerwacja',
      verifiedOnly: 'Zweryfikowani',
      showMap: 'Pokaż mapę',
      showList: 'Pokaż listę',
      allFeesIncluded: 'Przejrzyste ceny',
      resultsCount: 'ofert w Warszawie',
      noResults: 'Brak ofert spełniających kryteria.',
      clearFilters: 'Wyczyść filtry',
      sortFeatured: 'Polecane',
      sortPriceAsc: 'Cena: rosnąco',
      sortPriceDesc: 'Cena: malejąco',
      sortRating: 'Najwyżej oceniane',
      sortNewest: 'Najnowsze',
      perDay: '/dzień',
      perWeek: '/tydz.',
      perMonth: '/mies.',
      saveVsRetail: 'taniej niż nowe',
      rentBadge: 'Wynajem',
      buyBadge: 'Kupno',
      bothBadge: 'Kup · Wynajmij',
      condition: 'Stan',
      priceRange: 'Maks. cena (PLN)',
      applyFilters: 'Pokaż wyniki',
    },
    detail: {
      backToMarket: 'Powrót na rynek',
      photos: 'Zdjęcia',
      details: 'Szczegóły',
      reviews: 'Opinie',
      location: 'Lokalizacja',
      buyOption: 'Kup teraz',
      rentOption: 'Wynajmij elastycznie',
      startDate: 'Data odbioru',
      endDate: 'Data zwrotu',
      addToCart: 'Dodaj do koszyka',
      reserveNow: 'Kup / Zarezerwuj',
      messageSeller: 'Napisz do sprzedawcy',
      reportListing: 'Zgłoś ogłoszenie',
      priceBreakdown: 'Przejrzyste podsumowanie ceny',
      itemTotal: 'Cena przedmiotu / wynajmu',
      refundableDeposit: 'Zwrotna kaucja',
      platformFee: 'Opłata za usługę',
      totalDue: 'Łącznie do zapłaty',
      noChargeYet: 'Sprzedawca potwierdza w 48h; wypłata po potwierdzeniu odbioru.',
      sellerPassport: 'Poznaj sprzedawcę',
      verifiedMember: 'Zweryfikowany Nomad',
      responseRate: 'Wskaźnik odpowiedzi',
      leaveReview: 'Oceń i dodaj opinię',
      accuracy: 'Zgodność z opisem',
      communication: 'Komunikacja',
      handover: 'Odbiór',
      value: 'Jakość / cena',
      submitReview: 'Opublikuj opinię',
      helpful: 'Pomocna',
      safeHubsNearby: 'Zalecany punkt odbioru',
      approxPrivacy: 'Dokładny adres jest udostępniany po potwierdzeniu rezerwacji.',
    },
    map: {
      title: 'Żywy Radar Warszawy',
      subtitle: 'Odkryj oferty kupna i wynajmu, wydarzenia, bezpieczne punkty i nomadów na żywo.',
      layerBuy: 'Na sprzedaż',
      layerRent: 'Wynajem',
      layerNomads: 'Nomadzi teraz',
      layerEvents: 'Wydarzenia',
      layerHubs: 'Bezpieczne punkty',
      shareYours: 'Udostępnij swoją obecność',
      goDashboard: 'Ustaw w Paszporcie',
      messageNomad: 'Napisz do nomady',
      rsvpEvent: 'Szybkie RSVP',
      viewListing: 'Zobacz ofertę',
    },
    events: {
      title: 'Wydarzenia w Warszawie',
      subtitle: 'Poznaj społeczność na dachach Śródmieścia, niedzielnych wymianach i porannej kawie.',
      hostEvent: 'Zorganizuj wydarzenie',
      going: 'Biorę udział',
      rsvpNow: 'Dołącz / RSVP',
      cancelRsvp: 'Anuluj udział',
      spotsLeft: 'wolnych miejsc',
      attendees: 'Uczestnicy',
      pollTitle: 'Głosowanie społeczności · Następne spotkanie',
      upvote: 'Polecam',
      ticketCode: 'Twój bilet',
    },
    journal: {
      title: 'Magazyn Warszawski',
      subtitle: 'Lokalne przewodniki pisane przez studentów, ekspatów i nomadów w Warszawie.',
      minRead: 'min czytania',
      comments: 'Notatki społeczności',
      addComment: 'Dodaj swoją wskazówkę o Warszawie...',
      postComment: 'Opublikuj',
      backJournal: 'Wszystkie artykuły',
    },
    dash: {
      title: 'Paszport Nomady i Panel',
      subtitle: 'Twoja historia w Warszawie: obecność na żywo, zakupy, wynajem, ogłoszenia i odwiedzone miasta.',
      whereAmITitle: 'Gdzie jestem teraz?',
      whereAmIDesc: 'Gdy opcja jest aktywna, inni zweryfikowani nomadzi w Warszawie zobaczą Twój znacznik dzielnicy na mapie i mogą zaprosić Cię na kawę lub odbiór.',
      liveOn: 'Widoczny na Żywej Mapie Warszawy',
      liveOff: 'Ukryty na mapie',
      districtLabel: 'Obecna dzielnica Warszawy',
      statusLabel: 'Twój status',
      saveLocation: 'Zaktualizuj lokalizację',
      tabPassport: 'Paszport i miasta',
      tabOrders: 'Kupione i wynajęte',
      tabListings: 'Moje ogłoszenia',
      tabEvents: 'Wydarzenia i imprezy',
      tabSaved: 'Zapisane i opinie',
      visitedCities: 'Odwiedzone miasta',
      addCity: 'Dodaj miasto do paszportu',
      savingsLabel: 'Oszczędność vs sklep',
      confirmHandover: 'Potwierdź odbiór',
      leaveReviewBtn: 'Dodaj opinię',
    },
    auth: {
      welcomeBack: 'Witamy w Nomady Warszawa',
      subtitle: 'Zaloguj się, aby kupować, wynajmować, pisać wiadomości i udostępniać pinezkę w Warszawie.',
      continueGoogle: 'Kontynuuj przez Google',
      signInGoogle: 'Zaloguj się przez Google',
      signUpGoogle: 'Zarejestruj się przez Google',
      orEmail: 'lub przez e-mail',
      loginTab: 'Logowanie',
      registerTab: 'Rejestracja',
      nameLabel: 'Imię i nazwisko',
      emailLabel: 'Adres e-mail',
      passwordLabel: 'Hasło',
      homeCityLabel: 'Miasto rodzinne',
      submitLogin: 'Zaloguj się',
      submitRegister: 'Utwórz zweryfikowane konto',
    },
    cart: {
      title: 'Twój koszyk Nomady',
      empty: 'Koszyk jest pusty. Odkryj oferty w Warszawie!',
      handoverMethod: 'Sposób odbioru',
      hubPickup: 'Bezpieczny punkt Kampus / Metro (bezpłatnie)',
      districtMeet: 'Spotkanie w dzielnicy (bezpłatnie)',
      courierWarsaw: 'Kurier tego samego dnia (+35 zł)',
      paymentMethod: 'Bezpieczna płatność',
      checkoutBtn: 'Złóż zamówienie z obowiązkiem zapłaty',
      successTitle: 'Wysłano wniosek o zamówienie!',
      successDesc: 'Wysłano do sprzedawcy (akceptacja w 48h) i otwarto czat do ustalenia odbioru.',
    },
    admin: {
      title: 'Panel Zarządzania Nomady',
      subtitle: 'Pełna kontrola nad ofertami, transakcjami, użytkownikami, wydarzeniami, magazynem i stroną główną.',
      overview: 'Przegląd i KPI',
      listings: 'Ogłoszenia',
      orders: 'Zamówienia i odbiory',
      users: 'Użytkownicy',
      events: 'Wydarzenia',
      journal: 'Magazyn CMS',
      siteCms: 'CMS Strony Głównej',
      reports: 'Opinie i zgłoszenia',
      saveSettings: 'Zapisz zmiany na żywo',
    },
  },
} as const;
