import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Flame,
  Heart,
  Moon,
  Quote,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Star,
  Sun,
  Target,
  Zap,
} from 'lucide-react';
import { Backdrop } from '../components/Backdrop';
import { CountUp } from '../components/CountUp';
import { Cover } from '../components/Cover';
import { Logo } from '../components/Logo';
import { ProgressRing } from '../components/ProgressRing';
import { useLibrary } from '../context/LibraryContext';

const MARQUEE_ROW_1 = [
  { src: '/covers/the-alchemist.jpg', title: 'The Alchemist' },
  { src: '/covers/interstellar.jpg', title: 'Interstellar' },
  { src: '/covers/breaking-bad.jpg', title: 'Breaking Bad' },
  { src: '/covers/awlad-haretna.jpg', title: 'أولاد حارتنا' },
  { src: '/covers/the-godfather.jpg', title: 'The Godfather' },
  { src: '/covers/the-midnight-library.jpg', title: 'The Midnight Library' },
  { src: '/covers/parasite.jpg', title: 'Parasite' },
  { src: '/covers/thalathiyat-gharnata.jpg', title: 'ثلاثية غرناطة' },
  { src: '/covers/arcane.jpg', title: 'Arcane' },
  { src: '/covers/1984.jpg', title: '1984' },
  { src: '/covers/oppenheimer.jpg', title: 'Oppenheimer' },
  { src: '/covers/the-little-prince.jpg', title: 'The Little Prince' },
  { src: '/covers/newtons-cradle.jpg', title: 'لعبة نيوتن' },
];

const MARQUEE_ROW_2 = [
  { src: '/covers/harry-potter.jpg', title: 'Harry Potter' },
  { src: '/covers/spirited-away.jpg', title: 'Spirited Away' },
  { src: '/covers/the-book-thief.jpg', title: 'The Book Thief' },
  { src: '/covers/dune-part-two.jpg', title: 'Dune: Part Two' },
  { src: '/covers/azazeel.jpg', title: 'عزازيل' },
  { src: '/covers/the-last-of-us.jpg', title: 'The Last of Us' },
  { src: '/covers/the-hobbit.jpg', title: 'The Hobbit' },
  { src: '/covers/the-dark-knight.jpg', title: 'The Dark Knight' },
  { src: '/covers/the-blue-elephant-film.jpg', title: 'الفيل الأزرق' },
  { src: '/covers/chernobyl.jpg', title: 'Chernobyl' },
  { src: '/covers/the-prophet.jpg', title: 'The Prophet' },
  { src: '/covers/severance.jpg', title: 'Severance' },
  { src: '/covers/the-kite-runner.jpg', title: 'The Kite Runner' },
];

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------- Hero ----------------------------------- */

function HeroCollage() {
  const reduce = useReducedMotion();
  const float = (duration: number, delay = 0, distance = 12) =>
    reduce
      ? {}
      : {
          animate: { y: [0, -distance, 0] },
          transition: { duration, repeat: Infinity, ease: 'easeInOut' as const, delay },
        };

  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hv-glow" />
      <div className="hv-ring-deco" />
      <motion.div className="hv-cover hv-main" {...float(7, 0, 10)}>
        <Cover src="/covers/the-midnight-library.jpg" title="The Midnight Library" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f1" {...float(6, 0.4, 14)}>
        <Cover src="/covers/interstellar.jpg" title="Interstellar" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f2" {...float(6.8, 0.9, 12)}>
        <Cover src="/covers/the-godfather.jpg" title="The Godfather" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f3" {...float(5.6, 0.2, 15)}>
        <Cover src="/covers/arcane.jpg" title="Arcane" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f4" {...float(7.4, 0.6, 11)}>
        <Cover src="/covers/the-alchemist.jpg" title="The Alchemist" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f5" {...float(6.2, 1.1, 13)}>
        <Cover src="/covers/awlad-haretna.jpg" title="أولاد حارتنا" priority className="shine" />
      </motion.div>
      <motion.div className="hv-cover hv-f6" {...float(7, 0.3, 12)}>
        <Cover src="/covers/breaking-bad.jpg" title="Breaking Bad" priority className="shine" />
      </motion.div>

      <motion.div className="hv-chip chip-done" {...float(5, 0.5, 8)}>
        <span className="hv-chip-icon gold">
          <Check size={17} strokeWidth={3} />
        </span>
        <div>
          <strong>خلصت «الفيل الأزرق»</strong>
          <span>+1 لحكاياتك</span>
        </div>
      </motion.div>
      <motion.div className="hv-chip chip-rate" {...float(6, 1, 9)}>
        <span className="hv-chip-icon rose">
          <Star size={16} fill="currentColor" strokeWidth={1.5} />
        </span>
        <div>
          <strong className="ltr">Interstellar</strong>
          <span>5.0 · مفضلة</span>
        </div>
      </motion.div>
      <motion.div className="hv-chip chip-goal" {...float(5.6, 0.2, 8)}>
        <ProgressRing value={63} size={40} stroke={5} id="hero-goal">
          <span className="num hv-goal-num">63%</span>
        </ProgressRing>
        <div>
          <strong>هدف الشهر</strong>
          <span>5 من 8 حكايات</span>
        </div>
      </motion.div>
    </div>
  );
}

/* ------------------------------ Marquee --------------------------------- */

function MarqueeRow({ items, reverse = false }: { items: Array<{ src: string; title: string }>; reverse?: boolean }) {
  const loop = [...items, ...items];
  return (
    <div className="marquee-row">
      <div className={`marquee-track ${reverse ? 'reverse' : ''}`}>
        {loop.map((item, i) => (
          <div className="marquee-item" key={`${item.title}-${i}`} aria-hidden={i >= items.length}>
            <Cover src={item.src} title={item.title} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------- Bento visuals ------------------------------ */

const DEMO_QUERIES = [
  {
    q: 'The Alchemist',
    badge: 'كتاب',
    results: [
      { src: '/covers/the-alchemist.jpg', title: 'The Alchemist', meta: 'Paulo Coelho · 1988' },
      { src: '/covers/the-hobbit.jpg', title: 'The Hobbit', meta: 'J.R.R. Tolkien · 1937' },
      { src: '/covers/1984.jpg', title: '1984', meta: 'George Orwell · 1949' },
    ],
  },
  {
    q: 'الفيل الأزرق',
    badge: 'رواية',
    results: [
      { src: '/covers/the-blue-elephant-novel.jpg', title: 'الفيل الأزرق', meta: 'أحمد مراد · 2012' },
      { src: '/covers/azazeel.jpg', title: 'عزازيل', meta: 'يوسف زيدان · 2008' },
      { src: '/covers/thalathiyat-gharnata.jpg', title: 'ثلاثية غرناطة', meta: 'رضوى عاشور · 1994' },
    ],
  },
  {
    q: 'Interstellar',
    badge: 'فيلم',
    results: [
      { src: '/covers/interstellar.jpg', title: 'Interstellar', meta: 'Christopher Nolan · 2014' },
      { src: '/covers/inception.jpg', title: 'Inception', meta: 'Christopher Nolan · 2010' },
      { src: '/covers/dune-part-two.jpg', title: 'Dune: Part Two', meta: 'Denis Villeneuve · 2024' },
    ],
  },
  {
    q: 'Breaking Bad',
    badge: 'مسلسل',
    results: [
      { src: '/covers/breaking-bad.jpg', title: 'Breaking Bad', meta: 'Vince Gilligan · 2008' },
      { src: '/covers/the-last-of-us.jpg', title: 'The Last of Us', meta: 'HBO · 2023' },
      { src: '/covers/chernobyl.jpg', title: 'Chernobyl', meta: 'Craig Mazin · 2019' },
    ],
  },
];

function SearchVisual() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const current = DEMO_QUERIES[index];

  useEffect(() => {
    if (reduce) {
      setTyped(current.q);
      return;
    }
    if (typed.length < current.q.length) {
      const t = window.setTimeout(() => setTyped(current.q.slice(0, typed.length + 1)), 62 + Math.random() * 46);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % DEMO_QUERIES.length);
      setTyped('');
    }, 2800);
    return () => window.clearTimeout(t);
  }, [typed, current.q, reduce]);

  return (
    <div className="sv" aria-hidden="true">
      <div className="sv-searchbar">
        <Search size={18} />
        <span className="sv-typed">
          {typed}
          <i className="sv-caret" />
        </span>
        <span className="sv-kbd num">⌘K</span>
      </div>
      <div className="sv-results">
        <AnimatePresence mode="popLayout" initial={false}>
          {current.results.map((r, i) => (
            <motion.div
              className="sv-result"
              key={`${index}-${r.title}`}
              initial={reduce ? false : { opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ delay: i * 0.07, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <Cover src={r.src} title={r.title} />
              <div className="sv-result-info">
                <strong className="clamp-1">{r.title}</strong>
                <span className="clamp-1">{r.meta}</span>
                <em className="sv-badge">
                  {i === 0 ? <Check size={11} strokeWidth={3} /> : null}
                  {i === 0 ? (current.badge === 'فيلم' || current.badge === 'مسلسل' ? 'شاهدته' : 'قرأته') : current.badge}
                </em>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function OneClickVisual() {
  const reduce = useReducedMotion();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (reduce) {
      setDone(true);
      return;
    }
    let t1 = 0;
    let t2 = 0;
    const cycle = (first: boolean) => {
      t1 = window.setTimeout(
        () => {
          setDone(true);
          t2 = window.setTimeout(() => {
            setDone(false);
            cycle(false);
          }, 2200);
        },
        first ? 1000 : 1700,
      );
    };
    cycle(true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [reduce]);

  return (
    <div className={`ocv ${done ? 'is-done' : ''}`} aria-hidden="true">
      <div className="ocv-card">
        <Cover src="/covers/dune-part-two.jpg" title="Dune: Part Two" />
        <div className="ocv-info">
          <strong className="ltr">Dune: Part Two</strong>
          <span>Denis Villeneuve · 2024</span>
          <motion.div
            className={`ocv-btn ${done ? 'done' : ''}`}
            animate={done ? { scale: [1, 1.08, 1] } : { scale: 1 }}
            transition={{ duration: 0.35 }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {done ? (
                <motion.span
                  key="done"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <CheckCircle2 size={15} /> شاهدته
                </motion.span>
              ) : (
                <motion.span
                  key="idle"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  شاهدته ✓
                </motion.span>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
      <div className="ocv-burst">
        {Array.from({ length: 10 }).map((_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <AnimatePresence>
        {done && (
          <motion.div
            className="ocv-toast"
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.95 }}
          >
            <Sparkles size={14} /> حكاية جديدة اكتملت!
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function GoalVisual() {
  return (
    <div className="goals" aria-hidden="true">
      <ProgressRing value={63} size={112} stroke={10} id="bento-goal">
        <span className="num goals-pct">63%</span>
        <span className="goals-sub">5 من 8</span>
      </ProgressRing>
      <div className="goals-bars">
        {[
          { label: 'كتب', value: 62, cls: 'gold' },
          { label: 'أفلام', value: 44, cls: 'rose' },
          { label: 'مسلسلات', value: 78, cls: 'teal' },
        ].map((b) => (
          <div className="goals-bar-row" key={b.label}>
            <span>{b.label}</span>
            <div className="goals-bar">
              <motion.i
                className={b.cls}
                initial={{ width: 0 }}
                whileInView={{ width: `${b.value}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PICK_COVERS = [
  { src: '/covers/the-song-of-achilles.jpg', title: 'The Song of Achilles' },
  { src: '/covers/dune-part-two.jpg', title: 'Dune: Part Two' },
  { src: '/covers/thalathiyat-gharnata.jpg', title: 'ثلاثية غرناطة' },
  { src: '/covers/dark.jpg', title: 'Dark' },
  { src: '/covers/crime-and-punishment.jpg', title: 'Crime and Punishment' },
];

function RandomVisual() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const t = window.setInterval(() => setIndex((p) => (p + 1) % PICK_COVERS.length), 1900);
    return () => window.clearInterval(t);
  }, [reduce]);

  const item = PICK_COVERS[index];
  return (
    <div className="rv" aria-hidden="true">
      <div className="rv-stack">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={item.title}
            className="rv-card"
            initial={reduce ? false : { opacity: 0, rotate: -14, y: 22, scale: 0.86 }}
            animate={{ opacity: 1, rotate: -4, y: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 12, y: -18, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <Cover src={item.src} title={item.title} />
          </motion.div>
        </AnimatePresence>
        <div className="rv-card rv-back" />
      </div>
      <div className="rv-side">
        <span className="rv-pick">
          <Shuffle size={13} /> اختيار الليلة
        </span>
        <strong>{item.title}</strong>
        <span className="rv-hint">لف تاني… يمكن تطلع أحلى</span>
      </div>
    </div>
  );
}

function ChartsVisual() {
  const bars = [
    { m: 'يوليو', b: 52, s: 30 },
    { m: 'أغسطس', b: 70, s: 46 },
    { m: 'سبتمبر', b: 38, s: 58 },
    { m: 'أكتوبر', b: 80, s: 34 },
    { m: 'نوفمبر', b: 62, s: 72 },
    { m: 'ديسمبر', b: 92, s: 60 },
  ];
  return (
    <div className="chv" aria-hidden="true">
      <div className="chv-bars">
        {bars.map((bar, i) => (
          <div className="chv-col" key={bar.m}>
            <motion.div
              className="chv-stack"
              initial={{ height: 0 }}
              whileInView={{ height: `${Math.round((bar.b + bar.s) * 0.86)}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.9, delay: 0.08 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              <i className="rose" style={{ height: `${Math.round((bar.s / (bar.b + bar.s)) * 100)}%` }} />
              <i className="gold" />
            </motion.div>
            <span>{bar.m}</span>
          </div>
        ))}
      </div>
      <div className="chv-side">
        <ProgressRing value={72} size={98} stroke={9} variant="cool" id="bento-charts">
          <span className="num chv-donut-num">24</span>
          <span className="chv-donut-sub">حكاية</span>
        </ProgressRing>
        <div className="chv-legend">
          <span>
            <i className="gold" /> كتب
          </span>
          <span>
            <i className="rose" /> شاشة
          </span>
        </div>
      </div>
    </div>
  );
}

function CoversVisual() {
  return (
    <div className="cv" aria-hidden="true">
      {[
        { src: '/covers/harry-potter.jpg', title: "Harry Potter and the Philosopher's Stone" },
        { src: '/covers/spirited-away.jpg', title: 'Spirited Away' },
        { src: '/covers/the-book-thief.jpg', title: 'The Book Thief' },
        { src: '/covers/severance.jpg', title: 'Severance' },
      ].map((c) => (
        <div className="cv-item" key={c.title}>
          <Cover src={c.src} title={c.title} />
        </div>
      ))}
      <div className="cv-item cv-art">
        <Cover title="حكاية جديدة" creator="مكتبتك" />
      </div>
    </div>
  );
}

/* ------------------------------ Showcase -------------------------------- */

export function Showcase() {
  const { state, toggleTheme, openQuickSearch } = useLibrary();
  const reduce = useReducedMotion();

  const reveal = (delay = 0) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 28 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '0px 0px -10% 0px' as const },
          transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="showcase" id="top">
      <Backdrop />

      {/* Nav */}
      <header className="sc-nav-wrap">
        <nav className="sc-nav" aria-label="التنقل الرئيسي">
          <a href="#/" className="sc-brand" aria-label="حكاية — الصفحة الرئيسية">
            <Logo />
          </a>
          <div className="sc-nav-links">
            <button type="button" onClick={() => scrollToId('features')}>
              المميزات
            </button>
            <button type="button" onClick={() => scrollToId('how')}>
              إزاي بتشتغل؟
            </button>
            <button type="button" onClick={() => scrollToId('start')}>
              ابدأ
            </button>
          </div>
          <div className="sc-nav-actions">
            <button
              type="button"
              className="btn btn-icon"
              onClick={toggleTheme}
              aria-label={state.theme === 'dark' ? 'فعّل الوضع الفاتح' : 'فعّل الوضع الداكن'}
              title={state.theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            >
              {state.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <a href="#/overview" className="btn btn-primary sc-nav-cta">
              افتح مكتبتك
              <ArrowLeft size={17} />
            </a>
          </div>
        </nav>
      </header>

      <main className="sc-main">
        {/* Hero */}
        <section className="hero">
          <div className="sc-container hero-grid">
            <motion.div
              className="hero-copy"
              initial={reduce ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="hero-badge">
                <Sparkles size={14} />
                مكتبتك الشخصية لكل الحكايات
              </span>
              <h1 className="hero-title">
                كل حكاية عشتها،
                <br />
                <span className="grad-text">ليها مكان هنا.</span>
              </h1>
              <p className="hero-lead">
                الكتب اللي قرأتها، والأفلام والمسلسلات اللي شاهدتها… كلها في مكتبة واحدة تليق بيها. دوّر على أي حكاية،
                دوس «خلصت» في ثانية، وشوف شغفك بيكبر قدامك.
              </p>
              <div className="hero-cta">
                <a href="#/overview" className="btn btn-primary btn-lg">
                  ابدأ مكتبتك دلوقتي
                  <ArrowLeft size={19} />
                </a>
                <button type="button" className="btn btn-ghost btn-lg" onClick={() => scrollToId('features')}>
                  <Sparkles size={17} />
                  اكتشف المميزات
                </button>
              </div>
              <div className="hero-proof">
                <div className="proof-covers" aria-hidden="true">
                  <Cover src="/covers/the-alchemist.jpg" title="The Alchemist" />
                  <Cover src="/covers/interstellar.jpg" title="Interstellar" />
                  <Cover src="/covers/breaking-bad.jpg" title="Breaking Bad" />
                  <span className="proof-plus num">+</span>
                </div>
                <div className="proof-text">
                  <div className="proof-stars">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Star key={i} size={14} fill="currentColor" strokeWidth={0} />
                    ))}
                    <strong className="num">4.9</strong>
                  </div>
                  <span>
                    آلاف الحكايات جاهزة تدوّر عليها — <b>بالعربي والإنجليزي</b>
                  </span>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={reduce ? false : { opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              <HeroCollage />
            </motion.div>
          </div>
        </section>

        {/* Cover marquee */}
        <section className="sc-marquee" aria-hidden="true">
          <MarqueeRow items={MARQUEE_ROW_1} />
          <MarqueeRow items={MARQUEE_ROW_2} reverse />
        </section>

        {/* Metrics */}
        <section className="sc-container">
          <motion.div className="metrics-band" {...reveal()}>
            {[
              { value: 12000, suffix: '+', label: 'حكاية في الفهرس', icon: <BookOpen size={17} /> },
              { value: 4, suffix: '', label: 'مصادر بحث عالمية', icon: <Search size={17} /> },
              { value: 1, suffix: ' ثانية', label: 'عشان تعلّم «خلصته»', icon: <Zap size={17} /> },
              { value: 0, suffix: ' جنيه', label: 'مجانية بالكامل', icon: <ShieldCheck size={17} /> },
            ].map((m) => (
              <div className="metric" key={m.label}>
                <strong>
                  <CountUp value={m.value} suffix={m.suffix} />
                </strong>
                <span>
                  {m.icon}
                  {m.label}
                </span>
              </div>
            ))}
          </motion.div>
        </section>

        {/* Bento features */}
        <section className="sc-section" id="features">
          <div className="sc-container">
            <motion.div className="sc-heading" {...reveal()}>
              <span className="sc-eyebrow">
                <Sparkles size={14} /> المميزات
              </span>
              <h2>
                مش مجرد تراكينج… <span className="grad-text">دي مكتبتك الحية</span>
              </h2>
              <p>كل تفصيلة اتعملت عشان تدوّر بسرعة، تعلّم بضغطة، وتستمتع وأنت بتشوف مكتبتك بتكبر.</p>
            </motion.div>

            <div className="bento">
              <motion.article className="bento-card wide" {...reveal(0.02)}>
                <div className="bento-copy">
                  <span className="icon-badge gold">
                    <Search size={21} />
                  </span>
                  <h3>دوّر على أي حكاية… والنتيجة قدامك بغلافها</h3>
                  <p>
                    كتب وروايات من Open Library وGoogle Books وInternet Archive، وأعمال وصور من Wikidata وWikimedia Commons بجانب ويكيبيديا وTVMaze. اكتب الاسم
                    بالعربي أو الإنجليزي، وشوف النتيجة بغلاف حقيقي ومعلومات حقيقية.
                  </p>
                  <div className="bento-tags">
                    <span className="pill gold">Open Library</span>
                    <span className="pill rose">Wikipedia</span>
                    <span className="pill teal">TVMaze</span>
                    <span className="pill violet">Google Books</span>
                    <span className="pill gold">Internet Archive</span>
                    <span className="pill rose">Wikidata</span>
                    <span className="pill teal">Wikimedia Commons</span>
                  </div>
                </div>
                <SearchVisual />
              </motion.article>

              <motion.article className="bento-card" {...reveal(0.06)}>
                <div className="bento-copy">
                  <span className="icon-badge rose">
                    <Zap size={21} />
                  </span>
                  <h3>دوسة واحدة… وخلصت</h3>
                  <p>مفيش فورم ولا خطوات. زرار «شاهدته ✓» أو «قرأته ✓» وبس — والباقي علينا.</p>
                </div>
                <OneClickVisual />
              </motion.article>

              <motion.article className="bento-card" {...reveal(0.04)}>
                <div className="bento-copy">
                  <span className="icon-badge teal">
                    <Target size={21} />
                  </span>
                  <h3>هدف شهري بيتحسب لوحده</h3>
                  <p>حدّد هدفك، وإحنا نعدّ معاك. كل حكاية تخلصها بتقرّبك من الـ 100%.</p>
                </div>
                <GoalVisual />
              </motion.article>

              <motion.article className="bento-card" {...reveal(0.08)}>
                <div className="bento-copy">
                  <span className="icon-badge violet">
                    <Shuffle size={21} />
                  </span>
                  <h3>مش عارف تبدأ بإيه؟</h3>
                  <p>«اختيار الليغة» بيلفلك حكاية عشوائية من قايمة «نفسي فيه» — وسيبها على الحظ.</p>
                </div>
                <RandomVisual />
              </motion.article>

              <motion.article className="bento-card" {...reveal(0.06)}>
                <div className="bento-copy">
                  <span className="icon-badge blue">
                    <BookOpen size={21} />
                  </span>
                  <h3>غلاف حقيقي لكل حكاية</h3>
                  <p>حتى لو مفيش غلاف متاح، بنصمملك غلاف فني أنيق تلقائيًا باسم الحكاية.</p>
                </div>
                <CoversVisual />
              </motion.article>

              <motion.article className="bento-card full" {...reveal(0.05)}>
                <div className="bento-copy bento-copy-wide">
                  <span className="icon-badge gold">
                    <BarChart3 size={21} />
                  </span>
                  <h3>إحصائيات تفتح النفس</h3>
                  <p>
                    شوف إنتاجك شهر بشهر، توزيع مكتبتك، أكتر الأنواع اللي بتحبها، والسلسلة اليومية اللي بتثبت إنك
                    «على وتيرة واحدة». كل حاجة بتتحدث لحظة بلحظة وأنت بتضيف.
                  </p>
                </div>
                <ChartsVisual />
              </motion.article>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="sc-section" id="how">
          <div className="sc-container">
            <motion.div className="sc-heading" {...reveal()}>
              <span className="sc-eyebrow">
                <Zap size={14} /> إزاي بتشتغل؟
              </span>
              <h2>
                ثلاث خطوات… <span className="grad-text">وتبدأ الحكاية</span>
              </h2>
              <p>مش محتاج تسجّل ولا تحمّل حاجة. مكتبتك محفوظة على جهازك وجاهزة في أي وقت.</p>
            </motion.div>

            <div className="steps">
              {[
                {
                  n: '01',
                  icon: <Search size={22} />,
                  tone: 'gold',
                  title: 'دوّر على اللي عشته',
                  text: 'اكتب اسم كتاب، رواية، فيلم، أو مسلسل — بالعربي أو الإنجليزي. هتلاقيه بغلافه ومعلوماته الحقيقية.',
                },
                {
                  n: '02',
                  icon: <CheckCircle2 size={22} />,
                  tone: 'rose',
                  title: 'دوس «خلصته» في ثانية',
                  text: 'قرأته؟ شاهدته؟ زرار واحد يعلّمه خلص ويفرحك باحتفال صغير. عايز تبدأه أو تحطه في القايمة؟ برضه دوسة.',
                },
                {
                  n: '03',
                  icon: <Flame size={22} />,
                  tone: 'teal',
                  title: 'شوف مكتبتك بتكبر',
                  text: 'تابع هدفك الشهري، السلسلة اليومية، وإنجازاتك. وكل ما تخلص حكاية، مكتبتك بتبقى أحلى.',
                },
              ].map((step, i) => (
                <motion.article className="step-card" key={step.n} {...reveal(0.05 + i * 0.08)}>
                  <span className="step-num num">{step.n}</span>
                  <span className={`icon-badge ${step.tone} lg`}>{step.icon}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* Quote */}
        <section className="sc-quote">
          <div className="sc-container">
            <motion.blockquote {...reveal()}>
              <Quote size={38} className="quote-mark" />
              <p>«الحكايات اللي عشناها هي اللي بتفضل تحكي عننا.»</p>
              <cite>— حكاية</cite>
            </motion.blockquote>
          </div>
        </section>

        {/* Final CTA */}
        <section className="sc-section sc-final" id="start">
          <div className="sc-container">
            <motion.div className="final-card" {...reveal()}>
              <div className="final-glow fg1" />
              <div className="final-glow fg2" />
              <div className="final-cover final-c1" aria-hidden="true">
                <Cover src="/covers/inception.jpg" title="Inception" />
              </div>
              <div className="final-cover final-c2" aria-hidden="true">
                <Cover src="/covers/the-little-prince.jpg" title="The Little Prince" />
              </div>
              <div className="final-inner">
                <span className="hero-badge">
                  <Heart size={13} fill="currentColor" /> ابدأ بحكاية واحدة
                </span>
                <h2>
                  جاهز تبدأ <span className="grad-text">مكتبتك؟</span>
                </h2>
                <p>
                  جرّب البحث السريع بـ <kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">K</kbd> من أي مكان، أو
                  افتح مكتبتك التجريبية وابدأ دوّر على أول حكاية.
                </p>
                <div className="final-cta">
                  <a href="#/overview" className="btn btn-primary btn-lg">
                    افتح مكتبتك
                    <ArrowLeft size={19} />
                  </a>
                  <button type="button" className="btn btn-ghost btn-lg" onClick={openQuickSearch}>
                    <Search size={17} />
                    جرّب البحث السريع
                  </button>
                </div>
                <span className="final-note">
                  <ShieldCheck size={14} /> من غير تسجيل · بياناتك محفوظة على جهازك بس
                </span>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      <footer className="sc-footer">
        <div className="sc-container sc-footer-inner">
          <div className="sc-footer-brand">
            <Logo />
            <p>كل حكاية عشتها، ليها مكان هنا.</p>
          </div>
          <div className="sc-footer-links">
            <button type="button" onClick={() => scrollToId('features')}>
              المميزات
            </button>
            <button type="button" onClick={() => scrollToId('how')}>
              إزاي بتشتغل؟
            </button>
            <a href="#/books">الكتب</a>
            <a href="#/screen">الأفلام والمسلسلات</a>
            <a href="#/overview">نظرة عامة</a>
          </div>
          <div className="sc-footer-meta">
            <span>بحث الكتب: Open Library وGoogle Books وInternet Archive · صور وبيانات الشاشة: Wikimedia Commons وWikipedia وTVMaze وWikidata</span>
            <span>
              © <span className="num">{new Date().getFullYear()}</span> حكاية — اتعملت بحب للحكايات ✨
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
