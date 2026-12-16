import { db } from './db.mjs';

const ZERO_WIDTH_AND_BIDI_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g;

const HOMOGLYPH_MAP = {
  // Cyrillic lookalikes
  '\u0430': 'a', '\u0410': 'a',
  '\u0432': 'b', '\u0412': 'b',
  '\u0435': 'e', '\u0415': 'e',
  '\u0454': 'e', '\u0404': 'e',
  '\u043A': 'k', '\u041A': 'k',
  '\u043C': 'm', '\u041C': 'm',
  '\u043D': 'h', '\u041D': 'h',
  '\u043E': 'o', '\u041E': 'o',
  '\u0440': 'p', '\u0420': 'p',
  '\u0441': 'c', '\u0421': 'c',
  '\u0442': 't', '\u0422': 't',
  '\u0443': 'y', '\u0423': 'y',
  '\u0445': 'x', '\u0425': 'x',
  '\u0456': 'i', '\u0406': 'i',
  '\u0457': 'i', '\u0407': 'i',
  '\u0458': 'j', '\u0408': 'j',
  '\u0455': 's', '\u0405': 's',
  // Greek lookalikes
  '\u03B1': 'a', '\u0391': 'a',
  '\u03B2': 'b', '\u0392': 'b',
  '\u03B5': 'e', '\u0395': 'e',
  '\u03B9': 'i', '\u0399': 'i',
  '\u03BA': 'k', '\u039A': 'k',
  '\u03BF': 'o', '\u039F': 'o',
  '\u03C1': 'p', '\u03A1': 'p',
  '\u03C4': 't', '\u03A4': 't',
  '\u03C7': 'x', '\u03A7': 'x',
};

const DIACRITICS_MAP = {
  // Turkish & Polish & common Latin accents
  '\u0131': 'i', '\u0130': 'i',
  '\u015F': 's', '\u015E': 's',
  '\u011F': 'g', '\u011E': 'g',
  '\u00FC': 'u', '\u00DC': 'u',
  '\u00F6': 'o', '\u00D6': 'o',
  '\u00E7': 'c', '\u00C7': 'c',
  '\u0142': 'l', '\u0141': 'l',
  '\u0105': 'a', '\u0104': 'a',
  '\u0107': 'c', '\u0106': 'c',
  '\u0119': 'e', '\u0118': 'e',
  '\u0144': 'n', '\u0143': 'n',
  '\u00F3': 'o', '\u00D3': 'o',
  '\u015B': 's', '\u015A': 's',
  '\u017A': 'z', '\u0179': 'z',
  '\u017C': 'z', '\u017B': 'z',
};

const LEET_MAP = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '+': 't',
  '8': 'b',
  '9': 'g',
};

function foldChar(ch, { withLeet = false } = {}) {
  if (HOMOGLYPH_MAP[ch]) return HOMOGLYPH_MAP[ch];
  if (DIACRITICS_MAP[ch]) return DIACRITICS_MAP[ch];
  if (withLeet && LEET_MAP[ch]) return LEET_MAP[ch];
  return ch;
}

export function normalizeForModeration(input) {
  const raw = String(input ?? '').replace(ZERO_WIDTH_AND_BIDI_RE, '');
  let folded = '';
  for (const ch of raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')) {
    folded += foldChar(ch).toLowerCase();
  }

  let leetTokens = '';
  for (const ch of folded) {
    leetTokens += foldChar(ch, { withLeet: true });
  }

  // Collapse repeated characters (e.g. fuuuuck -> fuuck / fuck)
  const dedupedTokens = leetTokens.replace(/([a-z])\1{2,}/g, '$1$1');
  const squeezedTokens = leetTokens.replace(/([a-z])\1+/g, '$1');

  // Alpha-only collapsed form for spaced-out evasion: "k.u.r.w.a" -> "kurwa"
  const compactAlpha = dedupedTokens.replace(/[^a-z]+/g, '');
  const squeezedAlpha = squeezedTokens.replace(/[^a-z]+/g, '');

  return {
    raw,
    folded,
    leetTokens,
    dedupedTokens,
    squeezedTokens,
    compactAlpha,
    squeezedAlpha,
  };
}

// Severe unambiguous stems (matched inside tokens/spaced text, safe from false positives)
const SEVERE_STEMS = [
  // English
  'fuck', 'fvck', 'motherfuck', 'bullshit', 'bitch', 'whore', 'slut', 'cunt', 'nigger', 'nigga',
  'faggot', 'retard', 'bastard', 'jackass', 'dumbass', 'dickhead', 'cocksuck', 'blowjob',
  'handjob', 'boobies', 'pussy', 'twat', 'wanker', 'jerking', 'cumshot', 'jizz', 'deepthroat',
  'gangbang', 'pornhub', 'xvideos', 'onlyfans', 'chaturbate', 'pedophil', 'bestiality', 'incest',
  // Polish
  'kurw', 'kvrw', 'skurw', 'kurew', 'pierdol', 'jpierd', 'popierdol', 'spierdal', 'wpierdol',
  'chuj', 'chujni', 'hujow', 'chuja', 'pizd', 'kutas', 'dziwk', 'szmat',
  'wyruch', 'jebac', 'jebany', 'jebana', 'jebane', 'zjeb', 'pojeb', 'najeb', 'odjeb',
  'wypierdal', 'cwel', 'pedofil', 'zboczen', 'zboczuch',
  // Turkish
  'siktir', 'sikey', 'sikis', 'sikerim', 'sikim', 'sikik', 'siktig', 'sikec',
  'orospu', 'oruspu', 'orosp', 'yarrak', 'yarak', 'amcik', 'amcuk', 'gavat', 'pezevenk',
  'kahpe', 'gotveren', 'gotdel', 'ibne', 'ibnel', 'pusht', 'fahise', 'kaltak',
  'piclik', 'dalyarak', 'sokayim', 'ananisik', 'mkodum', 'aqodum',
  'tasak', 'tassak', 'otuzbir', 'tecavuz', 'ensest', 'sapik',
];

// Boundary-only short or ambiguous profanity tokens (avoids matching "classic", "Plac Sikorskiego", "picture", "gotówka", etc.)
const BOUNDARY_PROFANITY_PATTERNS = [
  /\b(fuk|fck|fuq|wtf|stfu|milf|dildo|porn|porno|hentai|nsfw|fetish|fetysz|orgasm|orgazm)\b/i,
  /\b(asshole|asswipe|dumbass|fatass|dick|cock|cunt|clit|tits|boobs|jizz|cum|whore|slut)\b/i,
  /\b(karwa|karwy|krwa|krwy|jeb|jebie|jebal|jeba|jebak|jebakow|jebniety|cip|cipa|cipy|cipe|cipka|cipki|ciot|ciota|fiut|fiuta|dupa|dupy|dupe|dupek|dupku|gówno|gowno|srac|sraj|suki|suka|suko|frajer|ruchac|ruchaj|rucham|pedala|pedaly|pedale|pedalek)\b/i,
  /\b(sik|sike|siker|sikt|sikim|sikme|siki|amk|aq|amq|amina|amini|aminda|gotum|gotun|gotunu|pici|picin|picler|boktan|malak|salak|aptal|gerizekali|dangalak|serefsiz|namussuz|azgin|azdim|yarak|dildo|sokam|sokayim)\b/i,
];

// Strict sexually explicit / perverted terms banned specifically in usernames/display names
const STRICT_USERNAME_PATTERNS = [
  /\b(sex|sexy|seks|seksi|sekso|nude|nudes|naked|horny|erotic|erotik|escort|eskort|camgirl|camboy|stripper|striptiz|sugarbaby|sugardaddy|daddy69|mommy69|kinky|bdsm|hentai|fetish|fetysz|penis|vagina|wagina|clitoris|masturb|vibrator|wibrator|orgasm|orgazm|nagie|nago|goły|goly|cycki|cycek|cycuszki|memeler|memeucu|vajina|kalca|sevis|sevisme|azgin|azgın|sapik|sapık)\b/i,
  /(sexy|sex69|sexchat|sexcam|hotsex|analsex|oralsex|cybersex|seks|porno|porn|onlyfan|xvideo|xnxx|hentai|nude|horny|sapik|azgin|zboczen|escort|pedofil|fetish|fetysz|dildo|penis|vagina|yarrak|amcik|siktir|orospu|kurwa|pierdol|chuj)/i,
];

const RESERVED_IMPERSONATION_RE =
  /\b(admin|administrator|moderator|modteam|nomady\s*staff|nomady\s*official|nomady\s*support|customer\s*support|helpdesk|dzial\s*bezpieczenstwa|obsluga\s*nomady)\b/i;

export function detectProfanity(text, { strict = false } = {}) {
  if (!text || typeof text !== 'string') return { flagged: false };
  if (/(?:^|[^a-z\u0100-\u017f])pu[sş]t(?=$|[^a-z\u0100-\u017f])/i.test(text) && /puşt/i.test(text)) {
    return { flagged: true, category: 'profanity', match: 'puşt' };
  }
  const norm = normalizeForModeration(text);

  // Check boundary patterns on both normal folded text, leet-folded text & asterisk-stripped text
  const noAsterisk = norm.folded.replace(/[*_]+/g, '');
  for (const target of [norm.folded, noAsterisk, norm.dedupedTokens, norm.squeezedTokens]) {
    for (const rx of BOUNDARY_PROFANITY_PATTERNS) {
      const m = target.match(rx);
      if (m) {
        return { flagged: true, category: 'profanity', match: m[0] };
      }
    }
  }

  // Check severe stems on token strings and spaced/collapsed alpha forms
  const tokenText = norm.dedupedTokens.replace(/[^a-z0-9]+/g, ' ');
  const squeezedTokenText = norm.squeezedTokens.replace(/[^a-z0-9]+/g, ' ');
  for (const stem of SEVERE_STEMS) {
    if (
      tokenText.includes(stem) ||
      squeezedTokenText.includes(stem) ||
      norm.compactAlpha.includes(stem) ||
      norm.squeezedAlpha.includes(stem)
    ) {
      return { flagged: true, category: 'profanity', match: stem };
    }
  }

  if (strict) {
    for (const rx of STRICT_USERNAME_PATTERNS) {
      const m =
        norm.folded.match(rx) ||
        norm.dedupedTokens.match(rx) ||
        norm.compactAlpha.match(rx);
      if (m) {
        return { flagged: true, category: 'explicit_username', match: m[0] };
      }
    }
  }

  return { flagged: false };
}

const KEYCAP_DIGITS_MAP = {
  '0\uFE0F\u20E3': '0', '0\u20E3': '0',
  '1\uFE0F\u20E3': '1', '1\u20E3': '1',
  '2\uFE0F\u20E3': '2', '2\u20E3': '2',
  '3\uFE0F\u20E3': '3', '3\u20E3': '3',
  '4\uFE0F\u20E3': '4', '4\u20E3': '4',
  '5\uFE0F\u20E3': '5', '5\u20E3': '5',
  '6\uFE0F\u20E3': '6', '6\u20E3': '6',
  '7\uFE0F\u20E3': '7', '7\u20E3': '7',
  '8\uFE0F\u20E3': '8', '8\u20E3': '8',
  '9\uFE0F\u20E3': '9', '9\u20E3': '9',
  '\u0030': '0',
};

const DIGIT_WORDS_RE =
  /^(zero|oh|one|two|three|four|five|six|seven|eight|nine|jeden|raz|dwa|trzy|cztery|piec|pięć|szesc|sześć|siedem|osiem|dziewiec|dziewięć|sifir|sıfır|bir|iki|uc|üç|dort|dört|bes|beş|alti|altı|yedi|sekiz|dokuz)$/i;

export function detectContactSharing(text) {
  if (!text || typeof text !== 'string') return { flagged: false };

  let cleaned = text.replace(ZERO_WIDTH_AND_BIDI_RE, '');
  for (const [k, d] of Object.entries(KEYCAP_DIGITS_MAP)) {
    cleaned = cleaned.split(k).join(d);
  }

  // Strip unambiguous safe numeric patterns BEFORE phone extraction
  cleaned = cleaned
    // ISO dates & EU dates & timestamps
    .replace(/\b20\d{2}[-/.](?:0[1-9]|1[0-2])[-/.](?:0[1-9]|[12]\d|3[01])\b/g, ' ')
    .replace(/\b(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.20\d{2}\b/g, ' ')
    .replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g, ' ')
    // Order & DSA codes
    .replace(/\b(?:NMD|DSA)-[\dA-Z-]{2,14}\b/gi, ' ')
    // Furniture dimensions e.g. 140x70 or 120x60x75
    .replace(/\b\d{2,4}\s*[x×]\s*\d{2,4}(?:\s*[x×]\s*\d{2,4})?\s*(?:cm|mm|m)?\b/gi, ' ')
    // Prices e.g. 460 PLN, 1,150 zł, 200 EUR, 5000,00 PLN
    .replace(/\b\d{1,6}(?:[.,\s]\d{2,3})?\s*(?:pln|zł|zl|eur|€|\$)\b/gi, ' ')
    // Product SKUs & IKEA article numbers (e.g. SKU 10472591, 104.725.91)
    .replace(/\b(?:sku|art\.?|article|model|kod|ref|ikea)[\s#:.-]*\d{6,10}\b/gi, ' ')
    .replace(/\b\d{3}\.\d{3}\.\d{2}\b/g, ' ')
    // Standalone 5-digit Polish postal codes like 00-693 (when NOT followed immediately by more phone digits)
    .replace(/\b\d{2}-\d{3}\b(?!\s*[-.\s]?\d{2,})/g, ' ');

  const norm = normalizeForModeration(cleaned);

  // 1. Direct messaging app links or tel: URIs
  if (/(?:https?:\/\/)?(?:wa\.me\/|api\.whatsapp\.com|t\.me\/|telegram\.me\/|viber:\/\/|tel:\+?\d)/i.test(cleaned)) {
    return { flagged: true, reason: 'Off-platform messaging links or tel: URLs are prohibited.' };
  }

  // 2. Normalize O/o flanked by digits (e.g. 5O1 234 567 -> 501 234 567)
  const deObfuscatedDigits = cleaned.replace(/(?<=\d)[Oo](?=\d|\s|-|\.)|(?<=^|\s|\+)[Oo](?=\d{2})/g, '0');

  // 3. Explicit international phone prefix (+48, +90, 0048, 0090, +44, +1...)
  const intlMatches = deObfuscatedDigits.match(/(?:\+|00)\s*[1-9](?:[\s.\-()\/]*\d){6,14}/g) || [];
  if (intlMatches.length > 0) {
    return { flagged: true, reason: 'Phone numbers (+country code) cannot be shared in platform text.' };
  }

  // 4. Generic grouped / dashed / spaced phone sequences (>= 9 digits) or Turkish 05XX / Polish 9-digit mobile runs
  const groupedDigitMatches = deObfuscatedDigits.match(/(?:\b\d|\(\d)[\d\s.\-()]{6,20}\d\b/g) || [];
  for (const seq of groupedDigitMatches) {
    const onlyDigits = seq.replace(/\D/g, '');
    if (onlyDigits.length >= 9 && onlyDigits.length <= 15) {
      return { flagged: true, reason: 'Sharing phone numbers is strictly prohibited — keep communication in Nomady chat.' };
    }
  }

  // 5. Unspaced contiguous runs >= 9 digits (avoids blocking 8-digit SKUs like 10472591)
  if (/\d{9,}/.test(deObfuscatedDigits)) {
    return { flagged: true, reason: 'Sharing phone numbers is strictly prohibited — keep communication in Nomady chat.' };
  }

  // 6. Contact invite cues combined with 5+ digits or @handle
  const contactCueRe =
    /\b(whatsapp|whatsap|watsap|telegram|viber|signal|telefon|tel\.?|nr\.?\s*tel|zadzwon|zadzwonic|napisz na|ara beni|numaram|cep|phone|call me|text me|my number|numer telefonu)\b/i;
  if (contactCueRe.test(norm.folded)) {
    const digitsNear = deObfuscatedDigits.replace(/\D/g, '');
    if (digitsNear.length >= 5 || /@[a-z0-9_.]{3,}/i.test(cleaned)) {
      return {
        flagged: true,
        reason: 'Off-platform phone/messaging handles or contact requests are prohibited.',
      };
    }
  }

  // 7. Spelled-out consecutive number words (e.g. "five zero one two three four five six seven")
  const words = norm.folded.split(/[^a-z\u0100-\u017f]+/).filter(Boolean);
  let consecutiveNumWords = 0;
  for (const w of words) {
    if (DIGIT_WORDS_RE.test(w)) {
      consecutiveNumWords += 1;
      if (consecutiveNumWords >= 7) {
        return {
          flagged: true,
          reason: 'Spelled-out phone numbers are prohibited.',
        };
      }
    } else {
      consecutiveNumWords = 0;
    }
  }

  return { flagged: false };
}

export function validateDisplayName(name, { isAdmin = false } = {}) {
  const clean = String(name ?? '').replace(ZERO_WIDTH_AND_BIDI_RE, '').trim();
  if (clean.length < 2 || clean.length > 60) {
    return { ok: false, violationType: 'invalid_name', error: 'Display name must be between 2 and 60 characters.' };
  }
  if (!/[a-zA-Z\u00C0-\u024F\u0400-\u04FF]/.test(clean)) {
    return { ok: false, violationType: 'invalid_name', error: 'Display name must contain readable letters.' };
  }
  if (/(https?:\/\/|www\.|@[^\s]+|\.[a-z]{2,4}\b)/i.test(clean)) {
    return { ok: false, violationType: 'invalid_name', error: 'Display name cannot contain links, emails, or handles.' };
  }
  const phoneCheck = detectContactSharing(clean);
  if (phoneCheck.flagged) {
    return { ok: false, violationType: 'phone_in_name', error: 'Display name cannot contain phone numbers.' };
  }
  const profCheck = detectProfanity(clean, { strict: true });
  if (profCheck.flagged) {
    return {
      ok: false,
      violationType: profCheck.category,
      error: 'Display name violates community standards (no profanity, slurs, or sexually explicit words).',
    };
  }
  if (!isAdmin && RESERVED_IMPERSONATION_RE.test(normalizeForModeration(clean).folded)) {
    return {
      ok: false,
      violationType: 'impersonation_name',
      error: 'Display name cannot impersonate Nomady staff or administrators.',
    };
  }
  return { ok: true };
}

export function logModerationEvent({ userId = null, ip = '', actionType, violationType, detail = '', snippet = '' }) {
  try {
    db.prepare(`
      INSERT INTO moderation_events (user_id, ip, action_type, violation_type, detail, snippet)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      userId || null,
      String(ip || '').slice(0, 64),
      String(actionType || 'unknown').slice(0, 60),
      String(violationType || 'policy').slice(0, 60),
      String(detail || '').slice(0, 240),
      String(snippet || '').replace(/\d{3,}/g, '***').slice(0, 140)
    );
  } catch (err) {
    console.error('[MODERATION LOG ERROR]', err);
  }
}

export function enforceTextSafety(req, fieldsMap, { actionType, checkPhone = true, strict = false } = {}) {
  const userId = req.user?.id || null;
  const ip = req.ip || req.socket?.remoteAddress || '';

  for (const [fieldName, rawVal] of Object.entries(fieldsMap || {})) {
    const val = Array.isArray(rawVal) ? rawVal.join(' ') : String(rawVal ?? '');
    if (!val.trim()) continue;

    const prof = detectProfanity(val, { strict });
    if (prof.flagged) {
      logModerationEvent({
        userId,
        ip,
        actionType,
        violationType: prof.category,
        detail: `Field "${fieldName}" matched blocked language`,
        snippet: val.slice(0, 120),
      });
      return {
        ok: false,
        status: 400,
        code: 'PROFANITY_BLOCKED',
        error: 'Profanity, slurs, or sexually explicit language are strictly prohibited on Nomady Warsaw.',
      };
    }

    if (checkPhone) {
      const phone = detectContactSharing(val);
      if (phone.flagged) {
        logModerationEvent({
          userId,
          ip,
          actionType,
          violationType: 'phone_sharing',
          detail: `Field "${fieldName}" blocked for contact sharing`,
          snippet: val.slice(0, 120),
        });
        return {
          ok: false,
          status: 400,
          code: 'PHONE_BLOCKED',
          error: phone.reason || 'Sharing phone numbers or off-platform contact links is prohibited.',
        };
      }
    }
  }

  return { ok: true };
}
