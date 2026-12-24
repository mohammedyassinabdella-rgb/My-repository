import type { LibraryItem } from '../types';
import { clamp } from './format';

export type LibrarySort = 'recent' | 'finished' | 'rating' | 'title' | 'progress';

/** Shared tracker ordering used by the Books and Screen shelves. */
export function sortLibraryItems(items: LibraryItem[], sort: LibrarySort): LibraryItem[] {
  return [...items].sort((a, b) => {
    if (sort === 'finished') return (b.finishedAt ?? 0) - (a.finishedAt ?? 0) || b.addedAt - a.addedAt;
    if (sort === 'rating') return b.rating - a.rating || b.addedAt - a.addedAt;
    if (sort === 'title') return a.title.localeCompare(b.title, 'ar');
    if (sort === 'progress') return b.progress - a.progress || b.addedAt - a.addedAt;
    return b.addedAt - a.addedAt;
  });
}

export function percentFromPages(pagesRead: number, pages: number): number {
  if (!pages || pages <= 0) return 0;
  return clamp(Math.round((clamp(pagesRead, 0, pages) / pages) * 100), 0, 100);
}

export function pagesFromPercent(pages: number, percent: number): number {
  if (!pages || pages <= 0) return 0;
  return clamp(Math.round((clamp(percent, 0, 100) / 100) * pages), 0, pages);
}

/**
 * Pages read for display/sorting. Old records only have `progress` (0-100),
 * so pages are derived from the percentage; newer records keep `pagesRead`.
 */
export function pagesReadOf(item: LibraryItem): number | undefined {
  if (!item.pages || item.pages <= 0) return undefined;
  if (item.status === 'done') return item.pages;
  const value = typeof item.pagesRead === 'number' && Number.isFinite(item.pagesRead)
    ? item.pagesRead
    : pagesFromPercent(item.pages, item.progress);
  return clamp(Math.round(value), 0, item.pages);
}

/**
 * Update a book by pages read. Reaching the last page marks it as done;
 * an already finished book is never downgraded by this action.
 */
export function withPagesRead(item: LibraryItem, page: number, now = Date.now()): LibraryItem {
  if (item.mediaType !== 'book' || !item.pages || item.pages <= 0) return item;
  if (item.status === 'done' || !Number.isFinite(page)) return item;
  const pagesRead = clamp(Math.round(page), 0, item.pages);
  if (pagesRead >= item.pages) {
    return {
      ...item,
      pagesRead: item.pages,
      progress: 100,
      status: 'done',
      startedAt: item.startedAt ?? now,
      finishedAt: item.finishedAt ?? now,
    };
  }
  return {
    ...item,
    pagesRead,
    progress: percentFromPages(pagesRead, item.pages),
    status: pagesRead > 0 ? 'in_progress' : item.status,
    startedAt: pagesRead > 0 ? (item.startedAt ?? now) : item.startedAt,
    finishedAt: undefined,
  };
}

/**
 * Update a series' current season/episode. A want item starts automatically
 * when tracking is entered; a finished series stays finished (metadata-only fix).
 */
export function withEpisodeProgress(
  item: LibraryItem,
  season: number,
  episode: number,
  now = Date.now(),
): LibraryItem {
  if (item.mediaType !== 'series') return item;
  const safeSeason = clamp(Math.round(Number.isFinite(season) ? season : 0), 0, 200);
  const safeEpisode = clamp(Math.round(Number.isFinite(episode) ? episode : 0), 0, 2000);
  const trackedEpisode = safeEpisode > 0;
  const trackedSeason = trackedEpisode ? Math.max(1, safeSeason) : safeSeason;
  if (!trackedSeason && !trackedEpisode) {
    return { ...item, currentSeason: undefined, currentEpisode: undefined };
  }
  const tracking = {
    currentSeason: trackedSeason > 0 ? trackedSeason : undefined,
    currentEpisode: trackedEpisode ? safeEpisode : undefined,
  };
  if (item.status === 'done') return { ...item, ...tracking };
  const starting = item.status === 'want';
  return {
    ...item,
    ...tracking,
    status: starting ? 'in_progress' : item.status,
    progress: starting && item.progress <= 0 ? 5 : item.progress,
    startedAt: item.startedAt ?? now,
    finishedAt: undefined,
  };
}

/** Compact episode marker, e.g. "م1 · ح4". */
export function episodeShortLabel(item: Pick<LibraryItem, 'currentSeason' | 'currentEpisode'>): string {
  const parts: string[] = [];
  if (item.currentSeason) parts.push(`م${item.currentSeason}`);
  if (item.currentEpisode) parts.push(`ح${item.currentEpisode}`);
  return parts.join(' · ');
}

/** Full episode marker, e.g. "الموسم 2 · الحلقة 5". */
export function episodeLabel(item: Pick<LibraryItem, 'currentSeason' | 'currentEpisode'>): string {
  const parts: string[] = [];
  if (item.currentSeason) parts.push(`الموسم ${item.currentSeason}`);
  if (item.currentEpisode) parts.push(`الحلقة ${item.currentEpisode}`);
  return parts.join(' · ');
}

/** Compact progress label used on cards (pages or episode marker). */
export function trackerShortProgress(item: LibraryItem): string {
  const pct = clamp(Math.round(item.progress || 0), 0, 100);
  if (item.mediaType === 'book') {
    const read = pagesReadOf(item);
    if (item.pages && read !== undefined) return `${read}/${item.pages} صفحة`;
    return `${pct}%`;
  }
  if (item.mediaType === 'series') {
    const episode = episodeShortLabel(item);
    if (episode) return pct > 0 && pct < 100 ? `${episode} · ${pct}%` : episode;
  }
  return `${pct}%`;
}

/** One-line progress label that prefers real page/episode positions. */
export function trackerProgressLabel(item: LibraryItem): string {
  const pct = clamp(Math.round(item.progress || 0), 0, 100);
  if (item.mediaType === 'book') {
    const read = pagesReadOf(item);
    if (item.pages && read !== undefined) return `${read} من ${item.pages} صفحة`;
    return `${pct}%`;
  }
  if (item.mediaType === 'series') {
    const episode = episodeLabel(item);
    if (episode) return pct > 0 ? `${episode} · ${pct}%` : episode;
    return `${pct}%`;
  }
  return `${pct}%`;
}

export type TrackerSectionKey = 'in_progress' | 'want' | 'done';

/** Canonical order for library status sections: active → wishlist → finished. */
export const TRACKER_SECTION_ORDER: readonly TrackerSectionKey[] = ['in_progress', 'want', 'done'];

/** Split an already-filtered, already-sorted list into clear status sections. */
export function groupByStatus(
  items: LibraryItem[],
): Array<{ status: TrackerSectionKey; items: LibraryItem[] }> {
  return TRACKER_SECTION_ORDER.map((status) => ({
    status,
    items: items.filter((item) => item.status === status),
  })).filter((section) => section.items.length > 0);
}
