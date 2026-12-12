// Generates Android launcher icons + splash from the SVG logo (no network needed).
import sharp from 'sharp';
import { existsSync } from 'node:fs';
const res = 'android/app/src/main/res';
if (!existsSync(res)) { console.error('Run `npx cap add android` first'); process.exit(1); }
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(dens)) {
  const s = Math.round(48 * k);
  await sharp('public/icons/logo.svg').resize(s, s).png().toFile(`${res}/mipmap-${d}/ic_launcher.png`);
  const round = Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`);
  await sharp('public/icons/maskable.svg').resize(s, s).composite([{ input: round, blend: 'dest-in' }]).png().toFile(`${res}/mipmap-${d}/ic_launcher_round.png`);
  const f = Math.round(108 * k);
  await sharp('public/icons/maskable.svg').resize(f, f).png().toFile(`${res}/mipmap-${d}/ic_launcher_foreground.png`);
}
const logo = await sharp('public/icons/maskable.svg').resize(480, 480).png().toBuffer();
for (const dir of ['drawable', ...Object.keys(dens).flatMap((d) => [`drawable-port-${d}`, `drawable-land-${d}`])]) {
  const port = !dir.includes('land');
  const [w, h] = port ? [1080, 1920] : [1920, 1080];
  await sharp({ create: { width: w, height: h, channels: 4, background: '#FF6B00' } }).composite([{ input: logo, gravity: 'center' }]).png().toFile(`${res}/${dir}/splash.png`);
}
console.log('android assets generated');
