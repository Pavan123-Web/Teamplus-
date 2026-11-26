/**
 * Image Optimization & Favicon Generation Script for TeamPulse
 * Compresses images for web & mobile, generates modern WebP formats,
 * builds responsive resolution tiers (480w, 768w, 1200w), and
 * produces multi-resolution favicons (.ico, .svg, .png).
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ASSETS_DIR = path.join(process.cwd(), 'public/assets/aistudio');
const PUBLIC_DIR = path.join(process.cwd(), 'public');

async function buildFavicons() {
  const logoPath = path.join(PUBLIC_DIR, 'teampulse-logo.svg');
  if (!fs.existsSync(logoPath)) return;

  const svg = fs.readFileSync(logoPath);
  const p16 = await sharp(svg).resize(16, 16).png({ compressionLevel: 9 }).toBuffer();
  const p32 = await sharp(svg).resize(32, 32).png({ compressionLevel: 9 }).toBuffer();
  const p48 = await sharp(svg).resize(48, 48).png({ compressionLevel: 9 }).toBuffer();

  const images = [
    { width: 16, height: 16, buf: p16 },
    { width: 32, height: 32, buf: p32 },
    { width: 48, height: 48, buf: p48 },
  ];

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + 16 * images.length;
  const dirEntries = [];
  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(img.width >= 256 ? 0 : img.width, 0);
    entry.writeUInt8(img.height >= 256 ? 0 : img.height, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += img.buf.length;
  }

  const icoBuf = Buffer.concat([header, ...dirEntries, ...images.map((i) => i.buf)]);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), icoBuf);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-16x16.png'), p16);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-32x32.png'), p32);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon-48x48.png'), p48);
  fs.copyFileSync(logoPath, path.join(PUBLIC_DIR, 'favicon.svg'));
  console.log('✓ Favicons generated: favicon.ico, favicon.svg, favicon-16x16.png, favicon-32x32.png');
}

async function optimizeImages() {
  console.log('🚀 Starting image optimization for TeamPulse assets...\n');
  await buildFavicons();

  let totalOriginalBytes = 0;
  let totalOptimizedBytes = 0;

  if (fs.existsSync(ASSETS_DIR)) {
    const files = fs.readdirSync(ASSETS_DIR).filter(
      (f) =>
        (f.endsWith('.jpeg') || f.endsWith('.jpg') || f.endsWith('.png')) &&
        !f.includes('-480w') &&
        !f.includes('-768w') &&
        !f.includes('-1200w')
    );

    for (const file of files) {
      const srcPath = path.join(ASSETS_DIR, file);
      const originalStat = fs.statSync(srcPath);
      totalOriginalBytes += originalStat.size;

      const baseName = file.replace(/\.[^/.]+$/, '');
      const meta = await sharp(srcPath).metadata();
      const origWidth = meta.width || 1200;

      // 1. Recompress primary JPEG with progressive mozjpeg
      const optimizedJpegBuffer = await sharp(srcPath)
        .jpeg({ quality: 82, progressive: true, mozjpeg: true })
        .toBuffer();

      if (optimizedJpegBuffer.length < originalStat.size) {
        fs.writeFileSync(srcPath, optimizedJpegBuffer);
        totalOptimizedBytes += optimizedJpegBuffer.length;
      } else {
        totalOptimizedBytes += originalStat.size;
      }

      // 2. Generate modern WebP variant (quality 80)
      const webpPath = path.join(ASSETS_DIR, `${baseName}.webp`);
      const webpBuffer = await sharp(srcPath)
        .webp({ quality: 80, effort: 5 })
        .toBuffer();
      fs.writeFileSync(webpPath, webpBuffer);

      // 3. Generate responsive mobile (480w), tablet (768w), and desktop (1200w) WebP variants
      const responsiveSizes = [
        { suffix: '-480w.webp', width: 480, quality: 78 },
        { suffix: '-768w.webp', width: 768, quality: 80 },
        { suffix: '-1200w.webp', width: 1200, quality: 82 },
      ];

      for (const size of responsiveSizes) {
        const targetWidth = Math.min(origWidth, size.width);
        const outPath = path.join(ASSETS_DIR, `${baseName}${size.suffix}`);
        await sharp(srcPath)
          .resize({ width: targetWidth, withoutEnlargement: true })
          .webp({ quality: size.quality, effort: 4 })
          .toFile(outPath);
      }

      const webpStat = fs.statSync(webpPath);
      const savings = (((originalStat.size - webpStat.size) / originalStat.size) * 100).toFixed(1);
      console.log(
        `✓ ${file} (${(originalStat.size / 1024).toFixed(1)} KB) -> WebP: ${(webpStat.size / 1024).toFixed(1)} KB (-${savings}%) + responsive tiers generated`
      );
    }
  }

  // 4. Optimize static public icons
  const publicIcons = ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.png'];
  for (const icon of publicIcons) {
    const iconPath = path.join(PUBLIC_DIR, icon);
    if (fs.existsSync(iconPath)) {
      const origStat = fs.statSync(iconPath);
      totalOriginalBytes += origStat.size;

      const optimizedBuffer = await sharp(iconPath)
        .png({ compressionLevel: 9, effort: 8, quality: 85 })
        .toBuffer();

      if (optimizedBuffer.length < origStat.size) {
        fs.writeFileSync(iconPath, optimizedBuffer);
        totalOptimizedBytes += optimizedBuffer.length;
      } else {
        totalOptimizedBytes += origStat.size;
      }

      const baseIconName = icon.replace(/\.png$/, '');
      await sharp(iconPath)
        .webp({ quality: 85, effort: 5 })
        .toFile(path.join(PUBLIC_DIR, `${baseIconName}.webp`));
    }
  }

  const netSavings = (((totalOriginalBytes - totalOptimizedBytes) / totalOriginalBytes) * 100).toFixed(1);
  console.log(`\n🎉 Image optimization complete! Total savings: -${netSavings}%`);
}

optimizeImages().catch((err) => {
  console.error('Image optimization failed:', err);
  process.exit(1);
});
