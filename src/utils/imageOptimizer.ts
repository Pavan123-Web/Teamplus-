import { getCdnUrl, getCdnSrcSet } from './cdn';

export type ResponsiveImageVariant =
  | 'avatar-xs'
  | 'avatar-sm'
  | 'avatar-md'
  | 'avatar-lg'
  | 'avatar-xl'
  | 'composer-thumb'
  | 'chat-attachment'
  | 'preview-full'
  | 'brand-logo';

export interface ResponsiveImageAttributes {
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
  loading: 'lazy' | 'eager';
  decoding: 'async' | 'sync';
}

const VARIANT_CONFIG: Record<
  ResponsiveImageVariant,
  { sizes: string; width: number; height: number; widths: number[]; eager?: boolean }
> = {
  'avatar-xs': {
    sizes: '(max-width: 767px) 24px, (max-width: 1024px) 28px, 28px',
    width: 28,
    height: 28,
    widths: [32, 64, 96],
  },
  'avatar-sm': {
    sizes: '(max-width: 767px) 32px, (max-width: 1024px) 36px, 36px',
    width: 36,
    height: 36,
    widths: [48, 72, 128],
  },
  'avatar-md': {
    sizes: '(max-width: 767px) 36px, (max-width: 1024px) 40px, 44px',
    width: 40,
    height: 40,
    widths: [64, 96, 128, 192],
  },
  'avatar-lg': {
    sizes: '(max-width: 767px) 56px, (max-width: 1024px) 64px, 72px',
    width: 64,
    height: 64,
    widths: [64, 128, 192, 256],
  },
  'avatar-xl': {
    sizes: '(max-width: 767px) 80px, (max-width: 1024px) 96px, 112px',
    width: 96,
    height: 96,
    widths: [96, 160, 256, 384],
  },
  'composer-thumb': {
    sizes: '(max-width: 767px) 40px, 48px',
    width: 40,
    height: 40,
    widths: [64, 128],
  },
  'chat-attachment': {
    sizes: '(max-width: 767px) 82vw, (max-width: 1024px) 52vw, 384px',
    width: 640,
    height: 480,
    widths: [360, 720, 1080],
  },
  'preview-full': {
    sizes: '(max-width: 767px) 96vw, (max-width: 1024px) 86vw, 1080px',
    width: 1080,
    height: 810,
    widths: [480, 960, 1440],
    eager: true,
  },
  'brand-logo': {
    sizes: '(max-width: 767px) 34px, (max-width: 1024px) 38px, 40px',
    width: 40,
    height: 40,
    widths: [64, 180, 192, 512],
    eager: true,
  },
};

/**
 * Generates a size-specific URL for known image providers (Google user avatars, DiceBear, Unsplash, etc.)
 */
export function buildSizedUrlForProvider(rawUrl: string, targetWidth: number): string {
  const url = rawUrl.trim();
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Google User Content avatars (e.g., https://lh3.googleusercontent.com/a/...=s96-c)
  if (url.includes('googleusercontent.com')) {
    if (/=s\d+(-c)?$/.test(url)) {
      return url.replace(/=s\d+(-c)?$/, `=s${targetWidth}-c`);
    }
    if (!url.includes('=')) {
      return `${url}=s${targetWidth}-c`;
    }
    return url;
  }

  // DiceBear avatar generator URLs
  if (url.includes('api.dicebear.com')) {
    const separator = url.includes('?') ? '&' : '?';
    if (/[?&]size=\d+/.test(url)) {
      return url.replace(/([?&])size=\d+/, `$1size=${targetWidth}`);
    }
    return `${url}${separator}size=${targetWidth}`;
  }

  // Unsplash URLs
  if (url.includes('images.unsplash.com')) {
    const separator = url.includes('?') ? '&' : '?';
    if (/[?&]w=\d+/.test(url)) {
      return url.replace(/([?&])w=\d+/, `$1w=${targetWidth}`);
    }
    return `${url}${separator}w=${targetWidth}&q=80&auto=format`;
  }

  return url;
}

/**
 * Builds responsive `src`, `srcSet`, `sizes`, `width`, `height`, `loading`, and `decoding`
 * attributes for any image across mobile (<768px), tablet (768px-1024px), and desktop (>1024px).
 */
export function buildResponsiveImageAttrs(
  src: string | undefined,
  variant: ResponsiveImageVariant = 'avatar-md',
  customSrcSet?: string,
  customSizes?: string
): ResponsiveImageAttributes {
  const safeSrc = (src || '').trim();
  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG['avatar-md'];

  if (!safeSrc) {
    return {
      src: '',
      sizes: customSizes || cfg.sizes,
      width: cfg.width,
      height: cfg.height,
      loading: cfg.eager ? 'eager' : 'lazy',
      decoding: 'async',
    };
  }

  let computedSrcSet = customSrcSet;

  if (!computedSrcSet) {
    if (
      safeSrc.includes('googleusercontent.com') ||
      safeSrc.includes('api.dicebear.com') ||
      safeSrc.includes('images.unsplash.com')
    ) {
      computedSrcSet = cfg.widths
        .map((w) => `${buildSizedUrlForProvider(safeSrc, w)} ${w}w`)
        .join(', ');
    } else if (safeSrc.includes('/assets/aistudio/')) {
      computedSrcSet = getCdnSrcSet(safeSrc);
    } else if (
      safeSrc.includes('/icon-192.png') ||
      safeSrc.includes('/icon-512.png') ||
      safeSrc.includes('/apple-touch-icon.png') ||
      safeSrc.includes('/favicon.png')
    ) {
      computedSrcSet = `${getCdnUrl('/favicon.png')} 64w, ${getCdnUrl('/apple-touch-icon.png')} 180w, ${getCdnUrl('/icon-192.png')} 192w, ${getCdnUrl('/icon-512.png')} 512w`;
    } else if (safeSrc.startsWith('data:image/')) {
      // Single data URL fallback when multi-tier customSrcSet was not pre-stored:
      // provide explicit width descriptors so mobile and high-DPI browsers select appropriately
      computedSrcSet = `${safeSrc} ${cfg.width}w, ${safeSrc} ${cfg.width * 2}w`;
    }
  }

  // Pick a mobile-friendly default src for provider URLs and CDN assets
  const defaultMobileWidth = cfg.widths[Math.min(1, cfg.widths.length - 1)] || cfg.width;
  const optimizedDefaultSrc =
    safeSrc.includes('googleusercontent.com') ||
    safeSrc.includes('api.dicebear.com') ||
    safeSrc.includes('images.unsplash.com')
      ? buildSizedUrlForProvider(safeSrc, defaultMobileWidth)
      : safeSrc.includes('/assets/aistudio/')
      ? getCdnUrl(safeSrc, { width: defaultMobileWidth })
      : getCdnUrl(safeSrc);

  return {
    src: optimizedDefaultSrc,
    ...(computedSrcSet ? { srcSet: computedSrcSet } : {}),
    sizes: customSizes || cfg.sizes,
    width: cfg.width,
    height: cfg.height,
    loading: cfg.eager ? 'eager' : 'lazy',
    decoding: 'async',
  };
}

export interface CompressedImageResult {
  name: string;
  size: number;
  type: string;
  dataUrl: string;
  srcSet: string;
  sizes: string;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded image file on the client using HTML5 Canvas (WebP with JPEG fallback)
 * and generates multi-resolution `srcSet` variants (360w mobile, 720w tablet, 1080w desktop)
 * so mobile devices decode a lightweight image without loss of visual quality.
 */
export async function compressImageForMobileAndSrcSet(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedImageResult> {
  const isMobileViewport =
    typeof window !== 'undefined' && window.innerWidth < 768;
  const maxDimension = options?.maxDimension ?? (isMobileViewport ? 960 : 1200);
  const baseQuality = options?.quality ?? (isMobileViewport ? 0.78 : 0.82);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result as string;
      const img = new Image();
      img.onerror = () => {
        resolve({
          name: file.name,
          size: file.size,
          type: file.type || 'image/jpeg',
          dataUrl: rawDataUrl,
          srcSet: `${rawDataUrl} 360w, ${rawDataUrl} 720w, ${rawDataUrl} 1080w`,
          sizes: VARIANT_CONFIG['chat-attachment'].sizes,
          width: 640,
          height: 480,
        });
      };
      img.onload = () => {
        const renderAtScale = (targetMaxDim: number, q: number) => {
          let w = img.width || 640;
          let h = img.height || 480;
          if (w > targetMaxDim || h > targetMaxDim) {
            if (w >= h) {
              h = Math.max(1, Math.round((h * targetMaxDim) / w));
              w = targetMaxDim;
            } else {
              w = Math.max(1, Math.round((w * targetMaxDim) / h));
              h = targetMaxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return { url: rawDataUrl, width: w, height: h, mime: file.type || 'image/jpeg' };
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          // Try WebP first for superior compression on mobile; fall back to JPEG
          let outUrl = canvas.toDataURL('image/webp', q);
          let outMime = 'image/webp';
          if (!outUrl.startsWith('data:image/webp')) {
            outUrl = canvas.toDataURL('image/jpeg', q);
            outMime = 'image/jpeg';
          }
          return { url: outUrl, width: w, height: h, mime: outMime };
        };

        const mobileTier = renderAtScale(360, Math.max(0.7, baseQuality - 0.04));
        const tabletTier = renderAtScale(720, baseQuality);
        const primaryTier = renderAtScale(maxDimension, baseQuality);

        // Keep Firestore document payload compact while providing responsive srcSet
        const totalEstimatedLength =
          mobileTier.url.length + tabletTier.url.length + primaryTier.url.length;
        const responsiveSrcSet =
          totalEstimatedLength < 700_000
            ? `${mobileTier.url} ${mobileTier.width}w, ${tabletTier.url} ${tabletTier.width}w, ${primaryTier.url} ${primaryTier.width}w`
            : `${mobileTier.url} ${mobileTier.width}w, ${primaryTier.url} ${primaryTier.width}w`;

        const byteSize = Math.round((primaryTier.url.length * 3) / 4);

        resolve({
          name: file.name,
          size: byteSize,
          type: primaryTier.mime,
          dataUrl: primaryTier.url,
          srcSet: responsiveSrcSet,
          sizes: VARIANT_CONFIG['chat-attachment'].sizes,
          width: primaryTier.width,
          height: primaryTier.height,
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Center-crops and compresses a user profile avatar for ultra-fast mobile rendering.
 */
export async function compressAvatarImage(
  file: File,
  targetSize = 160,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read avatar file'));
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result as string;
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, size, size, 0, 0, targetSize, targetSize);

        let compressed = canvas.toDataURL('image/webp', quality);
        if (!compressed.startsWith('data:image/webp')) {
          compressed = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(compressed);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
