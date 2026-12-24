export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="logo">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="100%" height="100%">
          <defs>
            <linearGradient id="logo-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffc978" />
              <stop offset="0.5" stopColor="#ff8a70" />
              <stop offset="1" stopColor="#9a8bff" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="19" fill="#161221" />
          <rect x="1" y="1" width="62" height="62" rx="18" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="1.5" />
          <path
            d="M32 21c-5.5-3.6-11.5-3.8-17-2v25c5.5-1.8 11.5-1.6 17 2 5.5-3.6 11.5-3.8 17-2V19c-5.5-1.8-11.5-1.6-17 2Z"
            fill="none"
            stroke="url(#logo-grad)"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />
          <path d="M32 21v25" stroke="url(#logo-grad)" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M45 9l1.7 4L51 14.7l-4.3 1.7L45 20.4l-1.7-4L39 14.7l4.3-1.7L45 9Z" fill="#ffd89b" />
        </svg>
      </span>
      {!compact && (
        <span className="logo-text">
          <span className="logo-ar">حكاية</span>
          <span className="logo-en">HEKAYA</span>
        </span>
      )}
    </span>
  );
}
