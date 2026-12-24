import { useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  Clapperboard,
  Film,
  Library,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  Tv,
  X,
} from 'lucide-react';
import { ItemCard } from '../components/ItemCard';
import { ResultSkeletonGrid } from '../components/SearchResultCard';
import { SearchResultsGrid } from '../components/SearchResultsGrid';
import { Segmented } from '../components/Segmented';
import { useLibrary } from '../context/LibraryContext';
import { useOnlineSearch } from '../hooks/useOnlineSearch';
import { searchScreen, type ScreenFilter } from '../lib/api';
import type { ItemStatus, SearchOutcome } from '../types';

type LibTab = 'all' | ItemStatus | 'favorite';
type LibKind = 'all' | 'movie' | 'series';
type SortKey = 'recent' | 'finished' | 'rating' | 'title';

const TRENDS = ['Interstellar', 'The Godfather', 'Parasite', 'Breaking Bad', 'لعبة نيوتن', 'Chernobyl'];

const SORT_LABELS: Record<SortKey, string> = {
  recent: 'أحدث إضافة',
  finished: 'آخر ما شاهدته',
  rating: 'الأعلى تقييمًا',
  title: 'أبجديًا',
};

async function screenSearchFn(query: string, filter: ScreenFilter, opts?: { fresh?: boolean }): Promise<SearchOutcome> {
  return searchScreen(query, filter, opts);
}

function sourceTone(name: string): string {
  if (name.includes('Wikipedia')) return 'rose';
  if (name.includes('TVMaze')) return 'teal';
  return 'gold';
}

export function Screen() {
  const { state, openCustomAdd } = useLibrary();
  const [searchKind, setSearchKind] = useState<ScreenFilter>('all');
  const search = useOnlineSearch<ScreenFilter>(screenSearchFn, searchKind);
  const inputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<LibTab>('all');
  const [libKind, setLibKind] = useState<LibKind>('all');
  const [genre, setGenre] = useState('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const screenItems = useMemo(() => state.items.filter((i) => i.mediaType !== 'book'), [state.items]);

  const counts = useMemo(
    () => ({
      all: screenItems.length,
      in_progress: screenItems.filter((i) => i.status === 'in_progress').length,
      done: screenItems.filter((i) => i.status === 'done').length,
      want: screenItems.filter((i) => i.status === 'want').length,
      favorite: screenItems.filter((i) => i.favorite).length,
    }),
    [screenItems],
  );

  const genres = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of screenItems) {
      if (libKind !== 'all' && item.mediaType !== libKind) continue;
      map.set(item.genre, (map.get(item.genre) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, count]) => ({ name, count }));
  }, [screenItems, libKind]);

  const activeGenre = genres.some((g) => g.name === genre) ? genre : 'all';

  const filtered = useMemo(() => {
    const list = screenItems.filter((item) => {
      if (libKind !== 'all' && item.mediaType !== libKind) return false;
      if (tab === 'favorite') {
        if (!item.favorite) return false;
      } else if (tab !== 'all' && item.status !== tab) {
        return false;
      }
      if (activeGenre !== 'all' && item.genre !== activeGenre) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'finished') return (b.finishedAt ?? 0) - (a.finishedAt ?? 0) || b.addedAt - a.addedAt;
      if (sort === 'rating') return b.rating - a.rating || b.addedAt - a.addedAt;
      if (sort === 'title') return a.title.localeCompare(b.title, 'ar');
      return b.addedAt - a.addedAt;
    });
  }, [screenItems, libKind, tab, activeGenre, sort]);

  const hasActiveFilters = tab !== 'all' || libKind !== 'all' || activeGenre !== 'all';

  const resetFilters = () => {
    setTab('all');
    setLibKind('all');
    setGenre('all');
  };

  const focusSearch = () => {
    document.getElementById('screen-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 350);
  };

  const changeSearchKind = (k: ScreenFilter) => {
    setSearchKind(k);
    if (search.submitted) void search.run(search.submitted, { filterOverride: k });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void search.run(search.query);
  };

  const triggerTrend = (t: string) => {
    search.setQuery(t);
    void search.run(t);
  };

  const outcome = search.outcome;

  return (
    <div className="page screen-page">
      <header className="page-head">
        <div className="page-head-copy">
          <span className="page-eyebrow">
            <Clapperboard size={15} /> الشاشة الكبيرة والصغيرة
          </span>
          <h1>
            الأفلام <span className="grad-text">والمسلسلات</span>
          </h1>
          <p>من كلاسيكيات السينما للمسلسلات اللي خطفت قلبك — دوّر، علّم «شاهدته»، وسيب الباقي علينا.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => openCustomAdd('movie')}>
          <Plus size={17} /> أضف عمل يدويًا
        </button>
      </header>

      {/* Online search */}
      <section className="search-panel card" id="screen-search" aria-label="البحث عن أفلام ومسلسلات أونلاين">
        <div className="search-panel-glow cool" aria-hidden="true" />
        <div className="search-panel-head">
          <div>
            <span className="search-eyebrow">
              <Sparkles size={14} /> بحث أونلاين
            </span>
            <h2>دوّر على أي فيلم أو مسلسل… والبوستر قدامك</h2>
          </div>
        </div>

        <form className="search-form" onSubmit={handleSubmit} role="search">
          <div className="search-input-wrap input-wrap">
            <Search size={20} className="input-icon" />
            <input
              ref={inputRef}
              className="input search-input"
              type="search"
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              placeholder="اسم فيلم أو مسلسل… (مثلاً: Interstellar أو لعبة نيوتن)"
              aria-label="ابحث عن فيلم أو مسلسل"
              autoComplete="off"
              spellCheck={false}
            />
            {search.query ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  search.setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="امسح النص"
              >
                <X size={16} />
              </button>
            ) : null}
          </div>
          <button type="submit" className="btn btn-primary search-submit" disabled={search.loading || search.query.trim().length < 2}>
            {search.loading ? <Loader2 size={17} className="spin" /> : <Search size={17} />}
            {search.loading ? 'بندوّر…' : 'دوّر'}
          </button>
        </form>

        <div className="search-panel-foot">
          <span className="search-mode-indicator"><span className="dot-pulse" /> بحث في مكتبتك + أونلاين</span>
          <div className="trend-row">
            <span className="trend-label">
              <TrendingUp size={14} /> جرّب:
            </span>
            {TRENDS.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${search.submitted === t ? 'active' : ''}`}
                onClick={() => triggerTrend(t)}
                disabled={search.loading}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="search-kind">
            <span className="search-kind-label">نوع العمل</span>
            <Segmented<ScreenFilter>
              layoutId="screen-search-kind"
              calm
              small
              ariaLabel="نوع العمل في البحث"
              value={searchKind}
              onChange={changeSearchKind}
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'movie', label: 'أفلام', icon: <Film size={13} /> },
                { value: 'series', label: 'مسلسلات', icon: <Tv size={13} /> },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Online results */}
      <AnimatePresence initial={false}>
        {search.submitted ? (
          <motion.section
            key="online-results"
            className="online-section"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            aria-live="polite"
          >
            <div className="online-head">
              <div className="online-title">
                <span className="online-live">
                  <span className="dot-pulse" />
                  {search.loading ? 'بندوّر في المصادر' : outcome?.isOffline ? 'نتائج محفوظة محليًا' : 'نتيجة أونلاين'}
                </span>
                <h2>
                  نتايج البحث عن «<bdi>{search.submitted}</bdi>»
                </h2>
                <p>
                  {search.loading
                    ? 'بندوّر في ويكيبيديا وTVMaze… استحملنا ثانية'
                    : search.error
                      ? 'حصلت مشكلة وإحنا بندوّر'
                      : outcome
                        ? `${outcome.results.length} نتيجة من ${outcome.sources.join(' + ')}`
                        : ''}
                </p>
              </div>
              <div className="online-head-actions">
                {!search.loading && outcome ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={search.retry}>
                    <RotateCcw size={14} /> تحديث
                  </button>
                ) : null}
                <button type="button" className="btn btn-ghost btn-sm" onClick={search.clear}>
                  <X size={15} /> إغلاق النتايج
                </button>
              </div>
            </div>

            {search.loading ? (
              <ResultSkeletonGrid count={4} />
            ) : search.error ? (
              <div className="empty-state search-error">
                <span className="empty-icon">
                  <AlertCircle size={26} />
                </span>
                <h3>مقدرناش نكمّل البحث</h3>
                <p>{search.error}</p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={search.retry}>
                    <RotateCcw size={15} /> جرّب تاني
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openCustomAdd('movie')}>
                    <Plus size={15} /> أضف يدويًا
                  </button>
                </div>
              </div>
            ) : outcome && outcome.results.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">
                  <Clapperboard size={26} />
                </span>
                <h3>
                  مفيش نتايج لـ «<bdi>{search.submitted}</bdi>»
                </h3>
                <p>جرّب الاسم بالإنجليزي، أو غيّر نوع العمل من «أفلام» لـ«مسلسلات». ولو مش لاقيه، أضفه يدويًا ببوستره.</p>
                <div className="empty-actions">
                  {searchKind !== 'all' ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setSearchKind('all');
                        void search.run(search.submitted, { filterOverride: 'all', fresh: true });
                      }}
                    >
                      دوّر في الأفلام والمسلسلات
                    </button>
                  ) : null}
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openCustomAdd('movie')}>
                    <Plus size={15} /> أضف العمل يدويًا
                  </button>
                </div>
              </div>
            ) : outcome ? (
              <>
                {outcome.isOffline ? (
                  <div className="search-status-banner" role="status">
                    <span>نتائج محفوظة محليًا — تعذّر الاتصال بالمصادر.</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={search.retry}>
                      <RotateCcw size={14} /> جرّب أونلاين
                    </button>
                    {outcome.errorReason ? <small>{outcome.errorReason}</small> : null}
                  </div>
                ) : null}
                <div className="source-pills">
                  {outcome.sources.map((src) => (
                    <span key={src} className={`pill ${sourceTone(src)}`}>
                      {src}
                    </span>
                  ))}
                  {outcome.partial ? <span className="pill">بعض المصادر مش متاحة دلوقتي</span> : null}
                </div>
                <SearchResultsGrid results={outcome.results} query={search.submitted} />
              </>
            ) : null}
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* Your library */}
      <section className="library-section" aria-label="مكتبة الأفلام والمسلسلات">
        <div className="section-bar">
          <div className="section-title-wrap">
            <span className="section-eyebrow">
              <Library size={14} /> مكتبتك
            </span>
            <h2>
              على الشاشة <span className="count-badge num">{screenItems.length}</span>
            </h2>
          </div>
          <div className="section-tools">
            <Segmented<LibKind>
              layoutId="screen-lib-kind"
              calm
              small
              ariaLabel="تصفية المكتبة حسب النوع"
              value={libKind}
              onChange={(k) => {
                setLibKind(k);
                setGenre('all');
              }}
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'movie', label: 'أفلام' },
                { value: 'series', label: 'مسلسلات' },
              ]}
            />
            <label className="sort-wrap">
              <ArrowUpDown size={15} />
              <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="ترتيب الأعمال">
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="library-toolbar">
          <Segmented<LibTab>
            layoutId="screen-tabs"
            ariaLabel="تصفية الأعمال حسب الحالة"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'all', label: 'الكل', count: counts.all },
              { value: 'in_progress', label: 'بشاهده حاليًا', count: counts.in_progress },
              { value: 'done', label: 'شاهدته', count: counts.done },
              { value: 'want', label: 'قائمة المشاهدة', count: counts.want },
              { value: 'favorite', label: 'المفضلة', count: counts.favorite },
            ]}
          />
        </div>

        {genres.length > 0 ? (
          <div className="genre-row">
            <button type="button" className={`chip ${activeGenre === 'all' ? 'active' : ''}`} onClick={() => setGenre('all')}>
              كل الأنواع
            </button>
            {genres.map((g) => (
              <button
                type="button"
                key={g.name}
                className={`chip ${activeGenre === g.name ? 'active' : ''}`}
                onClick={() => setGenre(g.name)}
              >
                {g.name} <span className="chip-count num">{g.count}</span>
              </button>
            ))}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">{screenItems.length === 0 ? <Clapperboard size={26} /> : <Search size={26} />}</span>
            {screenItems.length === 0 ? (
              <>
                <h3>الشاشة لسه فاضية</h3>
                <p>دوّر على أول فيلم أو مسلسل فوق وعلّمه «شاهدته»، أو أضف عمل يدويًا وابدأ قائمتك.</p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openCustomAdd('movie')}>
                    <Plus size={15} /> أضف عمل يدويًا
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={focusSearch}>
                    <Search size={15} /> ابحث أونلاين
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>مفيش أعمال بالفلتر ده</h3>
                <p>جرّب تغيّر التاب أو النوع، أو ارجع لكل الأفلام والمسلسلات.</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                  {hasActiveFilters ? 'شوف الكل' : 'إعادة الضبط'}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="item-grid">
            {filtered.map((item, i) => (
              <ItemCard key={item.id} item={item} index={i} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
