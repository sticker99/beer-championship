'use client';

import { useState, type ReactNode } from 'react';

export type BeerPhotoVariant =
  | 'hero'      // large, on the tasting and host cards
  | 'thumb'     // list rows
  | 'sticker'   // tilted snapshot on revealed showdown cards
  | 'champion'; // the winner's big reveal

// A framed bottle photo that looks the same whatever shape the picture is. It
// keeps its frame and shows an emoji if the image can't load, so a storage
// problem never stops a tasting or shifts the layout.
export default function BeerPhoto({
  src,
  alt,
  variant,
  className = '',
  children,
}: {
  src: string;
  alt: string;
  variant: BeerPhotoVariant;
  className?: string;
  children?: ReactNode; // overlays such as a label or rank medal
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  // Large variants show the whole bottle over a blurred copy of the photo.
  const showsWholeBottle = variant === 'hero' || variant === 'champion';

  return (
    <div className={`beer-photo beer-photo--${variant} ${className}`}>
      <div className="beer-photo__frame">
        {failed ? (
          <div className="beer-photo__fallback" role={alt ? 'img' : undefined} aria-label={alt ? `${alt} (photo unavailable)` : undefined}>
            🍺
          </div>
        ) : (
          <>
            {/* Already resized before upload, so Next's image optimisation isn't needed. */}
            {showsWholeBottle && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="beer-photo__backdrop" src={src} alt="" aria-hidden="true" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="beer-photo__img"
              src={src}
              alt={alt}
              onError={() => setFailedSrc(src)}
              // The image may fail before React attaches onError.
              ref={img => { if (img && img.complete && img.naturalWidth === 0) setFailedSrc(src); }}
            />
          </>
        )}
      </div>
      {children}
    </div>
  );
}
