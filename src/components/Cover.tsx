import { useEffect, useRef, useState } from 'react';

/** If a remote image has not settled by then, swap to the typographic cover. */
const COVER_TIMEOUT_MS = 10_000;
/** Tiny images are tracking pixels / broken thumbnails, never real covers. */
const MIN_COVER_EDGE = 24;

const PLACEHOLDER_PATTERN =
  /(placehold\.|placeholder\.com|via\.placeholder|dummyimage|fakeimg|no[-_]?image|no[-_]?cover|nocover|blank\.gif|spacer\.gif|pixel\.gif)/i;

/**
 * Only allow real cover sources: http(s), local `/covers/...` paths, or image
 * data/blob URLs. Known "no cover" placeholder services are rejected so the
 * generated typographic cover is shown instead.
 */
export function cleanCoverSource(src?: string): string {
  const clean = src?.trim() ?? '';
  if (!clean) return '';
  if (clean.startsWith('/') || clean.startsWith('data:image/') || clean.startsWith('blob:')) return clean;
  if (!/^https?:\/\//i.test(clean)) return '';
  if (PLACEHOLDER_PATTERN.test(clean)) return '';
  return clean;
}

/** Real cover image with a graceful, deterministic typographic fallback. */
export function Cover({
  src,
  title,
  creator,
  className = '',
  sizes,
  priority = false,
}: {
  src?: string;
  title: string;
  creator?: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const cleanSrc = cleanCoverSource(src);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [prevSrc, setPrevSrc] = useState(cleanSrc);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Reset state during render when the source changes (the recommended React
  // pattern), so a cached image never stays stuck behind the skeleton and a
  // previously failed source does not poison the next one.
  if (prevSrc !== cleanSrc) {
    setPrevSrc(cleanSrc);
    setFailed(false);
    setLoaded(false);
  }

  // Cached check + load timeout. Without this, a hanging request would leave
  // the skeleton shimmering forever instead of showing the typographic cover.
  useEffect(() => {
    if (!cleanSrc || failed || loaded) return;
    const img = imgRef.current;
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) {
      if (img.naturalWidth >= MIN_COVER_EDGE && img.naturalHeight >= MIN_COVER_EDGE) {
        setLoaded(true);
        return;
      }
      if (img.naturalWidth > 0) {
        setFailed(true);
        setLoaded(false);
        return;
      }
    }
    const timer = window.setTimeout(() => {
      setFailed(true);
      setLoaded(false);
    }, COVER_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [cleanSrc, failed, loaded]);

  const showFallback = !cleanSrc || failed;
  const hash = hashString(`${title}|${creator ?? ''}`);
  const palette = PALETTES[hash % PALETTES.length];
  const fallbackLabel = `غلاف ${title}${creator ? ` — ${creator}` : ''}`;

  return (
    <div
      className={`cover ${className}${showFallback ? ' is-fallback' : ''}`}
      style={{ background: `linear-gradient(155deg, ${palette[0]}, ${palette[1]} 58%, ${palette[0]})` }}
      role={showFallback ? 'img' : undefined}
      aria-label={showFallback ? fallbackLabel : undefined}
      data-cover-state={showFallback ? 'fallback' : loaded ? 'loaded' : 'loading'}
    >
      {showFallback ? (
        <div className="cover-fallback" aria-hidden="true">
          <div className="cf-ornament" />
          <div className="cf-top">
            <span>حكاية</span>
            <span style={{ color: palette[2] }}>✦</span>
          </div>
          <div className="cf-title">{title}</div>
          <div className="cf-bottom">
            <span className="cf-rule" style={{ background: palette[2] }} />
            {creator ? <span className="cf-creator">{creator}</span> : null}
            <span className="cf-mark">HEKAYA</span>
          </div>
        </div>
      ) : (
        <>
          {!loaded ? <div className="cover-skeleton skeleton" aria-hidden="true" /> : null}
          <img
            ref={imgRef}
            src={cleanSrc}
            alt={fallbackLabel}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            sizes={sizes}
            className={loaded ? 'loaded' : ''}
            draggable={false}
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={(event) => {
              const img = event.currentTarget;
              // Guard against 1×1 trackers and broken thumbnails.
              if (img.naturalWidth < MIN_COVER_EDGE || img.naturalHeight < MIN_COVER_EDGE) {
                setFailed(true);
                setLoaded(false);
                return;
              }
              setLoaded(true);
            }}
            onError={() => {
              setFailed(true);
              setLoaded(false);
            }}
          />
        </>
      )}
    </div>
  );
}

const PALETTES: Array<[string, string, string]> = [
  ['#41235a', '#160d2a', '#ff9b7a'],
  ['#0f3b3b', '#0a1a28', '#58d6c2'],
  ['#44290f', '#1c1108', '#f6b45c'],
  ['#471a35', '#1b0b1c', '#ff6f8e'],
  ['#262154', '#0e0d24', '#8b7cf6'],
  ['#14344f', '#0a1524', '#63a8ff'],
  ['#3b3518', '#15120b', '#e9c76d'],
  ['#351722', '#160b10', '#ff9d7a'],
  ['#1b3a2a', '#0b1a14', '#5ad69a'],
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}
