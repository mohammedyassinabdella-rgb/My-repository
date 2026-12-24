import starterCatalog from '../data/starter-catalog.json';
import type { MediaType, SearchOutcome, SearchResult } from '../types';
import { normalizeQuery, queryMatches } from './search-normalization';
import { curateResults, rankResults } from './search-curation';
import { readSearchCache, writeSearchCache } from './search-cache';

interface StarterItem {
  id: string; mediaType: MediaType; title: string; creator: string; year?: number;
  cover: string; genre: string; description?: string; pages?: number; totalMinutes?: number;
}
const CATALOG = starterCatalog as StarterItem[];

const LOCAL_LABEL = 'الكتالوج المبدئي';
const CACHE_LABEL = 'الذاكرة المحلية';

export function searchStarterCatalog(query: string, types: MediaType[] = ['book', 'movie', 'series']): SearchResult[] {
  const matches = CATALOG.filter((item) =>
    types.includes(item.mediaType) && queryMatches(`${item.title} ${item.creator} ${item.description || ''}`, query),
  );
  const results: SearchResult[] = matches.map((item) => ({
    externalId: item.id,
    mediaType: item.mediaType,
    title: item.title,
    creator: item.creator,
    year: item.year,
    cover: item.cover,
    genre: item.genre,
    description: item.description,
    pages: item.pages,
    totalMinutes: item.totalMinutes,
    source: 'seed',
    kindLabel: item.mediaType === 'book' ? 'كتاب' : item.mediaType === 'movie' ? 'فيلم' : 'مسلسل',
  }));
  return rankResults(results, query);
}

function offlineOutcome(
  results: SearchResult[],
  cachedCount: number,
  localCount: number,
  options: { partial: boolean; errorReason?: string },
): SearchOutcome {
  const sources: string[] = [];
  if (cachedCount > 0) sources.push(CACHE_LABEL);
  if (localCount > 0) sources.push(LOCAL_LABEL);
  return {
    results,
    sources,
    partial: options.partial,
    source: cachedCount > 0 ? 'cache' : 'seed',
    isOffline: true,
    errorReason: options.errorReason,
  };
}

export async function runHybridSearch(
  query: string,
  types: MediaType[],
  onlineSearch: () => Promise<SearchOutcome>,
  options: { forceOffline?: boolean; fresh?: boolean } = {},
): Promise<SearchOutcome> {
  const q = query.trim();
  if (q.length < 2) {
    return { results: [], sources: [], partial: false, source: 'seed', isOffline: options.forceOffline ?? false };
  }
  const key = `${types.slice().sort().join(',')}:${normalizeQuery(q)}`;
  const cached = options.fresh ? null : await readSearchCache(key);
  const local = searchStarterCatalog(q, types);
  const cachedResults: SearchResult[] = cached
    ? cached.results
        .filter((result) => types.includes(result.mediaType))
        .map((result) => ({ ...result, source: 'cache' as const }))
    : [];
  const offlineResults = curateResults([...cachedResults, ...local], q);

  const offline = options.forceOffline ?? (typeof navigator !== 'undefined' && navigator.onLine === false);
  if (offline) {
    return offlineOutcome(offlineResults, cachedResults.length, local.length, {
      partial: false,
      errorReason: 'أنت غير متصل بالإنترنت. تظهر النتائج المحفوظة والكتالوج المبدئي.',
    });
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const remote = await onlineSearch();
      // Curation merges only the same edition/version. Sequels, parts, seasons,
      // editions and remakes are all preserved; ranking is Arabic-aware.
      const results = curateResults([...remote.results, ...cachedResults, ...local], q);
      const hasOnline =
        remote.results.some((result) => result.source !== 'cache' && result.source !== 'seed') ||
        remote.sources.length > 0;
      const hasCache = results.some((result) => result.source === 'cache');
      const sources = new Set<string>(remote.sources);
      if (results.some((result) => result.source === 'seed') && local.length > 0) sources.add(LOCAL_LABEL);
      if (hasCache) sources.add(CACHE_LABEL);
      const outcome: SearchOutcome = {
        results,
        sources: Array.from(sources),
        partial: remote.partial,
        source: hasOnline ? 'online' : hasCache ? 'cache' : 'seed',
        isOffline: false,
      };
      // Cache only provider results — the starter catalog is always available
      // locally, so re-adding it to cache would mislabel seed entries as cached.
      const cacheable = outcome.results.filter((result) => result.source !== 'seed');
      if (cacheable.length > 0) await writeSearchCache(key, { ...outcome, results: cacheable });
      return outcome;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return offlineOutcome(offlineResults, cachedResults.length, local.length, {
    partial: true,
    errorReason: lastError instanceof Error ? lastError.message : 'تعذّر الاتصال بمصادر البحث.',
  });
}
