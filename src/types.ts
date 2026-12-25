export type MediaType = 'book' | 'movie' | 'series';

export type ItemStatus = 'want' | 'in_progress' | 'done';

export type DataSource = 'seed' | 'manual' | 'cache' | 'openlibrary' | 'googlebooks' | 'internetarchive' | 'wikidata' | 'wikipedia' | 'tvmaze' | 'tmdb';

export interface LibraryItem {
  id: string;
  mediaType: MediaType;
  title: string;
  creator: string;
  year?: number;
  cover: string;
  coverSourceUrl?: string;
  genre: string;
  genres?: string[];
  description?: string;
  pages?: number;
  /** Optional exact reading position; old records may only have `progress`. */
  pagesRead?: number;
  totalMinutes?: number;
  /** Series tracking (optional, backward-compatible with older library records). */
  currentSeason?: number;
  currentEpisode?: number;
  totalSeasons?: number;
  totalEpisodes?: number;
  progress: number;
  status: ItemStatus;
  rating: number;
  favorite: boolean;
  notes?: string;
  source: DataSource;
  sourceUrl?: string;
  addedAt: number;
  startedAt?: number;
  finishedAt?: number;
}

export interface ActivityEntry {
  id: string;
  itemId: string;
  kind: 'done' | 'started' | 'added' | 'favorite' | 'progress';
  title: string;
  cover: string;
  mediaType: MediaType;
  at: number;
}

export interface LibraryState {
  version: 1;
  items: LibraryItem[];
  activity: ActivityEntry[];
  profile: {
    name: string;
  };
  monthlyGoal: number;
  theme: 'dark' | 'light';
  createdAt: number;
}

/** A normalized result coming from an online source, before it is added to the library. */
export interface SearchResult {
  externalId: string;
  mediaType: MediaType;
  title: string;
  creator: string;
  year?: number;
  cover: string;
  coverSourceUrl?: string;
  genre: string;
  genres?: string[];
  description?: string;
  pages?: number;
  totalMinutes?: number;
  totalSeasons?: number;
  totalEpisodes?: number;
  source: DataSource;
  sourceUrl?: string;
  /** Rating coming from the external source, out of 10 (for display only). */
  externalRating?: number;
  /** Extra label shown on result cards, e.g. "فيلم" / "مسلسل" */
  kindLabel?: string;
  /** Internal relevance score used for sorting. */
  _score?: number;
}

export interface SearchOutcome {
  results: SearchResult[];
  /** Human readable names of sources that answered successfully. */
  sources: string[];
  /** True when at least one source failed (but results may still be available). */
  partial: boolean;
  source: 'cache' | 'seed' | 'online' | 'manual';
  isOffline: boolean;
  errorReason?: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: 'sparkles' | 'book' | 'clapper' | 'flame' | 'trophy' | 'star';
  unlocked: boolean;
  progress: number;
  target: number;
}

export type Route = 'showcase' | 'overview' | 'books' | 'screen';
