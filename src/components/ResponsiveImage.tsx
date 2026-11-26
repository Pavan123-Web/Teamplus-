import React from 'react';
import {
  buildResponsiveImageAttrs,
  type ResponsiveImageVariant,
} from '../utils/imageOptimizer';
import { WORKSPACE_YOU_PHOTO_URL } from '../utils/workspaceMember';

export interface ResponsiveImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes'> {
  src?: string;
  alt: string;
  variant?: ResponsiveImageVariant;
  customSrcSet?: string;
  customSizes?: string;
}

function buildLocalAvatarSvgDataUri(label: string): string {
  const clean = (label || 'TM').trim();
  if (clean.toLowerCase() === 'you' || clean.toLowerCase() === 'you (workspace member)') {
    return WORKSPACE_YOU_PHOTO_URL;
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="36" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const ResponsiveImage: React.FC<ResponsiveImageProps> = ({
  src,
  alt,
  variant = 'avatar-md',
  customSrcSet,
  customSizes,
  className = 'w-full h-full object-cover',
  width,
  height,
  loading,
  decoding,
  onError,
  ...rest
}) => {
  const [hasError, setHasError] = React.useState(false);

  React.useEffect(() => {
    setHasError(false);
  }, [src]);

  const isYouAlt =
    alt.trim().toLowerCase() === 'you' ||
    alt.trim().toLowerCase() === 'you (workspace member)';
  const fallbackSvg = buildLocalAvatarSvgDataUri(alt);
  const effectiveSrc =
    isYouAlt && (!src || src.startsWith('data:image/svg+xml') || src.includes('api.dicebear.com'))
      ? WORKSPACE_YOU_PHOTO_URL
      : hasError || !src || src.includes('api.dicebear.com')
      ? fallbackSvg
      : src;
  const attrs = buildResponsiveImageAttrs(
    effectiveSrc,
    variant,
    hasError ? undefined : customSrcSet,
    customSizes
  );

  return (
    <img
      src={attrs.src}
      srcSet={attrs.srcSet}
      sizes={attrs.sizes}
      width={width ?? attrs.width}
      height={height ?? attrs.height}
      loading={loading ?? attrs.loading}
      decoding={decoding ?? attrs.decoding}
      alt={alt}
      onError={(e) => {
        if (!hasError) {
          setHasError(true);
        }
        onError?.(e);
      }}
      className={`responsive-img ${className}`}
      {...rest}
    />
  );
};
