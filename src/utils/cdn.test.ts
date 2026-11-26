import test from 'node:test';
import assert from 'node:assert/strict';
import { getCdnUrl, getCdnSrcSet, getCdnStatus } from './cdn.ts';

test('getCdnUrl returns empty string for empty input', () => {
  assert.equal(getCdnUrl(''), '');
});

test('getCdnUrl preserves absolute http/https and data/blob URLs', () => {
  const httpsUrl = 'https://images.unsplash.com/photo-1234';
  const dataUrl = 'data:image/webp;base64,UklGR';
  const blobUrl = 'blob:http://localhost:3000/abcd-1234';

  assert.equal(getCdnUrl(httpsUrl), httpsUrl);
  assert.equal(getCdnUrl(dataUrl), dataUrl);
  assert.equal(getCdnUrl(blobUrl), blobUrl);
});

test('getCdnUrl converts local asset to webp and responsive width variant when requested', () => {
  const localJpeg = '/assets/aistudio/IMG_8013_bb8c156d.jpeg';

  const webpUrl = getCdnUrl(localJpeg);
  assert.equal(webpUrl, '/assets/aistudio/IMG_8013_bb8c156d.webp');

  const mobileWebp = getCdnUrl(localJpeg, { width: 480 });
  assert.equal(mobileWebp, '/assets/aistudio/IMG_8013_bb8c156d-480w.webp');

  const tabletWebp = getCdnUrl(localJpeg, { width: 768 });
  assert.equal(tabletWebp, '/assets/aistudio/IMG_8013_bb8c156d-768w.webp');

  const desktopWebp = getCdnUrl(localJpeg, { width: 1200 });
  assert.equal(desktopWebp, '/assets/aistudio/IMG_8013_bb8c156d-1200w.webp');
});

test('getCdnUrl appends cache-busting query parameter', () => {
  const localIcon = '/icon-192.png';
  const busted = getCdnUrl(localIcon, { cacheBust: 'v2' });
  assert.equal(busted, '/icon-192.png?v=v2');
});

test('getCdnSrcSet generates 480w, 768w, and 1200w width descriptors for aistudio assets', () => {
  const srcSet = getCdnSrcSet('/assets/aistudio/IMG_8019_0a26fb98.jpeg');
  assert.match(srcSet, /IMG_8019_0a26fb98-480w\.webp 480w/);
  assert.match(srcSet, /IMG_8019_0a26fb98-768w\.webp 768w/);
  assert.match(srcSet, /IMG_8019_0a26fb98-1200w\.webp 1200w/);
});

test('getCdnStatus returns edge caching availability', () => {
  const status = getCdnStatus();
  assert.equal(typeof status.isCdnActive, 'boolean');
  assert.equal(status.edgeCachingEnabled, true);
  assert.ok(status.provider.length > 0);
});
