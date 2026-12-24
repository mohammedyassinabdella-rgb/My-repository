import type { Achievement, ActivityEntry, LibraryItem, LibraryState } from '../types';
import { AR_MONTHS, clamp, startOfDay } from './format';
import { pagesReadOf } from './tracker';

export interface LibraryStats {
  total: number;
  doneBooks: number;
  doneMovies: number;
  doneSeries: number;
  doneScreen: number;
  activeBooks: number;
  activeScreen: number;
  wantBooks: number;
  wantScreen: number;
  inProgress: number;
  want: number;
  favorites: number;
  ratedCount: number;
  avgRating: number;
  pagesRead: number;
  totalPages: number;
  minutesWatched: number;
  totalMinutes: number;
  hoursWatched: number;
}

export function itemProgressFactor(item: LibraryItem): number {
  if (item.status === 'done') return 1;
  if (item.status === 'want') return 0;
  return clamp(item.progress, 0, 100) / 100;
}

export function estimateMinutes(item: LibraryItem): number {
  if (item.totalMinutes && item.totalMinutes > 0) return item.totalMinutes;
  if (item.mediaType === 'movie') return 110;
  if (item.mediaType === 'series') return 8 * 45;
  return 0;
}

export function getStats(items: LibraryItem[]): LibraryStats {
  const doneBooks = items.filter((i) => i.mediaType === 'book' && i.status === 'done').length;
  const doneMovies = items.filter((i) => i.mediaType === 'movie' && i.status === 'done').length;
  const doneSeries = items.filter((i) => i.mediaType === 'series' && i.status === 'done').length;
  const rated = items.filter((i) => i.rating > 0);
  const bookItems = items.filter((i) => i.mediaType === 'book');
  const screenItems = items.filter((i) => i.mediaType !== 'book');
  // Exact pages read when tracked; legacy records only have a percentage.
  const pagesRead = bookItems.reduce((sum, i) => {
    if (i.status === 'done') return sum + (i.pages || 0);
    if (i.status !== 'in_progress') return sum;
    return sum + (pagesReadOf(i) ?? 0);
  }, 0);
  const totalPages = bookItems.reduce((sum, i) => sum + (i.pages || 0), 0);
  const minutesWatched = screenItems.reduce((sum, i) => sum + estimateMinutes(i) * itemProgressFactor(i), 0);
  const totalMinutes = screenItems.reduce((sum, i) => sum + estimateMinutes(i), 0);

  return {
    total: items.length,
    doneBooks,
    doneMovies,
    doneSeries,
    doneScreen: doneMovies + doneSeries,
    activeBooks: bookItems.filter((i) => i.status === 'in_progress').length,
    activeScreen: screenItems.filter((i) => i.status === 'in_progress').length,
    wantBooks: bookItems.filter((i) => i.status === 'want').length,
    wantScreen: screenItems.filter((i) => i.status === 'want').length,
    inProgress: items.filter((i) => i.status === 'in_progress').length,
    want: items.filter((i) => i.status === 'want').length,
    favorites: items.filter((i) => i.favorite).length,
    ratedCount: rated.length,
    avgRating: rated.length ? rated.reduce((s, i) => s + i.rating, 0) / rated.length : 0,
    pagesRead,
    totalPages,
    minutesWatched,
    totalMinutes,
    hoursWatched: minutesWatched / 60,
  };
}

export interface GoalProgress {
  monthName: string;
  doneThisMonth: number;
  booksDone: number;
  screenDone: number;
  goal: number;
  percent: number;
  remaining: number;
  daysLeft: number;
  monthDoneIds: string[];
}

export function getGoalProgress(items: LibraryItem[], goal: number, now = new Date()): GoalProgress {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const done = items.filter(
    (i) => i.status === 'done' && i.finishedAt && i.finishedAt >= monthStart && i.finishedAt < nextMonth,
  );
  const safeGoal = Math.max(1, goal);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return {
    monthName: AR_MONTHS[now.getMonth()],
    doneThisMonth: done.length,
    booksDone: done.filter((i) => i.mediaType === 'book').length,
    screenDone: done.filter((i) => i.mediaType !== 'book').length,
    goal: safeGoal,
    percent: Math.min(100, Math.round((done.length / safeGoal) * 100)),
    remaining: Math.max(0, safeGoal - done.length),
    daysLeft: Math.max(0, daysInMonth - now.getDate()),
    monthDoneIds: done.map((i) => i.id),
  };
}

/** Consecutive days with any activity, ending today (or yesterday if today is still empty). */
export function getStreak(activity: ActivityEntry[], now = Date.now()): number {
  const days = new Set(activity.map((a) => startOfDay(a.at)));
  let cursor = startOfDay(now);
  if (!days.has(cursor)) {
    const yesterday = cursor - 86400000;
    if (!days.has(yesterday)) return 0;
    cursor = yesterday;
  }
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 86400000;
  }
  return streak;
}

export interface MonthBucket {
  key: string;
  label: string;
  books: number;
  screen: number;
  total: number;
  isCurrent: boolean;
}

export function getMonthlyChart(items: LibraryItem[], months = 6, now = new Date()): MonthBucket[] {
  const buckets: MonthBucket[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: AR_MONTHS[d.getMonth()],
      books: 0,
      screen: 0,
      total: 0,
      isCurrent: offset === 0,
    });
  }
  const index = new Map(buckets.map((b) => [b.key, b]));
  for (const item of items) {
    if (item.status !== 'done' || !item.finishedAt) continue;
    const d = new Date(item.finishedAt);
    const bucket = index.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (!bucket) continue;
    if (item.mediaType === 'book') bucket.books += 1;
    else bucket.screen += 1;
    bucket.total += 1;
  }
  return buckets;
}

export interface DistributionSlice {
  key: 'book' | 'movie' | 'series';
  label: string;
  value: number;
  color: string;
}

export function getDistribution(items: LibraryItem[]): DistributionSlice[] {
  const books = items.filter((i) => i.mediaType === 'book').length;
  const movies = items.filter((i) => i.mediaType === 'movie').length;
  const series = items.filter((i) => i.mediaType === 'series').length;
  return [
    { key: 'book', label: 'كتب وروايات', value: books, color: 'var(--gold)' },
    { key: 'movie', label: 'أفلام', value: movies, color: 'var(--rose)' },
    { key: 'series', label: 'مسلسلات', value: series, color: 'var(--teal)' },
  ];
}

export function getAchievements(state: LibraryState): Achievement[] {
  const stats = getStats(state.items);
  const streak = getStreak(state.activity);
  const doneTotal = stats.doneBooks + stats.doneScreen;

  const defs: Array<Omit<Achievement, 'unlocked' | 'progress'> & { value: number }> = [
    {
      id: 'first',
      title: 'أول حكاية',
      description: 'أتممت أول كتاب أو عمل فني',
      icon: 'sparkles',
      target: 1,
      value: doneTotal,
    },
    {
      id: 'reader',
      title: 'قارئ نهم',
      description: '5 كتب كاملة على الرف',
      icon: 'book',
      target: 5,
      value: stats.doneBooks,
    },
    {
      id: 'screen',
      title: 'عاشق للشاشة',
      description: '5 أعمال سينمائية أو تلفزيونية',
      icon: 'clapper',
      target: 5,
      value: stats.doneScreen,
    },
    {
      id: 'streak',
      title: 'على وتيرة واحدة',
      description: 'نشاط 3 أيام ورا بعض',
      icon: 'flame',
      target: 3,
      value: streak,
    },
    {
      id: 'collector',
      title: 'جامع الحكايات',
      description: 'مكتبة فيها 50 حكاية',
      icon: 'trophy',
      target: 50,
      value: stats.total,
    },
    {
      id: 'critic',
      title: 'ناقد ذو ذوق',
      description: 'قيّمت 15 حكاية',
      icon: 'star',
      target: 15,
      value: stats.ratedCount,
    },
  ];

  return defs.map(({ value, ...rest }) => ({
    ...rest,
    progress: Math.min(value, rest.target),
    unlocked: value >= rest.target,
  }));
}

export function newlyUnlocked(before: LibraryState, after: LibraryState): Achievement[] {
  const prev = new Map(getAchievements(before).map((a) => [a.id, a.unlocked]));
  return getAchievements(after).filter((a) => a.unlocked && !prev.get(a.id));
}
