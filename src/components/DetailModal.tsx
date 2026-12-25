import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Heart,
  Loader2,
  NotebookPen,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import { Modal } from './Modal';
import { Cover } from './Cover';
import { RatingStars, ratingWord } from './RatingStars';
import { Segmented } from './Segmented';
import { useLibrary } from '../context/LibraryContext';
import {
  formatDate,
  formatMinutes,
  mediaLabel,
  sourceLabel,
  statusLabel,
} from '../lib/format';
import { episodeLabel, pagesReadOf } from '../lib/tracker';
import type { ItemStatus, LibraryItem } from '../types';

const STATUSES: ItemStatus[] = ['want', 'in_progress', 'done'];

const STATUS_ICONS: Record<ItemStatus, typeof Bookmark> = {
  want: Bookmark,
  in_progress: Play,
  done: Check,
};

function DetailContent({ item, open, onClose }: { item: LibraryItem; open: boolean; onClose: () => void }) {
  const {
    setStatus,
    setProgress,
    setPagesRead,
    setEpisodeProgress,
    toggleFavorite,
    setRating,
    setNotes,
    removeItem,
  } = useLibrary();

  const [notes, setLocalNotes] = useState(item.notes ?? '');
  const [notesState, setNotesState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const itemId = item.id;
  const readPages = pagesReadOf(item);
  const [pagesDraft, setPagesDraft] = useState(String(readPages ?? 0));
  const [seasonDraft, setSeasonDraft] = useState(item.currentSeason ? String(item.currentSeason) : '');
  const [episodeDraft, setEpisodeDraft] = useState(item.currentEpisode ? String(item.currentEpisode) : '');

  // Keep local tracker inputs in sync when the stored item changes (quick
  // chips, slider, status resets, or switching to another detail).
  useEffect(() => {
    setPagesDraft(String(pagesReadOf(item) ?? 0));
  }, [item.id, item.pagesRead, item.progress, item.pages, item.status]);

  useEffect(() => {
    setSeasonDraft(item.currentSeason ? String(item.currentSeason) : '');
    setEpisodeDraft(item.currentEpisode ? String(item.currentEpisode) : '');
  }, [item.id, item.currentSeason, item.currentEpisode]);
  const pendingRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingRef.current !== null) {
      const value = pendingRef.current;
      pendingRef.current = null;
      setNotes(itemId, value);
      setNotesState('saved');
    }
  }, [itemId, setNotes]);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  // Flush pending notes when the modal closes or the item changes / unmounts.
  useEffect(() => {
    if (!open) flushRef.current();
  }, [open]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingRef.current !== null) {
        const value = pendingRef.current;
        pendingRef.current = null;
        setNotes(itemId, value);
      }
    };
  }, [itemId, setNotes]);

  const onNotesChange = (value: string) => {
    setLocalNotes(value);
    pendingRef.current = value;
    setNotesState('saving');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending !== null) setNotes(itemId, pending);
      setNotesState('saved');
    }, 650);
  };

  const onNotesBlur = () => {
    if (pendingRef.current !== null) flush();
  };

  const pct = Math.max(0, Math.min(100, item.progress || 0));
  const done = item.status === 'done';
  const favBtn = (
    <button
      type="button"
      className={`detail-fav ${item.favorite ? 'on' : ''}`}
      onClick={() => toggleFavorite(item.id)}
      aria-pressed={item.favorite}
      title={item.favorite ? 'شيل من المفضلة' : 'أضف للمفضلة'}
    >
      <Heart size={18} fill={item.favorite ? 'currentColor' : 'none'} strokeWidth={2.1} />
      <span>{item.favorite ? 'في المفضلة' : 'أضف للمفضلة'}</span>
    </button>
  );

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => setConfirmDelete(false), 4000);
      return;
    }
    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    pendingRef.current = null;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    removeItem(item.id);
  };

  const statusVerb = statusLabel(item.mediaType, 'done');
  const timeLabel =
    item.mediaType === 'book'
      ? item.pages
        ? `${item.pages} صفحة`
        : ''
      : item.totalMinutes
        ? formatMinutes(item.totalMinutes)
        : '';
  const progressDetail =
    item.status === 'done'
      ? ''
      : item.mediaType === 'book' && item.pages
        ? `قرأت ${readPages ?? 0} من ${item.pages} صفحة`
        : item.mediaType === 'series' && (item.currentSeason || item.currentEpisode)
          ? `${episodeLabel(item)}${pct > 0 ? ` · ${pct}% مكتمل` : ''}`
          : item.mediaType !== 'book' && item.totalMinutes
            ? `شاهدت ${formatMinutes(Math.round((item.totalMinutes * pct) / 100))} من ${formatMinutes(item.totalMinutes)}`
            : '';

  const handlePagesDraft = (raw: string) => {
    setPagesDraft(raw);
    if (raw.trim() === '') return;
    const n = Number(raw);
    if (Number.isFinite(n)) setPagesRead(item.id, n);
  };

  const commitPagesDraft = () => {
    const current = pagesReadOf(item) ?? 0;
    const n = Number(pagesDraft);
    if (!Number.isFinite(n) || pagesDraft.trim() === '') setPagesDraft(String(current));
    else if (n !== current) setPagesRead(item.id, n);
  };

  const handleEpisodeDraft = (nextSeason: string, nextEpisode: string) => {
    setSeasonDraft(nextSeason);
    setEpisodeDraft(nextEpisode);
    const season = nextSeason.trim() === '' ? 0 : Number(nextSeason);
    const episode = nextEpisode.trim() === '' ? 0 : Number(nextEpisode);
    if (!Number.isFinite(season) || !Number.isFinite(episode)) return;
    if (season <= 0 && episode <= 0) return;
    setEpisodeProgress(item.id, season, episode);
  };

  const resetEpisodeDraft = () => {
    setSeasonDraft(item.currentSeason ? String(item.currentSeason) : '');
    setEpisodeDraft(item.currentEpisode ? String(item.currentEpisode) : '');
  };

  const genres = item.genres && item.genres.length > 0 ? item.genres.filter((g) => g && g !== item.genre) : [];
  const kindTone = item.mediaType === 'book' ? 'gold' : item.mediaType === 'movie' ? 'rose' : 'teal';

  return (
    <div className="detail">
      <div className="detail-side">
        <div className="detail-cover-stage">
          <div
            className="detail-cover-glow"
            aria-hidden="true"
            style={item.cover ? { backgroundImage: `url("${item.cover}")` } : undefined}
          />
          <div className="detail-cover">
            <Cover src={item.cover} title={item.title} creator={item.creator} priority />
          </div>
        </div>
        <div className="detail-side-actions">
          {favBtn}
          {item.sourceUrl ? (
            <a className="btn btn-ghost btn-sm" href={item.sourceUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> المصدر
            </a>
          ) : null}
          {item.coverSourceUrl ? (
            <a className="btn btn-ghost btn-sm" href={item.coverSourceUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> مصدر الغلاف
            </a>
          ) : null}
        </div>
        <dl className="detail-meta-list">
          {timeLabel ? (
            <div>
              <dt>
                <Clock size={14} /> {item.mediaType === 'book' ? 'عدد الصفحات' : 'المدة'}
              </dt>
              <dd className="num">{timeLabel}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              <CalendarDays size={14} /> أضفته للمكتبة
            </dt>
            <dd>{formatDate(item.addedAt)}</dd>
          </div>
          {item.startedAt ? (
            <div>
              <dt>
                <Play size={14} /> بدأته
              </dt>
              <dd>{formatDate(item.startedAt)}</dd>
            </div>
          ) : null}
          {item.status === 'done' && item.finishedAt ? (
            <div>
              <dt>
                <CheckCircle2 size={14} /> {statusVerb}
              </dt>
              <dd>{formatDate(item.finishedAt)}</dd>
            </div>
          ) : null}
          <div>
            <dt>
              <FileText size={14} /> المصدر
            </dt>
            <dd>{sourceLabel(item.source)}</dd>
          </div>
        </dl>
      </div>

      <div className="detail-main">
        <div className="detail-badges">
          <span className={`pill ${kindTone}`}>{mediaLabel(item.mediaType)}</span>
          <span className="pill">{item.genre}</span>
          {genres.slice(0, 3).map((g) => (
            <span className="pill" key={g}>
              {g}
            </span>
          ))}
          {item.favorite ? (
            <span className="pill rose">
              <Heart size={11} fill="currentColor" /> مفضل
            </span>
          ) : null}
        </div>

        <h2 className="detail-title">{item.title}</h2>
        <p className="detail-byline">
          {item.creator}
          {item.year ? ` · ${item.year}` : ''}
        </p>

        {item.description ? (
          <p className="detail-desc">{item.description}</p>
        ) : (
          <p className="detail-desc faint">لسه مفيش وصف لـ «{item.title}». تقدر تضيف ملاحظاتك عنه من تحت.</p>
        )}

        <section className="detail-section" aria-label="حالة الحكاية">
          <div className="detail-section-head">
            <h3>وصلت لفين فيها؟</h3>
            {done ? (
              <span className="detail-done-chip">
                <Check size={13} strokeWidth={3} /> {statusVerb}
              </span>
            ) : null}
          </div>
          <Segmented<ItemStatus>
            layoutId="detail-status"
            ariaLabel="حالة الحكاية"
            value={item.status}
            onChange={(v) => setStatus(item.id, v)}
            options={STATUSES.map((s) => {
              const Icon = STATUS_ICONS[s];
              return {
                value: s,
                label: statusLabel(item.mediaType, s),
                icon: <Icon size={14} />,
              };
            })}
          />

          {!done ? (
            <div className="detail-progress">
              <div className="detail-progress-top">
                <label htmlFor="detail-progress-range" className="detail-progress-label">
                  نسبة التقدم
                </label>
                <span className="detail-progress-val num">{pct}%</span>
              </div>
              <input
                id="detail-progress-range"
                className="range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={pct}
                style={{ ['--fill' as string]: `${pct}%` }}
                onChange={(e) => setProgress(item.id, Number(e.target.value))}
                aria-valuetext={`${pct}%`}
              />
              <div className="detail-progress-foot">
                <span>{progressDetail || (pct === 0 ? 'لسه ما بدأتش' : '')}</span>
                <div className="detail-progress-quick">
                  {[25, 50, 75].map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`chip chip-mini ${pct === v ? 'active' : ''}`}
                      onClick={() => setProgress(item.id, v)}
                    >
                      <span className="num">{v}%</span>
                    </button>
                  ))}
                  <button type="button" className="chip chip-mini success" onClick={() => setStatus(item.id, 'done')}>
                    <Check size={12} strokeWidth={3} /> خلصتها
                  </button>
                </div>
              </div>
              {item.mediaType === 'book' && item.pages ? (
                <div className="tracker-input-row">
                  <label htmlFor="detail-pages-read">الصفحات اللي قرأتها</label>
                  <div className="tracker-number-control">
                    <input
                      id="detail-pages-read"
                      className="input tracker-number-input num"
                      type="number"
                      min={0}
                      max={item.pages}
                      step={1}
                      inputMode="numeric"
                      value={pagesDraft}
                      onChange={(event) => handlePagesDraft(event.target.value)}
                      onBlur={commitPagesDraft}
                      aria-label={`عدد الصفحات المقروءة من ${item.pages}`}
                    />
                    <span>من {item.pages}</span>
                  </div>
                </div>
              ) : null}
              {item.mediaType === 'series' ? (
                <div className="tracker-input-row">
                  <span className="tracker-input-label">مكانك في المسلسل</span>
                  <div className="tracker-number-control">
                    <label className="sr-only" htmlFor="detail-season">الموسم</label>
                    <input
                      id="detail-season"
                      className="input tracker-number-input num"
                      type="number"
                      min={1}
                      max={200}
                      step={1}
                      inputMode="numeric"
                      placeholder="موسم"
                      value={seasonDraft}
                      onChange={(event) => handleEpisodeDraft(event.target.value, episodeDraft)}
                      onBlur={resetEpisodeDraft}
                    />
                    <label className="sr-only" htmlFor="detail-episode">الحلقة</label>
                    <input
                      id="detail-episode"
                      className="input tracker-number-input num"
                      type="number"
                      min={1}
                      max={2000}
                      step={1}
                      inputMode="numeric"
                      placeholder="حلقة"
                      value={episodeDraft}
                      onChange={(event) => handleEpisodeDraft(seasonDraft, event.target.value)}
                      onBlur={resetEpisodeDraft}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="detail-done-banner">
              <span className="detail-done-ico">
                <CheckCircle2 size={22} />
              </span>
              <div>
                <strong>
                  {item.mediaType === 'book' ? 'عاش! الكتاب ده ضمن مكتبتك' : 'جامد! العمل ده ضمن إنجازاتك'}
                </strong>
                <span>
                  {item.finishedAt ? `اتعلّم ${formatDate(item.finishedAt)}` : 'اتعلّم كمكتمل'}
                  {item.rating > 0 ? ` · قيّمته ${item.rating}/5 (${ratingWord(item.rating)})` : ' · ما تنساش تقيّمه من تحت'}
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="detail-section detail-rating" aria-label="تقييمك">
          <div className="detail-section-head">
            <h3>
              <Star size={15} /> تقييمك
            </h3>
            {item.rating > 0 ? <span className="detail-rating-word">{ratingWord(item.rating)}</span> : null}
          </div>
          <div className="detail-rating-row">
            <RatingStars value={item.rating} onChange={(v) => setRating(item.id, v)} size={26} />
            <span className="detail-rating-hint">
              {item.rating > 0 ? (
                <>
                  <span className="num">{item.rating}</span> من 5 — اضغط على النجمة تاني لو عايز تشيل التقييم
                </>
              ) : (
                'اضغط على النجوم وقيّم الحكاية من 1 لـ 5'
              )}
            </span>
          </div>
        </section>

        <section className="detail-section" aria-label="ملاحظاتك">
          <div className="detail-section-head">
            <h3>
              <NotebookPen size={15} /> ملاحظاتك
            </h3>
            <span className={`detail-notes-state ${notesState}`}>
              {notesState === 'saving' ? (
                <>
                  <Loader2 size={12} className="spin" /> بيحفظ…
                </>
              ) : notesState === 'saved' ? (
                <>
                  <Check size={12} /> اتسجلت
                </>
              ) : (
                'بتتحفظ تلقائيًا'
              )}
            </span>
          </div>
          <textarea
            className="input detail-notes"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            onBlur={onNotesBlur}
            placeholder="اقتباس عجبك؟ رأيك في النهاية؟ شخصية مش هتنساها؟ اكتبها هنا…"
            rows={3}
            maxLength={1500}
            aria-label="ملاحظاتك عن العمل"
          />
        </section>

        <div className="detail-footer">
          <div className="detail-delete-wrap">
            {confirmDelete ? (
              <>
                <button type="button" className="btn btn-danger-soft btn-sm" onClick={handleDelete}>
                  <Trash2 size={14} /> أيوة، شيلها من المكتبة
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
                  لا خلّيها
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm detail-delete" onClick={handleDelete}>
                <Trash2 size={14} /> شيل من المكتبة
              </button>
            )}
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            تمام، اقفل
          </button>
        </div>
      </div>
    </div>
  );
}

export function DetailModal() {
  const { state, detailId, closeDetail } = useLibrary();
  const item = detailId ? state.items.find((i) => i.id === detailId) : undefined;
  const lastItemRef = useRef<LibraryItem | null>(null);
  if (item) lastItemRef.current = item;
  const shown = item ?? lastItemRef.current;

  return (
    <Modal
      open={Boolean(item)}
      onClose={closeDetail}
      size="lg"
      ariaLabel={shown ? `تفاصيل ${shown.title}` : 'تفاصيل الحكاية'}
      layer={200}
      className="detail-panel"
    >
      {shown ? <DetailContent key={shown.id} item={shown} open={Boolean(item)} onClose={closeDetail} /> : <div className="detail" />}
    </Modal>
  );
}


