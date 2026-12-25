import type { MediaType, SearchResult } from '../types';
import {
  creatorsShareAlias,
  getExactAliasVariants,
  getSearchQueryVariants,
  normalizeQuery,
  normalizeTitleKey,
  scoreTitleRelevance,
} from './search-normalization';

/* -------------------------------------------------------------------------- */
/*                          Title / edition analysis                          */
/* -------------------------------------------------------------------------- */

const GENERIC_TOKENS = new Set([
  'film', 'movie', 'movies', 'feature', 'featurette', 'novel', 'book', 'books', 'tv', 'series',
  'television', 'miniseries', 'show', 'shows', 'edition', 'ed', 'paperback', 'hardcover',
  'kindle', 'ebook', 'audiobook', 'unabridged', 'abridged', 'annotated', 'illustrated', 'revised',
  'anniversary', 'special', 'deluxe', 'limited', 'collectors', 'collector', 'complete', 'original',
  'arabic', 'english', 'translated', 'translation',
  'روايه', 'روايات', 'فيلم', 'افلام', 'كتاب', 'كتب', 'مسلسل', 'مسلسلات', 'قصه', 'قصص', 'قصيره',
  'مسرحيه', 'دراما', 'حلقه', 'حلقات', 'مترجم', 'مترجمه', 'طبعه', 'نسخه', 'اصدار', 'الاصدار',
  'الاولي', 'الاولى', 'الثانيه', 'الثانية', 'الثالثه', 'الثالثة', 'الرابعه', 'الرابعة',
  'الخامسه', 'الخامسة', 'كامل', 'كامله', 'كامله', 'مصور', 'مصوره', 'مختصر', 'مختصره',
  'عربي', 'عربيه', 'انجليزي', 'انجليزيه', 'الاصليه', 'الاصلي',
  'novel', 'novels', 'first', 'second', 'third', 'fourth', 'fifth', '1st', '2nd', '3rd', '4th', '5th',
]);

const MARKER_PATTERN = /(?:^|\s)(?:part|book|volume|vol|season|series|chapter|episode)\s+\d+(?=\s|$)/;
const EDITION_WORD_PATTERN = /\b(?:edition|ed\.?|paperback|hardcover|kindle|unabridged|abridged|annotated|revised|anniversary|deluxe)\b|(?:طبعة|نسخة|إصدار|الإصدار|الطبعة)/i;

function isGenericParenthetical(content: string): boolean {
  const normalized = normalizeQuery(content);
  if (!normalized) return true;
  const tokens = normalized.split(' ').filter(Boolean);
  // Never discard a parenthetical that carries a part/volume/season marker:
  // "Harry Potter (Book 2)" and "Show (Season 2)" must stay distinct works.
  if (tokens.some((token, index) => {
    if (!['part', 'book', 'volume', 'vol', 'season', 'series', 'chapter', 'episode'].includes(token)) return false;
    const maybeNumber = tokens[index + 1];
    return Boolean(maybeNumber && (/^\d+$/.test(maybeNumber) || ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].includes(maybeNumber)));
  })) {
    return false;
  }
  let substantive = 0;
  for (const token of tokens) {
    if (/^(?:19|20)\d{2}$/.test(token)) continue;
    const comparable = token.startsWith('ال') && token.length >= 5 ? token.slice(2) : token;
    if (GENERIC_TOKENS.has(token) || GENERIC_TOKENS.has(comparable)) continue;
    substantive += 1;
  }
  return substantive === 0;
}

function stripParentheticals(raw: string): string {
  return raw.replace(/\(([^()]*)\)/g, (_match, inner: string) => (isGenericParenthetical(inner) ? ' ' : ` ${inner} `));
}

function stripEditionSuffixes(raw: string): string {
  let out = raw;
  // "The Alchemist: 25th Anniversary Edition" → "The Alchemist"
  out = out.replace(/\s*[:–—-]\s*[^:–—-]*\b(?:edition|طبعة|نسخة|إصدار|الإصدار)\b[^:–—-]*$/i, '');
  // "The Alchemist 2nd Edition" / "العمل الطبعة الثانية"
  out = out.replace(
    /\s+(?:(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|special|deluxe|limited|collector'?s|kindle|paperback|hardcover|annotated|unabridged|abridged|revised|anniversary)\s+){0,3}(?:edition|ed\.?|طبعة|نسخة|إصدار|الإصدار)(?:\s+(?:الأولى|الاولى|الثانية|الثالثة|الرابعة|الخامسة))?\s*$/i,
    '',
  );
  return out.trim();
}

export interface TitleAnalysis {
  /** Normalized full title (keeps parentheticals, edition wording and numbers). */
  fullKey: string;
  /** Base work key: strips generic qualifiers/edition suffixes but keeps parts/seasons/sequels. */
  workKey: string;
  hasPartMarker: boolean;
  hasEditionMarker: boolean;
  /** First part/volume/season number, used as a stable ordering tie-breaker. */
  partNumber?: number;
}

export function analyzeTitle(rawTitle: string): TitleAnalysis {
  const raw = rawTitle.trim();
  const fullKey = normalizeTitleKey(raw) || normalizeQuery(raw);
  let baseRaw = stripEditionSuffixes(stripParentheticals(raw));
  baseRaw = baseRaw.replace(/\s*[:–—-]\s*(?:a\s+)?(?:novel|film|movie|tv series|series|روايه|رواية|فيلم|مسلسل|قصه)\s*$/i, '');
  const workKey = normalizeTitleKey(baseRaw) || fullKey;
  const hasPartMarker = MARKER_PATTERN.test(fullKey);
  const hasEditionMarker =
    EDITION_WORD_PATTERN.test(raw) || normalizeTitleKey(raw) !== workKey && /(?:edition|طبعه|نسخه|اصدار)/.test(fullKey);
  const partMatch = fullKey.match(/(?:part|book|volume|vol|season|series|chapter|episode)\s+(\d+)/);
  return {
    fullKey,
    workKey,
    hasPartMarker,
    hasEditionMarker,
    partNumber: partMatch ? Number(partMatch[1]) : undefined,
  };
}

const CREATOR_STOP = new Set([
  'the', 'and', 'of', 'bin', 'ibn', 'al', 'el', 'dr', 'mr', 'ms', 'by', 'with',
  'في', 'من', 'على', 'عن', 'و',
]);

export function clusterCreator(creator?: string): string {
  if (!creator) return '';
  const tokens = normalizeQuery(creator)
    .split(' ')
    .filter((token) => token.length > 1 && !CREATOR_STOP.has(token));
  return Array.from(new Set(tokens)).sort().join(' ');
}

export function creatorsCompatible(a?: string, b?: string): boolean {
  const left = clusterCreator(a).split(' ').filter(Boolean);
  const right = clusterCreator(b).split(' ').filter(Boolean);
  if (left.length === 0 || right.length === 0) return true;
  if (left.some((token) => right.includes(token))) return true;
  // Cross-language spellings of the same author are listed in the alias table.
  return creatorsShareAlias(a, b);
}

/* -------------------------------------------------------------------------- */
/*                          Dedupe (edition-safe)                             */
/* -------------------------------------------------------------------------- */

function mergeDuplicates(a: SearchResult, b: SearchResult): SearchResult {
  const [primary, secondary] = (b._score ?? 0) > (a._score ?? 0) ? [b, a] : [a, b];
  const primaryDesc = primary.description ?? '';
  const secondaryDesc = secondary.description ?? '';
  return {
    ...secondary,
    ...primary,
    title: primary.title,
    creator: primary.creator || secondary.creator,
    year: primary.year ?? secondary.year,
    cover: primary.cover || secondary.cover,
    coverSourceUrl: primary.coverSourceUrl || secondary.coverSourceUrl,
    genre: primary.genre || secondary.genre,
    genres: primary.genres?.length ? primary.genres : secondary.genres,
    description: primaryDesc.length >= secondaryDesc.length ? primary.description : secondary.description,
    pages: primary.pages ?? secondary.pages,
    totalMinutes: primary.totalMinutes ?? secondary.totalMinutes,
    sourceUrl: primary.sourceUrl || secondary.sourceUrl,
    externalRating: primary.externalRating ?? secondary.externalRating,
    kindLabel: primary.kindLabel || secondary.kindLabel,
    _score: Math.max(a._score ?? 0, b._score ?? 0),
  };
}

/** True when two titles are known aliases/translations of the same work. */
export function titlesAreAliases(aTitle: string, bTitle: string): boolean {
  const aNorm = normalizeQuery(aTitle);
  const bNorm = normalizeQuery(bTitle);
  if (!aNorm || !bNorm) return false;
  if (aNorm === bNorm) return true;
  if (getExactAliasVariants(aTitle).includes(bNorm)) return true;
  if (getExactAliasVariants(bTitle).includes(aNorm)) return true;
  return false;
}

/**
 * True only when two results represent the same edition/version of a work.
 * Sequels/parts/seasons have different full keys; editions (different years or
 * edition wording) and remakes (different years) stay separate. Known
 * Arabic/English aliases count as the same title (cross-language merge).
 */
export function isSameEdition(a: SearchResult, b: SearchResult): boolean {
  if (a === b) return true;
  if (a.externalId && a.externalId === b.externalId) return true;
  if (a.mediaType !== b.mediaType) return false;
  const aFullKey = analyzeTitle(a.title).fullKey;
  const bFullKey = analyzeTitle(b.title).fullKey;
  const exactTitle = aFullKey === bFullKey;
  const aliasMatch = !exactTitle && titlesAreAliases(a.title, b.title);
  if (!exactTitle && !aliasMatch) return false;
  // Author/director guard protects distinct works sharing a title — including
  // cross-language aliases. Known author aliases (e.g. "Paulo Coelho" ↔
  // "باولو كويلو") still count as compatible inside `creatorsCompatible`.
  if (!creatorsCompatible(a.creator, b.creator)) return false;
  // Same title with different years = another edition (book) or another film/series version.
  if (a.year && b.year && a.year !== b.year) return false;
  return true;
}

export function dedupeResults(results: SearchResult[]): SearchResult[] {
  const merged: SearchResult[] = [];
  for (const candidate of results) {
    const index = merged.findIndex((existing) => isSameEdition(existing, candidate));
    if (index === -1) {
      merged.push({ ...candidate });
      continue;
    }
    merged[index] = mergeDuplicates(merged[index], candidate);
  }
  return merged;
}

/* -------------------------------------------------------------------------- */
/*                              Ranking                                       */
/* -------------------------------------------------------------------------- */

const QUERY_STOP = new Set([
  'the', 'a', 'an', 'of', 'and', 'in', 'on', 'for', 'to', 'with', 'by', 'from', 'at', 'or',
  'في', 'من', 'على', 'عن', 'الى', 'إلى', 'و', 'او', 'أو', 'ثم',
]);

export function scoreCreatorRelevance(creator: string | undefined, query: string): number {
  if (!creator || !query.trim()) return 0;
  const creatorTokens = normalizeQuery(creator).split(' ').filter((token) => token.length > 1 && !QUERY_STOP.has(token));
  if (creatorTokens.length === 0) return 0;
  let best = 0;
  for (const variant of getSearchQueryVariants(query)) {
    const queryTokens = normalizeQuery(variant)
      .split(' ')
      .filter((token) => token.length > 1 && !QUERY_STOP.has(token));
    if (queryTokens.length === 0) continue;
    const hits = queryTokens.filter((qToken) =>
      creatorTokens.some((cToken) => cToken === qToken || (qToken.length >= 4 && cToken.startsWith(qToken)) || (cToken.length >= 4 && qToken.startsWith(cToken))),
    ).length;
    const ratio = hits / queryTokens.length;
    if (ratio > best) best = ratio;
  }
  return Math.round(best * 18);
}

/** Relevance score for a search result against the user's query (including aliases). */
export function scoreResult(result: SearchResult, query: string): number {
  const title = scoreTitleRelevance(result.title, query);
  const creator = scoreCreatorRelevance(result.creator, query);
  const metadata =
    (result.cover ? 6 : 0) +
    (result.description ? 2 : 0) +
    (result.externalRating ? Math.min(6, result.externalRating * 0.6) : 0) +
    (result.pages || result.totalMinutes ? 1 : 0);
  // Curated starter-catalog works only act as a mild tie-breaker, so the
  // canonical book/screen work surfaces above unrelated same-titled books and
  // editions whose metadata is otherwise identical.
  const curated = result.source === 'seed' ? 4 : 0;
  return Math.round((title + creator + metadata + curated) * 100) / 100;
}

function partOrder(result: SearchResult): number {
  return analyzeTitle(result.title).partNumber ?? 0;
}

export function compareRankedResults(a: SearchResult, b: SearchResult): number {
  const scoreDiff = (b._score ?? 0) - (a._score ?? 0);
  if (scoreDiff !== 0) return scoreDiff;
  const coverDiff = Number(Boolean(b.cover)) - Number(Boolean(a.cover));
  if (coverDiff !== 0) return coverDiff;
  const ratingDiff = (b.externalRating ?? 0) - (a.externalRating ?? 0);
  if (ratingDiff !== 0) return ratingDiff;
  // Earlier parts/seasons first when relevance is tied.
  const partDiff = partOrder(a) - partOrder(b);
  if (partDiff !== 0) return partDiff;
  const yearA = a.year ?? Number.POSITIVE_INFINITY;
  const yearB = b.year ?? Number.POSITIVE_INFINITY;
  if (yearA !== yearB) return yearA - yearB;
  return a.title.localeCompare(b.title, 'ar');
}

/** Score and sort every result (highest relevance first). Never drops entries. */
export function rankResults(results: SearchResult[], query: string): SearchResult[] {
  return results
    .map((result) => ({ ...result, _score: scoreResult(result, query) }))
    .sort(compareRankedResults);
}

/* -------------------------------------------------------------------------- */
/*                         Grouping related results                           */
/* -------------------------------------------------------------------------- */

export interface SearchResultGroup {
  key: string;
  mediaType: MediaType;
  workKey: string;
  primary: SearchResult;
  /** Other editions / remakes of the same work. Sequels/parts/seasons never land here. */
  variants: SearchResult[];
  members: SearchResult[];
  years: number[];
}

/**
 * Group editions/remakes of one work together while keeping sequels, parts,
 * seasons and distinct books with the same title in separate groups.
 */
export function groupSearchResults(results: SearchResult[]): SearchResultGroup[] {
  const ranked = [...results].sort(compareRankedResults);
  interface Bucket {
    key: string;
    mediaType: MediaType;
    workKey: string;
    members: SearchResult[];
  }
  const buckets: Bucket[] = [];

  for (const result of ranked) {
    const analysis = analyzeTitle(result.title);
    let bucket = buckets.find((candidate) => {
      if (candidate.mediaType !== result.mediaType) return false;
      const exactKey = candidate.workKey === analysis.workKey;
      const aliasMatch = !exactKey && titlesAreAliases(candidate.members[0].title, result.title);
      if (!exactKey && !aliasMatch) return false;
      // For books, never group different authors under the same title — not
      // even through a cross-language alias. For screen works, remakes by
      // different directors should stay grouped as versions of the same title.
      if (result.mediaType === 'book') {
        return creatorsCompatible(candidate.members[0].creator, result.creator);
      }
      return true;
    });
    if (!bucket) {
      const creatorPart = result.mediaType === 'book' ? (clusterCreator(result.creator) || 'unknown') : '';
      bucket = {
        key: `${result.mediaType}|${analysis.workKey}|${creatorPart}`,
        mediaType: result.mediaType,
        workKey: analysis.workKey,
        members: [],
      };
      buckets.push(bucket);
    }
    bucket.members.push(result);
  }

  const groups: SearchResultGroup[] = buckets.map((bucket) => {
    const members = [...bucket.members].sort(compareRankedResults);
    return {
      key: bucket.key,
      mediaType: bucket.mediaType,
      workKey: bucket.workKey,
      primary: members[0],
      variants: members.slice(1),
      members,
      years: Array.from(new Set(members.map((member) => member.year).filter((year): year is number => typeof year === 'number'))).sort(),
    };
  });

  return groups.sort((a, b) => compareRankedResults(a.primary, b.primary));
}

/**
 * Full curation pipeline: safe dedupe → relevance scoring → grouping-aware
 * ordering (primaries of distinct works first, then related editions).
 */
export function curateResults(results: SearchResult[], query: string, limit?: number): SearchResult[] {
  const deduped = dedupeResults(results);
  const ranked = rankResults(deduped, query);
  const groups = groupSearchResults(ranked);
  const ordered: SearchResult[] = [];
  for (const group of groups) ordered.push(group.primary);
  for (const group of groups) ordered.push(...group.variants);
  return typeof limit === 'number' ? ordered.slice(0, limit) : ordered;
}
