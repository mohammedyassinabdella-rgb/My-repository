import { useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  BookOpen,
  Library,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { ItemCard } from '../components/ItemCard';
import { ResultSkeletonGrid } from '../components/SearchResultCard';
import { SearchResultsGrid } from '../components/SearchResultsGrid';
import { Segmented } from '../components/Segmented';
import { useLibrary } from '../context/LibraryContext';
import { useOnlineSearch } from '../hooks/useOnlineSearch';
import { searchBooks } from '../lib/api';
import type { ItemStatus, SearchOutcome } from '../types';

type LibTab = 'all' | ItemStatus | 'favorite';
type SortKey = 'recent' | 'finished' | 'rating' | 'title';

const TRENDS = ['The Alchemist', 'Atomic Habits', 'نجيب محفوظ', 'الفيل الأزرق', 'روايات عالمية', 'علم النفس'];

const SORT_LABELS: Record<SortKey, string> = {
  recent: 'أحدث إضافة',
  finished: 'آخر ما خلصته',
  rating: 'الأعلى تقييمًا',
  title: 'أبجديًا',
};

async function booksSearchFn(query: string, _filter: string, opts?: { fresh?: boolean }): Promise<SearchOutcome> {
  return searchBooks(query, opts);
}

function sourceTone(name: string): string {
  if (name.includes('Open Library')) return 'gold';
  if (name.includes('Google')) return 'violet';
  if (name.includes('Wikipedia')) return 'rose';
  return 'teal';
}

export function Books() {
  const { state, openCustomAdd } = useLibrary();
  const search = useOnlineSearch<string>(booksSearchFn, 'all');
  const inputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<LibTab>('all');
  const [genre, setGenre] = useState('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const bookItems = useMemo(() => state.items.filter((i) => i.mediaType === 'book'), [state.items]);

  const counts = useMemo(
    () => ({
      all: bookItems.length,
      in_progress: bookItems.filter((i) => i.status === 'in_progress').length,
      done: bookItems.filter((i) => i.status === 'done').length,
      want: bookItems.filter((i) => i.status === 'want').length,
      favorite: bookItems.filter((i) => i.favorite).length,
    }),
    [bookItems],
  );

  const genres = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of bookItems) map.set(item.genre, (map.get(item.genre) || 0) + 1);
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, count]) => ({ name, count }));
  }, [bookItems]);

  const filtered = useMemo(() => {
    const list = bookItems.filter((item) => {
      if (tab === 'favorite') {
        if (!item.favorite) return false;
      } else if (tab !== 'all' && item.status !== tab) {
        return false;
      }
      if (genre !== 'all' && item.genre !== genre) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'finished') return (b.finishedAt ?? 0) - (a.finishedAt ?? 0) || b.addedAt - a.addedAt;
      if (sort === 'rating') return b.rating - a.rating || b.addedAt - a.addedAt;
      if (sort === 'title') return a.title.localeCompare(b.title, 'ar');
      return b.addedAt - a.addedAt;
    });
  }, [bookItems, tab, genre, sort]);

  const hasActiveFilters = tab !== 'all' || genre !== 'all';

  const resetFilters = () => {
    setTab('all');
    setGenre('all');
  };

  const focusSearch = () => {
    document.getElementById('books-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 350);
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
    <div className="page books-page">
      <header className="page-head">
        <div className="page-head-copy">
          <span className="page-eyebrow">
            <BookOpen size={15} /> رفّ الكتب
          </span>
          <h1>
            الكتب <span className="grad-text">والروايات</span>
          </h1>
          <p>دوّر على اللي قرأته أو نفسك فيه، علّمه بضغطة، وتابع اللي بتقرأه دلوقتي.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => openCustomAdd('book')}>
          <Plus size={17} /> أضف كتاب يدويًا
        </button>
      </header>

      {/* Online search */}
      <section className="search-panel card" id="books-search" aria-label="البحث عن كتب أونلاين">
        <div className="search-panel-glow" aria-hidden="true" />
        <div className="search-panel-head">
          <div>
            <span className="search-eyebrow">
              <Sparkles size={14} /> بحث أونلاين
            </span>
            <h2>دوّر على أي كتاب أو رواية… والنتيجة بغلافها</h2>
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
              placeholder="اسم الكتاب أو المؤلف… (مثلاً: The Alchemist أو الفيل الأزرق)"
              aria-label="ابحث عن كتاب"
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

        <div className="trend-row">
          <span className="search-mode-indicator"><span className="dot-pulse" /> بحث في مكتبتك + أونلاين</span>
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
                    ? 'بندوّر في Open Library وGoogle Books…'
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
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openCustomAdd('book')}>
                    <Plus size={15} /> أضف يدويًا
                  </button>
                </div>
              </div>
            ) : outcome && outcome.results.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">
                  <Search size={26} />
                </span>
                <h3>
                  مفيش نتايج لـ «<bdi>{search.submitted}</bdi>»
                </h3>
                <p>جرّب الاسم بالإنجليزي أو من غير «ال»، أو ابحث باسم المؤلف. ولو الكتاب مش موجود في المصادر، أضفه يدويًا في ثانية.</p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openCustomAdd('book')}>
                    <Plus size={15} /> أضف الكتاب يدويًا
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
      <section className="library-section" aria-label="مكتبة الكتب">
        <div className="section-bar">
          <div className="section-title-wrap">
            <span className="section-eyebrow">
              <Library size={14} /> رفّك
            </span>
            <h2>
              مكتبتك <span className="count-badge num">{bookItems.length}</span>
            </h2>
          </div>
          <div className="section-tools">
            <label className="sort-wrap">
              <ArrowUpDown size={15} />
              <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="ترتيب الكتب">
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
            layoutId="books-tabs"
            ariaLabel="تصفية الكتب حسب الحالة"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'all', label: 'الكل', count: counts.all },
              { value: 'in_progress', label: 'أقرأه حاليًا', count: counts.in_progress },
              { value: 'done', label: 'قرأتها', count: counts.done },
              { value: 'want', label: 'قائمة القراءة', count: counts.want },
              { value: 'favorite', label: 'المفضلة', count: counts.favorite },
            ]}
          />
        </div>

        {genres.length > 0 ? (
          <div className="genre-row">
            <button type="button" className={`chip ${genre === 'all' ? 'active' : ''}`} onClick={() => setGenre('all')}>
              كل الأنواع
            </button>
            {genres.map((g) => (
              <button type="button" key={g.name} className={`chip ${genre === g.name ? 'active' : ''}`} onClick={() => setGenre(g.name)}>
                {g.name} <span className="chip-count num">{g.count}</span>
              </button>
            ))}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">{bookItems.length === 0 ? <BookOpen size={26} /> : <Search size={26} />}</span>
            {bookItems.length === 0 ? (
              <>
                <h3>رفّ الكتب لسه فاضي</h3>
                <p>دوّر على أول كتاب فوق وعلّمه «قرأته»، أو أضف كتاب يدويًا وابدأ مكتبتك.</p>
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openCustomAdd('book')}>
                    <Plus size={15} /> أضف كتاب يدويًا
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={focusSearch}>
                    <Search size={15} /> ابحث أونلاين
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>مفيش كتب بالفلتر ده</h3>
                <p>جرّب تغيّر التاب أو النوع، أو ارجع لكل الكتب.</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                  {hasActiveFilters ? 'شوف كل الكتب' : 'إعادة الضبط'}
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
