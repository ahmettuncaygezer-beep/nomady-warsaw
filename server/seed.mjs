import { db, initSchema, getSetting, setSetting } from './db.mjs';
import { hashPassword } from './auth.mjs';
import { DEFAULT_SITE_SETTINGS } from './constants.mjs';

export function seedDatabase({ force = false } = {}) {
  initSchema();

  const existingCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (existingCount > 0 && !force) {
    // Ensure site_settings keys exist
    const cur = getSetting('site_config', null);
    if (!cur) setSetting('site_config', DEFAULT_SITE_SETTINGS);
    return false;
  }

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED_IN_PROD !== '1') {
    const cur = getSetting('site_config', null);
    if (!cur) setSetting('site_config', DEFAULT_SITE_SETTINGS);
    return false;
  }

  if (force) {
    db.exec(`
      DELETE FROM escrow_ledger;
      DELETE FROM stripe_webhook_events;
      DELETE FROM dsa_notices;
      DELETE FROM contact_messages;
      DELETE FROM moderation_events;
      DELETE FROM auth_codes;
      DELETE FROM reports;
      DELETE FROM messages;
      DELETE FROM conversations;
      DELETE FROM polls;
      DELETE FROM article_comments;
      DELETE FROM articles;
      DELETE FROM event_rsvps;
      DELETE FROM events;
      DELETE FROM votes;
      DELETE FROM reviews;
      DELETE FROM orders;
      DELETE FROM wishlists;
      DELETE FROM listings;
      DELETE FROM user_visited_cities;
      DELETE FROM users;
    `);
  }

  setSetting('site_config', DEFAULT_SITE_SETTINGS);

  const insertUser = db.prepare(`
    INSERT INTO users (
      name, email, password_hash, avatar_url, bio, role, verified, status,
      home_city, current_city, current_district, current_lat, current_lng,
      location_shared, location_status, location_updated_at,
      rating_avg, rating_count, response_rate, response_time_en, response_time_pl
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, 'Warsaw', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?)
  `);

  const envAdminPass = String(process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  if (process.env.NODE_ENV === 'production' && envAdminPass.length < 12) {
    throw new Error('ADMIN_INITIAL_PASSWORD (min 12 chars) is required when seeding in production.');
  }
  const adminPass = hashPassword(envAdminPass.length >= 12 ? envAdminPass : 'Admin123!');
  const userPass = hashPassword('Nomady123!');

  const adminId = insertUser.run(
    'Marek Kowalski',
    'admin@thenomady.com',
    adminPass,
    '',
    'Nomady Warsaw Co-Founder & Community Lead. Keeping circular living seamless across all 18 districts.',
    'admin',
    1,
    'Warsaw, Poland',
    'Śródmieście',
    52.2319,
    21.0067,
    1,
    'Hosting Nomady Warsaw Ops',
    5.0,
    42,
    100,
    'Within 15 mins',
    'W ciągu 15 min'
  ).lastInsertRowid;

  const alexId = insertUser.run(
    'Alex Rivera',
    'alex@thenomady.com',
    userPass,
    '',
    'Product designer & remote builder currently based in Mokotów. Cycling along Pole Mokotowskie and hunting specialty espresso.',
    'user',
    1,
    'Madrid, Spain',
    'Mokotów',
    52.2035,
    21.0124,
    1,
    'Open for coffee',
    4.94,
    18,
    100,
    'Within 30 mins',
    'W ciągu 30 min'
  ).lastInsertRowid;

  const kasiaId = insertUser.run(
    'Kasia Nowak',
    'kasia@thenomady.com',
    userPass,
    '',
    'Architecture grad at Politechnika Warszawska. Curating minimalist oak furniture & studio lighting.',
    'user',
    1,
    'Warsaw, Poland',
    'Śródmieście',
    52.2248,
    21.0112,
    1,
    'Selling / swapping gear',
    4.96,
    29,
    99,
    'Within 1 hour',
    'W ciągu 1 godziny'
  ).lastInsertRowid;

  const liamId = insertUser.run(
    'Liam Chen',
    'liam@thenomady.com',
    userPass,
    '',
    'Full-stack engineer staying 6 months in Wola. Renting out studio monitors & coworking around Rondo Daszyńskiego.',
    'user',
    1,
    'Singapore',
    'Wola',
    52.2315,
    20.9841,
    1,
    'Coworking nearby',
    4.89,
    14,
    98,
    'Within 1 hour',
    'W ciągu 1 godziny'
  ).lastInsertRowid;

  const zofiaId = insertUser.run(
    'Zofia Wiśniewska',
    'zofia@thenomady.com',
    userPass,
    '',
    'BUW regular & Warsaw Journal contributor. Organizing riverside picnics and vinyl meetups in Powiśle.',
    'user',
    1,
    'Gdańsk, Poland',
    'Powiśle',
    52.2414,
    21.0285,
    1,
    'Looking for events',
    4.97,
    22,
    100,
    'Within 20 mins',
    'W ciągu 20 min'
  ).lastInsertRowid;

  const emreId = insertUser.run(
    'Emre Kaya',
    'emre@thenomady.com',
    userPass,
    '',
    'Erasmus & remote creative living in Praga-Północ near Koneser. Cyclist and analog photography nerd.',
    'user',
    1,
    'Istanbul, Turkey',
    'Praga-Północ',
    52.2546,
    21.0442,
    1,
    'Open for coffee',
    4.88,
    11,
    96,
    'Within 2 hours',
    'W ciągu 2 godzin'
  ).lastInsertRowid;

  const claraId = insertUser.run(
    'Clara Dupont',
    'clara@thenomady.com',
    userPass,
    '',
    'UX researcher wrapping up my Warsaw fellowship in Ochota. Passing on my apartment bundle cleanly.',
    'user',
    1,
    'Lyon, France',
    'Ochota',
    52.2169,
    20.9822,
    0,
    'Moving out soon',
    4.92,
    9,
    98,
    'Within 1 hour',
    'W ciągu 1 godziny'
  ).lastInsertRowid;

  const mateuszId = insertUser.run(
    'Mateusz Zieliński',
    'mateusz@thenomady.com',
    userPass,
    '',
    'SGGW alumni & weekend bikepacker in Ursynów.',
    'user',
    1,
    'Warsaw, Poland',
    'Ursynów',
    52.1621,
    21.0419,
    1,
    'Just landed in Warsaw',
    4.85,
    7,
    95,
    'Within 2 hours',
    'W ciągu 2 godzin'
  ).lastInsertRowid;

  // Visited cities for Alex (and Kasia/Zofia)
  const insertCity = db.prepare(`
    INSERT INTO user_visited_cities (user_id, city, country, lat, lng, visited_from, visited_to, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCity.run(alexId, 'Warsaw', 'Poland', 52.2297, 21.0122, '2026-09-01', 'Present', 'Base in Mokotów · Furnished whole room via Nomady in 24h');
  insertCity.run(alexId, 'Lisbon', 'Portugal', 38.7223, -9.1393, '2026-04-10', '2026-08-20', 'Spring design sprint near Príncipe Real');
  insertCity.run(alexId, 'Berlin', 'Germany', 52.5200, 13.4050, '2026-01-12', '2026-04-02', 'Winter coworking & gallery season in Kreuzberg');
  insertCity.run(alexId, 'Kraków', 'Poland', 50.0647, 19.9450, '2025-10-05', '2025-12-20', 'Kazimierz cafes & remote autumn work');
  insertCity.run(alexId, 'Barcelona', 'Spain', 41.3874, 2.1686, '2025-06-01', '2025-09-28', 'Summer coastal studio');

  // 16 Rich Bilingual Warsaw Listings
  const insertListing = db.prepare(`
    INSERT INTO listings (
      seller_id, title_en, title_pl, description_en, description_pl,
      mode, category, condition, price_pln, retail_price_pln,
      rent_daily_pln, rent_weekly_pln, rent_monthly_pln, deposit_pln,
      district, handover_hub, lat, lng, images_json, tags_json,
      fits_in_metro, instant_book, featured, status, rating_avg, rating_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `);

  const listingsData = [
    [
      kasiaId,
      'Solid Oak Scandinavian Study Desk (140×70)',
      'Skandynawskie biurko z litego dębu (140×70)',
      'Warm solid oak desk used for 6 months in a smoke-free Śródmieście flat. Legs unscrew cleanly in 4 minutes so it travels effortlessly in a taxi or tram. Zero scratches.',
      'Ciepłe biurko z litego dębu używane przez 6 miesięcy w mieszkaniu w Śródmieściu. Nogi odkręcają się w 4 minuty — bez problemu zmieści się w aucie lub tramwaju. Stan idealny.',
      'both', 'Study & Office', 'Excellent',
      460, 1150, 18, 95, 220, 200,
      'Śródmieście', 'Politechnika Warszawska Main Hall', 52.2218, 21.0128,
      ['/media/products/prod_01.jpg'],
      ['Solid Wood', 'Easy Disassembly', 'Verified Seller'],
      0, 1, 1, 5.0, 2
    ],
    [
      liamId,
      'Ergonomic Black Mesh Studio Task Chair',
      'Ergonomiczny fotel biurowy z czarnej siatki',
      'Adjustable lumbar support, 3D armrests, breathable mesh back for 10-hour coding or design days. Available to buy outright or rent monthly while you stay in Wola.',
      'Regulowane podparcie lędźwiowe, podłokietniki 3D i przewiewna siatka idealna do długiej pracy. Możliwość zakupu lub elastycznego wynajmu miesięcznego na Woli.',
      'both', 'Study & Office', 'Like New',
      540, 1390, 22, 110, 240, 250,
      'Wola', 'Metro Świętokrzyska Concourse', 52.2342, 20.9855,
      ['/media/products/prod_02.jpg'],
      ['Ergonomic', 'Fits in Uber'],
      0, 1, 1, 0, 0
    ],
    [
      liamId,
      '27" 4K USB-C Creator Monitor (90W PD)',
      'Monitor 27" 4K USB-C dla twórców (90W PD)',
      'Single-cable USB-C charging & display for MacBook/ThinkPad. Color-calibrated IPS panel, height-adjustable aluminum stand. Includes HDMI + USB-C cable & original box.',
      'Jednokablowe zasilanie i obraz USB-C do MacBooka/ThinkPada. Matryca IPS z regulacją wysokości. W zestawie oryginalne pudełko i przewody — idealny na wynajem.',
      'rent', 'Electronics', 'Like New',
      1150, 2100, 32, 150, 390, 400,
      'Wola', 'Metro Świętokrzyska Concourse', 52.2329, 20.9798,
      ['/media/products/prod_03.jpg'],
      ['Fits in Metro', '4K IPS', 'Instant Book'],
      1, 1, 1, 5.0, 1
    ],
    [
      claraId,
      'Solid Pine Double Bed Frame + Linen Set',
      'Sosnowa rama łóżka podwójnego + pościel lniana',
      'Minimalist 160×200 pine bed frame with slatted base and freshly laundered ivory linen set. Ready for pickup near Plac Narutowicza in Ochota.',
      'Minimalistyczna rama sosnowa 160×200 ze stelażem i wypranym kompletem pościeli lnianej. Odbiór przy Placu Narutowicza na Ochocie.',
      'buy', 'Bedroom & Sleep', 'Very Good',
      490, 1280, 0, 0, 0, 0,
      'Ochota', 'Politechnika Warszawska Main Hall', 52.2165, 20.9835,
      ['/media/products/prod_04.jpg'],
      ['160x200', 'Linen Included', 'Save 62%'],
      0, 1, 1, 0, 0
    ],
    [
      emreId,
      'Sage-Green Urban Commuter Bicycle (54cm)',
      'Miejski rower dojazdowy Sage-Green (54 cm)',
      'Lightweight chromoly 8-speed city bike with Brooks-style saddle, front rack, mudguards, and Abus U-lock included. Perfect for Vistula paths and Mokotów lanes.',
      'Lekki 8-biegowy rower miejski z błotnikami, bagażnikiem i zapięciem Abus U-lock w cenie. Świetny na Bulwary Wiślane i ścieżki Mokotowa.',
      'both', 'Mobility', 'Excellent',
      980, 2450, 35, 165, 420, 350,
      'Praga-Północ', 'UW Main Campus Gate', 52.2541, 21.0389,
      ['/media/products/prod_05.jpg'],
      ['U-Lock Included', '8-Speed', 'Vistula Ready'],
      1, 1, 1, 5.0, 1
    ],
    [
      alexId,
      'Matte Black Compact Espresso Machine',
      'Kompaktowy ekspres kolbowy Matte Black',
      '15-bar compact espresso machine + milk frother and 2 handmade Warsaw stoneware cups. Descaled weekly; pulls rich crema in 45 seconds.',
      'Kompaktowy ekspres ciśnieniowy 15 bar ze spieniaczem i dwiema kamionkowymi filiżankami z warszawskiej pracowni. Regularnie odkamieniany.',
      'both', 'Kitchen & Dining', 'Like New',
      420, 990, 16, 75, 185, 150,
      'Mokotów', 'SGH Mokotów Campus Rotunda', 52.2041, 21.0132,
      ['/media/products/prod_06.jpg'],
      ['Fits in Metro', 'Barista', 'Cups Included'],
      1, 1, 1, 5.0, 1
    ],
    [
      claraId,
      'Complete Warsaw Flat Kitchen Starter Pack',
      'Kompletny zestaw startowy do kuchni',
      '18-piece move-in kit: 2 stainless pots, induction skillet, electric kettle, 4 ceramic plates/bowls, French press, and cutlery. Everything for day one.',
      '18-elementowy zestaw na start: 2 garnki stalowe, patelnia indukcyjna, czajnik elektryczny, 4 talerze i miski ceramiczne, French press oraz sztućce.',
      'buy', 'Kitchen & Dining', 'Very Good',
      195, 580, 0, 0, 0, 0,
      'Ochota', 'Politechnika Warszawska Main Hall', 52.2182, 20.9862,
      ['/media/products/prod_07.jpg'],
      ['Fits in Metro', '18 Pieces', 'Induction Ready'],
      1, 1, 0, 0, 0
    ],
    [
      kasiaId,
      'Warm Brass Arc Lamp + Bouclé Accent Chair',
      'Mosiężna lampa łukowa + fotel bouclé',
      'Architectural apartment corner duo: brushed brass floor lamp with warm 2700K bulb and plush cream bouclé lounge chair. Instant cozy atmosphere.',
      'Zestaw do salonu: lampa podłogowa ze szczotkowanego mosiądzu z żarówką 2700K oraz miękki fotel bouclé w odcieniu śmietankowym.',
      'buy', 'Furniture', 'Like New',
      690, 1750, 0, 0, 0, 0,
      'Śródmieście', 'UW Main Campus Gate', 52.2389, 21.0154,
      ['/media/products/prod_08.jpg'],
      ['Designer Pick', 'Warm 2700K', 'Save 60%'],
      0, 1, 1, 0, 0
    ],
    [
      zofiaId,
      'Portable 1080p Mini Smart Cinema Projector',
      'Przenośny mini projektor Smart 1080p',
      'Pocket-sized Wi-Fi/HDMI projector with auto-keystone and built-in speaker. Turns any white Warsaw apartment wall into a 100-inch cinema.',
      'Kieszonkowy projektor Wi-Fi/HDMI z automatyczną korekcją i głośnikiem. Zmienia białą ścianę mieszkania w 100-calowe kino.',
      'rent', 'Electronics', 'Excellent',
      780, 1650, 28, 120, 290, 250,
      'Powiśle', 'UW Main Campus Gate', 52.2405, 21.0265,
      ['/media/products/prod_09.jpg'],
      ['Fits in Metro', 'Movie Night', 'Instant Book'],
      1, 1, 1, 0, 0
    ],
    [
      claraId,
      'Full Student & Nomad Room Move-In Bundle',
      'Pełny pakiet wyposażenia pokoju w Warszawie',
      'Save 68% by grabbing the entire room at once: oak desk, ergonomic chair, birch bookcase, brass floor lamp, and woven wool rug. Handover in Mokotów.',
      'Oszczędź 68% kupując cały zestaw pokoju: biurko dębowe, fotel ergonomiczny, regał brzozowy, lampę podłogową i tkany dywan wełniany.',
      'buy', 'Furniture', 'Excellent',
      1190, 3700, 0, 0, 0, 0,
      'Mokotów', 'SGH Mokotów Campus Rotunda', 52.1992, 21.0195,
      ['/media/products/prod_10.jpg'],
      ['Room Bundle', 'Save 68%', 'Top Value'],
      0, 1, 1, 0, 0
    ],
    [
      mateuszId,
      'Birch 5-Tier Bookcase & Ceramic Table Lamp',
      'Brzozowy regał 5-półkowy + lampa ceramiczna',
      'Clean birch shelving unit with minimalist white ceramic lamp. Easy flat-pack transport via Metro M1.',
      'Czysty regał brzozowy z minimalistyczną lampą ceramiczną. Łatwy do przewiezienia metrem M1 po rozłożeniu.',
      'buy', 'Décor & Small Items', 'Good',
      160, 440, 0, 0, 0, 0,
      'Ursynów', 'SGGW Ursynów Campus Plaza', 52.1592, 21.0445,
      ['/media/products/prod_11.jpg'],
      ['Fits in Metro', 'Student Deal'],
      1, 1, 0, 0, 0
    ],
    [
      alexId,
      'USB-C Docking Station + Keychron Mechanical Keyboard',
      'Stacja dokująca USB-C + klawiatura Keychron',
      'Low-profile wireless mechanical keyboard (brown switches) bundled with Anker 10-in-1 USB-C hub. Rent weekly or buy.',
      'Niskoprofilowa bezprzewodowa klawiatura mechaniczna w zestawie z hubem USB-C 10-w-1. Wynajem tygodniowy lub zakup.',
      'both', 'Electronics', 'Like New',
      380, 860, 15, 65, 160, 150,
      'Mokotów', 'SGH Mokotów Campus Rotunda', 52.2064, 21.0098,
      ['/media/products/prod_13.jpg'],
      ['Fits in Metro', 'Mac & Win'],
      1, 1, 0, 0, 0
    ],
    [
      emreId,
      'Foldable Balcony Bistro Table & 2 Chairs',
      'Składany zestaw balkonowy stolik i 2 krzesła',
      'Acacia wood bistro set oiled for coffee mornings on Praga or Saska Kępa balconies.',
      'Zestaw bistro z drewna akacjowego na poranną kawę na balkonie na Pradze lub Saskiej Kępie.',
      'buy', 'Furniture', 'Very Good',
      210, 520, 0, 0, 0, 0,
      'Praga-Południe', 'SWPS University Courtyard', 52.2462, 21.0642,
      ['/media/products/prod_14.jpg'],
      ['Fits in Metro', 'Acacia Wood'],
      1, 1, 0, 0, 0
    ],
    [
      kasiaId,
      'Standing Desk Converter + Laptop Riser',
      'Nakładka Standing Desk + podstawka pod laptopa',
      'Spring-assisted standing desk riser that sits on any kitchen or study table. Great temporary ergonomics.',
      'Regulowana nakładka do pracy na stojąco na dowolny stół. Idealna ergonomia na krótszy pobyt.',
      'rent', 'Study & Office', 'Excellent',
      310, 720, 12, 55, 140, 120,
      'Żoliborz', 'Metro Świętokrzyska Concourse', 52.2681, 20.9869,
      ['/media/products/prod_15.jpg'],
      ['Fits in Metro', 'Ergonomic'],
      1, 1, 0, 0, 0
    ],
  ];

  const listingIds = [];
  for (const row of listingsData) {
    const res = insertListing.run(
      row[0], row[1], row[2], row[3], row[4],
      row[5], row[6], row[7], row[8], row[9],
      row[10], row[11], row[12], row[13],
      row[14], row[15], row[16], row[17],
      JSON.stringify(row[18]), JSON.stringify(row[19]),
      row[20], row[21], row[22], row[23], row[24]
    );
    listingIds.push(res.lastInsertRowid);
  }

  // Wishlists for Alex
  db.prepare('INSERT INTO wishlists (user_id, listing_id) VALUES (?, ?)').run(alexId, listingIds[2]);
  db.prepare('INSERT INTO wishlists (user_id, listing_id) VALUES (?, ?)').run(alexId, listingIds[4]);
  db.prepare('INSERT INTO wishlists (user_id, listing_id) VALUES (?, ?)').run(alexId, listingIds[7]);

  // Orders (Bought, Active Rent, Sold for Alex)
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, buyer_id, seller_id, listing_id, order_type,
      rent_start, rent_end, quantity, unit_price_pln, deposit_pln, service_fee_pln, seller_payout_pln, total_pln,
      payment_method, delivery_method, handover_spot, status, payment_status, payout_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertOrder.run(
    'NMD-26-1041', alexId, kasiaId, listingIds[0], 'buy',
    null, null, 460, 0, 13.8, 460, 473.8,
    'blik_escrow', 'handover_hub', 'Politechnika Warszawska Main Hall', 'completed', 'released_to_seller', 'released'
  );
  insertOrder.run(
    'NMD-26-1088', alexId, liamId, listingIds[2], 'rent',
    '2026-12-10', '2026-12-24', 300, 400, 9, 300, 709,
    'card_escrow', 'handover_hub', 'Metro Świętokrzyska Concourse', 'active', 'held_in_escrow', 'held_in_escrow'
  );
  insertOrder.run(
    'NMD-26-1102', zofiaId, alexId, listingIds[5], 'buy',
    null, null, 420, 0, 12.6, 420, 432.6,
    'blik_escrow', 'handover_hub', 'SGH Mokotów Campus Rotunda', 'completed', 'released_to_seller', 'released'
  );

  // Events (6 upcoming + 2 past attended by Alex)
  const insertEvent = db.prepare(`
    INSERT INTO events (
      organizer_id, title_en, title_pl, description_en, description_pl,
      category, district, venue, address, lat, lng,
      start_at, end_at, capacity, price_pln, cover_image, upvotes_count, featured, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);

  const ev1 = insertEvent.run(
    zofiaId,
    'Warsaw Winter Sky-Lounge & Vinyl Mixer',
    'Zimowy wieczór winylowy w Sky-Lounge Warszawa',
    'Cozy Friday winter lounge gathering above Śródmieście for digital nomads, Erasmus students & local creatives. Warm spiced drinks, vinyl sets after 20:00, and skyline views.',
    'Zimowe piątkowe spotkanie nad Śródmieściem w ciepłym lofcie z widokiem na miasto dla nomadów, studentów i twórców. Winylowe sety po 20:00 i rozgrzewające napoje.',
    'Social Mixer', 'Śródmieście', 'Sky Lounge Widok 24', 'ul. Widok 24, Śródmieście',
    52.2314, 21.0129, '2026-12-18T18:30:00', '2026-12-18T23:00:00', 80, 0,
    '/media/events/ev_01.jpg', 47, 1
  ).lastInsertRowid;

  const ev2 = insertEvent.run(
    emreId,
    'Praga Courtyard Furniture & Gear Swap Sunday',
    'Niedzielna wymiana mebli i sprzętu na Pradze',
    'Bring lamps, monitors, kitchen gear or books you no longer need and swap or grab verified items directly in Koneser indoor hall. Free espresso for verified Nomads.',
    'Przynieś lampy, monitory, sprzęt kuchenny lub książki do hali Konesera. Wymień lub kup bezpośrednio na miejscu. Darmowe espresso dla zweryfikowanych.',
    'Gear Swap', 'Praga-Północ', 'Centrum Praskie Koneser Hall', 'Plac Konesera 2, Praga-Północ',
    52.2561, 21.0454, '2026-12-20T11:00:00', '2026-12-20T16:00:00', 120, 0,
    '/media/events/ev_02.jpg', 39, 1
  ).lastInsertRowid;

  const ev3 = insertEvent.run(
    alexId,
    'Mokotów Specialty Coffee & Deep-Work Morning',
    'Poranna kawa specialty i coworking na Mokotowie',
    'Two focused 50-minute deep-work sprints followed by round-table intros, local tips on Warsaw rentals, and third-wave pour-overs.',
    'Dwa 50-minutowe bloki pracy głębokiej przy kawie specialty, a potem poznawanie społeczności i wymiana wskazówek o życiu na Mokotowie.',
    'Coworking', 'Mokotów', 'Relaks Conservatory', 'ul. Puławska 48, Mokotów',
    52.2082, 21.0211, '2026-12-15T09:30:00', '2026-12-15T12:30:00', 32, 0,
    '/media/events/ev_03.jpg', 28, 1
  ).lastInsertRowid;

  const ev4 = insertEvent.run(
    zofiaId,
    'Powiśle Conservatory Mulled Cider & Acoustic Circle',
    'Zimowy cydr i wieczór akustyczny w oranżerii na Powiślu',
    'Cozy brick conservatory evening near Vistula boulevards. Warm spiced apple cider, unplugged acoustic guitar sets, and winter flat-sharing & ski-trip planning.',
    'Kameralny zimowy wieczór w ceglanej oranżerii na Powiślu. Ciepły korzenny cydr, gitara akustyczna na żywo i rozmowy przy świecach.',
    'Social Mixer', 'Powiśle', 'Oranżeria Nad Wisłą', 'Wybrzeże Kościuszkowskie 35, Powiśle',
    52.2409, 21.0315, '2026-12-22T17:30:00', '2026-12-22T21:30:00', 60, 0,
    '/media/events/ev_04.jpg', 33, 1
  ).lastInsertRowid;

  const ev5 = insertEvent.run(
    liamId,
    'Wola Founders & Remote Engineers Night',
    'Wieczór założycieli i programistów na Woli',
    'Casual lightning talks (5 mins each) on remote work taxes, Polish B2B, and building side projects from Warsaw.',
    'Krótkie 5-minutowe prezentacje o pracy zdalnej, podatkach i budowaniu projektów pobocznych w Warszawie.',
    'Social Mixer', 'Wola', 'Browary Warszawskie Loft', 'ul. Grzybowska 60, Wola',
    52.2348, 20.9885, '2026-12-29T19:00:00', '2026-12-29T22:30:00', 55, 25,
    '/media/events/ev_01.jpg', 22, 0
  ).lastInsertRowid;

  const ev6 = insertEvent.run(
    kasiaId,
    'BUW Architectural Hall & Powiśle Matcha Walk',
    'Spacer architektoniczny BUW i matcha na Powiślu',
    'Explore Warsaw University Library’s dramatic indoor glass hall & Powiśle modernist landmarks, ending with warm matcha and conversation.',
    'Zwiedzanie imponującej przeszklonej hali Biblioteki Uniwersyteckiej i modernizmu Powiśla z rozgrzewającą matchą na zakończenie.',
    'Outdoor', 'Powiśle', 'BUW Atrium & Powiśle', 'ul. Dobra 56/66, Powiśle',
    52.2426, 21.0245, '2026-12-28T14:00:00', '2026-12-28T16:30:00', 35, 0,
    '/media/journal/buw-library-warsaw-rooftop-garden.jpg', 19, 0
  ).lastInsertRowid;

  // Past events for Alex Dashboard history
  const evPast1 = insertEvent.run(
    adminId,
    'Nomady Autumn Welcome Party · Hala Koszyki',
    'Jesienne Welcome Party Nomady · Hala Koszyki',
    'Our flagship season kickoff welcoming 140+ international students & remote nomads arriving in Warsaw.',
    'Nasza flagowa impreza otwarcia sezonu dla ponad 140 studentów zagranicznych i nomadów w Warszawie.',
    'Rooftop Party', 'Śródmieście', 'Hala Koszyki Mezzanine', 'ul. Koszykowa 63, Śródmieście',
    52.2219, 21.0108, '2026-10-12T19:00:00', '2026-10-12T23:30:00', 150, 0,
    '/media/events/ev_01.jpg', 64, 0
  ).lastInsertRowid;

  const evPast2 = insertEvent.run(
    zofiaId,
    'Mokotów Sunday Market & Espresso Social',
    'Niedzielny targ na Mokotowie i espresso',
    'Community morning swap and flat-hunting Q&A at Pole Mokotowskie.',
    'Poranna wymiana sąsiedzka i Q&A o szukaniu mieszkania na Polu Mokotowskim.',
    'Gear Swap', 'Mokotów', 'Pole Mokotowskie Pavilion', 'Al. Niepodległości 165, Mokotów',
    52.2121, 21.0061, '2026-11-08T11:00:00', '2026-11-08T15:00:00', 90, 0,
    '/media/events/ev_02.jpg', 41, 0
  ).lastInsertRowid;

  const insertRsvp = db.prepare('INSERT INTO event_rsvps (event_id, user_id, status, ticket_code) VALUES (?, ?, ?, ?)');
  insertRsvp.run(ev1, alexId, 'going', 'NMD-EV1-4092');
  insertRsvp.run(ev1, kasiaId, 'going', 'NMD-EV1-4093');
  insertRsvp.run(ev1, liamId, 'going', 'NMD-EV1-4094');
  insertRsvp.run(ev2, alexId, 'going', 'NMD-EV2-2180');
  insertRsvp.run(ev3, zofiaId, 'going', 'NMD-EV3-3310');
  insertRsvp.run(evPast1, alexId, 'attended', 'NMD-P1-9012');
  insertRsvp.run(evPast2, alexId, 'attended', 'NMD-P2-9045');

  // 8 Bilingual Journal Articles
  const insertArticle = db.prepare(`
    INSERT INTO articles (
      slug, title_en, title_pl, excerpt_en, excerpt_pl, body_en, body_pl,
      category, district, cover_image, author_name, read_minutes, upvotes_count, featured, published
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const art1 = insertArticle.run(
    'furnishing-warsaw-flat-48-hours',
    'How to Furnish a Warsaw Apartment in 48 Hours Without Overpaying',
    'Jak urządzić mieszkanie w Warszawie w 48 godzin bez przepłacania',
    'Skip 3-hour suburban warehouse trips. Here is how nomads save 50–70% using Metro-friendly pickups and curated room bundles.',
    'Omiń dalekie wyjazdy do podmiejskich hal. Zobacz, jak nomadzi oszczędzają 50–70% dzięki odbiorom przy metrze i gotowym pakietom.',
    `Arriving in Warsaw with two suitcases shouldn't mean spending your first weekend assembling flat-pack boxes in the dark. Across Mokotów, Śródmieście, and Wola, dozens of departing fellows and graduating students pass on immaculate desks, ergonomic chairs, and kitchen kits every week.\n\n**1. Anchor along Metro M1 & M2:** Filter Nomady listings with the "Fits in Metro" badge so you can carry monitors, coffee machines, and lamps home on a 4.40 PLN ZTM ticket.\n\n**2. Rent what you won't ship:** Staying for 30–90 days? Renting a 4K USB-C monitor and mesh chair saves you from reselling at a rush discount before your flight.\n\n**3. Use Safe Campus Handover Hubs:** Meet in daylight at Metro Świętokrzyska, Politechnika Main Hall, or SGH Rotunda with Escrow protection.`,
    `Przylot do Warszawy z dwiema walizkami nie musi oznaczać weekendu spędzonego na skręcaniu kartonów. Na Mokotowie, w Śródmieściu i na Woli każdego tygodnia wyjeżdżający studenci i nomadzi przekazują świetne biurka, fotele i zestawy kuchenne.\n\n**1. Szukaj przy liniach Metra M1 i M2:** Filtruj oferty z oznaczeniem „Mieści się w metrze”, aby przewieźć monitor czy ekspres biletem ZTM za 4,40 zł.\n\n**2. Wynajmuj na krótki pobyt:** Zostajesz na 1–3 miesiące? Wynajem monitora 4K lub fotela oszczędza późniejszą sprzedaż w pośpiechu.\n\n**3. Korzystaj z bezpiecznych punktów odbioru:** Spotykaj się w dzień na Metro Świętokrzyska, przy Politechnice lub SGH z ochroną Escrow.`,
    'Circular Living', 'Mokotów', '/media/journal/furnishing-student-flat-warsaw.jpg', 'Kasia Nowak', 5, 52, 1
  ).lastInsertRowid;

  const art2 = insertArticle.run(
    'mokotow-vs-powisle-nomad-neighborhoods',
    'Mokotów vs. Powiśle vs. Praga: Picking Your Warsaw Base in 2026',
    'Mokotów, Powiśle czy Praga? Gdzie zamieszkać w Warszawie w 2026',
    'Commute speeds, specialty coffee density, park access, and typical second-hand gear availability compared side-by-side.',
    'Czas dojazdu, najlepsze kawiarnie specialty, parki i dostępność ofert z drugiej ręki w trzech najpopularniejszych dzielnicach.',
    `Every Warsaw district feels like a distinct European town. **Mokotów** combines leafy pre-war avenues around Pole Mokotowskie with instant Metro M1 access and the highest density of ergonomic office setups on Nomady.\n\n**Powiśle**, tucked between the Royal Route and the Vistula riverfront, centers around the BUW rooftop gardens, specialty roasters, and twilight riverside running paths.\n\n**Praga-Północ** rewards creatives with brick-loft studios around Centrum Praskie Koneser, artisan bakeries on Ząbkowska, and quick M2 hop across the river.`,
    `Każda dzielnica Warszawy ma własny charakter. **Mokotów** łączy zielone aleje wokół Pola Mokotowskiego z linią Metra M1 i największą liczbą ofert ergonomicznych biurek na Nomady.\n\n**Powiśle**, położone między Traktem Królewskim a Wisłą, tętni życiem wokół ogrodów BUW, palarni kawy i bulwarów.\n\n**Praga-Północ** przyciąga twórców ceglanymi loftami wokół Konesera, rzemieślniczymi piekarniami na Ząbkowskiej i szybkim dojazdem linią M2.`,
    'Districts', 'Śródmieście', '/media/journal/mokotow-student-guide-pole-mokotowskie.jpg', 'Zofia Wiśniewska', 6, 44, 1
  ).lastInsertRowid;

  const art3 = insertArticle.run(
    'warsaw-specialty-coffee-coworking-guide',
    'Third-Wave Espresso & Laptop-Friendly Cafes Across Warsaw',
    'Kawa specialty i kawiarnie przyjazne laptopom w Warszawie',
    'Where remote builders actually work in Mokotów, Śródmieście, and Powiśle — Wi-Fi speeds, plug outlets, and sunlit tables.',
    'Gdzie naprawdę pracują zdalni twórcy na Mokotowie, w Śródmieściu i Powiślu — szybkość Wi-Fi, gniazdka i słoneczne stoły.',
    `Warsaw quietly boasts one of Central Europe's strongest specialty coffee scenes. From bright minimalist roasters along Mokotowska street to spacious glass conservatories in Stary Mokotów, you are never far from a dialed-in V60.\n\nPro tip: check the **Live Warsaw Map** on Nomady before heading out — you can often spot 3–4 community members marked "Coworking nearby" at your favorite spot.`,
    `Warszawa ma jedną z najmocniejszych scen kawy specialty w Europie Środkowej. Od jasnych kawiarni na ul. Mokotowskiej po przeszklone oranżerie na Starym Mokotowie — zawsze blisko do świetnego przelewu.\n\nWskazówka: zajrzyj na **Żywą Mapę Warszawy** na Nomady — często zobaczysz tam 3–4 osoby ze statusem „Coworking w pobliżu”.`,
    'Relocation', 'Powiśle', '/media/journal/warsaw-specialty-coffee-roasters.jpg', 'Alex Rivera', 4, 38, 1
  ).lastInsertRowid;

  const art4 = insertArticle.run(
    'warsaw-metro-m1-m2-ztm-essentials',
    'Navigating Warsaw on ZTM: Metro M1, M2, Night Buses & City Bikes',
    'Komunikacja miejska ZTM: Metro M1, M2, linie nocne i rowery',
    'Everything about 30-day passes, 50% student discounts, Veturilo city bikes, and fast Chopin Airport rail transfers.',
    'Wszystko o biletach 30-dniowych, ulgach studenckich 50%, rowerach Veturilo i szybkim pociągu na Lotnisko Chopina.',
    `Warsaw's integrated ZTM ticket covers Metro M1 & M2, trams, buses, and SKM urban trains seamlessly. A standard 30-day Zone 1 pass costs **110 PLN** (or **55 PLN** with a Polish student ID / eligible under-26 status).\n\nFor moving smaller Nomady finds—monitors, lamps, kitchen packs, and chairs—off-peak Metro M1/M2 rides between 10:00 and 15:00 are effortless and free of extra luggage charges.`,
    `Zintegrowany bilet ZTM obejmuje Metro M1 i M2, tramwaje, autobusy oraz pociągi SKM. Bilet 30-dniowy na strefę 1 kosztuje **110 zł** (lub **55 zł** z ważną legitymacją studencką).\n\nPrzy odbiorze mniejszych rzeczy z Nomady — monitorów, lamp czy zestawów kuchennych — przejazd metrem poza godzinami szczytu jest szybki i wygodny.`,
    'Relocation', 'Śródmieście', '/media/journal/warsaw-metro-m1-m2-guide.jpg', 'Marek Kowalski', 5, 31, 0
  ).lastInsertRowid;

  const art5 = insertArticle.run(
    'warsaw-milk-bars-eating-under-25-pln',
    'Warsaw Milk Bars (Bary Mleczne): Authentic Comfort Meals Under 25 PLN',
    'Warszawskie bary mleczne: domowe obiady poniżej 25 zł',
    'Five iconic subsidized canteens serving freshly boiled pierogi, żurek, and naleśniki across Śródmieście and Praga.',
    'Pięć kultowych barów serwujących świeże pierogi, żurek i naleśniki w Śródmieściu i na Pradze.',
    `Born as working-class canteens and fiercely preserved today, Warsaw's *bary mleczne* remain the soul of affordable dining.\n\n**Top Stops Across Districts:**\n- **Bar Bambino** (ul. Krucza 21, Śródmieście): crisp potato pancakes (*placki ziemniaczane*) and rich żurek soup.\n- **Bar Prasowy** (ul. Marszałkowska 10/16): bright modernist interior near Politechnika Metro with generous seasonal salads.\n- **Bar Ząbkowski** (Praga-Północ): old-school classics just off Plac Konesera.\n\n**How to Order Like a Local:** Join the counter queue, pay by card or cash at the register (*kasa*), and hand your receipt to the kitchen window. A warm plate of *pierogi ruskie* with *kompot* stays comfortably under 22 PLN.`,
    `Warszawskie bary mleczne to kwintesencja smacznego, lokalnego jedzenia w świetnej cenie.\n\n**Sprawdzone adresy w Warszawie:**\n- **Bar Bambino** (ul. Krucza 21, Śródmieście): chrupiące placki ziemniaczane i tradycyjny żurek.\n- **Bar Prasowy** (ul. Marszałkowska 10/16): jasne modernistyczne wnętrze tuż przy Metrze Politechnika.\n- **Bar Ząbkowski** (Praga-Północ): klasyczne domowe dania kilka kroków od Konesera.\n\n**Wskazówka praktyczna:** Zamów i zapłać przy kasie, a następnie przekaż paragon przy okienku. Porcja gorących pierogów ruskich z kompotem to koszt poniżej 22 zł.`,
    'Budget & Food', 'Śródmieście', '/media/journal/warsaw-milk-bars-bary-mleczne.jpg', 'Zofia Wiśniewska', 3, 29, 0
  ).lastInsertRowid;

  const art6 = insertArticle.run(
    'buw-rooftop-garden-study-sanctuary',
    'Inside BUW: Warsaw’s Architectural Study Hall & Botanical Gardens',
    'Biblioteka BUW: przeszklona hala nauki i ogrody w sercu Powiśla',
    'How to unlock library guest passes, study inside the sunlit atrium in winter, and enjoy botanical Vistula views in Powiśle.',
    'Jak wyrobić kartę gościa w BUW, pracować w przeszklonej hali zimą i korzystać z uroków Powiśla.',
    `Perched above ul. Dobra in Powiśle, the **University of Warsaw Library (BUW)** blends copper-and-glass architecture with one of Europe's largest botanical roof gardens.\n\n**Winter & Year-Round Study Access:** Anyone in Warsaw can apply for a free reader or guest pass at the main registration desk with an ID. Inside, the soaring sunlit atrium offers silent reading tables, fast Wi-Fi, and power outlets — warm and bright even during snowy December afternoons.\n\n**Upper Terraces:** From spring through late autumn, the lower gardens and upper granite viaduct remain free to walk without a library card, framing uninterrupted panoramas over Świętokrzyski Bridge and PGE Narodowy.`,
    `Położona przy ul. Dobrej na Powiślu **Biblioteka Uniwersytecka w Warszawie (BUW)** łączy monumentalne szkło z jednym z największych ogrodów dachowych w Europie.\n\n**Praca i nauka przez cały rok:** Każdy mieszkaniec i gość w Warszawie może wyrobić kartę biblioteczną w punkcie rejestracji (wymagany dokument tożsamości). Przeszklone atrium gwarantuje ciszę, szybkie Wi-Fi i gniazdka także zimą.\n\n**Ogrody i tarasy:** Od wiosny do późnej jesieni wstęp na zielone tarasy dachowe z widokiem na Wisłę i Most Świętokrzyski jest bezpłatny dla wszystkich.`,
    'Student Life', 'Powiśle', '/media/journal/buw-library-warsaw-rooftop-garden.jpg', 'Kasia Nowak', 3, 27, 0
  ).lastInsertRowid;

  const art7 = insertArticle.run(
    'praga-polnoc-koneser-creative-guide',
    'Praga-Północ & Koneser: Pre-War Courtyards, Art & Sunday Swaps',
    'Praga-Północ i Koneser: przedwojenne podwórka, sztuka i wymiany',
    'Why creative nomads are crossing the Vistula for loft studios, independent galleries, and spacious apartments.',
    'Dlaczego twórczy nomadzi przenoszą się na prawy brzeg Wisły dla loftów, galerii i przestronnych mieszkań.',
    `Just two stops east from Centrum on Metro M2 (Dworzec Wileński), **Praga-Północ** preserves Warsaw's untouched pre-war red-brick streets, intimate shrine courtyards, and high-ceilinged studios.\n\n**Life Around Plac Konesera:** Today the restored nineteenth-century vodka distillery complex anchors independent specialty cafes, gallery pop-ups, and weekend indoor design markets. Surrounding streets like **ul. Ząbkowska** and **Stalowa** offer generous apartments at noticeably lower rents than Śródmieście.\n\n**Picking Up Gear:** Because Koneser sits minutes from M2 and tram hub Wileński, many Nomady community gear swaps and bike handovers happen right in the courtyard.`,
    `Zaledwie dwie stacje metrem M2 na wschód od Centrum leży **Praga-Północ** z autentyczną przedwojenną ceglaną architekturą i wysokimi mieszkaniami typu loft.\n\n**Życie wokół Konesera:** Odrestaurowany kompleks dawnej wytwórni wódek mieści dziś palarnie kawy, galerie i halowe targi designu. Okolice ulic **Ząbkowskiej** i **Stalowej** oferują przestronne wnętrza w przystępniejszych czynszach.\n\n**Sąsiedzkie wymiany:** Bliskość metra M2 sprawia, że na dziedzińcu Konesera regularnie odbywają się niedzielne wymiany mebli i sprzętu Nomady.`,
    'Districts', 'Praga-Północ', '/media/journal/praga-polnoc-koneser-student-guide.jpg', 'Emre Kaya', 4, 24, 0
  ).lastInsertRowid;

  const art8 = insertArticle.run(
    'warsaw-rental-deposit-handover-checklist',
    'Renting in Warsaw: Deposit Protection & Move-In Protocol Checklist',
    'Wynajem mieszkania w Warszawie: kaucja i protokół zdawczo-odbiorczy',
    'Protect your 1–2 month rental deposit with timestamped photos, clear meter readings, and Polish tenant essentials.',
    'Chroń swoją kaucję dzięki dokumentacji zdjęciowej, spisaniu liczników i znajomości praw najemcy.',
    `Most Warsaw landlords require a refundable security deposit (*kaucja*) equal to 1–2 months of base rent. Taking 20 minutes on key-handover day protects that deposit cleanly.\n\n**Essential Move-In Steps:**\n- Complete a written *protokół zdawczo-odbiorczy* signed by both landlord and tenant.\n- Photograph every wall corner, parquet board, induction hob, and radiator valve with timestamps.\n- Record exact cold/hot water, electricity (*licznik prądu*), and heating readings.\n\n**Leaving Light:** Keep digital copies of receipts for any desk or chair you buy; list them on Nomady 10 days before departure so pickup happens smoothly before final inspection.`,
    `Większość właścicieli w Warszawie pobiera zwrotną kaucję w wysokości 1–2 miesięcznych czynszów. Poświęcenie 20 minut w dniu odbioru kluczy skutecznie chroni Twoje środki.\n\n**Kluczowe kroki przy wprowadzeniu:**\n- Sporządź pisemny protokół zdawczo-odbiorczy podpisany przez obie strony.\n- Zrób zdjęcia ścian, parkietu, płyty grzewczej i grzejników z widoczną datą.\n- Spisz stany liczników wody, prądu i centralnego ogrzewania.\n\n**Przed wyprowadzką:** Wystaw biurko, monitor lub wyposażenie na Nomady z 10-dniowym wyprzedzeniem, aby przekazać je przed ostatecznym odbiorem mieszkania.`,
    'Relocation', 'Ochota', '/media/journal/warsaw-rental-deposit-return-protocol.jpg', 'Marek Kowalski', 4, 35, 0
  ).lastInsertRowid;

  // Journal Comments
  const insertComment = db.prepare('INSERT INTO article_comments (article_id, user_id, content) VALUES (?, ?, ?)');
  insertComment.run(art1, alexId, 'Used this exact Metro M1 strategy when I moved into Mokotów last month — furnished my whole workspace in 36 hours!');
  insertComment.run(art1, liamId, 'The "Fits in Metro" tag is honestly a lifesaver for monitors and lamps.');
  insertComment.run(art2, emreId, 'Team Praga-Północ all the way — 6 minutes to Świętokrzyska on M2 and half the noise.');

  // Multi-Criteria Reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (
      author_id, target_type, target_id, seller_id, rating,
      accuracy_rating, communication_rating, handover_rating, value_rating, comment, helpful_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run(alexId, 'listing', listingIds[0], kasiaId, 5, 5, 5, 5, 5, 'Spotless solid oak desk! Kasia had the legs neatly wrapped with the Allen key taped underneath. Handover at Politechnika took 3 minutes.', 11);
  insertReview.run(zofiaId, 'listing', listingIds[0], kasiaId, 5, 5, 5, 5, 5, 'Even warmer in person than the photos. Saved over 650 PLN compared to new retail.', 6);
  insertReview.run(alexId, 'listing', listingIds[2], liamId, 5, 5, 5, 5, 5, 'Renting this 4K USB-C monitor for my 2-week Warsaw sprint was seamless. Zero dead pixels, one cable setup.', 9);
  insertReview.run(kasiaId, 'listing', listingIds[4], emreId, 5, 5, 5, 5, 5, 'Rides like a dream along the Vistula bike path and the included U-lock is super sturdy.', 7);
  insertReview.run(liamId, 'listing', listingIds[5], alexId, 5, 5, 5, 5, 5, 'Pulls great espresso shots! Alex even threw in half a bag of Warsaw roasted beans.', 5);
  insertReview.run(alexId, 'event', evPast1, adminId, 5, 5, 5, 5, 5, 'Met three founders and found my roommate within the first hour. Best Warsaw community night.', 14);

  // Community Polls
  const insertPoll = db.prepare(`
    INSERT INTO polls (scope, question_en, question_pl, options_json, active)
    VALUES (?, ?, ?, ?, 1)
  `);
  insertPoll.run(
    'events',
    'What should next Friday’s Nomady Warsaw gathering be?',
    'Jaki powinien być temat kolejnego piątkowego spotkania Nomady?',
    JSON.stringify([
      { id: 'rooftop-vinyl', label_en: 'Mokotów Rooftop Vinyl & Tapas', label_pl: 'Winylowy zachód słońca na Mokotowie', votes: 34 },
      { id: 'coffee-sprint', label_en: 'Powiśle Specialty Coffee & Coworking', label_pl: 'Kawa specialty i coworking na Powiślu', votes: 27 },
      { id: 'bike-vistula', label_en: 'Sunset Vistula Bike Ride & Picnic', label_pl: 'Rowerowy zachód słońca nad Wisłą', votes: 21 },
      { id: 'gear-swap', label_en: 'Night Desk & Tech Gear Swap', label_pl: 'Wieczorna wymiana sprzętu i elektroniki', votes: 18 },
    ])
  );
  insertPoll.run(
    'journal',
    'Which deep-dive Warsaw district guide should we publish next?',
    'Który przewodnik po dzielnicy Warszawy opublikować jako następny?',
    JSON.stringify([
      { id: 'zoliborz', label_en: 'Żoliborz: Historic Villas & Quiet Cafes', label_pl: 'Żoliborz: historyczne wille i kawiarnie', votes: 29 },
      { id: 'saska-kepa', label_en: 'Saska Kępa: Francuska Street & Green Lanes', label_pl: 'Saska Kępa: ulica Francuska i zieleń', votes: 25 },
      { id: 'wola', label_en: 'Wola: Modern Lofts & Coworking Towers', label_pl: 'Wola: nowoczesne lofty i coworking', votes: 19 },
    ])
  );

  // Conversations & Messages for Alex
  const insertConv = db.prepare(`
    INSERT INTO conversations (user_a_id, user_b_id, listing_id, event_id, last_message_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
  `);
  const insertMsg = db.prepare(`
    INSERT INTO messages (conversation_id, sender_id, body, read_at)
    VALUES (?, ?, ?, ?)
  `);

  const conv1 = insertConv.run(alexId, kasiaId, listingIds[0], null).lastInsertRowid;
  insertMsg.run(conv1, alexId, 'Hi Kasia! Is the oak desk still available for pickup near Politechnika tomorrow?', '2026-12-08T10:15:00');
  insertMsg.run(conv1, kasiaId, 'Hey Alex! Yes, I can unscrew the legs tonight so you can carry it easily. Does 17:30 at Politechnika Main Hall work?', '2026-12-08T10:22:00');
  insertMsg.run(conv1, alexId, '17:30 is perfect, just reserved it through Nomady Escrow. See you there!', '2026-12-08T10:25:00');

  const conv2 = insertConv.run(alexId, liamId, listingIds[2], null).lastInsertRowid;
  insertMsg.run(conv2, alexId, 'Hey Liam, picking up the 27" 4K monitor rental for 2 weeks — does it come with a USB-C PD cable?', '2026-12-09T09:00:00');
  insertMsg.run(conv2, liamId, 'Yep! Original braided USB-C 90W cable is packed inside the sleeve. Meet at Metro Świętokrzyska concourse at noon?', null);

  const conv3 = insertConv.run(alexId, zofiaId, null, ev1).lastInsertRowid;
  insertMsg.run(conv3, zofiaId, 'Welcome to the Friday Rooftop Mixer, Alex! Feel free to bring any acoustic tunes or friends visiting Warsaw.', null);

  console.log('Nomady Warsaw database seeded successfully.');
  return true;
}

// Allow running directly via `node server/seed.mjs`
if (process.argv[1] && process.argv[1].endsWith('seed.mjs')) {
  const force = process.argv.includes('--force');
  seedDatabase({ force });
}
