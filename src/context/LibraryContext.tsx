import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ActivityEntry,
  DataSource,
  ItemStatus,
  LibraryItem,
  LibraryState,
  MediaType,
  SearchResult,
} from '../types';
import { createEmptyState, createSeedState } from '../data/seed';
import { clamp, findMatch } from '../lib/format';
import {
  getAchievements,
  getGoalProgress,
  getStats,
  getStreak,
  newlyUnlocked,
  type GoalProgress,
  type LibraryStats,
} from '../lib/analytics';
import {
  AUTH_SESSION_KEY,
  AuthError,
  getCurrentSession,
  getCurrentUser,
  signIn as authSignIn,
  signOut as authSignOut,
  signUp as authSignUp,
  updateAccountName,
  type AuthUser,
} from '../lib/auth';
import {
  GUEST_OWNER,
  clearGuestDraft,
  createFreshState,
  getInitialState,
  isDefaultProfileName,
  loadState,
  mergeGuestIntoAccount,
  ownerKey as toOwnerKey,
  parseImportedState,
  saveState,
  userOwner,
  type LibraryOwner,
} from '../lib/storage';
import { flushLibrarySyncQueue, queueLibrarySnapshot } from '../lib/sync-queue';
import { pagesFromPercent, withEpisodeProgress, withPagesRead } from '../lib/tracker';

export type ToastTone = 'success' | 'info' | 'warn';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
  duration: number;
}

export interface Celebration {
  nonce: number;
  title: string;
  subtitle?: string;
}

export interface ManualInput {
  mediaType: MediaType;
  title: string;
  creator: string;
  year?: number;
  cover?: string;
  coverSourceUrl?: string;
  genre?: string;
  description?: string;
  pages?: number;
  totalMinutes?: number;
  totalSeasons?: number;
  totalEpisodes?: number;
}

export interface AuthResult {
  ok: boolean;
  message?: string;
}

export type AuthMode = 'signin' | 'signup';

interface ToastOptions {
  tone?: ToastTone;
  action?: ToastAction;
  duration?: number;
}

interface LibraryContextValue {
  state: LibraryState;
  stats: LibraryStats;
  goal: GoalProgress;
  streak: number;
  achievements: ReturnType<typeof getAchievements>;

  // Account / auth (local-only accounts; see lib/auth.ts for limits)
  user: AuthUser | null;
  ownerKey: string;
  authOpen: boolean;
  authMode: AuthMode;
  openAuth: (mode?: AuthMode) => void;
  closeAuth: () => void;
  signIn: (input: { email: string; password: string; remember?: boolean }) => Promise<AuthResult>;
  signUp: (input: { name: string; email: string; password: string; remember?: boolean }) => Promise<AuthResult>;
  signOut: () => void;

  // Library actions
  findInLibrary: (work: { mediaType: MediaType; title: string; creator?: string; year?: number }) => LibraryItem | undefined;
  addFromResult: (result: SearchResult, status: ItemStatus) => LibraryItem;
  addManual: (input: ManualInput, status: ItemStatus) => LibraryItem;
  setStatus: (id: string, status: ItemStatus) => void;
  setProgress: (id: string, progress: number) => void;
  /** Exact reading position for books with known page counts. */
  setPagesRead: (id: string, pagesRead: number) => void;
  /** Season/episode position for series tracking. */
  setEpisodeProgress: (id: string, season: number, episode: number) => void;
  toggleFavorite: (id: string) => void;
  setRating: (id: string, rating: number) => void;
  setNotes: (id: string, notes: string) => void;
  removeItem: (id: string) => void;

  // Profile & settings
  updateProfile: (name: string) => void;
  setMonthlyGoal: (goal: number) => void;
  toggleTheme: () => void;
  resetDemo: () => void;
  clearAll: () => void;
  exportData: () => string;
  importData: (raw: string) => { ok: boolean; message: string };

  // Toasts
  toasts: ToastItem[];
  pushToast: (message: string, opts?: ToastOptions) => string;
  dismissToast: (id: string) => void;

  // Celebration overlay
  celebration: Celebration | null;
  clearCelebration: () => void;

  // Global UI state
  detailId: string | null;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  quickOpen: boolean;
  openQuickSearch: () => void;
  closeQuickSearch: () => void;
  settingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  customOpen: MediaType | null;
  openCustomAdd: (mediaType: MediaType) => void;
  closeCustomAdd: () => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const PRAISES: Record<MediaType, string[]> = {
  book: ['عاش! كتاب جديد خلصته', 'حكاية جديدة على الرف', 'قراءة تتحسبلك يا نجم'],
  movie: ['جامد! فيلم جديد شاهدته', 'حكاية جديدة اكتملت', 'ذوقك عالي يا فندم'],
  series: ['عاش! المسلسل خلص', 'حكاية جديدة اكتملت', 'مسلسل كامل يتحسبلك'],
};

function praiseSubtitle(mediaType: MediaType): string {
  if (mediaType === 'book') return 'اتضاف لمكتبتك وخلي بالك من السلسلة 🔥';
  return 'اتضاف لإنجازاتك على الشاشة 🍿';
}

function addActivity(activity: ActivityEntry[], entry: Omit<ActivityEntry, 'id'>): ActivityEntry[] {
  return [{ ...entry, id: makeId('act') }, ...activity].slice(0, 120);
}

/** Add or refresh a progress entry instead of flooding the timeline. */
function logProgress(activity: ActivityEntry[], item: LibraryItem, windowMs = 6 * 3600 * 1000): ActivityEntry[] {
  const now = Date.now();
  const recent = activity.find(
    (a) => a.itemId === item.id && a.kind === 'progress' && now - a.at < windowMs,
  );
  if (recent) {
    return activity.map((a) => (a.id === recent.id ? { ...a, at: now } : a));
  }
  return addActivity(activity, {
    itemId: item.id,
    kind: 'progress',
    title: item.title,
    cover: item.cover,
    mediaType: item.mediaType,
    at: now,
  });
}

function mergeActivityForNewItem(
  activity: ActivityEntry[],
  item: LibraryItem,
  status: ItemStatus,
  now: number,
): ActivityEntry[] {
  const kind: ActivityEntry['kind'] = status === 'done' ? 'done' : status === 'in_progress' ? 'started' : 'added';
  return addActivity(activity, {
    itemId: item.id,
    kind,
    title: item.title,
    cover: item.cover,
    mediaType: item.mediaType,
    at: now,
  });
}

function applyStatus(state: LibraryState, id: string, status: ItemStatus): LibraryState {
  const item = state.items.find((i) => i.id === id);
  if (!item || item.status === status) return state;
  const now = Date.now();
  let next: LibraryItem;
  if (status === 'done') {
    next = {
      ...item,
      status,
      progress: 100,
      pagesRead: item.mediaType === 'book' && item.pages ? item.pages : item.pagesRead,
      startedAt: item.startedAt ?? item.addedAt ?? now,
      finishedAt: item.finishedAt ?? now,
    };
  } else if (status === 'in_progress') {
    const nextProgress = item.progress > 0 && item.progress < 100 ? item.progress : 10;
    next = {
      ...item,
      status,
      progress: nextProgress,
      pagesRead:
        item.mediaType === 'book' && item.pages && typeof item.pagesRead === 'number'
          ? pagesFromPercent(item.pages, nextProgress)
          : item.pagesRead,
      startedAt: item.startedAt ?? now,
      finishedAt: undefined,
    };
  } else {
    next = {
      ...item,
      status,
      progress: 0,
      pagesRead: undefined,
      currentSeason: undefined,
      currentEpisode: undefined,
      startedAt: undefined,
      finishedAt: undefined,
    };
  }

  let activity = state.activity;
  if (status === 'done') {
    activity = addActivity(activity, {
      itemId: item.id,
      kind: 'done',
      title: item.title,
      cover: item.cover,
      mediaType: item.mediaType,
      at: now,
    });
  } else if (status === 'in_progress') {
    activity = addActivity(activity, {
      itemId: item.id,
      kind: 'started',
      title: item.title,
      cover: item.cover,
      mediaType: item.mediaType,
      at: now,
    });
  }

  return { ...state, items: state.items.map((i) => (i.id === id ? next : i)), activity };
}

interface BootState {
  user: AuthUser | null;
  owner: LibraryOwner;
  state: LibraryState;
}

function loadBootState(): BootState {
  const user = getCurrentUser();
  const owner: LibraryOwner = user ? userOwner(user.id) : GUEST_OWNER;
  let state = getInitialState(owner);
  if (user && isDefaultProfileName(state.profile.name)) {
    state = { ...state, profile: { ...state.profile, name: user.name } };
  }
  return { user, owner, state };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const bootRef = useRef<BootState | null>(null);
  if (!bootRef.current) bootRef.current = loadBootState();

  const [user, setUser] = useState<AuthUser | null>(bootRef.current.user);
  const [state, setState] = useState<LibraryState>(bootRef.current.state);
  const stateRef = useRef(state);
  const userRef = useRef(user);
  const ownerRef = useRef<LibraryOwner>(bootRef.current.owner);
  userRef.current = user;

  const activeOwner = useMemo<LibraryOwner>(
    () => (user ? userOwner(user.id) : GUEST_OWNER),
    [user],
  );
  const activeOwnerKey = toOwnerKey(activeOwner);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const celebrationTimer = useRef<number | null>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState<MediaType | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');

  const lastEffectOwnerRef = useRef(activeOwnerKey);
  const hasMountedRef = useRef(false);

  /* ----------------------------- Persistence ----------------------------- */

  useEffect(() => {
    const ownerChanged = lastEffectOwnerRef.current !== activeOwnerKey;
    lastEffectOwnerRef.current = activeOwnerKey;
    saveState(activeOwner, state);
    // Queue sync snapshots only for signed-in accounts, and never for the
    // initial load / owner switch itself.
    if (user && !ownerChanged && hasMountedRef.current) {
      queueLibrarySnapshot(activeOwnerKey, state);
    }
    hasMountedRef.current = true;
    document.documentElement.dataset.theme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#0b0a10' : '#f7f3ec');
  }, [state, activeOwner, activeOwnerKey, user]);

  useEffect(() => {
    if (!user) return;
    const ownerKey = activeOwnerKey;
    void flushLibrarySyncQueue(ownerKey);
    const onOnline = () => {
      void flushLibrarySyncQueue(ownerKey);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [activeOwnerKey, user]);

  // Cleanup timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
      if (celebrationTimer.current) window.clearTimeout(celebrationTimer.current);
    };
  }, []);

  /* --------------------------- UI primitives ----------------------------- */

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (message: string, opts: ToastOptions = {}) => {
      const id = makeId('toast');
      const duration = opts.duration ?? (opts.action ? 6000 : 4200);
      const toast: ToastItem = { id, message, tone: opts.tone ?? 'success', action: opts.action, duration };
      setToasts((prev) => [...prev.slice(-3), toast]);
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        timersRef.current.delete(id);
      }, duration);
      timersRef.current.set(id, timer);
      return id;
    },
    [],
  );

  const celebrate = useCallback((title: string, subtitle?: string) => {
    setCelebration({ nonce: Date.now(), title, subtitle });
    if (celebrationTimer.current) window.clearTimeout(celebrationTimer.current);
    celebrationTimer.current = window.setTimeout(() => setCelebration(null), 3600);
  }, []);

  const clearCelebration = useCallback(() => setCelebration(null), []);

  /** Closes every transient overlay/notification (used when switching owners). */
  const resetTransientUi = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current.clear();
    if (celebrationTimer.current) {
      window.clearTimeout(celebrationTimer.current);
      celebrationTimer.current = null;
    }
    setToasts([]);
    setCelebration(null);
    setDetailId(null);
    setQuickOpen(false);
    setSettingsOpen(false);
    setCustomOpen(null);
    setAuthOpen(false);
  }, []);

  /** Switches the active owner + in-memory state together (caller persists). */
  const applyOwnerSession = useCallback(
    (nextUser: AuthUser | null, nextState: LibraryState) => {
      const nextOwner: LibraryOwner = nextUser ? userOwner(nextUser.id) : GUEST_OWNER;
      ownerRef.current = nextOwner;
      stateRef.current = nextState;
      userRef.current = nextUser;
      setUser(nextUser);
      setState(nextState);
    },
    [],
  );

  // Session expiry / cross-tab session changes.
  useEffect(() => {
    if (!user) return;
    const checkSession = () => {
      const current = userRef.current;
      if (!current) return;
      const session = getCurrentSession();
      if (session?.user.id === current.id) return;
      saveState(userOwner(current.id), stateRef.current);
      if (session) {
        applyOwnerSession(session.user, getInitialState(userOwner(session.user.id)));
        resetTransientUi();
        pushToast(`دخلت بحساب ${session.user.name} من تاب تاني.`, { tone: 'info' });
      } else {
        applyOwnerSession(null, getInitialState(GUEST_OWNER));
        resetTransientUi();
        pushToast('انتهت جلسة حسابك. سجّل الدخول تاني لما تحب.', { tone: 'info' });
      }
    };
    const interval = window.setInterval(checkSession, 60_000);
    window.addEventListener('focus', checkSession);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkSession);
    };
  }, [user, applyOwnerSession, resetTransientUi, pushToast]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_SESSION_KEY) return;
      const sessionUser = getCurrentUser();
      const current = userRef.current;
      if ((sessionUser?.id ?? null) === (current?.id ?? null)) return;
      if (current) saveState(userOwner(current.id), stateRef.current);
      applyOwnerSession(sessionUser, getInitialState(sessionUser ? userOwner(sessionUser.id) : GUEST_OWNER));
      resetTransientUi();
      if (current && !sessionUser) {
        pushToast('اتقفلت الجلسة من تاب تاني. رجعناك لوضع الضيف.', { tone: 'info' });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [applyOwnerSession, resetTransientUi, pushToast]);

  /* ------------------------------- Auth ---------------------------------- */

  const openAuth = useCallback((mode: AuthMode = 'signin') => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => setAuthOpen(false), []);

  const completeAuth = useCallback(
    (nextUser: AuthUser) => {
      const previousOwner = ownerRef.current;
      const previousState = stateRef.current;
      // Make sure the previous owner's latest state is safely persisted.
      saveState(previousOwner, previousState);

      const accountOwner = userOwner(nextUser.id);
      const accountState = getInitialState(accountOwner);
      const guestState = previousOwner.kind === 'guest'
        ? previousState
        : loadState(GUEST_OWNER) ?? createFreshState();
      const guestHasData = guestState.items.length > 0 || guestState.activity.length > 0;
      const accountIsFresh = accountState.items.length === 0 && accountState.activity.length === 0;

      let merged = accountState;
      let addedItems = 0;
      let skippedItems = 0;
      if (guestHasData) {
        const result = mergeGuestIntoAccount(accountState, guestState);
        merged = result.state;
        addedItems = result.addedItems;
        skippedItems = result.skippedItems;
      }
      if (isDefaultProfileName(merged.profile.name)) {
        merged = { ...merged, profile: { ...merged.profile, name: nextUser.name } };
      }
      // A brand-new account may inherit the guest's cosmetic preferences; an
      // existing account keeps every setting it already had.
      if (accountIsFresh && guestHasData) {
        merged = { ...merged, theme: guestState.theme, monthlyGoal: guestState.monthlyGoal };
      }

      // The guest draft has been merged; never leave it lying around.
      clearGuestDraft();

      applyOwnerSession(nextUser, merged);
      resetTransientUi();
      saveState(accountOwner, merged);
      queueLibrarySnapshot(toOwnerKey(accountOwner), merged);

      if (guestHasData && addedItems > 0) {
        const skippedNote = skippedItems > 0 ? ` (${skippedItems} حكاية كانت موجودة عندك بالفعل وفضلت زي ما هي)` : '';
        pushToast(`أهلًا بيك يا ${nextUser.name} 👋 ضمّنا ${addedItems} حكاية من مسودتك لمكتبتك${skippedNote}`, {
          tone: 'success',
          duration: 6000,
        });
      } else if (guestHasData && skippedItems > 0) {
        pushToast(`أهلًا بيك يا ${nextUser.name} 👋 مسودتك كانت فيها ${skippedItems} حكاية موجودة بالفعل في حسابك، فحافظنا على بيانات حسابك.`, {
          tone: 'success',
          duration: 6000,
        });
      } else {
        pushToast(`أهلًا بيك يا ${nextUser.name} 👋`, { tone: 'success' });
      }
    },
    [applyOwnerSession, pushToast, resetTransientUi],
  );

  const signIn = useCallback(
    async (input: { email: string; password: string; remember?: boolean }): Promise<AuthResult> => {
      try {
        const nextUser = await authSignIn(input);
        completeAuth(nextUser);
        return { ok: true };
      } catch (error) {
        if (error instanceof AuthError) return { ok: false, message: error.message };
        return { ok: false, message: 'حصلت مشكلة وإحنا بنسجّل الدخول. جرّب تاني.' };
      }
    },
    [completeAuth],
  );

  const signUp = useCallback(
    async (input: { name: string; email: string; password: string; remember?: boolean }): Promise<AuthResult> => {
      try {
        const nextUser = await authSignUp(input);
        completeAuth(nextUser);
        return { ok: true };
      } catch (error) {
        if (error instanceof AuthError) return { ok: false, message: error.message };
        return { ok: false, message: 'حصلت مشكلة وإحنا بنعمل الحساب. جرّب تاني.' };
      }
    },
    [completeAuth],
  );

  const leaveAccount = useCallback(
    (message: string) => {
      const currentOwner = ownerRef.current;
      if (currentOwner.kind !== 'user') return;
      saveState(currentOwner, stateRef.current);
      authSignOut();
      // The guest draft was cleared on login, so logging out always starts a
      // clean guest draft — account data never leaks back to the guest view.
      const guestState = getInitialState(GUEST_OWNER);
      applyOwnerSession(null, guestState);
      resetTransientUi();
      pushToast(message, { tone: 'info' });
    },
    [applyOwnerSession, pushToast, resetTransientUi],
  );

  const signOut = useCallback(() => {
    leaveAccount('خرجت من حسابك. مسودتك كضيف جاهزة لو حبيت تكمّل من غير حساب.');
  }, [leaveAccount]);

  /* ---------------------------- State mutations -------------------------- */

  /** Single entry point for state mutations: keeps stateRef in sync and saves. */
  const commit = useCallback((producer: (current: LibraryState) => LibraryState) => {
    const current = stateRef.current;
    const next = producer(current);
    if (next === current) return current;
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  const announceAchievements = useCallback(
    (before: LibraryState, after: LibraryState) => {
      const unlocked = newlyUnlocked(before, after);
      unlocked.forEach((achievement, index) => {
        window.setTimeout(() => {
          pushToast(`إنجاز جديد: ${achievement.title} 🏆`, { tone: 'info', duration: 5200 });
        }, 700 + index * 450);
      });
    },
    [pushToast],
  );

  const addFromResult = useCallback(
    (result: SearchResult, status: ItemStatus): LibraryItem => {
      const current = stateRef.current;
      const existing = findMatch(current.items, result);
      if (existing) {
        const next = applyStatus(current, existing.id, status);
        if (next !== current) {
          stateRef.current = next;
          setState(next);
          if (status === 'done') {
            celebrate(PRAISES[existing.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(existing.mediaType));
            announceAchievements(current, next);
          }
        }
        return next.items.find((i) => i.id === existing.id) ?? existing;
      }

      const now = Date.now();
      const cover = result.cover || '';
      let id = result.externalId;
      if (current.items.some((i) => i.id === id)) id = makeId(result.mediaType);
      const item: LibraryItem = {
        id,
        mediaType: result.mediaType,
        title: result.title,
        creator: result.creator || 'غير معروف',
        year: result.year,
        cover,
        coverSourceUrl: result.coverSourceUrl,
        genre: result.genre || (result.mediaType === 'book' ? 'كتاب' : result.mediaType === 'movie' ? 'فيلم' : 'مسلسل'),
        genres: result.genres,
        description: result.description,
        pages: result.pages,
        pagesRead: result.mediaType === 'book' && result.pages && status === 'done' ? result.pages : undefined,
        totalMinutes: result.totalMinutes,
        totalSeasons: result.mediaType === 'series' ? result.totalSeasons : undefined,
        totalEpisodes: result.mediaType === 'series' ? result.totalEpisodes : undefined,
        progress: status === 'done' ? 100 : status === 'in_progress' ? 5 : 0,
        status,
        rating: 0,
        favorite: false,
        source: result.source,
        sourceUrl: result.sourceUrl,
        addedAt: now,
        startedAt: status === 'want' ? undefined : now,
        finishedAt: status === 'done' ? now : undefined,
      };

      const next: LibraryState = {
        ...current,
        items: [item, ...current.items],
        activity: mergeActivityForNewItem(current.activity, item, status, now),
      };
      stateRef.current = next;
      setState(next);

      if (status === 'done') {
        celebrate(PRAISES[item.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(item.mediaType));
        announceAchievements(current, next);
      } else if (status === 'in_progress') {
        pushToast(`بدأت «${item.title}» — بالتوفيق! ✨`, { tone: 'info' });
      } else {
        pushToast(`اتضافت «${item.title}» لقائمتك`, {
          tone: 'success',
          action: { label: 'شوفها', onClick: () => setDetailId(item.id) },
        });
      }
      return item;
    },
    [announceAchievements, celebrate, pushToast],
  );

  const addManual = useCallback(
    (input: ManualInput, status: ItemStatus): LibraryItem => {
      const current = stateRef.current;
      const title = input.title.trim();
      const fallbackGenre = input.mediaType === 'book' ? 'كتاب' : input.mediaType === 'movie' ? 'فيلم' : 'مسلسل';
      const pseudo: Omit<SearchResult, 'source'> & { source: DataSource } = {
        externalId: makeId(input.mediaType),
        mediaType: input.mediaType,
        title,
        creator: input.creator.trim() || 'غير معروف',
        year: input.year && input.year > 0 ? Math.round(input.year) : undefined,
        cover: input.cover?.trim() || '',
        coverSourceUrl: input.coverSourceUrl,
        genre: input.genre?.trim() || fallbackGenre,
        genres: [input.genre?.trim() || fallbackGenre],
        description: input.description?.trim() || undefined,
        pages: input.pages && input.pages > 0 ? Math.round(input.pages) : undefined,
        totalMinutes: input.totalMinutes && input.totalMinutes > 0 ? Math.round(input.totalMinutes) : undefined,
        totalSeasons: input.mediaType === 'series' && input.totalSeasons && input.totalSeasons > 0 ? Math.round(input.totalSeasons) : undefined,
        totalEpisodes: input.mediaType === 'series' && input.totalEpisodes && input.totalEpisodes > 0 ? Math.round(input.totalEpisodes) : undefined,
        source: 'manual',
      };
      const existing = findMatch(current.items, pseudo);
      if (existing) return existing;
      const now = Date.now();
      const item: LibraryItem = {
        ...pseudo,
        id: pseudo.externalId,
        cover: pseudo.cover || '',
        progress: status === 'done' ? 100 : status === 'in_progress' ? 5 : 0,
        status,
        rating: 0,
        favorite: false,
        addedAt: now,
        startedAt: status === 'want' ? undefined : now,
        finishedAt: status === 'done' ? now : undefined,
      };
      const next: LibraryState = {
        ...current,
        items: [item, ...current.items],
        activity: mergeActivityForNewItem(current.activity, item, status, now),
      };
      stateRef.current = next;
      setState(next);
      if (status === 'done') {
        celebrate(PRAISES[item.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(item.mediaType));
        announceAchievements(current, next);
      } else {
        pushToast(`اتضافت «${item.title}» لمكتبتك ✨`);
      }
      return item;
    },
    [announceAchievements, celebrate, pushToast],
  );

  const setStatus = useCallback(
    (id: string, status: ItemStatus) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item || item.status === status) return;
      const next = applyStatus(current, id, status);
      stateRef.current = next;
      setState(next);

      if (status === 'done') {
        celebrate(PRAISES[item.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(item.mediaType));
        announceAchievements(current, next);
      } else if (status === 'in_progress') {
        pushToast(`كمّل «${item.title}» على مهلك ✨`, { tone: 'info' });
      } else {
        pushToast(`رجع «${item.title}» لقائمتك`);
      }
    },
    [announceAchievements, celebrate, pushToast],
  );

  const setProgress = useCallback(
    (id: string, progress: number) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item) return;
      const value = clamp(Math.round(progress), 0, 100);
      if (value >= 100) {
        if (item.status === 'done') return;
        const next = applyStatus(current, id, 'done');
        stateRef.current = next;
        setState(next);
        celebrate(PRAISES[item.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(item.mediaType));
        announceAchievements(current, next);
        return;
      }
      // A finished story can only go back through its status control.
      if (item.status === 'done') return;
      if ((item.progress ?? 0) === value && item.status !== 'want') return;

      const now = Date.now();
      const nextStatus: ItemStatus = item.status === 'want' && value > 0 ? 'in_progress' : item.status;
      const nextItem: LibraryItem = {
        ...item,
        progress: value,
        pagesRead: item.mediaType === 'book' && item.pages ? pagesFromPercent(item.pages, value) : item.pagesRead,
        status: nextStatus,
        startedAt: value > 0 ? (item.startedAt ?? now) : item.startedAt,
        finishedAt: undefined,
      };
      let activity = current.activity;
      if (item.status === 'want' && nextStatus === 'in_progress') {
        activity = addActivity(activity, {
          itemId: item.id,
          kind: 'started',
          title: item.title,
          cover: item.cover,
          mediaType: item.mediaType,
          at: now,
        });
      }
      if (value > 0 && nextStatus === 'in_progress') {
        activity = logProgress(activity, nextItem);
      }
      const next: LibraryState = {
        ...current,
        items: current.items.map((i) => (i.id === id ? nextItem : i)),
        activity,
      };
      stateRef.current = next;
      setState(next);
    },
    [announceAchievements, celebrate],
  );

  const setPagesRead = useCallback(
    (id: string, pages: number) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item || item.mediaType !== 'book' || !item.pages || item.pages <= 0) return;
      if (item.status === 'done' || !Number.isFinite(pages)) return;
      const now = Date.now();
      const nextItem = withPagesRead(item, pages, now);
      if (
        nextItem.pagesRead === item.pagesRead &&
        nextItem.progress === item.progress &&
        nextItem.status === item.status
      ) {
        return;
      }
      if (nextItem.status === 'done') {
        const next = applyStatus(current, id, 'done');
        stateRef.current = next;
        setState(next);
        celebrate(PRAISES[item.mediaType][Math.floor(Math.random() * 3)], praiseSubtitle(item.mediaType));
        announceAchievements(current, next);
        return;
      }
      let activity = current.activity;
      if (item.status === 'want' && nextItem.status === 'in_progress') {
        activity = addActivity(activity, {
          itemId: item.id,
          kind: 'started',
          title: item.title,
          cover: item.cover,
          mediaType: item.mediaType,
          at: now,
        });
      }
      if (nextItem.progress > 0 && nextItem.status === 'in_progress') {
        activity = logProgress(activity, nextItem);
      }
      const next: LibraryState = {
        ...current,
        items: current.items.map((i) => (i.id === id ? nextItem : i)),
        activity,
      };
      stateRef.current = next;
      setState(next);
    },
    [announceAchievements, celebrate],
  );

  const setEpisodeProgress = useCallback(
    (id: string, season: number, episode: number) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item || item.mediaType !== 'series') return;
      if (!Number.isFinite(season) || !Number.isFinite(episode)) return;
      const now = Date.now();
      const nextItem = withEpisodeProgress(item, season, episode, now);
      const unchanged =
        nextItem.currentSeason === item.currentSeason &&
        nextItem.currentEpisode === item.currentEpisode &&
        nextItem.status === item.status &&
        nextItem.progress === item.progress;
      if (unchanged) return;
      let activity = current.activity;
      const moved = nextItem.currentEpisode !== item.currentEpisode || nextItem.currentSeason !== item.currentSeason;
      if (item.status === 'want' && nextItem.status === 'in_progress') {
        activity = addActivity(activity, {
          itemId: item.id,
          kind: 'started',
          title: item.title,
          cover: item.cover,
          mediaType: item.mediaType,
          at: now,
        });
      } else if (moved && nextItem.currentEpisode) {
        activity = logProgress(activity, nextItem);
      }
      const next: LibraryState = {
        ...current,
        items: current.items.map((i) => (i.id === id ? nextItem : i)),
        activity,
      };
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item) return;
      const nextFav = !item.favorite;
      const next: LibraryState = {
        ...current,
        items: current.items.map((i) => (i.id === id ? { ...i, favorite: nextFav } : i)),
        activity: nextFav
          ? addActivity(current.activity, {
              itemId: item.id,
              kind: 'favorite',
              title: item.title,
              cover: item.cover,
              mediaType: item.mediaType,
              at: Date.now(),
            })
          : current.activity,
      };
      stateRef.current = next;
      setState(next);
      pushToast(nextFav ? `«${item.title}» بقت من المفضلة ❤️` : `شيلنا «${item.title}» من المفضلة`);
    },
    [pushToast],
  );

  const setRating = useCallback((id: string, rating: number) => {
    const value = clamp(Math.round(rating), 0, 5);
    commit((current) => ({
      ...current,
      items: current.items.map((i) => (i.id === id ? { ...i, rating: value } : i)),
    }));
  }, [commit]);

  const setNotes = useCallback(
    (id: string, notes: string) => {
      commit((current) => {
        const item = current.items.find((i) => i.id === id);
        if (!item || (item.notes ?? '') === notes) return current;
        return {
          ...current,
          items: current.items.map((i) => (i.id === id ? { ...i, notes: notes.trim() ? notes : undefined } : i)),
        };
      });
    },
    [commit],
  );

  const removeItem = useCallback(
    (id: string) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item) return;
      const removedItem = item;
      const removedActivity = current.activity.filter((a) => a.itemId === id);
      const next: LibraryState = {
        ...current,
        items: current.items.filter((i) => i.id !== id),
        activity: current.activity.filter((a) => a.itemId !== id),
      };
      stateRef.current = next;
      setState(next);
      if (detailId === id) setDetailId(null);
      pushToast(`شيلنا «${item.title}» من المكتبة`, {
        tone: 'info',
        action: {
          label: 'تراجع',
          onClick: () => {
            const rollback = stateRef.current;
            if (rollback.items.some((i) => i.id === removedItem.id)) return;
            const restored: LibraryState = {
              ...rollback,
              items: [removedItem, ...rollback.items],
              activity: [...removedActivity, ...rollback.activity].sort((a, b) => b.at - a.at).slice(0, 120),
            };
            stateRef.current = restored;
            setState(restored);
          },
        },
      });
    },
    [detailId, pushToast],
  );

  const updateProfile = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 30) || 'صديق حكاية';
      commit((current) => ({ ...current, profile: { ...current.profile, name: clean } }));
      const currentUser = userRef.current;
      if (currentUser) {
        try {
          const updated = updateAccountName(currentUser.id, clean);
          if (updated) {
            userRef.current = updated;
            setUser(updated);
          }
        } catch {
          // Storage blocked — the library profile name still updates in memory.
        }
      }
    },
    [commit],
  );

  const setMonthlyGoal = useCallback(
    (goal: number) => {
      const value = clamp(Math.round(goal) || 1, 1, 200);
      commit((current) => ({ ...current, monthlyGoal: value }));
    },
    [commit],
  );

  const toggleTheme = useCallback(() => {
    commit((current) => ({ ...current, theme: current.theme === 'dark' ? 'light' : 'dark' }));
  }, [commit]);

  const resetDemo = useCallback(() => {
    const fresh = createSeedState();
    stateRef.current = fresh;
    setState(fresh);
    pushToast('رجّعنا مكتبة الديمو زي ما كانت ✨');
  }, [pushToast]);

  const clearAll = useCallback(() => {
    const empty = createEmptyState(stateRef.current);
    stateRef.current = empty;
    setState(empty);
    pushToast('مكتبتك بقت فاضية — جاهزة لحكاياتك', { tone: 'info' });
  }, [pushToast]);

  const exportData = useCallback(() => JSON.stringify(stateRef.current, null, 2), []);

  const importData = useCallback(
    (raw: string) => {
      const parsed = parseImportedState(raw);
      if (!parsed) {
        return { ok: false, message: 'الملف مش متوافق مع حكاية. تأكد إنه ملف النسخة الاحتياطية.' };
      }
      stateRef.current = parsed;
      setState(parsed);
      return { ok: true, message: `تم استيراد ${parsed.items.length} حكاية بنجاح ✨` };
    },
    [],
  );

  const findInLibrary = useCallback(
    (work: { mediaType: MediaType; title: string; creator?: string; year?: number }) => findMatch(state.items, work),
    [state.items],
  );

  const openDetail = useCallback((id: string) => setDetailId(id), []);
  const closeDetail = useCallback(() => setDetailId(null), []);
  const openQuickSearch = useCallback(() => setQuickOpen(true), []);
  const closeQuickSearch = useCallback(() => setQuickOpen(false), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openCustomAdd = useCallback((mediaType: MediaType) => setCustomOpen(mediaType), []);
  const closeCustomAdd = useCallback(() => setCustomOpen(null), []);

  const stats = useMemo(() => getStats(state.items), [state.items]);
  const goal = useMemo(() => getGoalProgress(state.items, state.monthlyGoal), [state.items, state.monthlyGoal]);
  const streak = useMemo(() => getStreak(state.activity), [state.activity]);
  const achievements = useMemo(() => getAchievements(state), [state]);

  const value: LibraryContextValue = {
    state,
    stats,
    goal,
    streak,
    achievements,
    user,
    ownerKey: activeOwnerKey,
    authOpen,
    authMode,
    openAuth,
    closeAuth,
    signIn,
    signUp,
    signOut,
    findInLibrary,
    addFromResult,
    addManual,
    setStatus,
    setProgress,
    setPagesRead,
    setEpisodeProgress,
    toggleFavorite,
    setRating,
    setNotes,
    removeItem,
    updateProfile,
    setMonthlyGoal,
    toggleTheme,
    resetDemo,
    clearAll,
    exportData,
    importData,
    toasts,
    pushToast,
    dismissToast,
    celebration,
    clearCelebration,
    detailId,
    openDetail,
    closeDetail,
    quickOpen,
    openQuickSearch,
    closeQuickSearch,
    settingsOpen,
    openSettings,
    closeSettings,
    customOpen,
    openCustomAdd,
    closeCustomAdd,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return ctx;
}
