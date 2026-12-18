import React, { useState, useEffect } from 'react';

/**
 * ResilientPicture
 * Unified responsive <picture> wrapper that:
 * - Defaults to eager loading + sync decoding so interactive & animated artwork never paints blank frames
 * - Automatically falls back to PNG (and retries once on transient abort) if WebP fails on mobile WebViews
 * - Ensures predictable block box layout without 0x0 collapse
 */
export default function ResilientPicture({
  webpSrc,
  pngSrc,
  alt = '',
  className = '',
  pictureClassName = 'block',
  style,
  imgStyle,
  loading = 'eager',
  decoding = 'sync',
  ariaHidden,
  ...rest
}) {
  const [fallbackStage, setFallbackStage] = useState(0); // 0: webp+png, 1: direct png, 2: retry

  useEffect(() => {
    setFallbackStage(0);
  }, [webpSrc, pngSrc]);

  const resolvedFallback = pngSrc || webpSrc;
  const imgSrc =
    fallbackStage === 2 && resolvedFallback
      ? `${resolvedFallback}${resolvedFallback.includes('?') ? '&' : '?'}r=1`
      : resolvedFallback;

  const handleError = () => {
    setFallbackStage((prev) => (prev < 2 ? prev + 1 : prev));
  };

  return (
    <picture
      className={pictureClassName}
      style={style}
      aria-hidden={ariaHidden}
      {...rest}
    >
      {webpSrc && fallbackStage === 0 && (
        <source srcSet={webpSrc} type="image/webp" />
      )}
      <img
        src={imgSrc}
        alt={alt}
        aria-hidden={ariaHidden}
        loading={loading}
        decoding={decoding}
        style={imgStyle}
        className={className}
        onError={handleError}
      />
    </picture>
  );
}
