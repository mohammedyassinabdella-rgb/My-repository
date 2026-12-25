import type {
  ActivityEntry,
  DataSource,
  ItemStatus,
  LibraryItem,
  LibraryState,
  MediaType,
} from '../types';
import { normalizeQuery } from './search-normalization';
import { isSameWork } from './format';

/* -------------------------------------------------------------------------- */
/*                              Storage scoping                               */
/* -------------------------------------------------------------------------- */

export type LibraryOwner = { kind: 'guest' } | { kind: 'user'; userId: string };

export const GUEST_OWNER: LibraryOwner = { kind: 'guest' };

export function userOwner(userId: string): LibraryOwner {
  return { kind: 'user', userId };
}

/** Stable, storage-safe owner key: "guest" or "user:<encoded id>". */
export function ownerKey(owner: LibraryOwner): string {
  return owner.kind === 'guest' ? 'guest' : `user:${encodeURIComponent(owner.userId)}`;
}

/** Legacy global key from versions before accounts existed. */
export const LEGACY_STORAGE_KEY = 'hekaya:library:v1';
export const LEGACY_MIGRATED_KEY = 'hekaya:legacy-library-migrated:v1';
export const LEGACY_RECENT_KEY = 'hekaya:quicksearch:recent:v1';

/** Every owner (guest draft or account) gets its own namespaced slot. */
export function libraryStorageKey(owner: LibraryOwner): string {
  return `hekaya:${ownerKey(owner)}:library:v1`;
}

export function quickSearchRecentKey(owner: LibraryOwner): string {
  return `hekaya:${ownerKey(owner)}:quicksearch:recent:v1`;
}

/* -------------------------------------------------------------------------- */
/*                               Sanitization                                 */
/* -------------------------------------------------------------------------- */

const MEDIA_TYPES = new Set<MediaType>(['book', 'movie', 'series']);
const ITEM_STATUSES = new Set<ItemStatus>(['want', 'in_progress', 'done']);
const DATA_SOURCES = new Set<DataSource>([
  'seed',
  'manual',
  'cache',
  'openlibrary',
  'googlebooks',
  'internetarchive',
  'wikidata',
  'wikipedia',
  'tvmaze',
  'tmdb',
]);
const ACTIVITY_KINDS = new Set<ActivityEntry['kind']>(['done', 'started', 'added', 'favorite', 'progress']);
const MAX_ITEMS = 5_000;
const MAX_ACTIVITY = 500;
const MAX_IMPORT_BYTES = 5_000_000;
const DEFAULT_PROFILE_NAME = 'مكتبتي';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function boundedNumber(value: unknown, min: number, max: number): number | undefined {
  const n = finiteNumber(value);
  if (n === undefined) return undefined;
  return Math.min(max, Math.max(min, n));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = finiteNumber(value);
  if (n === undefined) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizeItem(raw: unknown): LibraryItem | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 180);
  const title = cleanText(raw.title, 300);
  if (!id || !title) return null;
  const mediaType = MEDIA_TYPES.has(raw.mediaType as MediaType) ? (raw.mediaType as MediaType) : null;
  if (!mediaType) return null;

  const fallbackStatus: ItemStatus = 'want';
  const status = ITEM_STATUSES.has(raw.status as ItemStatus) ? (raw.status as ItemStatus) : fallbackStatus;
  const source = DATA_SOURCES.has(raw.source as DataSource) ? (raw.source as DataSource) : 'manual';
  const fallbackGenre = mediaType === 'book' ? 'كتاب' : mediaType === 'movie' ? 'فيلم' : 'مسلسل';
  const progress = status === 'done' ? 100 : clampInt(raw.progress, 0, 100, 0);
  const genres = Array.isArray(raw.genres)
    ? raw.genres
        .map((genre) => cleanText(genre, 60))
        .filter(Boolean)
        .slice(0, 8)
    : undefined;

  const pages = boundedNumber(raw.pages, 1, 20_000);
  // Newer tracker fields are optional: old records only have `progress` and
  // still load unchanged; invalid/out-of-range values are dropped or clamped.
  const pagesRead =
    mediaType === 'book' && pages
      ? (() => {
          const n = finiteNumber(raw.pagesRead);
          return n === undefined ? undefined : Math.min(pages, Math.max(0, Math.round(n)));
        })()
      : undefined;
  const totalSeasons = mediaType === 'series' ? boundedNumber(raw.totalSeasons, 1, 200) : undefined;
  const totalEpisodes = mediaType === 'series' ? boundedNumber(raw.totalEpisodes, 1, 5_000) : undefined;
  const rawSeason = mediaType === 'series' ? finiteNumber(raw.currentSeason) : undefined;
  const rawEpisode = mediaType === 'series' ? finiteNumber(raw.currentEpisode) : undefined;
  const hasEpisode = rawEpisode !== undefined && rawEpisode > 0;
  const currentEpisode = hasEpisode ? Math.min(totalEpisodes ?? 5_000, Math.max(1, Math.round(rawEpisode))) : undefined;
  const seasonCandidate = rawSeason !== undefined && rawSeason > 0 ? Math.round(rawSeason) : hasEpisode ? 1 : undefined;
  const currentSeason =
    seasonCandidate !== undefined ? Math.min(totalSeasons ?? 200, Math.max(1, seasonCandidate)) : undefined;

  const item: LibraryItem = {
    id,
    mediaType,
    title,
    creator: cleanText(raw.creator, 160) || 'غير معروف',
    year: boundedNumber(raw.year, 1, 3000),
    cover: cleanText(raw.cover, 2048),
    coverSourceUrl: cleanText(raw.coverSourceUrl, 2048) || undefined,
    genre: cleanText(raw.genre, 80) || fallbackGenre,
    genres: genres && genres.length > 0 ? genres : undefined,
    description: cleanText(raw.description, 2000) || undefined,
    pages,
    pagesRead,
    totalMinutes: boundedNumber(raw.totalMinutes, 1, 1_000_000),
    currentSeason,
    currentEpisode,
    totalSeasons,
    totalEpisodes,
    progress,
    status,
    rating: clampInt(raw.rating, 0, 5, 0),
    favorite: raw.favorite === true,
    notes: cleanText(raw.notes, 4000) || undefined,
    source,
    sourceUrl: cleanText(raw.sourceUrl, 2048) || undefined,
    addedAt: finiteNumber(raw.addedAt) ?? Date.now(),
    startedAt: finiteNumber(raw.startedAt),
    finishedAt: finiteNumber(raw.finishedAt),
  };
  return item;
}

function sanitizeActivityEntry(raw: unknown, validItemIds: Set<string>): ActivityEntry | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 180);
  const itemId = cleanText(raw.itemId, 180);
  const mediaType = MEDIA_TYPES.has(raw.mediaType as MediaType) ? (raw.mediaType as MediaType) : null;
  const kind = ACTIVITY_KINDS.has(raw.kind as ActivityEntry['kind']) ? (raw.kind as ActivityEntry['kind']) : null;
  const title = cleanText(raw.title, 300);
  const at = finiteNumber(raw.at);
  if (!id || !itemId || !mediaType || !kind || !title || at === undefined) return null;
  if (!validItemIds.has(itemId)) return null;
  return { id, itemId, kind, title, cover: cleanText(raw.cover, 2048), mediaType, at };
}

/**
 * Validate + normalize a persisted/imported library without dropping any
 * legitimate items (including `source: 'seed'` items added from the catalog).
 */
export function sanitizeState(raw: unknown): LibraryState | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.items) || !Array.isArray(raw.activity)) return null;

  const items: LibraryItem[] = [];
  const seenIds = new Set<string>();
  for (const candidate of raw.items) {
    if (items.length >= MAX_ITEMS) break;
    const item = sanitizeItem(candidate);
    if (!item || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    items.push(item);
  }

  const validIds = new Set(items.map((item) => item.id));
  const activity: ActivityEntry[] = [];
  const seenActivity = new Set<string>();
  for (const candidate of raw.activity) {
    if (activity.length >= MAX_ACTIVITY) break;
    const entry = sanitizeActivityEntry(candidate, validIds);
    if (!entry || seenActivity.has(entry.id)) continue;
    seenActivity.add(entry.id);
    activity.push(entry);
  }
  activity.sort((a, b) => b.at - a.at);

  const profileName = cleanText(isRecord(raw.profile) ? raw.profile.name : undefined, 30) || DEFAULT_PROFILE_NAME;
  const theme = raw.theme === 'light' ? 'light' : 'dark';
  const monthlyGoal = clampInt(raw.monthlyGoal, 1, 200, 8);

  return {
    version: 1,
    items,
    activity,
    profile: { name: profileName },
    monthlyGoal,
    theme,
    createdAt: finiteNumber(raw.createdAt) ?? Date.now(),
  };
}

/** Fresh, empty library (new guest draft / newly created account). */
export function createFreshState(profileName = DEFAULT_PROFILE_NAME): LibraryState {
  return {
    version: 1,
    items: [],
    activity: [],
    profile: { name: profileName || DEFAULT_PROFILE_NAME },
    monthlyGoal: 8,
    theme: 'dark',
    createdAt: Date.now(),
  };
}

export function isDefaultProfileName(name: string | undefined): boolean {
  const clean = (name ?? '').trim();
  return !clean || clean === DEFAULT_PROFILE_NAME || clean === 'صديق حكاية';
}

/* -------------------------------------------------------------------------- */
/*                        Load / save / legacy migration                      */
/* -------------------------------------------------------------------------- */

function readOwnerState(owner: LibraryOwner): LibraryState | null {
  try {
    const raw = localStorage.getItem(libraryStorageKey(owner));
    if (!raw) return null;
    return sanitizeState(parseJson(raw));
  } catch {
    return null;
  }
}

/**
 * Old versions stored one global library. Copy it once into the guest draft
 * so the existing data is preserved; accounts start from their own slot.
 */
function migrateLegacyLibraryToGuest(): void {
  try {
    if (localStorage.getItem(libraryStorageKey(GUEST_OWNER))) return;
    if (localStorage.getItem(LEGACY_MIGRATED_KEY) === '1') return;
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) {
      localStorage.setItem(LEGACY_MIGRATED_KEY, '1');
      return;
    }
    const migrated = sanitizeState(parseJson(legacyRaw));
    if (!migrated) return;
    localStorage.setItem(libraryStorageKey(GUEST_OWNER), JSON.stringify(migrated));
    localStorage.setItem(LEGACY_MIGRATED_KEY, '1');
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Storage unavailable — the app keeps working in memory.
  }
}

export function loadState(owner: LibraryOwner): LibraryState | null {
  if (owner.kind === 'guest') migrateLegacyLibraryToGuest();
  return readOwnerState(owner);
}

export function saveState(owner: LibraryOwner, state: LibraryState): void {
  try {
    localStorage.setItem(libraryStorageKey(owner), JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode) — the app still works in memory.
  }
}

export function clearOwnerState(owner: LibraryOwner): void {
  try {
    localStorage.removeItem(libraryStorageKey(owner));
  } catch {
    // ignore
  }
}

export function getInitialState(owner: LibraryOwner): LibraryState {
  return loadState(owner) ?? createFreshState();
}

/** Remove the temporary guest draft once it has been merged into an account. */
export function clearGuestDraft(): void {
  clearOwnerState(GUEST_OWNER);
  try {
    // Never let a stale legacy copy resurrect the guest draft later.
    localStorage.setItem(LEGACY_MIGRATED_KEY, '1');
  } catch {
    // ignore
  }
}

/* -------------------------------------------------------------------------- */
/*                          Guest → account merge                             */
/* -------------------------------------------------------------------------- */

export interface GuestMergeResult {
  state: LibraryState;
  addedItems: number;
  skippedItems: number;
  addedActivity: number;
}

function cloneItem(item: LibraryItem): LibraryItem {
  return { ...item, genres: item.genres ? [...item.genres] : undefined };
}

/**
 * Merge the guest draft into an account state.
 * Account data always wins: guest entries that already exist in the account
 * (same id or same work, via `isSameWork`) are skipped, never overwritten.
 * Only non-conflicting guest items and their activity entries are appended.
 */
export function mergeGuestIntoAccount(account: LibraryState, guest: LibraryState): GuestMergeResult {
  const items = account.items.map(cloneItem);
  const existingIds = new Set(items.map((item) => item.id));
  const addedGuestItemIds = new Set<string>();
  let addedItems = 0;
  let skippedItems = 0;

  for (const guestItem of guest.items) {
    const conflicts =
      existingIds.has(guestItem.id) || items.some((existing) => isSameWork(existing, guestItem));
    if (conflicts) {
      skippedItems += 1;
      continue;
    }
    const clone = cloneItem(guestItem);
    items.push(clone);
    existingIds.add(clone.id);
    addedGuestItemIds.add(clone.id);
    addedItems += 1;
  }

  const activity = account.activity.map((entry) => ({ ...entry }));
  const seenActivityIds = new Set(activity.map((entry) => entry.id));
  let addedActivity = 0;
  for (const entry of guest.activity) {
    if (!addedGuestItemIds.has(entry.itemId) || seenActivityIds.has(entry.id)) continue;
    activity.push({ ...entry });
    seenActivityIds.add(entry.id);
    addedActivity += 1;
  }
  activity.sort((a, b) => b.at - a.at);
  if (activity.length > MAX_ACTIVITY) activity.length = MAX_ACTIVITY;

  return {
    state: { ...account, items, activity },
    addedItems,
    skippedItems,
    addedActivity,
  };
}

/* -------------------------------------------------------------------------- */
/*                              Import / export                               */
/* -------------------------------------------------------------------------- */

export function parseImportedState(raw: string): LibraryState | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_IMPORT_BYTES) return null;
  return sanitizeState(parseJson(raw));
}

/* -------------------------------------------------------------------------- */
/*                        Owner-scoped quick-search recents                   */
/* -------------------------------------------------------------------------- */

function parseRecentList(raw: string | null): string[] {
  if (!raw) return [];
  const parsed = parseJson(raw);
  if (!Array.isArray(parsed)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const value of parsed) {
    if (typeof value !== 'string') continue;
    const clean = value.trim().slice(0, 120);
    const key = normalizeQuery(clean);
    if (clean.length < 2 || !key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 6) break;
  }
  return result;
}

/**
 * Owner-key variants (the context exposes the stable key string, e.g.
 * "guest" or "user:u-abc"). Same storage slot as `loadRecentSearches`.
 */
export function loadRecentSearchesByOwnerKey(ownerKey: string): string[] {
  try {
    const key = `hekaya:${ownerKey}:quicksearch:recent:v1`;
    const scopedRaw = localStorage.getItem(key);
    if (scopedRaw !== null) return parseRecentList(scopedRaw);
    if (ownerKey === 'guest') {
      const legacyRaw = localStorage.getItem(LEGACY_RECENT_KEY);
      if (legacyRaw !== null) {
        const migrated = parseRecentList(legacyRaw);
        localStorage.setItem(key, JSON.stringify(migrated));
        localStorage.removeItem(LEGACY_RECENT_KEY);
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveRecentSearchesByOwnerKey(ownerKey: string, list: string[]): void {
  try {
    const clean = parseRecentList(JSON.stringify(list));
    localStorage.setItem(`hekaya:${ownerKey}:quicksearch:recent:v1`, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

export function loadRecentSearches(owner: LibraryOwner): string[] {
  return loadRecentSearchesByOwnerKey(ownerKey(owner));
}

export function saveRecentSearches(owner: LibraryOwner, list: string[]): void {
  saveRecentSearchesByOwnerKey(ownerKey(owner), list);
}
