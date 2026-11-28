'use client';

import { useState, type CSSProperties } from 'react';

// A bottle photo that falls back to an emoji if it can't load, so a storage
// problem never stops a tasting.
export default function BeerPhoto({ src, alt, style }: { src: string; alt: string; style?: CSSProperties }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return (
      <div role="img" aria-label={`${alt} (photo unavailable)`} style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.8rem' }}>
        🍺
      </div>
    );
  }

  return (
    // Already resized before upload, so Next's image optimisation isn't needed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailedSrc(src)}
      // The image may fail before React attaches onError.
      ref={img => { if (img && img.complete && img.naturalWidth === 0) setFailedSrc(src); }}
      style={{ objectFit: 'contain', display: 'block', ...style }}
    />
  );
}
