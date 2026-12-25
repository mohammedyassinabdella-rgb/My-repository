import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  ChevronLeft,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { Cover } from './Cover';
import { Segmented } from './Segmented';
import { useLibrary } from '../context/LibraryContext';
import { getSearchErrorMessage, searchEverything } from '../lib/api';
import { loadRecentSearchesByOwnerKey, saveRecentSearchesByOwnerKey } from '../lib/storage';
import {
  doneButtonLabel,
  formatMinutes,
  mediaLabel,
  normalizeLoose,
  sourceLabel,
  statusLabel,
} from '../lib/format';
import type { LibraryItem, SearchOutcome, SearchResult } from '../types';

type Scope = 'all' | 'book' | 'screen';

type Row =
  | { key: string; kind: 'local'; item: LibraryItem }
  | { key: string; kind: 'online'; result: SearchResult };

const TRENDS: Record<Scope, string[]> = {
  all: ['The Alchemist', 'Interstellar', 'Breaking Bad', 'الفيل الأزرق', 'Atomic Habits', 'لعبة نيوتن', 'Parasite'],
  book: ['The Alchemist', 'Atomic Habits', 'نجيب محفوظ', 'الفيل الأزرق', 'The Midnight Library', 'علم النفس'],
  screen: ['Interstellar', 'Breaking Bad', 'Parasite', 'لعبة نيوتن', 'The Godfather', 'Chernobyl'],
};

export function QuickSearch() {
  const {
    state,
    ownerKey,
    quickOpen,
    closeQuickSearch,
    openDetail,
    openCustomAdd,
    findInLibrary,
    addFromResult,
    setStatus,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState('');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => loadRecentSearchesByOwnerKey(ownerKey));

  // Recent searches are scoped per owner (guest draft vs each account).
  useEffect(() => {
    setRecent(loadRecentSearchesByOwnerKey(ownerKey));
  }, [ownerKey]);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const reqRef = useRef(0);
  const wasOpen = useRef(false);

  const remember = useCallback(
    (raw: string) => {
      const clean = raw.trim();
      if (clean.length < 2) return;
      setRecent((prev) => {
        const next = [clean, ...prev.filter((x) => normalizeLoose(x) !== normalizeLoose(clean))].slice(0, 6);
        saveRecentSearchesByOwnerKey(ownerKey, next);
        return next;
      });
    },
    [ownerKey],
  );

  const runSearch = useCallback(
    async (raw: string, sc: Scope, fresh = false) => {
      const clean = raw.trim();
      const id = ++reqRef.current;
      if (clean.length < 2) {
        setSubmitted('');
        setOutcome(null);
        setError(null);
        setLoading(false);
        return;
      }
      setSubmitted(clean);
      setLoading(true);
      setError(null);
      try {
        const res = await searchEverything(clean, sc, 'all', { fresh });
        if (id !== reqRef.current) return;
        setOutcome(res);
        remember(clean);
      } catch (err) {
        if (id !== reqRef.current) return;
        setOutcome(null);
        setError(getSearchErrorMessage(err));
      } finally {
        if (id === reqRef.current) setLoading(false);
      }
    },
    [remember],
  );

  // Debounced search whenever the query or scope changes.
  useEffect(() => {
    if (!quickOpen) return;
    const clean = query.trim();
    if (clean.length < 2) {
      reqRef.current += 1;
      setSubmitted('');
      setOutcome(null);
      setError(null);
      setLoading(false);
      return;
    }
    const t = window.setTimeout(() => {
      void runSearch(clean, scope);
    }, 420);
    return () => window.clearTimeout(t);
  }, [query, scope, quickOpen, runSearch]);

  // Fresh state each time the palette opens.
  useEffect(() => {
    if (quickOpen && !wasOpen.current) {
      setQuery('');
      setScope('all');
      setOutcome(null);
      setError(null);
      setSubmitted('');
      setLoading(false);
      setActive(0);
      setRecent(loadRecentSearchesByOwnerKey(ownerKey));
    }
    wasOpen.current = quickOpen;
  }, [quickOpen, ownerKey]);

  const q = query.trim();
  const searching = q.length >= 2;

  const { localRows, onlineRows } = useMemo(() => {
    if (!searching) return { localRows: [] as LibraryItem[], onlineRows: [] as SearchResult[] };
    const needle = normalizeLoose(q);
    if (!needle) return { localRows: [] as LibraryItem[], onlineRows: [] as SearchResult[] };
    const weight = (i: LibraryItem) => (i.status === 'in_progress' ? 0 : i.status === 'want' ? 1 : 2);
    const local = state.items
      .filter((i) => {
        if (scope === 'book' && i.mediaType !== 'book') return false;
        if (scope === 'screen' && i.mediaType === 'book') return false;
        return normalizeLoose(`${i.title} ${i.creator}`).includes(needle);
      })
      .sort((a, b) => weight(a) - weight(b) || b.addedAt - a.addedAt)
      .slice(0, 6);

    const seen = new Set(local.map((i) => i.id));
    const extra: LibraryItem[] = [];
    const online: SearchResult[] = [];
    for (const r of outcome?.results ?? []) {
      const existing = findInLibrary(r);
      if (existing) {
        if (!seen.has(existing.id) && extra.length < 4) {
          seen.add(existing.id);
          extra.push(existing);
        }
      } else if (online.length < 12) {
        online.push(r);
      }
    }
    return { localRows: [...local, ...extra], onlineRows: online };
  }, [searching, q, scope, state.items, outcome, findInLibrary]);

  const rows = useMemo<Row[]>(
    () => [
      ...localRows.map((item) => ({ key: `local:${item.id}`, kind: 'local' as const, item })),
      ...onlineRows.map((result) => ({ key: `online:${result.externalId}`, kind: 'online' as const, result })),
    ],
    [localRows, onlineRows],
  );

  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // Keep the highlighted row valid when results change.
  useEffect(() => {
    setActive((prev) => (rows.length === 0 ? 0 : Math.min(prev, rows.length - 1)));
  }, [rows.length]);

  // Keep the active row visible.
  useEffect(() => {
    if (!quickOpen) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, quickOpen, rows.length]);

  const closeAnd = (fn: () => void) => {
    closeQuickSearch();
    fn();
  };

  const activateRow = (row: Row) => {
    if (row.kind === 'local') {
      closeAnd(() => openDetail(row.item.id));
    } else {
      addFromResult(row.result, 'done');
    }
  };

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const list = rowsRef.current;
    if (e.key === 'ArrowDown') {
      if (list.length === 0) return;
      e.preventDefault();
      setActive((i) => (i + 1) % list.length);
    } else if (e.key === 'ArrowUp') {
      if (list.length === 0) return;
      e.preventDefault();
      setActive((i) => (i - 1 + list.length) % list.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = list[active];
      if (row) activateRow(row);
      else if (q.length >= 2) void runSearch(q, scope, true);
    }
  };

  const pickSuggestion = (text: string) => {
    setQuery(text);
    setActive(0);
    inputRef.current?.focus();
  };

  const clearRecent = () => {
    setRecent([]);
    saveRecentSearchesByOwnerKey(ownerKey, []);
  };

  const manualType = scope === 'screen' ? 'movie' : 'book';

  const inProgressItems = useMemo(
    () => state.items.filter((i) => i.status === 'in_progress').slice(0, 3),
    [state.items],
  );

  const showDiscovery = !searching;
  const showRows = searching && !error && rows.length > 0;
  const showNoResults = searching && !loading && !error && submitted === q && outcome !== null && rows.length === 0;
  const showLoading = searching && loading && !outcome;
  const showError = searching && !loading && Boolean(error);

  const renderLocalRow = (item: LibraryItem, i: number) => {
    const isActive = i === active;
    const done = item.status === 'done';
    const tone = item.mediaType === 'book' ? 'gold' : item.mediaType === 'movie' ? 'rose' : 'teal';
    return (
      <div
        key={`local:${item.id}`}
        data-row={i}
        role="option"
        aria-selected={isActive}
        className={`qs-row ${isActive ? 'active' : ''}`}
        onMouseEnter={() => setActive(i)}
        onClick={() => activateRow({ key: `local:${item.id}`, kind: 'local', item })}
      >
        <Cover src={item.cover} title={item.title} creator={item.creator} className="qs-cover" />
        <div className="qs-info">
          <strong className="clamp-1">{item.title}</strong>
          <span className="clamp-1">
            {item.creator}
            {item.year ? ` · ${item.year}` : ''}
          </span>
          <div className="qs-pills">
            <span className={`pill ${tone}`}>{mediaLabel(item.mediaType)}</span>
            <span className={`pill ${done ? 'green' : item.status === 'in_progress' ? 'gold' : ''}`}>
              {statusLabel(item.mediaType, item.status)}
            </span>
          </div>
        </div>
        <div className="qs-row-actions" onClick={(e) => e.stopPropagation()}>
          {!done ? (
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => setStatus(item.id, 'done')}
              title={doneButtonLabel(item.mediaType)}
            >
              <Check size={13} strokeWidth={3} /> {doneButtonLabel(item.mediaType)}
            </button>
          ) : (
            <span className="qs-done-chip">
              <Check size={13} strokeWidth={3} /> خلصتها
            </span>
          )}
          <button
            type="button"
            className="btn btn-icon sm qs-detail-btn"
            onClick={() => closeAnd(() => openDetail(item.id))}
            aria-label={`تفاصيل ${item.title}`}
            title="التفاصيل"
          >
            <ChevronLeft size={16} />
          </button>
        </div>
      </div>
    );
  };

  const renderOnlineRow = (r: SearchResult, i: number) => {
    const isActive = i === active;
    const isBook = r.mediaType === 'book';
    const tone = isBook ? 'gold' : r.mediaType === 'movie' ? 'rose' : 'teal';
    const kindText = isBook ? (r.genre === 'رواية' ? 'رواية' : 'كتاب') : r.mediaType === 'movie' ? 'فيلم' : 'مسلسل';
    const metaParts = [
      r.creator,
      r.year ? String(r.year) : '',
      r.totalMinutes ? formatMinutes(r.totalMinutes) : r.pages ? `${r.pages} صفحة` : '',
    ].filter(Boolean);
    const wantText = isBook ? 'نفسي أقراه' : 'نفسي أشاهده';
    const row: Row = { key: `online:${r.externalId}`, kind: 'online', result: r };
    return (
      <div
        key={`online:${r.externalId}`}
        data-row={i}
        role="option"
        aria-selected={isActive}
        className={`qs-row ${isActive ? 'active' : ''}`}
        onMouseEnter={() => setActive(i)}
        onClick={() => activateRow(row)}
      >
        <Cover src={r.cover} title={r.title} creator={r.creator} className="qs-cover" />
        <div className="qs-info">
          <strong className="clamp-1">{r.title}</strong>
          <span className="clamp-1">{metaParts.join(' · ') || '—'}</span>
          <div className="qs-pills">
            <span className={`pill ${tone}`}>{kindText}</span>
            <span className="pill">{sourceLabel(r.source)}</span>
            {r.externalRating ? (
              <span className="pill gold">
                <Star size={10} fill="currentColor" strokeWidth={0} />
                <span className="num">{r.externalRating.toFixed(1)}</span>
              </span>
            ) : null}
          </div>
        </div>
        <div className="qs-row-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() => addFromResult(r, 'done')}
            title={`${doneButtonLabel(r.mediaType)} — علّمها خلصت`}
          >
            <Check size={13} strokeWidth={3} /> {doneButtonLabel(r.mediaType)}
          </button>
          <button
            type="button"
            className="btn btn-icon sm"
            onClick={() => addFromResult(r, 'want')}
            aria-label={`${wantText}: ${r.title}`}
            title={wantText}
          >
            <BookmarkPlus size={15} />
          </button>
          {r.coverSourceUrl ? (
            <a
              className="btn btn-icon sm qs-ext"
              href={r.coverSourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`افتح مصدر غلاف ${r.title}`}
              title="مصدر الغلاف"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink size={14} />
            </a>
          ) : null}
          {r.sourceUrl ? (
            <a
              className="btn btn-icon sm qs-ext"
              href={r.sourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`افتح مصدر ${r.title}`}
              title="افتح المصدر"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink size={14} />
            </a>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={quickOpen}
      onClose={closeQuickSearch}
      size="search"
      ariaLabel="البحث السريع"
      layer={240}
      hideClose
      initialFocusRef={inputRef}
      className="qs-panel"
    >
      <div className="qs">
        <div className="qs-search-row">
          <Search size={21} className="qs-search-ico" />
          <input
            ref={inputRef}
            className="qs-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="دوّر على كتاب، رواية، فيلم، أو مسلسل…"
            aria-label="ابحث في كل المصادر"
            role="combobox"
            aria-expanded={showRows}
            aria-controls="qs-results"
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
          {loading && searching ? (
            <span className="qs-spinner" aria-label="بندوّر">
              <Loader2 size={19} className="spin" />
            </span>
          ) : query ? (
            <button
              type="button"
              className="qs-clear"
              onClick={() => {
                setQuery('');
                setOutcome(null);
                inputRef.current?.focus();
              }}
              aria-label="امسح البحث"
            >
              <X size={16} />
            </button>
          ) : (
            <span className="kbd qs-esc">Esc</span>
          )}
        </div>

        <div className="qs-toolbar">
          <Segmented<Scope>
            layoutId="qs-scope"
            calm
            small
            ariaLabel="نطاق البحث"
            value={scope}
            onChange={(v) => {
              setScope(v);
              setActive(0);
              inputRef.current?.focus();
            }}
            options={[
              { value: 'all', label: 'الكل' },
              { value: 'book', label: 'كتب وروايات' },
              { value: 'screen', label: 'أفلام ومسلسلات' },
            ]}
          />
          <span className="qs-toolbar-hint">
            {!searching ? (
              <>
                <Sparkles size={13} /> اكتب حرفين على الأقل وابدأ
              </>
            ) : loading ? (
              'بندوّر في المصادر…'
            ) : outcome?.isOffline ? (
              `${outcome.results.length} نتيجة محفوظة محليًا (وضع بدون إنترنت)`
            ) : outcome ? (
              `${outcome.results.length} نتيجة أونلاين · ${outcome.sources.join(' + ')}`
            ) : (
              'اضغط Enter للبحث'
            )}
          </span>
        </div>

        <div
          className="qs-body"
          id="qs-results"
          ref={listRef}
          role={showRows ? 'listbox' : undefined}
          aria-label="نتائج البحث"
        >
          {outcome?.isOffline && searching ? (
            <div className="qs-offline" role="status">
              <AlertCircle size={15} />
              <span>
                مفيش اتصال بالمصادر — دي نتائج محفوظة من الكاش والكتالوج المبدئي.
                {outcome.errorReason ? <small> {outcome.errorReason}</small> : null}
              </span>
              <button
                type="button"
                className="qs-link"
                onClick={() => void runSearch(q, scope, true)}
                disabled={loading}
              >
                <RotateCcw size={13} /> جرّب أونلاين
              </button>
            </div>
          ) : null}

          {showDiscovery ? (
            <div className="qs-discovery">
              {recent.length > 0 ? (
                <section className="qs-block">
                  <div className="qs-block-head">
                    <h3>
                      <Clock size={14} /> آخر بحث
                    </h3>
                    <button type="button" className="qs-link" onClick={clearRecent}>
                      امسح الكل
                    </button>
                  </div>
                  <div className="qs-suggest-row">
                    {recent.map((r) => (
                      <button key={r} type="button" className="chip" onClick={() => pickSuggestion(r)}>
                        <Clock size={13} /> {r}
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="qs-block">
                <div className="qs-block-head">
                  <h3>
                    <TrendingUp size={14} /> الكل بيدوّر على
                  </h3>
                </div>
                <div className="qs-suggest-row">
                  {TRENDS[scope].map((t) => (
                    <button key={t} type="button" className="chip" onClick={() => pickSuggestion(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              </section>

              {inProgressItems.length > 0 ? (
                <section className="qs-block">
                  <div className="qs-block-head">
                    <h3>
                      <Sparkles size={14} /> كمّل اللي بدأته
                    </h3>
                  </div>
                  <div className="qs-mini-grid">
                    {inProgressItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="qs-mini"
                        onClick={() => closeAnd(() => openDetail(item.id))}
                      >
                        <Cover src={item.cover} title={item.title} creator={item.creator} />
                        <span className="qs-mini-text">
                          <strong className="clamp-1">{item.title}</strong>
                          <span>
                            <span className="num">{item.progress}%</span> · {mediaLabel(item.mediaType)}
                          </span>
                        </span>
                        <ChevronLeft size={15} />
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {showLoading ? (
            <div className="qs-rows" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <div className="qs-row qs-row-skeleton" key={i}>
                  <span className="skeleton qs-sk-cover" />
                  <div className="qs-sk-lines">
                    <span className="skeleton" style={{ width: '58%', height: 15 }} />
                    <span className="skeleton" style={{ width: '38%', height: 11 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {showError ? (
            <div className="qs-message">
              <span className="qs-message-ico error">
                <AlertCircle size={24} />
              </span>
              <strong>مقدرناش نكمّل البحث</strong>
              <p>{error}</p>
              <div className="qs-message-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void runSearch(q, scope, true)}>
                  <RotateCcw size={14} /> جرّب تاني
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => closeAnd(() => openCustomAdd(manualType))}
                >
                  <Plus size={14} /> أضف يدويًا
                </button>
              </div>
            </div>
          ) : null}

          {showNoResults ? (
            <div className="qs-message">
              <span className="qs-message-ico">
                <Search size={24} />
              </span>
              <strong>
                مفيش نتايج لـ «<bdi>{q}</bdi>»
              </strong>
              <p>جرّب الاسم بالإنجليزي أو باسم المؤلف/المخرج، أو غيّر النطاق فوق. ولو مش لاقيه خالص ضيفه يدويًا بغلافه.</p>
              <div className="qs-message-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => closeAnd(() => openCustomAdd(manualType))}
                >
                  <Plus size={14} /> أضف يدويًا
                </button>
              </div>
            </div>
          ) : null}

          {showRows ? (
            <div className="qs-rows">
              {localRows.length > 0 ? (
                <>
                  <div className="qs-group-label">
                    <span>في مكتبتك</span>
                    <em className="num">{localRows.length}</em>
                  </div>
                  {localRows.map((item, i) => renderLocalRow(item, i))}
                </>
              ) : null}
              {onlineRows.length > 0 ? (
                <>
                  <div className="qs-group-label">
                    <span>من أونلاين {outcome?.partial ? '· بعض المصادر مش متاحة' : ''}</span>
                    <em className="num">{onlineRows.length}</em>
                  </div>
                  {onlineRows.map((r, j) => renderOnlineRow(r, localRows.length + j))}
                </>
              ) : null}
              {loading && outcome ? (
                <div className="qs-refreshing">
                  <Loader2 size={14} className="spin" /> بندوّر تاني…
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="qs-foot">
          <span className="qs-foot-hints">
            <span>
              <kbd className="kbd">↑</kbd>
              <kbd className="kbd">↓</kbd> للتنقل
            </span>
            <span>
              <kbd className="kbd">Enter</kbd> يعلّمها خلصت
            </span>
            <span>
              <kbd className="kbd">Esc</kbd> للإغلاق
            </span>
          </span>
          <button type="button" className="qs-foot-add" onClick={() => closeAnd(() => openCustomAdd(manualType))}>
            <Plus size={14} /> مش لاقيه؟ أضفه يدويًا
          </button>
        </div>
      </div>
    </Modal>
  );
}
