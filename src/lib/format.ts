import type { ItemStatus, LibraryItem, MediaType } from '../types';
import { normalizeQuery } from './search-normalization';
import { analyzeTitle } from './search-curation';

export const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const AR_DAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

export function formatDecimal(n: number, digits = 1): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatDate(ts: number, withYear = true): string {
  const d = new Date(ts);
  const base = `${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

export function formatFullToday(date = new Date()): string {
  return `${AR_DAYS[date.getDay()]}، ${date.getDate()} ${AR_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function startOfDay(ts: number | Date): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function relativeTime(ts: number, now = Date.now()): string {
  const diffDays = Math.round((startOfDay(now) - startOfDay(ts)) / 86400000);
  if (diffDays <= 0) return 'النهاردة';
  if (diffDays === 1) return 'امبارح';
  if (diffDays === 2) return 'من يومين';
  if (diffDays <= 10) return `من ${diffDays} أيام`;
  if (diffDays < 30) return `من ${Math.round(diffDays / 7)} أسابيع`;
  if (diffDays < 60) return 'من شهر';
  if (diffDays < 365) return `من ${Math.round(diffDays / 30)} شهور`;
  return `من ${Math.round(diffDays / 365)} سنة`;
}

export function formatMinutes(minutes?: number): string {
  if (!minutes || minutes <= 0) return '—';
  if (minutes < 60) return `${Math.round(minutes)} دقيقة`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}س ${m}د` : `${h} ساعة`;
}

export function formatHours(minutes: number): string {
  const h = minutes / 60;
  if (h >= 100) return formatNumber(h);
  return formatDecimal(h, h >= 10 ? 0 : 1).replace(/\.0$/, '');
}

export function mediaLabel(mediaType: MediaType): string {
  if (mediaType === 'book') return 'كتاب';
  if (mediaType === 'movie') return 'فيلم';
  return 'مسلسل';
}

export function badgeLabel(item: Pick<LibraryItem, 'mediaType' | 'genre'>): string {
  if (item.mediaType === 'book') return item.genre === 'كتاب' ? 'كتاب' : item.genre;
  return item.mediaType === 'movie' ? 'فيلم' : 'مسلسل';
}

export function statusLabel(mediaType: MediaType, status: ItemStatus): string {
  if (mediaType === 'book') {
    if (status === 'want') return 'قائمة القراءة';
    if (status === 'in_progress') return 'أقرأه حاليًا';
    return 'قرأته';
  }
  if (status === 'want') return 'قائمة المشاهدة';
  if (status === 'in_progress') return mediaType === 'series' ? 'بتفرج عليه' : 'بشاهده حاليًا';
  return 'شاهدته';
}

export function doneButtonLabel(mediaType: MediaType): string {
  return mediaType === 'book' ? 'قرأته' : 'شاهدته';
}

export function doneImperative(mediaType: MediaType): string {
  return mediaType === 'book' ? 'علّمه كمقروء' : 'علّمه كمُشاهد';
}

export function wantLabel(mediaType: MediaType): string {
  return mediaType === 'book' ? 'أضف لقائمة القراءة' : 'أضف لقائمة المشاهدة';
}

export function sourceLabel(source: string): string {
  switch (source) {
    case 'openlibrary':
      return 'Open Library';
    case 'googlebooks':
      return 'Google Books';
    case 'internetarchive':
      return 'Internet Archive';
    case 'wikidata':
      return 'Wikidata';
    case 'wikipedia':
      return 'Wikipedia';
    case 'tvmaze':
      return 'TVMaze';
    case 'tmdb':
      return 'TMDB';
    case 'manual':
      return 'إضافة يدوية';
    case 'cache':
      return 'الذاكرة المحلية';
    case 'seed':
      return 'مكتبة حكاية';
    default:
      return source;
  }
}

/** Lowercase, strip diacritics/tatweel, unify Arabic letters, collapse spaces. */
export function normalizeLoose(input: string): string {
  return normalizeQuery(input);
}

/** Normalized work title used to compare two entries in the library. */
export function normalizeTitle(input: string): string {
  // Keeps part/volume/season markers (and edition-agnostic base titles) so
  // sequels never collapse into one work while editions of a book do.
  const work = analyzeTitle(input).workKey;
  const cleaned = work
    .split(' ')
    .filter((token) => token && token !== 'the' && token !== 'a' && token !== 'an')
    .map((token) => (token.startsWith('ال') && token.length >= 5 ? token.slice(2) : token))
    .join(' ')
    .trim();
  return cleaned || work;
}

const CREATOR_STOP = new Set(['and', 'the', 'of', 'bin', 'ibn', 'al', 'el', 'dr', 'mr', 'ms']);

export function creatorMatches(a?: string, b?: string): boolean {
  if (!a || !b) return true;
  const at = normalizeLoose(a)
    .split(' ')
    .filter((t) => t.length > 1 && !CREATOR_STOP.has(t));
  const bt = normalizeLoose(b)
    .split(' ')
    .filter((t) => t.length > 1 && !CREATOR_STOP.has(t));
  if (at.length === 0 || bt.length === 0) return true;
  return at.some((t) => bt.includes(t));
}

interface WorkLike {
  mediaType: MediaType;
  title: string;
  creator?: string;
  year?: number;
}

/** Decide whether two entries describe the same book / movie / series. */
export function isSameWork(a: WorkLike, b: WorkLike): boolean {
  if (a.mediaType !== b.mediaType) return false;
  if (normalizeTitle(a.title) !== normalizeTitle(b.title)) return false;
  if (a.mediaType === 'book' && !creatorMatches(a.creator, b.creator)) return false;
  if (a.mediaType !== 'book' && a.year && b.year && Math.abs(a.year - b.year) > 1) return false;
  return true;
}

export function findMatch<T extends WorkLike>(items: T[], target: WorkLike): T | undefined {
  return items.find((item) => isSameWork(item, target));
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1) : 'ح';
}

export function greetingForHour(hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return 'صباح الخير';
  if (hour >= 12 && hour < 18) return 'مساء الخير';
  if (hour >= 18 && hour < 23) return 'مساء الحكايات';
  return 'سهران مع الحكايات؟';
}
