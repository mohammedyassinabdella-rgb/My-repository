import type { MediaType, SearchOutcome, SearchResult } from '../types';
import { runHybridSearch } from './hybrid-search';
import { ProviderError, fetchProviderJson } from './provider-fetch';
import {
  getSearchQueryVariants,
  normalizeQuery,
  normalizeTitleKey,
  scoreTitleRelevance,
} from './search-normalization';
import { curateResults, dedupeResults } from './search-curation';
import { normalizeTitle } from './format';

type ApiErrorCode = 'timeout' | 'rate_limit' | 'network' | 'unknown';

export class ApiError extends Error {
  code: ApiErrorCode;
  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export type ScreenFilter = 'all' | 'movie' | 'series';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Let healthy providers contribute while preventing one stalled source from holding up search. */
async function settleWithin<T>(promises: Promise<T>[], timeoutMs: number): Promise<Array<PromiseSettledResult<T> | undefined>> {
  const settled: Array<PromiseSettledResult<T> | undefined> = promises.map(() => undefined);
  const all = Promise.all(promises.map(async (promise, index) => {
    try {
      settled[index] = { status: 'fulfilled', value: await promise };
    } catch (reason) {
      settled[index] = { status: 'rejected', reason };
    }
  }));
  await Promise.race([all, sleep(timeoutMs)]);
  return settled;
}

const SEARCH_PROVIDER_DEADLINE_MS = 5000;

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).trim()}…`;
}

function stripHtml(input: string): string {
  if (!input) return '';
  try {
    const doc = new DOMParser().parseFromString(input, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  } catch {
    return input.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

async function fetchJson<T>(url: string, timeoutMs = 10000): Promise<T> {
  try {
    // Uses the same-origin proxy first (keeps TMDB_API_KEY server-side), then
    // falls back to direct HTTPS for public CORS-enabled providers.
    return await fetchProviderJson<T>(url, { timeoutMs });
  } catch (error) {
    if (error instanceof ProviderError) {
      if (error.code === 'rate_limit') {
        throw new ApiError('rate_limit', 'المصدر مشغول شوية، جرّب تاني بعد لحظات.');
      }
      if (error.code === 'timeout') {
        throw new ApiError('timeout', 'الرد اتأخر شوية. جرّب تاني.');
      }
      if (error.code === 'invalid_response') {
        throw new ApiError('rate_limit', 'المصدر بعت رد غير متوقع، جرّب تاني بعد لحظات.');
      }
      throw new ApiError('network', 'في مشكلة في الاتصال بالإنترنت.');
    }
    throw new ApiError('network', 'في مشكلة في الاتصال بالإنترنت.');
  }
}

/** Fetch a provider for the original query and (when available) its Arabic/English alias. */
async function fetchQueryVariants(
  query: string,
  fetcher: (variant: string) => Promise<SearchResult[]>,
  maxVariants = 2,
): Promise<SearchResult[]> {
  const variants = getSearchQueryVariants(query).slice(0, maxVariants);
  if (variants.length <= 1) return fetcher(query);
  const settled = await Promise.allSettled(variants.map((variant) => fetcher(variant)));
  const fulfilled = settled.filter(
    (entry): entry is PromiseFulfilledResult<SearchResult[]> => entry.status === 'fulfilled',
  );
  if (fulfilled.length === 0) {
    const first = settled.find((entry): entry is PromiseRejectedResult => entry.status === 'rejected');
    throw first?.reason ?? new ApiError('network', 'مقدرناش نوصل للمصدر دلوقتي.');
  }
  return fulfilled.flatMap((entry) => entry.value);
}

/* -------------------------------------------------------------------------- */
/*                              Caching & queue                               */
/* -------------------------------------------------------------------------- */

const cache = new Map<string, SearchOutcome>();

function cacheSet(key: string, value: SearchOutcome) {
  if (cache.size >= 70) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(key, value);
}

/** Serializes Wikipedia requests a little so we stay polite with the API. */
let wikiChain: Promise<unknown> = Promise.resolve();
let lastWikiAt = 0;

function wikiFetch<T>(url: string): Promise<T> {
  const run = async () => {
    const wait = Math.max(0, 420 - (Date.now() - lastWikiAt));
    if (wait > 0) await sleep(wait);
    lastWikiAt = Date.now();
    return fetchJson<T>(url, 11000);
  };
  const next = wikiChain.then(run, run);
  wikiChain = next.catch(() => undefined);
  return next;
}

/* -------------------------------------------------------------------------- */
/*                                  Scoring                                   */
/* -------------------------------------------------------------------------- */

/** Arabic-aware title score (diacritics, letter variants, aliases/transliterations). */
function titleScore(title: string, query: string): number {
  return scoreTitleRelevance(title, query);
}

const BOOK_JUNK =
  /^(summary|summaries|study guide|sparknotes|cliffsnotes|companion|workbook|analysis|quicklet|review of|key takeaways|guide to|ملخص|ملخصات|دراسة|دليل|نبذة|تلخيص|مخلص)/i;

function bookScore(
  title: string,
  creator: string,
  query: string,
  extras: { cover?: string; editions?: number; ratingsCount?: number; pages?: number },
): number {
  let score = titleScore(title, query);
  const creatorNorm = normalizeQuery(creator);
  if (creatorNorm) {
    const queryTokens = getSearchQueryVariants(query)
      .flatMap((variant) => normalizeQuery(variant).split(' '))
      .filter((token) => token.length > 2);
    if (queryTokens.some((token) => creatorNorm.includes(token))) score += 16;
  }
  if (BOOK_JUNK.test(title.trim())) score -= 95;
  if (/graphic novel|journal|planner|coloring|colouring|activity book/i.test(title)) score -= 16;
  if (extras.cover) score += 12;
  if (extras.pages) score += 2;
  if (extras.editions) score += Math.min(10, Math.log2(extras.editions + 1) * 2);
  if (extras.ratingsCount) score += Math.min(6, Math.log2(extras.ratingsCount + 1));
  return score;
}

/**
 * Merge provider groups without collapsing sequels/parts/seasons/editions.
 * Only truly identical editions (same title/creator/year or same external id)
 * are merged; everything else is retained for the UI grouping step.
 */
function mergeResults(groups: SearchResult[][]): SearchResult[] {
  return dedupeResults(groups.flat()).sort((a, b) => (b._score ?? 0) - (a._score ?? 0));
}

/* -------------------------------------------------------------------------- */
/*                                   Books                                    */
/* -------------------------------------------------------------------------- */

interface OpenLibraryDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  cover_edition_key?: string;
  edition_count?: number;
  language?: string[];
  number_of_pages_median?: number;
  ratings_average?: number;
  ratings_count?: number;
  subject?: string[];
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[];
}

interface GoogleBooksVolume {
  id: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    categories?: string[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    infoLink?: string;
  };
}

interface GoogleBooksResponse {
  items?: GoogleBooksVolume[];
}

export function inferBookGenre(subjects: string[] | undefined, title = ''): string {
  const hay = `${title} ${(subjects || []).join(' ')}`.toLowerCase();
  if (/poetry|poems|شعر|ديوان/.test(hay)) return 'شعر';
  if (/biography|autobiography|memoir|سيرة ذاتية|مذكرات/.test(hay)) return 'سيرة ذاتية';
  if (/self-help|personal growth|motivat|success|تطوير الذات|تنمية بشرية|نجاح/.test(hay)) return 'تطوير ذات';
  if (/psychology|علم النفس|علم نفس/.test(hay)) return 'علم نفس';
  if (/philosophy|فلسفة/.test(hay)) return 'فلسفة';
  if (/religion|islam|christian|دين|إسلام|مسيحية|روحانيات/.test(hay)) return 'دين وروحانيات';
  if (/history|تاريخ/.test(hay)) return 'تاريخ';
  if (/science|علوم|فيزياء|كيمياء|أحياء/.test(hay)) return 'علوم';
  if (/short stories|قصص قصيرة/.test(hay)) return 'قصص قصيرة';
  if (/fiction|novel|novels|روايات|رواية|أدب/.test(hay)) return 'رواية';
  return 'كتاب';
}

async function fetchOpenLibrary(query: string): Promise<SearchResult[]> {
  const fields = [
    'key',
    'title',
    'author_name',
    'first_publish_year',
    'cover_i',
    'cover_edition_key',
    'edition_count',
    'language',
    'number_of_pages_median',
    'ratings_average',
    'ratings_count',
    'subject',
  ].join(',');
  const exactQuery = `title:${query}`;
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=100&page=1&fields=${fields}`;
  const nextUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=100&page=2&fields=${fields}`;
  const exactUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(exactQuery)}&limit=40&fields=${fields}`;
  const [data, nextData, exactData] = await Promise.all([
    fetchJson<OpenLibraryResponse>(url, 11000),
    fetchJson<OpenLibraryResponse>(nextUrl, 11000).catch(() => ({ docs: [] })),
    fetchJson<OpenLibraryResponse>(exactUrl, 11000).catch(() => ({ docs: [] })),
  ]);
  const docs = [...(exactData.docs || []), ...(data.docs || []), ...(nextData.docs || [])];
  const results: SearchResult[] = [];

  docs.forEach((doc, index) => {
    if (!doc.title || !doc.key) return;
    const cover = doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`
      : doc.cover_edition_key
        ? `https://covers.openlibrary.org/b/olid/${doc.cover_edition_key}-L.jpg?default=false`
        : '';
    const creator = (doc.author_name || []).slice(0, 2).join('، ');
    const score = bookScore(doc.title, creator, query, {
      cover,
      editions: doc.edition_count,
      ratingsCount: doc.ratings_count,
      pages: doc.number_of_pages_median,
    });
    if (score < -40) return;
    results.push({
      externalId: `book:ol:${doc.key.replace('/works/', '')}`,
      mediaType: 'book',
      title: doc.title,
      creator,
      year: doc.first_publish_year,
      cover,
      genre: inferBookGenre(doc.subject, doc.title),
      genres: (doc.subject || []).slice(0, 3),
      pages: doc.number_of_pages_median,
      source: 'openlibrary',
      sourceUrl: `https://openlibrary.org${doc.key}`,
      kindLabel: 'كتاب',
      _score: score + Math.max(0, 6 - index) * 0.4,
    });
  });

  return results;
}

function upgradeGoogleCover(url: string): string {
  return url
    .replace(/^http:\/\//, 'https://')
    .replace(/&edge=curl/g, '')
    .replace(/zoom=1/g, 'zoom=2');
}

async function fetchGoogleBooks(query: string): Promise<SearchResult[]> {
  const queries = [`intitle:${query}`, query];
  const responses = await Promise.all(queries.flatMap((q) => [0, 40].map((startIndex) => fetchJson<GoogleBooksResponse>(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&startIndex=${startIndex}&maxResults=40&printType=books`, 9000,
  ).catch(() => ({ items: [] })))));
  const items = responses.flatMap((response) => response.items || []);
  const results: SearchResult[] = [];

  items.forEach((item, index) => {
    const v = item.volumeInfo;
    if (!v?.title) return;
    const title = v.title + (v.subtitle ? `: ${v.subtitle}` : '');
    const creator = (v.authors || []).slice(0, 2).join('، ');
    const rawCover = v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '';
    const cover = rawCover ? upgradeGoogleCover(rawCover) : '';
    const score = bookScore(title, creator, query, { cover, pages: v.pageCount });
    if (score < -40) return;
    const yearMatch = v.publishedDate?.match(/\d{4}/);
    results.push({
      externalId: `book:gb:${item.id}`,
      mediaType: 'book',
      title,
      creator,
      year: yearMatch ? Number(yearMatch[0]) : undefined,
      cover,
      genre: inferBookGenre(v.categories, title),
      genres: v.categories?.slice(0, 3),
      description: v.description ? truncate(stripHtml(v.description), 700) : undefined,
      pages: v.pageCount,
      source: 'googlebooks',
      sourceUrl: v.infoLink || `https://books.google.com/books?id=${item.id}`,
      kindLabel: 'كتاب',
      _score: score + Math.max(0, 6 - index) * 0.5,
    });
  });

  return results;
}

interface InternetArchiveResponse {
  response?: { docs?: Array<{
    identifier?: string;
    title?: string;
    creator?: string | string[];
    year?: string | number;
    description?: string | string[];
    subject?: string | string[];
  }> };
}

/** Internet Archive adds a large, multilingual catalog, especially for older and regional books. */
async function fetchInternetArchive(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: `(title:(${query}) OR creator:(${query})) AND mediatype:texts`,
    'fl[]': 'identifier,title,creator,year,description,subject',
    rows: '50',
    page: '1',
    output: 'json',
  });
  const data = await fetchJson<InternetArchiveResponse>(`https://archive.org/advancedsearch.php?${params.toString()}`, 11000);
  return (data.response?.docs || []).flatMap((doc, index): SearchResult[] => {
    if (!doc.identifier || !doc.title) return [];
    const creator = Array.isArray(doc.creator) ? doc.creator.slice(0, 2).join('، ') : (doc.creator || '');
    const subjects = Array.isArray(doc.subject) ? doc.subject : doc.subject ? [doc.subject] : [];
    const description = Array.isArray(doc.description) ? doc.description[0] : doc.description;
    const year = Number(String(doc.year || '').match(/\d{4}/)?.[0]) || undefined;
    const cover = `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`;
    const score = bookScore(doc.title, creator, query, { cover });
    if (score < 12) return [];
    return [{
      externalId: `book:ia:${doc.identifier}`,
      mediaType: 'book',
      title: doc.title,
      creator,
      year,
      cover,
      genre: inferBookGenre(subjects, doc.title),
      genres: subjects.slice(0, 3),
      description: description ? truncate(stripHtml(description), 700) : undefined,
      source: 'internetarchive',
      sourceUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
      kindLabel: 'كتاب',
      _score: score + Math.max(0, 5 - index) * 0.25,
    }];
  });
}

interface WikidataSearchResponse {
  search?: Array<{ id: string; label?: string; description?: string; concepturi?: string }>;
}
interface WikidataEntity {
  labels?: Record<string, { value?: string }>;
  descriptions?: Record<string, { value?: string }>;
  claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>>;
}
interface WikidataEntityResponse { entities?: Record<string, WikidataEntity> }
interface CommonsSearchResponse {
  query?: { pages?: Array<{ title?: string; imageinfo?: Array<{ thumburl?: string; url?: string; width?: number; height?: number; mime?: string }> }> };
}

const WIKIDATA_KIND = {
  book: /\b(book|novel|novella|comic book|short story collection|literary work)\b|كتاب|رواية|مجموعة قصص|عمل أدبي/i,
  screen: /\b(film|movie|television series|tv series|television season|season|animated series|anime series|miniseries|television program)\b|فيلم|مسلسل|الموسم|أنمي|برنامج تلفزيوني/i,
};
const WIKIDATA_PERSON = /\b(actor|actress|director|composer|singer|politician|athlete|human|person)\b|ممثل|ممثلة|مخرج|مخرجة|إنسان|شخصية/i;

function wikidataValue(entity: WikidataEntity | undefined, property: string): unknown {
  return entity?.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
}

async function findCommonsCover(title: string, mediaType: MediaType): Promise<{ image: string; page: string } | undefined> {
  const imageTerms = mediaType === 'book' ? 'book cover' : mediaType === 'series' ? 'television series poster' : 'film poster';
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${title} ${imageTerms}`,
    gsrnamespace: '6',
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|size|mime',
    iiurlwidth: '500',
    format: 'json',
    formatversion: '2',
    origin: '*',
  });
  const data = await fetchJson<CommonsSearchResponse>(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, 9000);
  const matches = (data.query?.pages || []).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!page.title || !info || info.mime === 'image/svg+xml' || !info.thumburl) return [];
    const relevance = titleScore(page.title.replace(/^File:/i, '').replace(/[_-]+/g, ' '), title);
    if (relevance < 25) return [];
    return [{
      image: info.thumburl,
      page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      relevance,
    }];
  }).sort((a, b) => b.relevance - a.relevance);
  return matches[0];
}

/** Wikidata supplies Arabic labels, alternate titles, books, films, TV series and sequel entries. */
async function searchWikidata(query: string, filter: 'books' | 'screen', screenFilter: ScreenFilter = 'all'): Promise<SearchResult[]> {
  const language = hasArabic(query) ? 'ar' : 'en';
  const params = new URLSearchParams({ action: 'wbsearchentities', search: query, language, uselang: language, type: 'item', limit: '50', format: 'json', origin: '*' });
  const data = await fetchJson<WikidataSearchResponse>(`https://www.wikidata.org/w/api.php?${params.toString()}`, 10000);
  const matches = (data.search || []).filter((item) => item.id && item.label).slice(0, 50);
  if (!matches.length) return [];

  const detailParams = new URLSearchParams({ action: 'wbgetentities', ids: matches.map((item) => item.id).join('|'), props: 'labels|descriptions|claims', languages: 'ar|en', format: 'json', origin: '*' });
  const details = await fetchJson<WikidataEntityResponse>(`https://www.wikidata.org/w/api.php?${detailParams.toString()}`, 11000);
  const entities = details.entities || {};
  const typeIds = new Set<string>();
  for (const item of matches) {
    const claims = entities[item.id]?.claims?.P31 || [];
    for (const claim of claims) {
      const value = claim.mainsnak?.datavalue?.value as { id?: string } | undefined;
      if (value?.id) typeIds.add(value.id);
    }
  }
  const typeDetails: WikidataEntityResponse = typeIds.size
    ? await fetchJson<WikidataEntityResponse>(`https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'wbgetentities', ids: [...typeIds].join('|'), props: 'labels|descriptions', languages: 'ar|en', format: 'json', origin: '*' })}`, 9000).catch(() => ({ entities: {} }))
    : { entities: {} };

  const results: SearchResult[] = [];
  matches.forEach((item, index) => {
    const entity = entities[item.id];
    const description = item.description || entity?.descriptions?.ar?.value || entity?.descriptions?.en?.value || '';
    const classLabels = (entity?.claims?.P31 || []).flatMap((claim) => {
      const value = claim.mainsnak?.datavalue?.value as { id?: string } | undefined;
      const typeEntity = value?.id ? typeDetails.entities?.[value.id] : undefined;
      return [typeEntity?.labels?.ar?.value, typeEntity?.labels?.en?.value, typeEntity?.descriptions?.ar?.value, typeEntity?.descriptions?.en?.value].filter(Boolean) as string[];
    }).join(' ');
    const kindText = `${description} ${classLabels}`;
    if (WIKIDATA_PERSON.test(kindText)) return;
    if (filter === 'books' ? !WIKIDATA_KIND.book.test(kindText) : !WIKIDATA_KIND.screen.test(kindText)) return;
    const label = entity?.labels?.ar?.value || item.label || entity?.labels?.en?.value || '';
    if (!label) return;
    const image = wikidataValue(entity, 'P18') as string | undefined;
    const dateValue = (wikidataValue(entity, 'P577') || wikidataValue(entity, 'P580') || wikidataValue(entity, 'P571')) as { time?: string } | undefined;
    const year = dateValue?.time ? Number(dateValue.time.match(/\d{4}/)?.[0]) || undefined : Number(description.match(/\b(18|19|20)\d{2}\b/)?.[0]) || undefined;
    const sourceUrl = item.concepturi || `https://www.wikidata.org/wiki/${item.id}`;
    const isSeries = /series|season|مسلسل|الموسم|أنمي/i.test(kindText);
    const media: MediaType = filter === 'books' ? 'book' : (isSeries ? 'series' : 'movie');
    if (filter === 'screen' && screenFilter !== 'all' && media !== screenFilter) return;
    const cover = image ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(image)}?width=480` : '';
    const coverSourceUrl = image
      ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(image.replace(/^File:/i, '').replace(/ /g, '_'))}`
      : undefined;
    const score = titleScore(label, query);
    if (score < 8) return;
    results.push({
      externalId: `${media}:wd:${item.id}`,
      mediaType: media,
      title: label,
      creator: '',
      year,
      cover,
      coverSourceUrl,
      genre: media === 'book' ? inferBookGenre(undefined, label) : media === 'movie' ? 'فيلم' : 'مسلسل',
      description: description ? truncate(description, 700) : undefined,
      source: 'wikidata',
      sourceUrl,
      kindLabel: media === 'book' ? 'كتاب' : media === 'movie' ? 'فيلم' : 'مسلسل',
      _score: score + (hasArabic(query) && entity?.labels?.ar ? 5 : 0) + Math.max(0, 5 - index) * 0.2,
    });
  });
  const withoutArtwork = results.filter((result) => !result.cover && result._score && result._score >= 20).slice(0, 3);
  const artwork = await Promise.all(withoutArtwork.map(async (result) => {
    try {
      return { result, found: await findCommonsCover(result.title, result.mediaType) };
    } catch {
      return { result, found: undefined };
    }
  }));
  for (const { result, found } of artwork) {
    if (!found) continue;
    result.cover = found.image;
    result.coverSourceUrl = found.page;
  }
  return results;
}

interface WikiPage {
  pageid: number;
  title: string;
  index?: number;
  description?: string;
  extract?: string;
  fullurl?: string;
  thumbnail?: { source?: string };
}

interface WikiResponse {
  query?: { pages?: WikiPage[] };
}

function wikiUrl(lang: string, query: string, limit: number): string {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrnamespace: '0',
    gsrlimit: String(limit),
    prop: 'pageimages|extracts|description|info',
    inprop: 'url',
    piprop: 'thumbnail|original',
    pithumbsize: '640',
    pilicense: 'any',
    exintro: '1',
    explaintext: '1',
    exlimit: 'max',
    format: 'json',
    formatversion: '2',
    origin: '*',
  });
  return `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
}

function cleanWikiImage(source?: string): string {
  if (!source) return '';
  return source.split('?')[0].replace(/^\/\//, 'https://');
}

function cleanWikiTitle(title: string): string {
  return title
    .replace(/\s*\((?:[^)]*(?:film|movie|novel|book|فلم|فيلم|رواية|كتاب|مسلسل|\d{4})[^)]*)\)\s*$/i, '')
    .trim();
}

function extractYear(text: string): number | undefined {
  const match = text.match(/\b(19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

function extractRuntimeMinutes(text: string): number | undefined {
  const patterns = [/(\d{2,3})\s*minutes?/i, /running time (?:of )?(\d{2,3})/i, /(\d{2,3})\s*دقيقة/];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = Number(m[1]);
      if (n >= 40 && n <= 400) return n;
    }
  }
  return undefined;
}

const GENRE_KEYWORDS: Array<[RegExp, string]> = [
  [/science[- ]fiction|sci-fi|خيال علمي/i, 'خيال علمي'],
  [/thriller|إثارة|اثارة/i, 'إثارة'],
  [/psychological|نفسي/i, 'نفسي'],
  [/crime|جريمة|mafia|gangster/i, 'جريمة'],
  [/action|أكشن|اكشن/i, 'أكشن'],
  [/animated|animation|anime|أنيميشن|أنمي|رسوم متحركة/i, 'أنيميشن'],
  [/fantasy|فانتازيا|فانتازي/i, 'فانتازيا'],
  [/horror|رعب/i, 'رعب'],
  [/comedy|كوميديا|كوميدي/i, 'كوميديا'],
  [/romance|romantic|رومانسي/i, 'رومانسي'],
  [/mystery|غموض/i, 'غموض'],
  [/adventure|مغامرة/i, 'مغامرة'],
  [/history|historical|تاريخ/i, 'تاريخ'],
  [/biograph|biopic|سيرة/i, 'سيرة'],
  [/war|حرب/i, 'حرب'],
  [/documentary|وثائقي/i, 'وثائقي'],
  [/drama|دراما/i, 'دراما'],
];

function inferGenres(text: string): string[] {
  const found: string[] = [];
  for (const [re, label] of GENRE_KEYWORDS) {
    if (re.test(text) && !found.includes(label)) found.push(label);
  }
  return found.slice(0, 3);
}

const MOVIE_BAD_DESC =
  /(topics referred|disambiguation|soundtrack|album|novel|video game|tv series|television series|web series|miniseries|sitcom|anime series|manga|franchise|character|awards|film festival|list of|episode|season|book by|song by|screenplay|production|filming|cinematography|film series|upcoming)/i;

/** People (actors, directors, authors…) are never films, even if they worked on one. */
const PERSON_DESC =
  /\b(actor|actress|director|screenwriter|producer|filmmaker|author|writer|novelist|singer|rapper|politician|comedian|presenter|journalist|poet|model|athlete|footballer)\b|(ممثل|ممثلة|مخرج|مخرجة|كاتب|مؤلف|مغني|مغنية|شاعر|سياسي|إعلامي|لاعب|عارض|عارضة|مذيع|مذيعة)/i;

function parseWikiMovie(page: WikiPage, lang: string, query: string): SearchResult | null {
  const desc = (page.description || '').trim();
  const extract = (page.extract || '').trim();
  const title = page.title || '';
  if (!title || !extract) return null;
  if (PERSON_DESC.test(desc)) return null;
  if (/^(list of|filmography|film series|franchise|outline of)/i.test(title)) return null;
  if (/disambiguation|topics referred|توضيح|قائمة/.test(`${desc} ${extract.slice(0, 120)}`)) return null;
  if (MOVIE_BAD_DESC.test(desc)) return null;
  if (/(توضيح|قائمة|مسلسل تلفزيوني|مسلسل درامي)/.test(desc) && !/فيلم/.test(desc)) return null;

  const hay = `${desc} ${extract.slice(0, 320)}`;
  const isFilm =
    /\b(film|movie|featurette)\b/i.test(desc) ||
    (/(19|20)\d{2}/.test(extract.slice(0, 300)) && /\b(film|movie)\b/i.test(extract.slice(0, 300))) ||
    (lang === 'ar' && (/فيلم/.test(desc) || /(هو|وهو)\s+فيلم/.test(extract.slice(0, 220))));
  if (!isFilm) return null;
  if (/\b(tv series|television series|web series|miniseries)\b/i.test(desc)) return null;

  const cleanTitle = cleanWikiTitle(title);
  const tScore = titleScore(cleanTitle, query);
  const nq = normalizeQuery(query);
  const normalizedHay = normalizeQuery(`${title} ${desc} ${extract.slice(0, 500)}`);
  // Drop pages that only matched loosely (e.g. another film by the same director).
  if (tScore < 12 && (!nq || !normalizedHay.includes(nq))) return null;

  const cover = cleanWikiImage(page.thumbnail?.source);
  if (!cover || /\.svg(\?|$)/i.test(cover)) return null;

  const year = extractYear(desc) || extractYear(extract.slice(0, 280));

  let director = '';
  const dirMatch =
    extract.match(/directed by ([^,.;:(]+)/i) ||
    desc.match(/\b(?:film|movie|featurette) by ([^,.;:(]+)/i) ||
    extract.match(/من إخراج ([^،.؛:]+)/) ||
    (lang === 'ar' ? desc.match(/إخراج ([^،.؛:]+)/) : null);
  if (dirMatch) {
    director = dirMatch[1].replace(/\s+and\s+.*$/i, '').trim();
    if (director.length > 48) director = director.slice(0, 48).trim();
  }

  const genres = inferGenres(hay);
  if (lang === 'ar' && /مصري/.test(hay) && !genres.includes('مصري')) {
    // Keep the primary genres, nationality is shown via the description.
  }
  const score = tScore + 12 + (hasArabic(query) && lang === 'ar' ? 10 : 0) + (director ? 2 : 0);

  return {
    externalId: `movie:wiki:${lang}:${page.pageid}`,
    mediaType: 'movie',
    title: cleanTitle,
    creator: director,
    year,
    cover,
    genre: genres[0] || 'فيلم',
    genres: genres.length ? genres : ['فيلم'],
    description: truncate(extract, 750),
    totalMinutes: extractRuntimeMinutes(extract),
    source: 'wikipedia',
    sourceUrl: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    kindLabel: 'فيلم',
    _score: score + Math.max(0, 6 - (page.index || 1)) * 0.3,
  };
}

async function fetchWikiMoviesForLang(lang: string, query: string, limit: number): Promise<SearchResult[]> {
  const data = await wikiFetch<WikiResponse>(wikiUrl(lang, query, limit));
  const pages = data.query?.pages || [];
  const results: SearchResult[] = [];
  for (const page of pages) {
    const parsed = parseWikiMovie(page, lang, query);
    if (parsed) results.push(parsed);
  }
  return results;
}

async function searchWikiMoviesForQuery(query: string): Promise<SearchResult[]> {
  const isAr = hasArabic(query);
  if (isAr) {
    // Arabic queries: Arabic Wikipedia first (proper Arabic titles + posters).
    // Only fall back to English Wikipedia when no Arabic film page matches.
    let arResults: SearchResult[] = [];
    let arError: unknown;
    try {
      arResults = await fetchWikiMoviesForLang('ar', query, 10);
    } catch (err) {
      arError = err;
    }
    if (arResults.length > 0) return arResults.slice(0, 8);
    try {
      const enResults = await fetchWikiMoviesForLang('en', query, 10);
      return enResults.slice(0, 8);
    } catch (err) {
      if (arError) throw arError;
      throw err;
    }
  }
  const results = await fetchWikiMoviesForLang('en', query, 12);
  return results.slice(0, 8);
}

/** Queries Wikipedia with the original query plus its Arabic/English alias. */
async function searchWikiMovies(query: string): Promise<SearchResult[]> {
  return fetchQueryVariants(query, searchWikiMoviesForQuery, 2);
}

async function searchWikiBooksAr(query: string): Promise<SearchResult[]> {
  const data = await wikiFetch<WikiResponse>(wikiUrl('ar', query, 30));
  const pages = data.query?.pages || [];
  const results: SearchResult[] = [];
  for (const page of pages) {
    const desc = (page.description || '').trim();
    const extract = (page.extract || '').trim();
    const rawTitle = page.title || '';
    if (!rawTitle || !extract) continue;
    const title = cleanWikiTitle(rawTitle);
    // Author biography pages are not books. Wikipedia search frequently ranks
    // the author above the requested novel, so reject people explicitly.
    if (PERSON_DESC.test(desc)) continue;
    if (/(كاتب|روائي|مؤلف|شاعر|أديب|كاتبة|روائية|مؤلفة|شاعرة)\s+(عربي|مصري|سوري|لبناني|فلسطيني|عراقي|أردني|سعودي|كويتي|سوداني|مغربي|تونسي|جزائري|ليبي|يمني|أمريكي|بريطاني|فرنسي|روسي)/.test(desc)) continue;
    if (/^قائمة\s+روايات|^قائمة\s+كتب|^أعمال\s+/.test(rawTitle)) continue;
    if (/(توضيح|قائمة|فيلم|فلم|مسلسل|ممثل|ممثلة|مخرج|شخصية|أغنية|ألبوم)/.test(desc)) continue;
    // Reject pages whose lead identifies a screen work ("... فلم ...", "... مسلسل ..."),
    // even when the article later mentions the novel it was adapted from.
    if (/(توضيح|قائمة|مسلسل|ممثل|مخرج)/.test(extract.slice(0, 90))) continue;
    if (/(^|[\s(،؛])(?:فيلم|فلم|مسلسل|أنمي|أوبريت)(?=[\s)،؛:.!؟]|$)/.test(extract.slice(0, 150))) continue;
    const isBook = /(رواية|كتاب|ديوان|قصص|سيرة ذاتية|مذكرات)/.test(`${desc} ${extract.slice(0, 160)}`);
    if (!isBook) continue;
    const titleScoreValue = titleScore(title, query);
    const queryNormalized = normalizeTitle(query);
    const titleNormalized = normalizeTitle(rawTitle);
    // For Arabic, require meaningful title overlap. A writer page can mention
    // the queried novel in its biography and must never become that novel.
    const titleTokens = queryNormalized.split(' ').filter((token) => token.length > 1);
    const overlap = titleTokens.filter((token) => titleNormalized.split(' ').some((part) => part === token || part.startsWith(token))).length;
    if (titleScoreValue < 20 || (titleTokens.length > 1 && overlap < Math.min(2, titleTokens.length))) continue;
    const cover = cleanWikiImage(page.thumbnail?.source);
    if (/\.svg(\?|$)/i.test(cover)) continue;
    const creatorMatch = extract.match(/(?:للكاتب|للمؤلف|للمؤلفة|من تأليف|بقلم|لـ)\s+([^،.:؛]{2,40})/);
    const creator = creatorMatch ? creatorMatch[1].trim() : '';
    const year = extractYear(desc) || extractYear(extract.slice(0, 220));
    const pagesMatch = extract.match(/(\d{2,4})\s*(?:صفحة|صفحات)/);
    const genre = /رواية/.test(`${desc} ${extract.slice(0, 80)}`) ? 'رواية' : 'كتاب';
    const score = titleScoreValue + 14 + (page.index ? Math.max(0, 5 - page.index) * 0.4 : 0);

    results.push({
      externalId: `book:wiki:ar:${page.pageid}`,
      mediaType: 'book',
      title,
      creator,
      year,
      cover,
      genre,
      genres: [genre],
      description: truncate(extract, 700),
      pages: pagesMatch ? Number(pagesMatch[1]) : undefined,
      source: 'wikipedia',
      sourceUrl: page.fullurl,
      kindLabel: 'كتاب',
      _score: score,
    });
  }
  return results.sort((a, b) => (b._score || 0) - (a._score || 0));
}

async function searchBooksOnline(query: string, opts: { fresh?: boolean } = {}): Promise<SearchOutcome> {
  const q = query.trim();
  if (q.length < 2) return { results: [], sources: [], partial: false, source: 'online', isOffline: false };
  const key = `books|${normalizeTitleKey(q)}`;
  if (!opts.fresh) {
    const cached = cache.get(key);
    if (cached) return cached;
  }

  const jobs: Array<{ name: string; run: () => Promise<SearchResult[]>; primary: boolean }> = [
    {
      name: 'Open Library',
      run: () => fetchQueryVariants(q, (variant) => fetchOpenLibrary(variant), 2),
      primary: true,
    },
    {
      name: 'Google Books',
      run: () => fetchQueryVariants(q, (variant) => fetchGoogleBooks(variant), 2),
      primary: false,
    },
    {
      name: 'Internet Archive',
      run: () => fetchQueryVariants(q, (variant) => fetchInternetArchive(variant), 2),
      primary: false,
    },
    {
      name: 'Wikidata',
      run: () => fetchQueryVariants(q, (variant) => searchWikidata(variant, 'books'), 2),
      primary: false,
    },
  ];
  const settled = await settleWithin(jobs.map((j) => j.run()), SEARCH_PROVIDER_DEADLINE_MS);
  const groups: SearchResult[][] = [];
  const sources: string[] = [];
  let rejected = 0;
  let firstError: unknown;
  let primaryFailed = false;

  settled.forEach((s, i) => {
    if (s?.status === 'fulfilled') {
      groups.push(s.value);
      sources.push(jobs[i].name);
    } else {
      rejected += 1;
      if (jobs[i].primary) primaryFailed = true;
      if (!firstError && s?.status === 'rejected') firstError = s.reason;
    }
  });

  let base = mergeResults(groups);
  // Arabic queries, sparse results or a query with an Arabic alias → ask Arabic
  // Wikipedia for novels & books with real covers (e.g. "The Alchemist" → "الخيميائي").
  const wikiQueries = getSearchQueryVariants(q).filter((variant) => hasArabic(variant)).slice(0, 2);
  const hasArabicAlias = wikiQueries.some((variant) => normalizeQuery(variant) !== normalizeQuery(q));
  if (hasArabic(q) || hasArabicAlias || base.length === 0) {
    const wikiSettled = await settleWithin(
      wikiQueries.map((wikiQuery) => searchWikiBooksAr(wikiQuery)),
      2500,
    );
    for (const result of wikiSettled) {
      if (result?.status === 'fulfilled' && result.value.length) {
        groups.push(result.value);
        if (!sources.includes('Wikipedia')) sources.push('Wikipedia');
      } else if (result?.status === 'rejected' && sources.length === 0) {
        firstError = firstError || result.reason;
      }
    }
    base = mergeResults(groups);
  }

  if (sources.length === 0) {
    throw firstError instanceof Error ? firstError : new ApiError('network', 'مقدرناش نوصل لمصادر الكتب دلوقتي.');
  }

  const outcome: SearchOutcome = {
    results: base,
    sources,
    partial: primaryFailed || (rejected > 1 && base.length === 0),
    source: 'online',
    isOffline: false,
  };
  cacheSet(key, outcome);
  return outcome;
}

export function searchBooks(query: string, opts: { fresh?: boolean } = {}): Promise<SearchOutcome> {
  return runHybridSearch(query, ['book'], () => searchBooksOnline(query, opts), opts);
}

/* -------------------------------------------------------------------------- */
/*                            Movies & TV series                              */
/* -------------------------------------------------------------------------- */

interface TvmazeShow {
  id: number;
  name: string;
  url?: string;
  language?: string;
  genres?: string[];
  premiered?: string;
  ended?: string;
  status?: string;
  runtime?: number;
  averageRuntime?: number;
  rating?: { average?: number | null };
  network?: { name?: string } | null;
  webChannel?: { name?: string } | null;
  image?: { medium?: string; original?: string } | null;
  summary?: string | null;
}

interface TmdbResponse {
  results?: Array<{
    id: number; title?: string; name?: string; original_title?: string; original_name?: string;
    overview?: string; release_date?: string; first_air_date?: string; poster_path?: string;
    vote_average?: number; media_type?: 'movie' | 'tv';
  }>;
}

async function searchTmdb(query: string, filter: ScreenFilter): Promise<SearchResult[]> {
  const kinds = filter === 'all' ? ['movie', 'tv'] : [filter === 'series' ? 'tv' : 'movie'];
  const groups = await Promise.all(kinds.map(async (kind) => {
    const response = await fetchJson<TmdbResponse>(`https://api.themoviedb.org/3/search/${kind}?query=${encodeURIComponent(query)}&include_adult=false&language=ar-EG&page=1`);
    return (response.results || []).map((item, index): SearchResult => {
      const mediaType: MediaType = kind === 'tv' ? 'series' : 'movie';
      const title = item.title || item.name || item.original_title || item.original_name || '';
      const date = item.release_date || item.first_air_date || '';
      return {
        externalId: `${mediaType}:tmdb:${item.id}`,
        mediaType,
        title,
        creator: '',
        year: date ? Number(date.slice(0, 4)) || undefined : undefined,
        cover: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : '',
        genre: mediaType === 'movie' ? 'فيلم' : 'مسلسل',
        description: item.overview ? truncate(item.overview, 700) : undefined,
        source: 'tmdb',
        sourceUrl: `https://www.themoviedb.org/${kind}/${item.id}`,
        externalRating: item.vote_average,
        kindLabel: mediaType === 'movie' ? 'فيلم' : 'مسلسل',
        _score: titleScore(title, query) + Math.max(0, 5 - index) * 0.25,
      };
    }).filter((result) => result.title);
  }));
  return mergeResults(groups);
}

const GENRE_MAP: Record<string, string> = {
  Drama: 'دراما',
  Crime: 'جريمة',
  Thriller: 'إثارة',
  Action: 'أكشن',
  Adventure: 'مغامرة',
  'Science-Fiction': 'خيال علمي',
  Science: 'علوم',
  Fantasy: 'فانتازيا',
  Horror: 'رعب',
  Comedy: 'كوميديا',
  Animation: 'أنيميشن',
  Anime: 'أنمي',
  Mystery: 'غموض',
  Romance: 'رومانسي',
  History: 'تاريخ',
  Documentary: 'وثائقي',
  Family: 'عائلي',
  Children: 'أطفال',
  Music: 'موسيقى',
  Musical: 'موسيقي',
  War: 'حرب',
  Western: 'غرب أمريكي',
  Sports: 'رياضة',
  Medical: 'طبي',
  Legal: 'قانوني',
  Food: 'طعام',
  Nature: 'طبيعة',
  Supernatural: 'خارق للطبيعة',
  Espionage: 'تجسس',
  Travel: 'سفر',
  Adult: 'للكبار',
  'Talk Show': 'توك شو',
  'Game Show': 'مسابقات',
  Reality: 'واقعي',
  Lifestyle: 'لايف ستايل',
};

function mapGenre(genre: string): string {
  return GENRE_MAP[genre] || genre;
}

async function searchTvmazeForQuery(query: string): Promise<SearchResult[]> {
  const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`;
  const data = await fetchJson<Array<{ score?: number; show?: TvmazeShow }>>(url, 9000);
  if (!Array.isArray(data)) throw new ApiError('unknown', 'مقدرناش نجيب المسلسلات دلوقتي.');
  const results: SearchResult[] = [];

  data.forEach((entry, index) => {
    const show = entry.show;
    if (!show?.id || !show.name) return;
    const cover = show.image?.medium || show.image?.original || '';
    if (!cover) return;
    const tScore = titleScore(show.name, query);
    // TVMaze's fuzzy search returns odd matches ("Severance" → "La Rivière Espérance").
    // For Latin queries keep only shows whose title actually overlaps the query.
    if (!hasArabic(query) && tScore < 12) return;
    const genres = (show.genres || []).map(mapGenre);
    const yearMatch = show.premiered?.match(/\d{4}/);
    const creator = show.network?.name || show.webChannel?.name || '';
    const rawScore = tScore + 12 + (yearMatch ? 2 : 0);
    const rating = show.rating?.average ?? undefined;
    const score = rawScore + (rating ? rating * 1.1 : 0);

    results.push({
      externalId: `series:tvmaze:${show.id}`,
      mediaType: 'series',
      title: show.name,
      creator,
      year: yearMatch ? Number(yearMatch[0]) : undefined,
      cover,
      genre: genres[0] || 'مسلسل',
      genres: genres.length ? genres : ['مسلسل'],
      description: show.summary ? truncate(stripHtml(show.summary), 700) : undefined,
      source: 'tvmaze',
      sourceUrl: show.url,
      externalRating: rating,
      kindLabel: 'مسلسل',
      _score: score + Math.max(0, 5 - index) * 0.25,
    });
  });

  return results.sort((a, b) => (b._score || 0) - (a._score || 0)).slice(0, 40);
}

/** Queries TVMaze with the original query plus any known English/Arabic alias. */
async function searchTvmaze(query: string): Promise<SearchResult[]> {
  return fetchQueryVariants(query, searchTvmazeForQuery, 2);
}

async function searchScreenOnline(
  query: string,
  filter: ScreenFilter = 'all',
  opts: { fresh?: boolean } = {},
): Promise<SearchOutcome> {
  const q = query.trim();
  if (q.length < 2) return { results: [], sources: [], partial: false, source: 'online', isOffline: false };
  const key = `screen|${filter}|${normalizeTitleKey(q)}`;
  if (!opts.fresh) {
    const cached = cache.get(key);
    if (cached) return cached;
  }

  const jobs: Array<{ name: string; media: MediaType; run: () => Promise<SearchResult[]> }> = [];
  if (filter !== 'series') jobs.push({ name: 'Wikipedia', media: 'movie', run: () => searchWikiMovies(q) });
  if (filter !== 'movie') jobs.push({ name: 'TVMaze', media: 'series', run: () => searchTvmaze(q) });
  jobs.push({
    name: 'Wikidata',
    media: filter === 'series' ? 'series' : 'movie',
    run: () => fetchQueryVariants(q, (variant) => searchWikidata(variant, 'screen', filter), 2),
  });
  if (import.meta.env.VITE_TMDB_PROXY === '1') {
    jobs.push({
      name: 'TMDB',
      media: filter === 'movie' ? 'movie' : 'series',
      run: () => fetchQueryVariants(q, (variant) => searchTmdb(variant, filter), 2),
    });
  }

  const settled = await settleWithin(jobs.map((j) => j.run()), SEARCH_PROVIDER_DEADLINE_MS);
  const groups: SearchResult[][] = [];
  const sources: string[] = [];
  let rejected = 0;
  let firstError: unknown;

  settled.forEach((s, i) => {
    if (s?.status === 'fulfilled') {
      groups.push(s.value);
      sources.push(jobs[i].name);
    } else {
      rejected += 1;
      if (!firstError && s?.status === 'rejected') firstError = s.reason;
    }
  });

  if (sources.length === 0) {
    throw firstError instanceof Error ? firstError : new ApiError('network', 'مقدرناش نوصل لمصادر البحث دلوقتي.');
  }

  // Merge movies & series without cross-type duplicate checks (mediaType differs).
  const merged = mergeResults(groups);
  const outcome: SearchOutcome = { results: merged, sources, partial: rejected > 0, source: 'online', isOffline: false };
  cacheSet(key, outcome);
  return outcome;
}

export function searchScreen(query: string, filter: ScreenFilter = 'all', opts: { fresh?: boolean } = {}): Promise<SearchOutcome> {
  const types: MediaType[] = filter === 'movie' ? ['movie'] : filter === 'series' ? ['series'] : ['movie', 'series'];
  return runHybridSearch(query, types, () => searchScreenOnline(query, filter, opts), opts);
}

/** Search everything at once (used by the quick-search palette). */
export async function searchEverything(
  query: string,
  type: 'all' | 'book' | 'screen',
  screenFilter: ScreenFilter = 'all',
  opts: { fresh?: boolean } = {},
): Promise<SearchOutcome> {
  const q = query.trim();
  if (q.length < 2) return { results: [], sources: [], partial: false, source: 'seed', isOffline: false };

  const tasks: Array<Promise<SearchOutcome>> = [];
  if (type !== 'screen') tasks.push(searchBooks(q, opts));
  if (type !== 'book') tasks.push(searchScreen(q, screenFilter, opts));

  const settled = await Promise.allSettled(tasks);
  const results: SearchResult[] = [];
  const sources = new Set<string>();
  let rejected = 0;
  let fulfilled = 0;
  let subPartial = false;
  let firstError: unknown;
  let offlineCount = 0;
  let onlineCount = 0;
  let resolvedSource: SearchOutcome['source'] = 'seed';
  let errorReason: string | undefined;

  for (const s of settled) {
    if (s.status === 'fulfilled') {
      fulfilled += 1;
      results.push(...s.value.results);
      s.value.sources.forEach((name) => sources.add(name));
      if (s.value.partial) subPartial = true;
      if (s.value.isOffline) offlineCount += 1;
      else onlineCount += 1;
      if (s.value.source === 'online') resolvedSource = 'online';
      else if (s.value.source === 'cache' && resolvedSource === 'seed') resolvedSource = 'cache';
      if (!errorReason && s.value.errorReason) errorReason = s.value.errorReason;
    } else {
      rejected += 1;
      if (!firstError) firstError = s.reason;
    }
  }

  if (fulfilled === 0) {
    throw firstError instanceof Error ? firstError : new ApiError('network', 'مقدرناش نوصل لمصادر البحث دلوقتي.');
  }
  if (rejected > 0 && !errorReason) {
    errorReason = firstError instanceof Error ? firstError.message : undefined;
  }

  // Cross-provider curation: keeps sequels/editions, merges only duplicates,
  // and ranks with Arabic/alias-aware relevance.
  const curated = curateResults(results, q);
  const isOffline = onlineCount === 0 && offlineCount > 0;
  return {
    results: curated,
    sources: Array.from(sources),
    partial: rejected > 0 || subPartial,
    source: resolvedSource,
    isOffline,
    errorReason,
  };
}

/** Used by the "no results" state so users can jump straight to manual add. */
export function getSearchErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'حصلت مشكلة وإحنا بندور. جرّب تاني.';
}
