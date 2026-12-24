import { describe, it, expect, vi } from 'vitest';
import { runHybridSearch } from '../src/lib/hybrid-search';
import { clearMemorySearchCache } from '../src/lib/search-cache';
import type { SearchOutcome, SearchResult } from '../src/types';

function onlineOutcome(results: SearchResult[], sources: string[], partial = false): SearchOutcome {
  return { results, sources, partial, source: 'online', isOffline: false };
}

function remoteResult(overrides: Partial<SearchResult> & Pick<SearchResult, 'title'>): SearchResult {
  return {
    externalId: `ext-${overrides.title}`,
    mediaType: 'book',
    creator: 'كاتب',
    cover: '',
    genre: 'عام',
    source: 'openlibrary',
    ...overrides,
  };
}

describe('hybrid search — online, cache and offline fallback', () => {
  it('returns an empty outcome for queries shorter than 2 characters without calling the network', async () => {
    const online = vi.fn(async () => onlineOutcome([], []));
    clearMemorySearchCache();

    const short = await runHybridSearch('a', ['book'], online);
    expect(short.results).toEqual([]);
    expect(short.isOffline).toBe(false);
    expect(online).not.toHaveBeenCalled();

    const empty = await runHybridSearch('   ', ['book'], online);
    expect(empty.results).toEqual([]);
    expect(online).not.toHaveBeenCalled();
  });

  it('falls back to the starter catalog offline, with Arabic normalization and without a network call', async () => {
    clearMemorySearchCache();
    const online = vi.fn(async () => onlineOutcome([], []));

    const outcome = await runHybridSearch('الخيميائي', ['book'], online, { forceOffline: true });

    expect(online).not.toHaveBeenCalled();
    expect(outcome.isOffline).toBe(true);
    expect(outcome.source).toBe('seed');
    expect(outcome.partial).toBe(false);
    expect(outcome.errorReason).toBeTruthy();
    expect(outcome.sources).toContain('الكتالوج المبدئي');
    expect(
      outcome.results.some((result) => result.source === 'seed' && result.title === 'The Alchemist'),
    ).toBe(true);
  });

  it('curates online results, persists them to IndexedDB, and serves them from cache when offline', async () => {
    clearMemorySearchCache();
    const online = vi.fn(async () =>
      onlineOutcome(
        [remoteResult({ title: 'Dune Messiah', creator: 'Frank Herbert', year: 1969, externalId: 'ol-messiah' })],
        ['Open Library'],
      ),
    );

    const onlineOutcomeResult = await runHybridSearch('Dune', ['book'], online);
    expect(onlineOutcomeResult.isOffline).toBe(false);
    expect(onlineOutcomeResult.source).toBe('online');
    expect(onlineOutcomeResult.sources).toContain('Open Library');
    expect(onlineOutcomeResult.sources).toContain('الكتالوج المبدئي');
    expect(onlineOutcomeResult.results.some((r) => r.title === 'Dune' && r.source === 'seed')).toBe(true);
    expect(onlineOutcomeResult.results.some((r) => r.title === 'Dune Messiah' && r.source === 'openlibrary')).toBe(true);

    // Wipe the in-memory layer so the next read must come from IndexedDB (fake-indexeddb).
    clearMemorySearchCache();
    const offline = await runHybridSearch('Dune', ['book'], online, { forceOffline: true });

    expect(online).toHaveBeenCalledTimes(1);
    expect(offline.isOffline).toBe(true);
    expect(offline.source).toBe('cache');
    expect(offline.sources).toContain('الذاكرة المحلية');
    expect(offline.sources).toContain('الكتالوج المبدئي');
    expect(offline.results.some((r) => r.title === 'Dune Messiah' && r.source === 'cache')).toBe(true);
    expect(offline.results.some((r) => r.title === 'Dune' && r.source === 'seed')).toBe(true);
  });

  it('keys the cache with Arabic normalization (diacritics and spelling variants share a cache entry)', async () => {
    clearMemorySearchCache();
    const online = vi.fn(async () =>
      onlineOutcome(
        [remoteResult({ title: 'الحرافيش', creator: 'نجيب محفوظ', year: 1977, externalId: 'ol-harafish' })],
        ['Open Library'],
      ),
    );

    const first = await runHybridSearch('الحرافيش', ['book'], online);
    expect(first.isOffline).toBe(false);
    expect(first.source).toBe('online');
    expect(first.results.some((r) => r.title === 'الحرافيش' && r.source === 'openlibrary')).toBe(true);

    clearMemorySearchCache();
    // Same normalized query with diacritics added → cache hit, no network.
    const offline = await runHybridSearch('الحَرافيش', ['book'], online, { forceOffline: true });
    expect(online).toHaveBeenCalledTimes(1);
    expect(offline.isOffline).toBe(true);
    expect(offline.source).toBe('cache');
    expect(offline.results.some((r) => r.title === 'الحرافيش' && r.source === 'cache')).toBe(true);
  });

  it('retries twice and falls back to cache + seed when every online attempt fails', async () => {
    clearMemorySearchCache();
    const query = 'Zzz Remote Only Title';

    // Seed the cache with a successful online run (remote-only title, not in the starter catalog).
    const seedOnline = vi.fn(async () =>
      onlineOutcome(
        [remoteResult({ title: query, creator: 'Remote Author', externalId: 'remote-1', description: 'cached' })],
        ['Open Library'],
      ),
    );
    const seeded = await runHybridSearch(query, ['book'], seedOnline);
    expect(seeded.results.some((r) => r.externalId === 'remote-1')).toBe(true);
    clearMemorySearchCache();

    // Now every online attempt fails: two attempts, then cached results + offline banner reason.
    const failingOnline = vi.fn(async (): Promise<SearchOutcome> => {
      throw new Error('المصادر وقعت');
    });
    const degraded = await runHybridSearch(query, ['book'], failingOnline);

    expect(failingOnline).toHaveBeenCalledTimes(2);
    expect(degraded.isOffline).toBe(true);
    expect(degraded.partial).toBe(true);
    expect(degraded.source).toBe('cache');
    expect(degraded.errorReason).toBe('المصادر وقعت');
    expect(degraded.sources).toContain('الذاكرة المحلية');
    expect(degraded.results.some((r) => r.externalId === 'remote-1' && r.source === 'cache')).toBe(true);
  });

  it('falls back to a seed-only offline outcome when there is no cache and the network fails', async () => {
    clearMemorySearchCache();
    const failingOnline = vi.fn(async (): Promise<SearchOutcome> => {
      throw new Error('offline');
    });

    const outcome = await runHybridSearch('Qqq No Cache At All', ['movie'], failingOnline);

    expect(failingOnline).toHaveBeenCalledTimes(2);
    expect(outcome.isOffline).toBe(true);
    expect(outcome.partial).toBe(true);
    expect(outcome.source).toBe('seed');
    expect(outcome.results).toEqual([]);
    expect(outcome.sources).toEqual([]);
    expect(outcome.errorReason).toBe('offline');
  });
});
