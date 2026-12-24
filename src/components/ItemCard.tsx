import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Check, Heart, Star, Trash2 } from 'lucide-react';
import { Cover } from './Cover';
import { useLibrary } from '../context/LibraryContext';
import { doneButtonLabel, doneImperative, mediaLabel, statusLabel } from '../lib/format';
import { trackerProgressLabel, trackerShortProgress } from '../lib/tracker';
import type { LibraryItem } from '../types';

/** A library cover card with pointer-driven 3D tilt, quick actions, and progress. */
export function ItemCard({ item, showType = false, index = 0 }: { item: LibraryItem; showType?: boolean; index?: number }) {
  const { openDetail, setStatus, toggleFavorite, removeItem } = useLibrary();
  const reduce = useReducedMotion();
  const tiltRef = useRef<HTMLDivElement>(null);

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const el = tiltRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${((px - 0.5) * 13).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 9).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };

  const onLeave = () => {
    const el = tiltRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const stopKeys = (e: KeyboardEvent) => e.stopPropagation();

  const done = item.status === 'done';
  const inProgress = item.status === 'in_progress';
  const pct = Math.max(0, Math.min(100, item.progress || 0));
  const wantLabelText = item.mediaType === 'book' ? 'في قائمة القراءة' : 'في قائمة المشاهدة';

  return (
    <motion.article
      className="item-card"
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: Math.min(index * 0.03, 0.24), ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="item-tilt" ref={tiltRef} onPointerMove={onMove} onPointerLeave={onLeave}>
        <div
          className="item-cover"
          role="button"
          tabIndex={0}
          onClick={() => openDetail(item.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDetail(item.id);
            }
          }}
          aria-label={`تفاصيل ${item.title}`}
        >
          <Cover src={item.cover} title={item.title} creator={item.creator} className="shine" />
          <span className="item-glare" aria-hidden="true" />

          {done ? (
            <span className="item-done-mark" aria-hidden="true">
              <Check size={13} strokeWidth={3.2} />
            </span>
          ) : null}

          <button
            type="button"
            className={`item-fav ${item.favorite ? 'on' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(item.id);
            }}
            onKeyDown={stopKeys}
            aria-label={item.favorite ? `شيل ${item.title} من المفضلة` : `أضف ${item.title} للمفضلة`}
            title={item.favorite ? 'شيل من المفضلة' : 'أضف للمفضلة'}
          >
            <Heart size={15} fill={item.favorite ? 'currentColor' : 'none'} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            className="item-delete"
            onClick={(e) => {
              e.stopPropagation();
              removeItem(item.id);
            }}
            onKeyDown={stopKeys}
            aria-label={`احذف ${item.title} من المكتبة`}
            title="حذف مع إمكانية التراجع"
          >
            <Trash2 size={14} />
          </button>

          {inProgress ? (
            <div className="item-progress" aria-hidden="true">
              <span className="num">{pct}%</span>
              <div className="item-progress-bar">
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          ) : null}

          {!done ? (
            <div className="item-quick">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setStatus(item.id, 'done');
                }}
                onKeyDown={stopKeys}
                title={doneImperative(item.mediaType)}
              >
                <Check size={15} strokeWidth={2.8} />
                {doneButtonLabel(item.mediaType)}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="item-meta">
        <button type="button" className="item-title clamp-2" onClick={() => openDetail(item.id)} title={item.title}>
          {item.title}
        </button>
        <p className="item-creator clamp-1">
          {item.creator}
          {item.year ? ` · ${item.year}` : ''}
        </p>
        <div className="item-foot">
          {done ? (
            item.rating > 0 ? (
              <span className="item-rating" title={`تقييمك ${item.rating} من 5`}>
                <Star size={13} fill="currentColor" strokeWidth={0} />
                <span className="num">{item.rating}.0</span>
              </span>
            ) : (
              <span className="item-foot-text done">
                <Check size={13} /> {statusLabel(item.mediaType, 'done')}
              </span>
            )
          ) : inProgress ? (
            <span className="item-foot-text active" title={trackerProgressLabel(item)}>
              <span className="dot-pulse" /> {statusLabel(item.mediaType, 'in_progress')}
              <span className="item-track-num num"> · {trackerShortProgress(item)}</span>
            </span>
          ) : (
            <span className="item-foot-text">
              <Bookmark size={12} /> {wantLabelText}
            </span>
          )}
          {showType ? <span className="item-type">{mediaLabel(item.mediaType)}</span> : null}
        </div>
        {!done ? (
          <button type="button" className="item-foot-done" onClick={() => setStatus(item.id, 'done')}>
            <Check size={12} strokeWidth={2.8} /> {doneButtonLabel(item.mediaType)}
          </button>
        ) : null}
      </div>
    </motion.article>
  );
}
