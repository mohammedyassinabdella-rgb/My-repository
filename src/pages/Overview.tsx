import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clapperboard,
  Clock,
  FileText,
  Flame,
  Heart,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { Cover } from '../components/Cover';
import { CountUp } from '../components/CountUp';
import { ProgressRing } from '../components/ProgressRing';
import { useLibrary } from '../context/LibraryContext';
import {
  getDistribution,
  getMonthlyChart,
  type DistributionSlice,
  type GoalProgress,
  type LibraryStats,
} from '../lib/analytics';
import {
  formatDecimal,
  formatFullToday,
  formatMinutes,
  formatNumber,
  greetingForHour,
  mediaLabel,
  relativeTime,
  statusLabel,
} from '../lib/format';
import type { Achievement, ActivityEntry, ItemStatus } from '../types';

/* ------------------------------ Helpers --------------------------------- */

function buildSummary(stats: LibraryStats, goal: GoalProgress): string {
  if (stats.total === 0) return 'مكتبتك فاضية ولسه الحكاية ما بدأتش. دوّر على أول كتاب أو فيلم وابدأ.';
  const parts: string[] = [];
  if (goal.doneThisMonth > 0) {
    parts.push(`خلصت ${goal.doneThisMonth} ${goal.doneThisMonth === 1 ? 'حكاية' : 'حكايات'} في ${goal.monthName}`);
  } else {
    parts.push(`لسه مفيش حكايات خلصتها في ${goal.monthName}`);
  }
  parts.push(goal.remaining === 0 ? 'وكملت هدف الشهر 🎉' : `وفاضل ${goal.remaining} على هدفك`);
  if (stats.inProgress > 0) {
    parts.push(`وعندك ${stats.inProgress} ${stats.inProgress === 1 ? 'حكاية شغالة' : 'حكايات شغالة'} دلوقتي`);
  }
  return `${parts.join('، ')}.`;
}

const ACT_META: Record<ActivityEntry['kind'], { icon: LucideIcon; cls: string }> = {
  done: { icon: Check, cls: 'green' },
  started: { icon: Play, cls: 'gold' },
  added: { icon: Plus, cls: 'violet' },
  favorite: { icon: Heart, cls: 'rose' },
  progress: { icon: TrendingUp, cls: 'blue' },
};

function activitySentence(a: ActivityEntry) {
  const t = <strong>«{a.title}»</strong>;
  switch (a.kind) {
    case 'done':
      return a.mediaType === 'book' ? <>خلصت {t} 🎉</> : <>شاهدت {t} 🎬</>;
    case 'started':
      return <>بدأت {t}</>;
    case 'added':
      return <>ضفت {t} لقائمتك</>;
    case 'favorite':
      return <>حطيت {t} في المفضلة</>;
    case 'progress':
      return <>كمّلت في {t}</>;
    default:
      return <>{t}</>;
  }
}

const ACH_ICONS: Record<Achievement['icon'], LucideIcon> = {
  sparkles: Sparkles,
  book: BookOpen,
  clapper: Clapperboard,
  flame: Flame,
  trophy: Trophy,
  star: Star,
};

const ACH_TONES: Record<Achievement['icon'], string> = {
  sparkles: 'gold',
  book: 'teal',
  clapper: 'rose',
  flame: 'rose',
  trophy: 'violet',
  star: 'gold',
};

/* ------------------------------- Donut ---------------------------------- */

function LibraryDonut({ slices, total }: { slices: DistributionSlice[]; total: number }) {
  const [on, setOn] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setOn(true), 120);
    return () => window.clearTimeout(t);
  }, []);

  const size = 164;
  const stroke = 20;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sum = Math.max(1, total);
  let acc = 0;
  const active = hover ? slices.find((s) => s.key === hover) : null;

  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="توزيع مكتبتك بين كتب وأفلام ومسلسلات">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {slices
          .filter((s) => s.value > 0)
          .map((s) => {
            const frac = s.value / sum;
            const dash = Math.max(0, frac * c - 3);
            const offset = -acc * c;
            acc += frac;
            return (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={hover === s.key ? stroke + 4 : stroke}
                strokeDasharray={on ? `${dash} ${c - dash}` : `0 ${c}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{ transition: 'stroke-dasharray 1s cubic-bezier(.22,1,.36,1), stroke-width .2s ease' }}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
              />
            );
          })}
      </svg>
      <div className="donut-center">
        <strong className="num">{active ? formatNumber(active.value) : formatNumber(total)}</strong>
        <span>{active ? active.label : 'حكاية'}</span>
      </div>
    </div>
  );
}

/* ------------------------------- Page ----------------------------------- */

export function Overview() {
  const {
    state,
    stats,
    goal,
    streak,
    achievements,
    setStatus,
    openQuickSearch,
    openCustomAdd,
    openSettings,
    openDetail,
  } = useLibrary();
  const reduce = useReducedMotion();

  const chart = useMemo(() => getMonthlyChart(state.items, 6), [state.items]);
  const distribution = useMemo(() => getDistribution(state.items), [state.items]);
  const sixMonthTotal = chart.reduce((sum, b) => sum + b.total, 0);
  const maxTotal = Math.max(...chart.map((b) => b.total), 1);
  const niceMax = Math.max(4, Math.ceil(maxTotal / 4) * 4);
  const ticks = [niceMax, (niceMax * 3) / 4, niceMax / 2, niceMax / 4, 0];

  const inProgress = useMemo(
    () =>
      state.items
        .filter((i) => i.status === 'in_progress')
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)),
    [state.items],
  );

  const wantItems = useMemo(() => state.items.filter((i) => i.status === 'want'), [state.items]);
  const [pickedId, setPickedId] = useState<string | null>(() =>
    wantItems.length ? wantItems[Math.floor(Math.random() * wantItems.length)].id : null,
  );
  const picked = wantItems.find((i) => i.id === pickedId) ?? wantItems[0] ?? null;

  const shufflePick = () => {
    if (wantItems.length === 0) return;
    if (wantItems.length === 1) {
      setPickedId(wantItems[0].id);
      return;
    }
    let next = wantItems[Math.floor(Math.random() * wantItems.length)].id;
    let guard = 0;
    while (next === picked?.id && guard < 6) {
      next = wantItems[Math.floor(Math.random() * wantItems.length)].id;
      guard += 1;
    }
    setPickedId(next);
  };

  const recentActivity = state.activity.slice(0, 8);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const pagesLabel = formatNumber(stats.pagesRead);
  const hours = stats.hoursWatched;
  const hoursLabel = hours >= 100 ? formatNumber(hours) : formatDecimal(hours, hours >= 10 ? 0 : 1).replace(/\.0$/, '');

  const summary = buildSummary(stats, goal);

  const greeting = greetingForHour();
  const pickButtonLabel = (status: ItemStatus) =>
    status === 'done' ? 'خلصتها ✓' : status === 'in_progress' ? 'بدأته بالفعل ✓' : 'ابدأه دلوقتي';

  return (
    <div className="page overview-page">
      {/* Greeting + goal */}
      <section className="ov-top">
        <motion.div
          className="ov-hello card"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="ov-hello-glow" aria-hidden="true" />
          <span className="ov-date">
            <CalendarDays size={15} /> {formatFullToday()}
          </span>
          <h1>
            {greeting}
            {greeting.endsWith('؟') ? ' ' : '، '}
            {state.profile.name} <span className="wave">👋</span>
          </h1>
          <p className="ov-summary">{summary}</p>
          <div className="ov-hello-actions">
            <button type="button" className="btn btn-primary" onClick={openQuickSearch}>
              <Search size={17} /> دوّر وعلّم حكاية خلصتها
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => openCustomAdd('book')}>
              <Plus size={17} /> أضف يدويًا
            </button>
          </div>
          <div className="ov-mini-chips">
            <span className="ov-mini-chip">
              <Flame size={14} /> سلسلة <strong className="num">{streak}</strong> {streak === 1 ? 'يوم' : 'أيام'}
            </span>
            <span className="ov-mini-chip">
              <Heart size={14} /> <strong className="num">{stats.favorites}</strong> في المفضلة
            </span>
            <span className="ov-mini-chip">
              <Star size={14} /> متوسط تقييمك <strong className="num">{stats.ratedCount ? stats.avgRating.toFixed(1) : '—'}</strong>
            </span>
          </div>
        </motion.div>

        <motion.div
          className="ov-goal card"
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="ov-goal-head">
            <div className="ov-goal-title">
              <span className="icon-badge gold sm">
                <Target size={18} />
              </span>
              <div>
                <h2>هدف {goal.monthName}</h2>
                <span>هدفك الشهري من الحكايات</span>
              </div>
            </div>
            <button type="button" className="btn btn-icon sm" onClick={openSettings} aria-label="عدّل هدف الشهر" title="عدّل الهدف">
              <Pencil size={15} />
            </button>
          </div>

          <div className="ov-goal-body">
            <ProgressRing value={goal.percent} size={132} stroke={11} id="overview-goal">
              <span className="ov-goal-pct num">{goal.percent}%</span>
              <span className="ov-goal-count">
                <span className="num">{goal.doneThisMonth}</span> من <span className="num">{goal.goal}</span>
              </span>
            </ProgressRing>
            <div className="ov-goal-info">
              {goal.remaining === 0 ? (
                <strong className="ov-goal-msg done">مبروك! كملت هدف الشهر 🎉</strong>
              ) : (
                <strong className="ov-goal-msg">
                  فاضل{' '}
                  {goal.remaining === 2 ? (
                    'حكايتين'
                  ) : (
                    <>
                      <span className="num">{goal.remaining}</span>{' '}
                      {goal.remaining <= 10 ? 'حكايات' : 'حكاية'}
                    </>
                  )}{' '}
                  عشان تكمّل الهدف
                </strong>
              )}
              <p>
                {goal.daysLeft > 0 ? (
                  <>
                    {goal.daysLeft === 1 ? (
                      'فاضل يوم واحد'
                    ) : goal.daysLeft === 2 ? (
                      'فاضل يومين'
                    ) : (
                      <>
                        فاضل <span className="num">{goal.daysLeft}</span> {goal.daysLeft <= 10 ? 'أيام' : 'يوم'}
                      </>
                    )}{' '}
                    في {goal.monthName} — تقدر تكسرها 💪
                  </>
                ) : (
                  'آخر يوم في الشهر — لسه فيه فرصة!'
                )}
              </p>
              <div className="ov-goal-bar" aria-hidden="true">
                <motion.i
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${goal.percent}%` }}
                  transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Stats */}
      <section className="ov-stats" aria-label="إحصائيات المكتبة">
        {[
          {
            label: 'كتب قرأتها',
            value: stats.doneBooks,
            icon: BookOpen,
            tone: 'gold',
            sub: `${pagesLabel} صفحة اتعاشت معاك`,
          },
          {
            label: 'أعمال شاهدتها',
            value: stats.doneScreen,
            icon: Clapperboard,
            tone: 'rose',
            sub: `${hoursLabel} ساعة قدام الشاشة`,
          },
          {
            label: 'شغال عليه دلوقتي',
            value: stats.inProgress,
            icon: Play,
            tone: 'teal',
            sub: stats.inProgress > 0 ? 'كمّلهم وخلصهم 💪' : 'مفيش حكاية مفتوحة',
          },
          {
            label: 'متوسط تقييمك',
            value: stats.avgRating,
            decimals: 1,
            suffix: stats.ratedCount ? ' من 5' : '',
            icon: Star,
            tone: 'violet',
            sub: stats.ratedCount > 0 ? `من ${stats.ratedCount} تقييم` : 'لسه مقيّمتش حاجة',
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.article
              className={`stat-card card tone-${card.tone}`}
              key={card.label}
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="stat-orb" aria-hidden="true" />
              <div className="stat-top">
                <span className={`icon-badge sm ${card.tone}`}>
                  <Icon size={18} />
                </span>
                <span className="stat-label">{card.label}</span>
              </div>
              <strong className="stat-value">
                <CountUp value={card.value} decimals={card.decimals ?? 0} suffix={card.suffix ?? ''} />
              </strong>
              <span className="stat-sub">{card.sub}</span>
            </motion.article>
          );
        })}
      </section>

      {/* Charts */}
      <section className="ov-charts">
        <motion.div
          className="chart-card card"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '0px 0px -8% 0px' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="card-head">
            <div>
              <h2>إنتاجك آخر 6 شهور</h2>
              <p>عدد الحكايات اللي خلصتها كل شهر — إجمالي {sixMonthTotal} حكاية</p>
            </div>
            <div className="chart-legend">
              <span>
                <i className="gold" /> كتب
              </span>
              <span>
                <i className="rose" /> أفلام ومسلسلات
              </span>
            </div>
          </div>

          <div className="bar-chart">
            <div className="bar-yaxis" aria-hidden="true">
              {ticks.map((t, i) => (
                <span key={i} className="num">
                  {t}
                </span>
              ))}
            </div>
            <div className="bar-plot">
              <div className="bar-gridlines" aria-hidden="true">
                {ticks.map((_, i) => (
                  <i key={i} />
                ))}
              </div>
              {chart.map((b, i) => {
                const pct = b.total > 0 ? Math.max(8, (b.total / niceMax) * 100) : 0;
                return (
                  <div className="bar-col" key={b.key} title={`${b.label}: ${b.total} حكاية`}>
                    <div className="bar-track">
                      <span className="bar-tip">
                        <strong>{b.label}</strong>
                        <span>
                          <i className="gold" /> <span className="num">{b.books}</span> كتب · <i className="rose" />{' '}
                          <span className="num">{b.screen}</span> شاشة
                        </span>
                      </span>
                      {b.total > 0 ? (
                        <motion.div
                          className="bar-stack"
                          initial={reduce ? false : { height: 0 }}
                          whileInView={{ height: `${pct}%` }}
                          viewport={{ once: true, margin: '0px 0px -8% 0px' }}
                          transition={{ duration: 0.85, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {b.screen > 0 ? <i className="rose" style={{ height: `${(b.screen / b.total) * 100}%` }} /> : null}
                          {b.books > 0 ? <i className="gold" style={b.screen > 0 ? { flex: 1 } : { height: '100%' }} /> : null}
                        </motion.div>
                      ) : (
                        <span className="bar-zero" />
                      )}
                    </div>
                    <span className={`bar-label ${b.isCurrent ? 'current' : ''}`}>{b.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>

        <motion.div
          className="donut-card card"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '0px 0px -8% 0px' }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="card-head">
            <div>
              <h2>توزيع مكتبتك</h2>
              <p>شكل رفّك بين الكتب والشاشة</p>
            </div>
          </div>
          <div className="donut-body">
            <LibraryDonut slices={distribution} total={stats.total} />
            <ul className="donut-legend">
              {distribution.map((s) => {
                const pct = stats.total > 0 ? Math.round((s.value / stats.total) * 100) : 0;
                return (
                  <li key={s.key}>
                    <span className="donut-legend-name">
                      <i style={{ background: s.color }} /> {s.label}
                    </span>
                    <span className="donut-legend-val">
                      <strong className="num">{s.value}</strong>
                      <em className="num">{pct}%</em>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="donut-foot">
            <Sparkles size={14} />
            <span>
              مكتبتك فيها <strong className="num">{stats.doneBooks + stats.doneScreen}</strong> حكاية خلصتها من أصل{' '}
              <strong className="num">{stats.total}</strong>
            </span>
          </div>
        </motion.div>
      </section>

      {/* Continue */}
      <section className="ov-continue">
        <div className="block-head">
          <div>
            <span className="section-eyebrow">
              <Play size={13} /> كمّل على مهلك
            </span>
            <h2>
              كمّل اللي بدأته <span className="count-badge num">{inProgress.length}</span>
            </h2>
          </div>
        </div>

        {inProgress.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">
              <Play size={26} />
            </span>
            <h3>مفيش حكاية مفتوحة دلوقتي</h3>
            <p>ابدأ كتاب أو مسلسل من قائمتك، وهتلاقيه هنا عشان تكمّله بضغطة.</p>
            <div className="empty-actions">
              <a href="#/books" className="btn btn-ghost btn-sm">
                <BookOpen size={15} /> مكتبة الكتب
              </a>
              <a href="#/screen" className="btn btn-ghost btn-sm">
                <Clapperboard size={15} /> الأفلام والمسلسلات
              </a>
            </div>
          </div>
        ) : (
          <div className="continue-grid">
            {inProgress.map((item, i) => (
              <motion.article
                className="continue-card card"
                key={item.id}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
              >
                <button type="button" className="continue-cover" onClick={() => openDetail(item.id)} aria-label={`تفاصيل ${item.title}`}>
                  <Cover src={item.cover} title={item.title} creator={item.creator} />
                </button>
                <div className="continue-body">
                  <div className="continue-top">
                    <span className="pill">{mediaLabel(item.mediaType)}</span>
                    <span className="continue-time">{item.startedAt ? `بدأته ${relativeTime(item.startedAt)}` : ''}</span>
                  </div>
                  <button type="button" className="continue-title clamp-1" onClick={() => openDetail(item.id)} title={item.title}>
                    {item.title}
                  </button>
                  <p className="continue-meta clamp-1">
                    {item.creator}
                    {item.totalMinutes ? ` · ${formatMinutes(Math.round((item.totalMinutes * item.progress) / 100))} خلصوا من ${formatMinutes(item.totalMinutes)}` : item.pages ? ` · ${Math.round((item.pages * item.progress) / 100)} صفحة من ${item.pages}` : ''}
                  </p>
                  <div className="continue-progress">
                    <div className="continue-bar" role="progressbar" aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`تقدم ${item.title}`}>
                      <motion.i
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${item.progress}%` }}
                        transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <span className="num">{item.progress}%</span>
                  </div>
                  <div className="continue-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setStatus(item.id, 'done')}>
                      <Check size={15} strokeWidth={2.8} /> {statusLabel(item.mediaType, 'done')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openDetail(item.id)}>
                      التفاصيل <ChevronLeft size={14} />
                    </button>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </section>

      {/* Activity + picks + achievements */}
      <section className="ov-bottom">
        <motion.div
          className="activity-card card"
          initial={reduce ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '0px 0px -6% 0px' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="card-head">
            <div>
              <h2>آخر الحكايات</h2>
              <p>أحدث نشاط في مكتبتك</p>
            </div>
            <span className="icon-badge violet sm">
              <Clock size={18} />
            </span>
          </div>

          {recentActivity.length === 0 ? (
            <div className="activity-empty">
              <Sparkles size={22} />
              <p>لسه مفيش نشاط. أول ما تعلّم حكاية «خلصتها» هتلاقيها هنا.</p>
            </div>
          ) : (
            <ul className="activity-list">
              {recentActivity.map((a) => {
                const meta = ACT_META[a.kind];
                const Icon = meta.icon;
                return (
                  <li className="activity-item" key={a.id}>
                    <span className={`activity-ico ${meta.cls}`}>
                      <Icon size={15} strokeWidth={2.6} />
                    </span>
                    <div className="activity-text">
                      <p>{activitySentence(a)}</p>
                      <span>
                        {relativeTime(a.at)} · {mediaLabel(a.mediaType)}
                      </span>
                    </div>
                    <Cover src={a.cover} title={a.title} className="activity-cover" />
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>

        <div className="ov-col">
          <motion.div
            className="pick-card card"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '0px 0px -6% 0px' }}
            transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="pick-glow" aria-hidden="true" />
            <div className="card-head">
              <div className="pick-head">
                <span className="icon-badge violet sm">
                  <Shuffle size={18} />
                </span>
                <div>
                  <h2>اقتراح الليغة</h2>
                  <p>مش عارف تبدأ بإيه؟ سيبها على الحظ</p>
                </div>
              </div>
            </div>

            {wantItems.length === 0 || !picked ? (
              <div className="pick-empty">
                <p>قائمة «نفسي فيه» فاضية. ضيف كام حكاية من البحث، وبعدين ارجع هنا واسحب اختيار الليلة.</p>
                <div className="empty-actions">
                  <a href="#/books" className="btn btn-ghost btn-sm">
                    <BookOpen size={15} /> كتب
                  </a>
                  <a href="#/screen" className="btn btn-ghost btn-sm">
                    <Clapperboard size={15} /> شاشة
                  </a>
                </div>
              </div>
            ) : (
              <div className="pick-body">
                <div className="pick-cover-wrap">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.button
                      type="button"
                      key={picked.id}
                      className="pick-cover"
                      onClick={() => openDetail(picked.id)}
                      initial={reduce ? false : { opacity: 0, rotate: -12, y: 18, scale: 0.88 }}
                      animate={{ opacity: 1, rotate: -3, y: 0, scale: 1 }}
                      exit={{ opacity: 0, rotate: 10, y: -14, scale: 0.9 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                      aria-label={`تفاصيل ${picked.title}`}
                    >
                      <Cover src={picked.cover} title={picked.title} creator={picked.creator} />
                    </motion.button>
                  </AnimatePresence>
                  <span className="pick-shadow" aria-hidden="true" />
                </div>
                <div className="pick-info">
                  <div className="pick-pills">
                    <span className={`pill ${picked.mediaType === 'book' ? 'gold' : picked.mediaType === 'movie' ? 'rose' : 'teal'}`}>
                      {mediaLabel(picked.mediaType)}
                    </span>
                    <span className="pill">{picked.genre}</span>
                  </div>
                  <h3 className="clamp-2">{picked.title}</h3>
                  <p className="pick-meta clamp-1">
                    {picked.creator}
                    {picked.year ? ` · ${picked.year}` : ''}
                  </p>
                  {picked.description ? <p className="pick-desc clamp-2">{picked.description}</p> : null}
                </div>
              </div>
            )}

            {wantItems.length > 0 && picked ? (
              <div className="pick-actions">
                {picked.status === 'want' ? (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setStatus(picked.id, 'in_progress')}>
                    <Play size={15} /> {pickButtonLabel(picked.status)}
                  </button>
                ) : (
                  <button type="button" className="btn btn-success btn-sm" onClick={() => openDetail(picked.id)}>
                    <Check size={15} /> {pickButtonLabel(picked.status)}
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={shufflePick}>
                  <Shuffle size={15} /> لف تاني
                </button>
                <span className="pick-count">
                  <span className="num">{wantItems.length}</span> في القائمة
                </span>
              </div>
            ) : null}
          </motion.div>

          <motion.div
            className="ach-card card"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '0px 0px -6% 0px' }}
            transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="card-head">
              <div>
                <h2>إنجازاتك</h2>
                <p>
                  <span className="num">{unlockedCount}</span> من <span className="num">{achievements.length}</span> شارات مفتوحة
                </p>
              </div>
              <span className="icon-badge gold sm">
                <Trophy size={18} />
              </span>
            </div>

            <div className="ach-grid">
              {achievements.map((a) => {
                const Icon = ACH_ICONS[a.icon];
                const tone = ACH_TONES[a.icon];
                return (
                  <div className={`ach-item ${a.unlocked ? 'unlocked' : ''}`} key={a.id} title={a.description}>
                    <span className={`ach-ico icon-badge sm ${tone}`}>
                      <Icon size={17} />
                    </span>
                    <div className="ach-text">
                      <strong>{a.title}</strong>
                      <div className="ach-progress">
                        <div className="ach-bar" aria-hidden="true">
                          <i style={{ width: `${Math.min(100, Math.round((a.progress / a.target) * 100))}%` }} />
                        </div>
                        <span className="num">
                          {a.unlocked ? (
                            <>
                              <CheckCircle2 size={12} /> مفتوح
                            </>
                          ) : (
                            `${a.progress}/${a.target}`
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="ach-note">
              <FileText size={13} /> كل ما تخلص حكاية وتقيّمها، بتفتح شارات جديدة.
            </p>
          </motion.div>
        </div>
      </section>

      <a href="#/books" className="ov-quick-link" aria-hidden="true" tabIndex={-1}>
        <ArrowLeft size={14} />
      </a>
    </div>
  );
}
