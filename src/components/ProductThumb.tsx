/* eslint-disable @next/next/no-img-element */
export function ProductThumb({ src, alt, size = 40 }: { src: string | null | undefined; alt: string; size?: number }) {
  if (!src) {
    return (
      <div
        className="flex shrink-0 items-center justify-center rounded-lg bg-paper text-ink-4"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 16l5-5 4 4 3-3 6 6" />
        </svg>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-lg border border-line-soft bg-paper object-cover"
      style={{ width: size, height: size }}
    />
  );
}
