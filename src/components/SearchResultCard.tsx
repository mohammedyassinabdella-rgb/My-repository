import { motion, useReducedMotion } from 'framer-motion';
import { BookmarkPlus, Check, ExternalLink, Image as ImageIcon, Layers, Play, Plus, Star } from 'lucide-react';
import { Cover } from './Cover';
import { useLibrary } from '../context/LibraryContext';
import { doneButtonLabel, formatMinutes, sourceLabel } from '../lib/format';
import type { SearchResult } from '../types';

/** A search result from an online source with one-click done / want actions. */
export function ResultCard({
  result,
  index = 0,
  editionBadge,
  variants,
}: {
  result: SearchResult;
  index?: number;
  /** Marks an alternative edition/version inside an expanded group. */
  editionBadge?: string;
  /** When this card is the primary of a group with other editions/remakes. */
  variants?: { count: number; expanded: boolean; onToggle: () => void };
}) {
  const { findInLibrary, addFromResult, setStatus, openDetail, addManual } = useLibrary();
  const reduce = useReducedMotion();
  const existing = findInLibrary(result);
  const isBook = result.mediaType === 'book';
  const isMovie = result.mediaType === 'movie';
  const doneLabel = doneButtonLabel(result.mediaType);
  const kindTone = isBook ? 'gold' : isMovie ? 'rose' : 'teal';
  const kindText = isBook ? (result.genre === 'رواية' ? 'رواية' : 'كتاب') : isMovie ? 'فيلم' : 'مسلسل';
  const wantText = isBook ? 'نفسي أقراه' : 'نفسي أشاهده';

  const handleDone = () => {
    if (existing) {
      if (existing.status === 'done') openDetail(existing.id);
      else setStatus(existing.id, 'done');
    } else addFromResult(result, 'done');
  };

  const handleWant = () => {
    if (existing) openDetail(existing.id);
    else openDetail(addFromResult(result, 'want').id);
  };

  const openResult = () => {
    if (existing) {
      openDetail(existing.id);
      return;
    }
    const item = addManual({
      mediaType: result.mediaType,
      title: result.title,
      creator: result.creator,
      year: result.year,
      cover: result.cover,
      coverSourceUrl: result.coverSourceUrl,
      genre: result.genre,
      description: result.description,
      pages: result.pages,
      totalMinutes: result.totalMinutes,
    }, 'want');
    openDetail(item.id);
  };

  const metaParts = [
    result.creator,
    result.year ? String(result.year) : '',
    result.totalMinutes ? formatMinutes(result.totalMinutes) : result.pages ? `${result.pages} صفحة` : '',
  ].filter(Boolean);

  return (
    <motion.article
      className={`result-card card ${existing ? 'in-library' : ''}`}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.04, 0.3), ease: [0.22, 1, 0.36, 1] }}
    >
      <button
        type="button"
        className="result-cover"
        onClick={openResult}
        aria-label={existing ? `تفاصيل ${result.title}` : `غلاف ${result.title}`}
        style={{ cursor: 'pointer' }}
      >
        <Cover src={result.cover} title={result.title} creator={result.creator} />
      </button>

      <div className="result-body">
        <div className="result-badges">
          <span className={`pill ${kindTone}`}>{kindText}</span>
          {result.externalRating ? (
            <span className="pill gold">
              <Star size={11} fill="currentColor" strokeWidth={0} />
              <span className="num">{result.externalRating.toFixed(1)}</span>
            </span>
          ) : null}
          {existing ? (
            <span className="pill green">
              <Check size={11} strokeWidth={3} /> في مكتبتك
            </span>
          ) : (
            <span className="pill">{sourceLabel(result.source)}</span>
          )}
          {editionBadge ? <span className="pill violet">{editionBadge}</span> : null}
        </div>

        <button type="button" className="result-title clamp-2" title={result.title} onClick={openResult}>
          {result.title}
        </button>
        {metaParts.length > 0 ? <p className="result-meta clamp-1">{metaParts.join(' · ')}</p> : null}
        {result.description ? <p className="result-desc clamp-3">{result.description}</p> : null}

        <div className="result-actions">
          {existing?.status === 'done' ? (
            <button type="button" className="btn btn-sm btn-success" onClick={() => openDetail(existing.id)}>
              <Check size={15} strokeWidth={2.8} /> {doneLabel}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleWant}>
                <BookmarkPlus size={15} /> {wantText}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={handleDone}>
                <Check size={15} strokeWidth={2.8} /> {doneLabel}
              </button>
            </>
          )}

          {existing ? (
            existing.status === 'done' ? null : existing.status === 'want' ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={handleWant}>
                <Check size={14} /> في القائمة
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-ghost" onClick={handleWant}>
                <Play size={14} /> التفاصيل
              </button>
            )
          ) : null}

          {variants ? (
            <button
              type="button"
              className={`btn btn-sm result-variants-btn ${variants.expanded ? 'active' : ''}`}
              onClick={variants.onToggle}
              aria-expanded={variants.expanded}
            >
              <Layers size={14} />
              {variants.expanded ? 'اخفي النسخ التانية' : `${variants.count} نسخة/إصدار تاني`}
            </button>
          ) : null}

          {result.coverSourceUrl ? (
            <a
              className="btn btn-icon sm result-link"
              href={result.coverSourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`افتح مصدر غلاف ${result.title}`}
              title="مصدر الغلاف"
            >
              <ImageIcon size={15} />
            </a>
          ) : null}
          {result.sourceUrl ? (
            <a
              className="btn btn-icon sm result-link"
              href={result.sourceUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`افتح مصدر ${result.title}`}
              title="افتح المصدر"
            >
              <ExternalLink size={15} />
            </a>
          ) : null}
        </div>
      </div>
    </motion.article>
  );
}

export function ResultSkeleton() {
  return (
    <div className="result-card card result-skeleton" aria-hidden="true">
      <div className="result-cover skeleton" />
      <div className="result-body">
        <div className="sk-row">
          <span className="skeleton" style={{ width: 54, height: 20, borderRadius: 999 }} />
          <span className="skeleton" style={{ width: 72, height: 20, borderRadius: 999 }} />
        </div>
        <span className="skeleton" style={{ width: '78%', height: 19 }} />
        <span className="skeleton" style={{ width: '52%', height: 12 }} />
        <span className="skeleton" style={{ width: '100%', height: 12 }} />
        <span className="skeleton" style={{ width: '86%', height: 12 }} />
        <div className="sk-row">
          <span className="skeleton" style={{ width: 94, height: 32, borderRadius: 999 }} />
          <span className="skeleton" style={{ width: 108, height: 32, borderRadius: 999 }} />
        </div>
      </div>
    </div>
  );
}

export function ResultSkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="results-grid">
      {Array.from({ length: count }).map((_, i) => (
        <ResultSkeleton key={i} />
      ))}
    </div>
  );
}

export function AddCustomCta({ onClick, label = 'أضف يدويًا' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={onClick}>
      <Plus size={15} /> {label}
    </button>
  );
}
