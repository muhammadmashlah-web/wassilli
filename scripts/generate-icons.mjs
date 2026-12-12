// Generates PNG app icons from the SVG sources (run: node scripts/generate-icons.mjs)
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
mkdirSync('public/icons', { recursive: true });
mkdirSync('resources', { recursive: true });
const jobs = [
  ['public/icons/logo.svg', 'public/icons/icon-192.png', 192],
  ['public/icons/logo.svg', 'public/icons/icon-512.png', 512],
  ['public/icons/maskable.svg', 'public/icons/maskable-512.png', 512],
  ['public/icons/maskable.svg', 'resources/icon.png', 1024],
];
for (const [src, out, size] of jobs) await sharp(src).resize(size, size).png().toFile(out);
// Splash: logo centred on brand orange
const logo = await sharp('public/icons/maskable.svg').resize(640, 640).png().toBuffer();
await sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#FF6B00' } })
  .composite([{ input: logo, gravity: 'center' }]).png().toFile('resources/splash.png');
console.log('icons generated');
