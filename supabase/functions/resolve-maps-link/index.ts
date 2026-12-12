// Supabase Edge Function: turns a Google Maps short link (maps.app.goo.gl/…)
// into coordinates. Browsers can't follow those redirects (CORS), so the
// dashboard asks this function. Only Google hosts are ever fetched.
// Deploy with verify_jwt on: only signed-in dashboard users call it.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const ALLOWED = /(^|\.)(goo\.gl|g\.co|google\.[a-z.]+|googleusercontent\.com)$/i;
const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';

function coords(raw: string): { lat: number; lng: number } | null {
  let s = raw;
  try {
    s = decodeURIComponent(s);
  } catch {
    /* raw */
  }
  s = s.replace(/\+/g, ' ');
  const pin = [...s.matchAll(new RegExp(`!3d${NUM}!4d${NUM}`, 'g'))].at(-1);
  const res = [
    pin,
    s.match(new RegExp(`[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?\\s*${NUM}\\s*,\\s*${NUM}`)),
    s.match(new RegExp(`/(?:place|search|dir)/(?:[^/@]*/)*?\\s*${NUM}\\s*,\\s*${NUM}`)),
    s.match(new RegExp(`@${NUM},${NUM}`)),
  ];
  for (const m of res) {
    if (!m) continue;
    const lat = parseFloat(m[1]),
      lng = parseFloat(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
  }
  return null;
}

function placeName(u: string): string {
  try {
    const m = decodeURIComponent(u).match(/\/maps\/place\/([^/@?]+)/);
    return m && !/^-?\d/.test(m[1]) ? m[1].replace(/\+/g, ' ').trim() : '';
  } catch {
    return '';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const body = await req.json().catch(() => null);
  let url = String(body?.url || '').trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  let name = '';
  try {
    for (let hop = 0; hop < 6; hop++) {
      const u = new URL(url);
      if (!ALLOWED.test(u.hostname)) return json({ error: 'host' }, 400);
      // EU consent wall: the real target is in ?continue=
      const cont = u.searchParams.get('continue');
      if (u.hostname.startsWith('consent.') && cont) {
        url = cont;
        continue;
      }
      name ||= placeName(url);
      const c = coords(url);
      if (c) return json({ ...c, name, url });
      const r = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36', 'accept-language': 'ar,en' } });
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc) {
        await r.body?.cancel();
        url = new URL(loc, url).toString();
        continue;
      }
      const html = (await r.text()).slice(0, 400_000);
      const meta = html.match(/staticmap\?[^"']*center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i);
      if (meta) return json({ lat: +(+meta[1]).toFixed(6), lng: +(+meta[2]).toFixed(6), name, url });
      const any = coords(html.match(/https:\/\/www\.google\.[a-z.]+\/maps\/[^"'\s\\]+/)?.[0] || '');
      if (any) return json({ ...any, name, url });
      const arr = html.match(/\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]/);
      if (arr) return json({ lat: +(+arr[1]).toFixed(6), lng: +(+arr[2]).toFixed(6), name, url });
      return json({ error: 'no_coords', name, url }, 422);
    }
    return json({ error: 'too_many_redirects' }, 422);
  } catch (e) {
    return json({ error: 'fetch_failed', detail: String(e).slice(0, 200) }, 502);
  }
});
