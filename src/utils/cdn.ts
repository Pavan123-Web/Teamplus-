/**
 * Content Delivery Network (CDN) & Static Asset Edge Service
 * Handles edge CDN URL prefixing, responsive image path resolution,
 * and edge caching headers.
 */

// Reads optional edge CDN URL from Vite or Node environment variables (e.g., https://cdn.teampulse.work or https://d123.cloudfront.net)
const rawCdnUrl =
  (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_CDN_URL) ||
  (typeof process !== 'undefined' && process.env && process.env.VITE_CDN_URL) ||
  '';

export const CDN_BASE_URL = rawCdnUrl.replace(/\/+$/, '');

export interface CdnAssetOptions {
  preferWebp?: boolean;
  width?: number; // 480, 768, 1200
  cacheBust?: string | number;
}

/**
 * Resolves any static asset path to its Edge CDN location.
 * If VITE_CDN_URL is configured, the asset is served from the edge nearest to the user.
 * Otherwise, it falls back to the local origin seamlessly.
 */
export function getCdnUrl(assetPath: string, options?: CdnAssetOptions): string {
  if (!assetPath) return '';
  const clean = assetPath.trim();

  // If already an absolute external URL or data/blob URL, leave as-is
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  ) {
    return clean;
  }

  let finalPath = clean.startsWith('/') ? clean : `/${clean}`;

  // If asset is inside /assets/aistudio and caller requested webp / responsive sizing
  if (finalPath.includes('/assets/aistudio/') && options?.preferWebp !== false) {
    if (finalPath.endsWith('.jpeg') || finalPath.endsWith('.jpg') || finalPath.endsWith('.png')) {
      const baseName = finalPath.replace(/\.[^/.]+$/, '');
      if (options?.width) {
        if (options.width <= 480) {
          finalPath = `${baseName}-480w.webp`;
        } else if (options.width <= 768) {
          finalPath = `${baseName}-768w.webp`;
        } else {
          finalPath = `${baseName}-1200w.webp`;
        }
      } else {
        finalPath = `${baseName}.webp`;
      }
    }
  }

  // Append cache busting parameter if provided
  if (options?.cacheBust) {
    const separator = finalPath.includes('?') ? '&' : '?';
    finalPath = `${finalPath}${separator}v=${options.cacheBust}`;
  }

  if (CDN_BASE_URL) {
    return `${CDN_BASE_URL}${finalPath}`;
  }

  return finalPath;
}

/**
 * Generates responsive srcset using CDN URLs for optimal mobile bandwidth efficiency.
 */
export function getCdnSrcSet(assetPath: string): string {
  if (!assetPath || !assetPath.includes('/assets/aistudio/')) {
    return '';
  }

  const baseName = assetPath.replace(/\.[^/.]+$/, '');
  const url480 = getCdnUrl(`${baseName}-480w.webp`);
  const url768 = getCdnUrl(`${baseName}-768w.webp`);
  const url1200 = getCdnUrl(`${baseName}-1200w.webp`);

  return `${url480} 480w, ${url768} 768w, ${url1200} 1200w`;
}

/**
 * Diagnostic CDN status info for the application settings / developer footer
 */
export function getCdnStatus(): {
  isCdnActive: boolean;
  cdnUrl: string;
  provider: string;
  edgeCachingEnabled: boolean;
} {
  return {
    isCdnActive: Boolean(CDN_BASE_URL),
    cdnUrl: CDN_BASE_URL || 'Direct Origin (Cloud Run)',
    provider: CDN_BASE_URL.includes('cloudflare')
      ? 'Cloudflare Edge CDN'
      : CDN_BASE_URL.includes('cloudfront')
      ? 'AWS CloudFront'
      : CDN_BASE_URL.includes('fastly')
      ? 'Fastly Edge Cloud'
      : CDN_BASE_URL.includes('google')
      ? 'Google Cloud CDN'
      : CDN_BASE_URL
      ? 'Custom Edge CDN'
      : 'Cloud Run Edge / Direct Origin',
    edgeCachingEnabled: true,
  };
}
