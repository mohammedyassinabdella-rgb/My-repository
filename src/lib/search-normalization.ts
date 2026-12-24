/**
 * Arabic-aware normalization, alias/transliteration expansion and title
 * relevance scoring shared by search, dedupe, ranking and tests.
 *
 * The normalizer is intentionally aggressive: search should treat
 * "أ / إ / آ" as "ا", "ى" as "ي", "ة" as "ه", ignore diacritics/tatweel,
 * unify Arabic-Indic digits and strip punctuation/apostrophes.
 */

const COMBINING_MARKS = /[\u0300-\u036f]/g;
const ARABIC_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC = '۰۱۲۳۴۵۶۷۸۹';

export function normalizeQuery(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .replace(ARABIC_MARKS, '')
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/گ/g, 'ك')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/ژ/g, 'ز')
    .replace(/ڤ/g, 'ف')
    .replace(/[’'`´]/g, '')
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(EXTENDED_ARABIC_INDIC.indexOf(digit)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/* -------------------------------------------------------------------------- */
/*                     Aliases, transliteration & markers                     */
/* -------------------------------------------------------------------------- */

/**
 * Each group lists equivalent titles/authors: Arabic title, English title,
 * common transliterations and frequent spelling variants. Aliases are used
 * for search matching/ranking only — never to overwrite display titles.
 */
const BOOK_ALIAS_GROUPS: readonly (readonly string[])[] = [
  // Books
  ['the alchemist', 'الخيميائي', 'alchemist', 'الكيميائي'],
  ['the little prince', 'الأمير الصغير', 'le petit prince'],
  ['crime and punishment', 'الجريمة والعقاب', 'dostoevsky crime and punishment'],
  ['pride and prejudice', 'كبرياء وتحامل', 'كبرياء وهوى'],
  ['animal farm', 'مزرعة الحيوان'],
  ['brave new world', 'عالم جديد شجاع', 'عالم شجاع جديد'],
  ['the kite runner', 'عداء الطائرة الورقية'],
  ['the midnight library', 'مكتبة منتصف الليل'],
  ['atomic habits', 'العادات الذرية'],
  ['the book thief', 'سارقة الكتب'],
  ['frankenstein', 'فرانكنشتاين', 'فرانكشتاين'],
  ['the old man and the sea', 'العجوز والبحر'],
  ['one hundred years of solitude', 'مئة عام من العزلة', 'مائة عام من العزلة', 'ميه عام من العزله'],
  ['the great gatsby', 'غاتسبي العظيم', 'جاتسبي العظيم'],
  ['les miserables', 'البؤساء', 'البوساء'],
  ['the count of monte cristo', 'الكونت دي مونت كريستو', 'كونت مونت كريستو'],
  ['war and peace', 'الحرب والسلام'],
  ['anna karenina', 'آنا كارنينا', 'انا كارنينا'],
  ['the brothers karamazov', 'الإخوة كارامازوف', 'الاخوه كارامازوف'],
  ['the divine comedy', 'الكوميديا الإلهية', 'الكوميديا الالهيه'],
  ['don quixote', 'دون كيشوت', 'دون كيخوتي'],
  ['rich dad poor dad', 'الأب الغني والأب الفقير'],
  ['mans search for meaning', 'الإنسان يبحث عن المعنى'],
  ['the power of now', 'قوة الآن', 'قوه الان'],
  ['the silent patient', 'المريضة الصامتة'],
  ['the da vinci code', 'شيفرة دافنشي', 'شفرة دافنشي', 'شيفره دافنشي', 'شفره دافنشي'],
  ['angels and demons', 'ملائكة وشياطين'],
  ['the hunger games', 'ألعاب الجوع', 'مباريات الجوع'],
  ['the chronicles of narnia', 'سجلات نارنيا'],
  ['a game of thrones', 'لعبة العروش', 'لعبه العروش'],
  ['رجال في الشمس', 'men in the sun', 'rijal fi al shams'],
  ['موسم الهجرة إلى الشمال', 'season of migration to the north', 'mawsim al hijra ila al shamal'],
  ['بين القصرين', 'palace walk', 'bayn al qasrayn'],
  ['اللص والكلاب', 'the thief and the dogs', 'al liss wal kilab'],
  ['ساق البامبو', 'the bamboo stalk', 'saq al bambu'],
  ['عزازيل', 'azazeel', 'azazel'],
  ['ثلاثية غرناطة', 'granada trilogy', 'thalathiyat gharnata'],
  ['أولاد حارتنا', 'children of the alley', 'children of gebelawi', 'awlad haretna'],
  ['الحرافيش', 'the harafish', 'harafish'],
  ['الفيل الأزرق', 'the blue elephant', 'el fil el azraq', 'al fil al azraq', 'el feel el azraq'],
];

/** Author name variants, used for both search expansion and creator matching. */
export const AUTHOR_ALIAS_GROUPS: readonly (readonly string[])[] = [
  // Authors (search by author still finds their works offline)
  ['naguib mahfouz', 'نجيب محفوظ', 'nagib mahfouz'],
  ['paulo coelho', 'باولو كويلو', 'كويلو'],
  ['ghassan kanafani', 'غسان كنفاني', 'gassan kanafani'],
  ['tayeb salih', 'الطيب صالح', 'tayyib salih'],
  ['ahmed murad', 'أحمد مراد', 'ahmed mourad'],
  ['khaled hosseini', 'خالد حسيني'],
  ['george orwell', 'جورج أورويل', 'جورج اورويل'],
  ['dostoevsky', 'dostoyevsky', 'دوستويفسكي', 'فيودور دوستويفسكي'],
  ['frank herbert', 'فرانك هربرت'],
  ['victor hugo', 'فيكتور هوجو'],
  ['j.k. rowling', 'jk rowling', 'rowling', 'ج ك رولينج', 'ج ك رولينج'],
  ['agatha christie', 'أجاثا كريستي', 'اجاثا كريستي'],
  ['youssef ziedan', 'يوسف زيدان', 'yusuf zaydan'],
  ['radwa ashour', 'رضوى عاشور'],
  ['saud alsanousi', 'سعود السنعوسي'],
  ['marwan hamed', 'مروان حامد'],
];

const SCREEN_ALIAS_GROUPS: readonly (readonly string[])[] = [
  // Films & series
  ['interstellar', 'بين النجوم', 'إنترستيلر', 'انترستلر', 'interstelar'],
  ['inception', 'استهلال', 'بداية', 'إنسبشن', 'انسبشن'],
  ['the godfather', 'العراب', 'godfather'],
  ['the shawshank redemption', 'الخلاص من شاوشانك', 'شاوشانك', 'shawshank'],
  ['harry potter', 'هاري بوتر', 'هاري بوتر'],
  ['dune', 'كثيب', 'الكثيب', 'ديون'],
  ['the lord of the rings', 'سيد الخواتم', 'lord of the rings', 'lotr'],
  ['the hobbit', 'الهوبيت', 'الهوبت'],
  ['game of thrones', 'صراع العروش', 'لعبة العروش', 'لعبه العروش'],
  ['breaking bad', 'بريكينج باد', 'بريكينغ باد', 'بريكينق باد'],
  ['better call saul', 'بيتر كول سول', 'بتر كول سول'],
  ['chernobyl', 'تشيرنوبل', 'تشيرنوبيل'],
  ['the last of us', 'ذا لاست أوف أس', 'لاست أوف أس', 'لاست اوف اس'],
  ['the matrix', 'المصفوفة', 'الماتريكس', 'ماتريكس'],
  ['titanic', 'تايتانيك', 'تيتانيك'],
  ['the lion king', 'الأسد الملك', 'الاسد الملك'],
  ['spirited away', 'المخطوفة', 'رحلة إلى عالم الأرواح', 'تشيهيرو'],
  ['the dark knight', 'فارس الظلام', 'فارس الظلام'],
  ['pulp fiction', 'خيال رخيص', 'بالب فيكشن'],
  ['fight club', 'نادي القتال', 'فايت كلوب'],
  ['parasite', 'طفيلي', 'باراسايت'],
  ['squid game', 'لعبة الحبار', 'لعبه الحبار'],
  ['money heist', 'بيت الورق', 'لا كاسا دي بابيل'],
  ['stranger things', 'أشياء غريبة', 'أشياء غريبه'],
  ['one piece', 'ون بيس'],
  ['attack on titan', 'هجوم العمالقة', 'shingeki no kyojin'],
  ['death note', 'مذكرة الموت', 'دفتر الموت'],
  ['naruto', 'ناروتو'],
  ['the witcher', 'الويتشر', 'ويتشر'],
  ['the prestige', 'بريستيج', 'التمويه'],
  ['the departed', 'المغادرون', 'الراحلون'],
  ['the truman show', 'عرض ترومان', 'ترومان شو'],
  ['لعبة نيوتن', 'newtons cradle', 'lo3bet newton', 'le3bet newton'],
  ['the office', 'المكتب'],
];

export const ALIAS_GROUPS: readonly (readonly string[])[] = [
  ...BOOK_ALIAS_GROUPS,
  ...AUTHOR_ALIAS_GROUPS,
  ...SCREEN_ALIAS_GROUPS,
];

const NORMALIZED_GROUPS: string[][] = ALIAS_GROUPS.map((group) => {
  const values: string[] = [];
  for (const member of group) {
    const normalized = normalizeQuery(member);
    if (normalized && !values.includes(normalized)) values.push(normalized);
  }
  return values;
}).filter((group) => group.length > 1);

const NORMALIZED_AUTHOR_GROUPS: string[][] = AUTHOR_ALIAS_GROUPS.map((group) =>
  Array.from(new Set(group.map((member) => normalizeQuery(member)).filter(Boolean))),
).filter((group) => group.length > 1);

function tokensContainPhrase(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    if (needle.every((token, j) => haystack[i + j] === token)) return true;
  }
  return false;
}

/**
 * True when two creator names refer to the same person through a known
 * Arabic/English author alias (e.g. "Paulo Coelho" ↔ "باولو كويلو").
 * Only author groups are consulted, never title groups.
 */
export function creatorsShareAlias(a?: string, b?: string): boolean {
  const aTokens = normalizeQuery(a || '').split(' ').filter(Boolean);
  const bTokens = normalizeQuery(b || '').split(' ').filter(Boolean);
  if (aTokens.length === 0 || bTokens.length === 0) return false;
  return NORMALIZED_AUTHOR_GROUPS.some((group) => {
    const phrases = group.map((member) => member.split(' ').filter(Boolean));
    if (!phrases.some((phrase) => tokensContainPhrase(aTokens, phrase))) return false;
    return phrases.some((phrase) => tokensContainPhrase(bTokens, phrase));
  });
}

/** normalized member -> every other raw member sharing one of its groups. */
const RAW_ALIAS_MAP = new Map<string, string[]>();
/** normalized member -> every other normalized member sharing one of its groups. */
const NORMALIZED_ALIAS_MAP = new Map<string, string[]>();

ALIAS_GROUPS.forEach((group) => {
  group.forEach((rawMember, rawIndex) => {
    const key = normalizeQuery(rawMember);
    if (!key) return;
    const rawList = RAW_ALIAS_MAP.get(key) ?? [];
    const normList = NORMALIZED_ALIAS_MAP.get(key) ?? [];
    group.forEach((otherRaw, index) => {
      if (index === rawIndex) return;
      const otherNorm = normalizeQuery(otherRaw);
      if (!otherNorm || otherNorm === key) return;
      if (!rawList.some((item) => normalizeQuery(item) === otherNorm)) rawList.push(otherRaw);
      if (!normList.includes(otherNorm)) normList.push(otherNorm);
    });
    RAW_ALIAS_MAP.set(key, rawList);
    NORMALIZED_ALIAS_MAP.set(key, normList);
  });
});

/** Raw alias strings (for sending translated queries to remote providers). */
export function getSearchQueryVariants(query: string): string[] {
  const clean = query.trim();
  if (!clean) return [];
  const norm = normalizeQuery(clean);
  const aliases = RAW_ALIAS_MAP.get(norm) ?? [];
  const result: string[] = [clean];
  const seen = new Set<string>([norm]);
  for (const alias of aliases) {
    const aliasNorm = normalizeQuery(alias);
    if (!aliasNorm || seen.has(aliasNorm)) continue;
    seen.add(aliasNorm);
    result.push(alias);
  }
  return result;
}

/** Normalized alias variants for an exact query/title. */
export function getExactAliasVariants(query: string): string[] {
  const norm = normalizeQuery(query);
  if (!norm) return [];
  return NORMALIZED_ALIAS_MAP.get(norm) ?? [];
}

const ROMAN_NUMERALS: Record<string, string> = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
};
const EN_ORDINALS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
};
const AR_ORDINALS: Record<string, string> = {
  الاول: '1', الاولي: '1', الثاني: '2', الثانيه: '2', الثالث: '3', الثالثه: '3',
  الرابع: '4', الرابعه: '4', الخامس: '5', الخامسه: '5', السادس: '6', السادسه: '6',
  السابع: '7', السابعه: '7', الثامن: '8', الثامنه: '8', التاسع: '9', التاسعه: '9',
  العاشر: '10', العاشره: '10',
};
const MARKER_KEYWORDS: Record<string, string> = {
  part: 'part', pt: 'part', book: 'book', vol: 'volume', volume: 'volume',
  season: 'season', series: 'series', chapter: 'chapter', episode: 'episode',
  الجزء: 'part', جزء: 'part', الموسم: 'season', موسم: 'season',
  الحلقه: 'episode', حلقه: 'episode', المجلد: 'volume', مجلد: 'volume',
  الكتاب: 'book', الحلقات: 'episode',
};

/** Canonicalize "Part II" / "الجزء الثاني" / "Book 2" into "part 2" / "book 2". */
export function normalizeMarkers(normalized: string): string {
  if (!normalized) return '';
  const tokens = normalized.split(' ').filter(Boolean);
  const out: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const canonical = MARKER_KEYWORDS[token];
    if (!canonical) {
      out.push(token);
      continue;
    }
    const next = tokens[index + 1];
    const numeric = next ? ROMAN_NUMERALS[next] ?? EN_ORDINALS[next] ?? AR_ORDINALS[next] : undefined;
    if (numeric) {
      out.push(canonical, numeric);
      index += 1;
    } else {
      out.push(token);
    }
  }
  return out.join(' ');
}

/** Full normalized title/dedupe key that keeps every part/season/number token. */
export function normalizeTitleKey(input: string): string {
  return normalizeMarkers(normalizeQuery(input));
}

/* -------------------------------------------------------------------------- */
/*                           Matching & scoring helpers                       */
/* -------------------------------------------------------------------------- */

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'in', 'on', 'for', 'to', 'with', 'by', 'from', 'at', 'or',
  'في', 'من', 'على', 'عن', 'الى', 'إلى', 'و', 'او', 'أو', 'ثم',
]);

const TITLE_STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'in', 'on', 'for', 'to', 'with', 'by',
]);

/** Normalize a title for fuzzy comparison (drops leading articles/stopwords). */
export function normalizeTitleComparable(input: string): string {
  let value = normalizeTitleKey(input);
  if (!value) return '';
  value = value.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  value = value
    .split(' ')
    .filter((token) => !TITLE_STOP_WORDS.has(token))
    .map((token) => (token.startsWith('ال') && token.length >= 5 ? token.slice(2) : token))
    .join(' ');
  return value || normalizeTitleKey(input);
}

function meaningfulTokens(normalized: string): string[] {
  return normalized.split(' ').filter((token) => token && !STOP_WORDS.has(token));
}

function tokenVariants(token: string): string[] {
  if (token.startsWith('ال') && token.length >= 5) return [token, token.slice(2)];
  return [token];
}

function tokenMatches(a: string, b: string): boolean {
  const left = tokenVariants(a);
  const right = tokenVariants(b);
  for (const x of left) {
    for (const y of right) {
      if (x === y) return true;
      if (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))) return true;
    }
  }
  return false;
}

const EXPANSION_CACHE = new Map<string, string[]>();
const EXPANSION_CACHE_LIMIT = 600;

function aliasPhraseVariants(normalized: string): string[] {
  if (!normalized) return [];
  const cached = EXPANSION_CACHE.get(normalized);
  if (cached) return cached;
  const padded = ` ${normalized} `;
  const variants = new Set<string>();
  for (const group of NORMALIZED_GROUPS) {
    let found = false;
    for (const member of group) {
      if (padded.includes(` ${member} `)) {
        found = true;
        break;
      }
    }
    if (!found) continue;
    for (const member of group) {
      if (member !== normalized) variants.add(member);
    }
  }
  const result = Array.from(variants);
  if (EXPANSION_CACHE.size >= EXPANSION_CACHE_LIMIT) {
    const oldest = EXPANSION_CACHE.keys().next().value;
    if (oldest) EXPANSION_CACHE.delete(oldest);
  }
  EXPANSION_CACHE.set(normalized, result);
  return result;
}

function expandWithAliases(normalized: string): string {
  const extras = aliasPhraseVariants(normalized);
  if (extras.length === 0) return normalized;
  let expanded = normalized;
  for (const extra of extras) {
    if (!expanded.includes(extra)) expanded += ` ${extra}`;
  }
  return expanded;
}

/** True when `haystack` (title/creator/description) matches the Arabic-aware query. */
export function queryMatches(haystack: string, query: string): boolean {
  const qNorm = normalizeTitleKey(query);
  const hNorm = normalizeTitleKey(haystack);
  if (!qNorm || !hNorm) return false;

  const qVariants = [qNorm, ...getExactAliasVariants(query)];
  const hExpanded = expandWithAliases(hNorm);

  for (const variant of qVariants) {
    if (variant && hExpanded.includes(variant)) return true;
  }

  const hTokens = hExpanded.split(' ').filter(Boolean);
  let bestRatio = 0;
  for (const variant of qVariants) {
    const qTokens = meaningfulTokens(variant);
    if (qTokens.length === 0) continue;
    let hits = 0;
    for (const qToken of qTokens) {
      if (hTokens.some((hToken) => tokenMatches(qToken, hToken))) hits += 1;
    }
    const ratio = hits / qTokens.length;
    if (ratio > bestRatio) bestRatio = ratio;
    const required = Math.max(1, Math.ceil(qTokens.length * 0.65));
    if (hits >= required) return true;
  }
  return bestRatio >= 1;
}

function scorePair(titleNorm: string, queryNorm: string): number {
  if (!titleNorm || !queryNorm) return 0;
  if (titleNorm === queryNorm) return 110;
  if (titleNorm.startsWith(queryNorm)) return 65;
  if (titleNorm.includes(queryNorm)) return 45;

  const qTokens = meaningfulTokens(queryNorm);
  if (qTokens.length === 0) return 0;
  const tTokens = titleNorm.split(' ').filter(Boolean);
  let hits = 0;
  for (const qToken of qTokens) {
    if (tTokens.some((tToken) => tokenMatches(qToken, tToken))) hits += 1;
  }
  if (hits === qTokens.length) return 36;
  return Math.round((hits / qTokens.length) * 24);
}

/**
 * Arabic-aware title relevance score (0–110+). Handles diacritics, letter
 * variants, Arabic/English title aliases and transliterations. Aliases score
 * slightly below an exact direct title match.
 */
export function scoreTitleRelevance(title: string, query: string): number {
  const titleNorm = normalizeTitleKey(title);
  const queryNorm = normalizeTitleKey(query);
  if (!titleNorm || !queryNorm) return 0;

  const queryVariants = Array.from(new Set([queryNorm, ...getExactAliasVariants(query)]));
  // Only whole-title aliases score like the title itself (e.g. "The Alchemist"
  // ↔ "الخيميائي"). Phrase aliases inside a longer title are scored separately
  // below, so a sequel like "Dune Messiah" never scores like the exact "Dune".
  const titleAliases = Array.from(new Set(getExactAliasVariants(title)));
  const titleVariants = [titleNorm, ...titleAliases];

  let best = 0;
  for (const qVariant of queryVariants) {
    for (const tVariant of titleVariants) {
      let score = scorePair(tVariant, qVariant);
      if (score === 0) continue;
      if (tVariant !== titleNorm || qVariant !== queryNorm) score *= 0.9;
      if (score > best) best = score;
    }
  }

  // Longer titles that contain an alias phrase (e.g. "Harry Potter and the
  // Philosopher's Stone" for "هاري بوتر") match through an expanded haystack,
  // always below a whole-title alias match.
  const phraseAliases = aliasPhraseVariants(titleNorm);
  if (phraseAliases.length > 0) {
    const expanded = `${titleNorm} ${phraseAliases.join(' ')}`;
    for (const qVariant of queryVariants) {
      const score = scorePair(expanded, qVariant);
      if (score === 0) continue;
      const boosted = score * (qVariant === queryNorm ? 0.9 : 0.81);
      if (boosted > best) best = boosted;
    }
  }

  return Math.round(best * 10) / 10;
}
