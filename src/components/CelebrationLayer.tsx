import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Sparkles, Star } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

const COLORS = ['#f6b45c', '#ffd89b', '#ff6f8e', '#58d6c2', '#8b7cf6', '#63a8ff', '#5ad69a', '#fff4e0'];

interface Piece {
  tx: number;
  ty: number;
  rot: number;
  c: string;
  w: number;
  h: number;
  delay: number;
  dur: number;
  round: boolean;
}

function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildPieces(seed: number): Piece[] {
  const rnd = seeded(seed || 1);
  const pieces: Piece[] = [];
  const count = 54;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + rnd() * 0.5;
    const reach = 150 + rnd() * 430;
    const tx = Math.cos(angle) * reach * 1.15;
    const ty = Math.sin(angle) * reach * 0.85 + 140 + rnd() * 220;
    pieces.push({
      tx,
      ty,
      rot: (rnd() > 0.5 ? 1 : -1) * (220 + rnd() * 640),
      c: COLORS[Math.floor(rnd() * COLORS.length)],
      w: 6 + Math.round(rnd() * 6),
      h: 9 + Math.round(rnd() * 9),
      delay: rnd() * 0.22,
      dur: 1.5 + rnd() * 1.1,
      round: rnd() > 0.72,
    });
  }
  return pieces;
}

export function CelebrationLayer() {
  const { celebration, clearCelebration } = useLibrary();
  const reduce = useReducedMotion();
  const nonce = celebration?.nonce ?? 0;
  const pieces = useMemo(() => buildPieces(nonce), [nonce]);

  return createPortal(
    <AnimatePresence>
      {celebration ? (
        <motion.div
          key={celebration.nonce}
          className="celebration-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          aria-live="assertive"
        >
          {!reduce ? (
            <div className="celebration-confetti" aria-hidden="true">
              <i className="celebration-ring" />
              <i className="celebration-ring r2" />
              {pieces.map((p, idx) => (
                <i
                  key={idx}
                  className={`confetti-piece ${p.round ? 'round' : ''}`}
                  style={{
                    ['--tx' as string]: `${p.tx.toFixed(1)}px`,
                    ['--ty' as string]: `${p.ty.toFixed(1)}px`,
                    ['--rot' as string]: `${p.rot.toFixed(0)}deg`,
                    ['--c' as string]: p.c,
                    ['--w' as string]: `${p.w}px`,
                    ['--h' as string]: `${p.h}px`,
                    ['--delay' as string]: `${p.delay.toFixed(2)}s`,
                    ['--dur' as string]: `${p.dur.toFixed(2)}s`,
                  }}
                />
              ))}
            </div>
          ) : null}

          <motion.button
            type="button"
            className="praise-card"
            onClick={clearCelebration}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7, y: 30, rotate: -3 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            exit={{ opacity: 0, scale: 0.86, y: -16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.05 }}
            aria-label="إغلاق رسالة التهنئة"
            title="اضغط للإغلاق"
          >
            <span className="praise-glow" aria-hidden="true" />
            <span className="praise-medal" aria-hidden="true">
              <Sparkles size={15} className="praise-spark s1" />
              <Star size={13} className="praise-spark s2" fill="currentColor" strokeWidth={0} />
              <Check size={38} strokeWidth={3.4} />
            </span>
            <strong className="praise-title">{celebration.title}</strong>
            {celebration.subtitle ? <span className="praise-sub">{celebration.subtitle}</span> : null}
            <span className="praise-hint">اضغط في أي مكان للإغلاق</span>
          </motion.button>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
