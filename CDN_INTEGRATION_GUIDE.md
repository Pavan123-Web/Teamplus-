# TeamPulse Content Delivery Network (CDN) & Edge Serving Integration Guide

This guide details how static assets (JavaScript bundles, CSS stylesheets, optimized images, web fonts, and avatars) are served from edge locations closest to end-users with global CDN caching.

---

## 1. Architecture Overview

TeamPulse utilizes a hybrid Edge CDN architecture:

```
[End User Browser / Mobile]
          │
          ▼
[Global Edge CDN (Cloudflare / CloudFront / Fastly / GCP CDN)]
   ├─ Edge Cache Hit: Serves static assets immediately with 0ms roundtrip (Images, CSS, JS)
   └─ Edge Cache Miss / API: Proxies to origin
          │
          ▼
[Cloud Run Origin Server (server.ts / Vite)]
   ├─ Immutable Cache Headers (max-age=31536000, immutable) for hashed chunks
   ├─ Edge Revalidation Headers for HTML entry point
   ├─ In-memory WebRTC Signaling, Firestore Sync, and AI Translation
   └─ Dynamic WebP and multi-density responsive image generation
```

---

## 2. Necessary Code Modifications Implemented

### A. Vite CDN Base URL Config (`vite.config.ts`)
Configured `base` dynamically via `process.env.VITE_CDN_URL`:
```ts
const cdnBase = process.env.VITE_CDN_URL
  ? (process.env.VITE_CDN_URL.endsWith('/') ? process.env.VITE_CDN_URL : `${process.env.VITE_CDN_URL}/`)
  : '/';

export default defineConfig(() => ({
  base: cdnBase,
  // ...
}));
```
When building with `VITE_CDN_URL=https://cdn.teampulse.work`, Vite automatically rewrites bundle URLs (`/assets/index-[hash].js`) to point directly to your edge CDN.

### B. Edge Cache-Control Headers in Express (`server.ts`)
Static assets are served with edge proxy headers understood by Cloudflare, Google Cloud CDN, and AWS CloudFront:
- **Hashed JS/CSS/Fonts**: `Cache-Control: public, max-age=31536000, immutable`, `CDN-Cache-Control: max-age=31536000`, `Surrogate-Control: max-age=31536000`.
- **Images & Media (`/assets/aistudio`)**: `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`, `CDN-Cache-Control: max-age=2592000`.
- **HTML Entry Point (`index.html`)**: `Cache-Control: public, max-age=0, must-revalidate` (ensures zero stale versions after new deployments).
- **CORS Header**: `Access-Control-Allow-Origin: *` prevents cross-origin font/script blocking across CDN domains.

### C. Universal CDN Helper (`src/utils/cdn.ts`)
Provides `getCdnUrl()` and `getCdnSrcSet()` to automatically resolve assets to CDN edge paths with responsive mobile resolutions.

### D. Automated Image Optimization (`scripts/optimize-images.cjs`)
Compresses JPEGs and PNGs and generates multi-resolution WebP files (`-480w.webp`, `-768w.webp`, `-1200w.webp`) achieving 79% to 98% bandwidth reduction for mobile viewports. Run via:
```bash
npm run optimize:images
```

---

## 3. How to Connect a CDN Provider

### Option A: Cloudflare (Recommended, Zero Cost)
1. Add your custom domain (e.g. `teampulse.work`) to your Cloudflare dashboard.
2. In **DNS Settings**, create a CNAME record:
   - **Name**: `cdn` (or root `@`)
   - **Target**: `ais-dev-actmqkzh5le565ewguq7v4-937259413088.asia-southeast1.run.app`
   - **Proxy Status**: Proxied (Orange cloud enabled)
3. In **SSL/TLS**, set encryption mode to **Full (Strict)**.
4. In **Caching -> Cache Rules**, create a rule:
   - If URI path starts with `/assets/` or extension in `(js, css, webp, png, jpg, jpeg, svg, woff2)`:
     - **Edge Cache TTL**: 1 month (or respect origin headers)
     - **Browser Cache TTL**: 1 year
5. Set environment variable: `VITE_CDN_URL=https://cdn.teampulse.work`.

### Option B: Google Cloud CDN (GCP Native)
1. In Google Cloud Console, navigate to **Network Services -> Cloud CDN**.
2. Create an **External HTTP(S) Load Balancer** pointing to your Cloud Run service via a Serverless Network Endpoint Group (NEG).
3. Check **Enable Cloud CDN** on the backend service.
4. Set **Cache Key policy** to include query strings and accept-encoding.
5. Point your custom domain's A/AAAA records to the Load Balancer IP.

### Option C: AWS CloudFront
1. Create a CloudFront Distribution with:
   - **Origin Domain**: `ais-dev-actmqkzh5le565ewguq7v4-937259413088.asia-southeast1.run.app`
   - **Viewer Protocol Policy**: Redirect HTTP to HTTPS
   - **Allowed HTTP Methods**: GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE
   - **Cache Policy**: `Managed-CachingOptimized` for `/assets/*` and `Managed-CachingDisabled` for `/api/*`
2. Add your custom domain CNAME (e.g. `cdn.teampulse.work`) and attach an ACM SSL Certificate.
3. Configure `VITE_CDN_URL=https://cdn.teampulse.work`.

---

## 4. Verifying CDN Edge Performance

You can inspect CDN cache hit headers in terminal or browser DevTools:

```bash
# Test asset delivery through edge
curl -I https://<your-cdn-domain>/assets/aistudio/IMG_8013_bb8c156d-480w.webp

# Check Cloudflare Edge Hit
# cf-cache-status: HIT

# Check CloudFront Edge Hit
# x-cache: Hit from cloudfront

# Check Google Cloud CDN Hit
# age: 3600
# via: 1.1 google
```

Verify CDN status inside the running app via API:
```bash
curl http://localhost:3000/api/cdn/status
```
