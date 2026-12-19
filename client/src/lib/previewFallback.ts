// Temporary read-only preview fallback activated ONLY when a static host (e.g. Vercel)
// returns a non-JSON 404 for public GET /api/* routes. Never activates against a real Express backend.

type PreviewCatalog = typeof import('../data/previewCatalog.json');

let catalogPromise: Promise<PreviewCatalog> | null = null;

function loadCatalog(): Promise<PreviewCatalog> {
  if (!catalogPromise) {
    catalogPromise = import('../data/previewCatalog.json').then((m) => m.default ?? (m as unknown as PreviewCatalog));
  }
  return catalogPromise;
}

function norm(v: unknown): string {
  return String(v ?? '').trim().toLowerCase();
}

export async function resolveStaticPreviewGet(url: string): Promise<{ matched: boolean; data?: unknown }> {
  const parsed = new URL(url, 'http://preview.local');
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  const sp = parsed.searchParams;

  if (!pathname.startsWith('/api/')) {
    return { matched: false };
  }

  if (pathname === '/api/health') {
    return { matched: true, data: { ok: true, preview: true, city: 'Warsaw', currency: 'PLN' } };
  }
  if (pathname === '/api/auth/me') {
    return { matched: true, data: { user: null, unreadCount: 0, wishlistIds: [] } };
  }
  if (pathname === '/api/auth/config') {
    return { matched: true, data: { googleClientId: null, googleOAuthEnabled: false, googleDemoMode: false } };
  }
  if (pathname === '/api/auth/google/pending') {
    return { matched: true, data: { profile: null } };
  }

  const catalog = await loadCatalog();

  if (pathname === '/api/site-settings') {
    return {
      matched: true,
      data: {
        settings: catalog.settings,
        districts: catalog.districts,
        hubs: catalog.hubs,
        payments: catalog.payments,
      },
    };
  }

  if (pathname === '/api/listings') {
    const q = norm(sp.get('q'));
    const mode = sp.get('mode') || 'all';
    const category = sp.get('category') || 'all';
    const district = sp.get('district') || 'all';
    const condition = sp.get('condition') || 'all';
    const minPriceRaw = sp.get('minPrice');
    const maxPriceRaw = sp.get('maxPrice');
    const minRatingRaw = sp.get('minRating');
    const fitsInMetro = sp.get('fitsInMetro') === '1' || sp.get('fitsInMetro') === 'true';
    const instantBook = sp.get('instantBook') === '1' || sp.get('instantBook') === 'true';
    const verifiedOnly = sp.get('verifiedOnly') === '1' || sp.get('verifiedOnly') === 'true';
    const featured = sp.get('featured') === '1' || sp.get('featured') === 'true';
    const sort = sp.get('sort') || 'featured';
    const limitRaw = sp.get('limit');

    let items = catalog.listings.filter((l) => {
      if (q) {
        const hay = [l.title_en, l.title_pl, l.description_en, l.description_pl, l.district, l.category, l.brand]
          .map(norm)
          .join(' ');
        if (!hay.includes(q)) return false;
      }
      if (mode && mode !== 'all') {
        if (mode === 'buy' && l.mode !== 'buy' && l.mode !== 'both') return false;
        if (mode === 'rent' && l.mode !== 'rent' && l.mode !== 'both') return false;
        if (mode !== 'buy' && mode !== 'rent' && l.mode !== mode) return false;
      }
      if (category && category !== 'all' && l.category !== category) return false;
      if (district && district !== 'all' && l.district !== district) return false;
      if (condition && condition !== 'all' && l.condition !== condition) return false;

      const priceVal = mode === 'rent' ? Number(l.rent_daily_pln || 0) : Number(l.price_pln || 0);
      if (minPriceRaw !== null && minPriceRaw !== '' && Number.isFinite(Number(minPriceRaw))) {
        if (priceVal < Number(minPriceRaw)) return false;
      }
      if (maxPriceRaw !== null && maxPriceRaw !== '' && Number.isFinite(Number(maxPriceRaw))) {
        if (priceVal > Number(maxPriceRaw)) return false;
      }
      if (minRatingRaw !== null && minRatingRaw !== '' && Number.isFinite(Number(minRatingRaw)) && Number(minRatingRaw) > 0) {
        if (Number(l.rating_avg || 0) < Number(minRatingRaw)) return false;
      }
      if (fitsInMetro && !l.fits_in_metro) return false;
      if (instantBook && !l.instant_book) return false;
      if (verifiedOnly && !l.seller_verified) return false;
      if (featured && !l.featured) return false;
      return true;
    });

    items = [...items].sort((a, b) => {
      if (sort === 'price_asc') {
        return mode === 'rent'
          ? Number(a.rent_daily_pln || 0) - Number(b.rent_daily_pln || 0)
          : Number(a.price_pln || 0) - Number(b.price_pln || 0);
      }
      if (sort === 'price_desc') {
        return mode === 'rent'
          ? Number(b.rent_daily_pln || 0) - Number(a.rent_daily_pln || 0)
          : Number(b.price_pln || 0) - Number(a.price_pln || 0);
      }
      if (sort === 'rating') {
        return Number(b.rating_avg || 0) - Number(a.rating_avg || 0) || Number(b.rating_count || 0) - Number(a.rating_count || 0);
      }
      if (sort === 'newest') {
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      }
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    if (limitRaw) {
      const lim = Math.min(Math.max(Math.floor(Number(limitRaw) || 24), 1), 100);
      items = items.slice(0, lim);
    }

    return {
      matched: true,
      data: {
        listings: items,
        totalActiveCount: catalog.listings.length,
        districts: catalog.districts,
        hubs: catalog.hubs,
      },
    };
  }

  const listingMatch = pathname.match(/^\/api\/listings\/(\d+)$/);
  if (listingMatch) {
    const id = Number(listingMatch[1]);
    const listing = catalog.listings.find((l) => l.id === id);
    if (!listing) return { matched: false };
    const reviews = catalog.reviews.filter((r) => r.target_type === 'listing' && r.target_id === id);
    const breakdown = reviews.length
      ? {
          accuracy: +(reviews.reduce((s, r) => s + Number(r.accuracy_rating || 0), 0) / reviews.length).toFixed(2),
          communication: +(reviews.reduce((s, r) => s + Number(r.communication_rating || 0), 0) / reviews.length).toFixed(2),
          handover: +(reviews.reduce((s, r) => s + Number(r.handover_rating || 0), 0) / reviews.length).toFixed(2),
          value: +(reviews.reduce((s, r) => s + Number(r.value_rating || 0), 0) / reviews.length).toFixed(2),
        }
      : { accuracy: 0, communication: 0, handover: 0, value: 0 };
    return {
      matched: true,
      data: {
        listing,
        bookedRanges: [],
        can_review: false,
        reviews,
        breakdown,
        hubs: catalog.hubs,
      },
    };
  }

  if (pathname === '/api/events') {
    const q = norm(sp.get('q'));
    const category = sp.get('category') || 'all';
    const district = sp.get('district') || 'all';
    const when = sp.get('when') || '';
    const todayIso = new Date().toISOString().slice(0, 10);

    const events = catalog.events
      .filter((ev) => {
        if (q) {
          const hay = [ev.title_en, ev.title_pl, ev.description_en, ev.description_pl, ev.venue, ev.district, ev.category]
            .map(norm)
            .join(' ');
          if (!hay.includes(q)) return false;
        }
        if (category && category !== 'all' && ev.category !== category) return false;
        if (district && district !== 'all' && ev.district !== district) return false;
        const startDay = String(ev.start_at || '').slice(0, 10);
        if (when === 'upcoming' && startDay < todayIso) return false;
        if (when === 'past' && startDay >= todayIso) return false;
        return true;
      })
      .sort((a, b) =>
        when === 'past'
          ? String(b.start_at || '').localeCompare(String(a.start_at || ''))
          : Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || String(a.start_at || '').localeCompare(String(b.start_at || ''))
      );
    return { matched: true, data: { events } };
  }

  const eventMatch = pathname.match(/^\/api\/events\/(\d+)$/);
  if (eventMatch) {
    const id = Number(eventMatch[1]);
    const event = catalog.events.find((e) => e.id === id);
    if (!event) return { matched: false };
    const reviews = catalog.reviews.filter((r) => r.target_type === 'event' && r.target_id === id);
    return { matched: true, data: { event, can_review: false, attendees: [], reviews } };
  }

  if (pathname === '/api/journal') {
    const q = norm(sp.get('q'));
    const category = sp.get('category') || 'all';
    const articles = catalog.articles.filter((a) => {
      if (category && category !== 'all' && a.category !== category) return false;
      if (q) {
        const hay = [a.title_en, a.title_pl, a.excerpt_en, a.excerpt_pl, a.district, a.category].map(norm).join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return { matched: true, data: { articles } };
  }

  const journalMatch = pathname.match(/^\/api\/journal\/([^/]+)$/);
  if (journalMatch) {
    const slug = decodeURIComponent(journalMatch[1]);
    const article = catalog.articles.find((a) => a.slug === slug);
    if (!article) return { matched: false };
    const comments = catalog.articleComments.filter((c) => c.article_id === article.id);
    return { matched: true, data: { article, comments } };
  }

  if (pathname === '/api/map') {
    const todayIso = new Date().toISOString().slice(0, 10);
    const nomads = catalog.users.filter((u) => u.location_shared && u.current_lat !== null && u.current_lng !== null);
    const events = catalog.events.filter((e) => String(e.start_at || '').slice(0, 10) >= todayIso);
    return {
      matched: true,
      data: {
        listings: catalog.listings,
        nomads,
        events,
        hubs: catalog.hubs,
        districts: catalog.districts,
      },
    };
  }

  if (pathname === '/api/polls') {
    const scope = sp.get('scope');
    const polls = scope ? catalog.polls.filter((p) => p.scope === scope) : catalog.polls;
    return { matched: true, data: { polls } };
  }

  const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userMatch) {
    const id = Number(userMatch[1]);
    const user = catalog.users.find((u) => u.id === id);
    if (!user) return { matched: false };
    const visitedCities = catalog.visitedCities.filter((c) => c.user_id === id);
    const listings = catalog.listings.filter((l) => l.seller_id === id);
    const reviewsReceived = catalog.reviews.filter((r) => r.seller_id === id);
    return { matched: true, data: { user, visitedCities, listings, reviewsReceived } };
  }

  return { matched: false };
}
