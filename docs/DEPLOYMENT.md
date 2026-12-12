# Deployment

## 1. Frontend (static)

`npm run build` produces `dist/` — plain static files. Any static host works (Render static site, Netlify, Cloudflare Pages, Nginx on a VPS). Requirements:

* **HTTPS** (needed for GPS, service worker and PWA install).
* **SPA fallback:** every unknown path must serve `/index.html` (routes like `/book`, `/dashboard`). On Render add a rewrite `/* → /index.html`. Nginx: `try_files $uri /index.html;`.
* Cache headers: `index.html` and `sw.js` → `no-cache`; `assets/*` (hashed) → `max-age=31536000, immutable`.

`render.yaml` in the repo root deploys the demo build on Render (free static site).

### Environment variables (build time)

See `.env.example`. Everything prefixed `VITE_` ends up in public JavaScript — **never** put the Supabase `service_role` key there.

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Backend. Leave empty for demo mode |
| `VITE_APP_ENV` | `development` / `production` |
| `VITE_PUBLIC_BASE_URL` | Base URL printed in merchant QR codes |
| `VITE_MAP_TILE_URL`, `VITE_MAP_ATTRIBUTION` | Tile provider |
| `VITE_GEOCODER`, `VITE_NOMINATIM_URL` | Search provider (`nominatim` or `none`) |

Use separate `.env.development.local` / `.env.production.local` (or host settings) and separate Supabase projects for dev and prod.

## 2. Backend — Supabase

1. Create a project. Region: pick the closest available (e.g. Frankfurt) and **test access from Idlib networks** before launch.
2. SQL editor → run `supabase/migrations/*.sql` in filename order, then `supabase/seed.sql`. (Or `supabase db push` with the CLI.)
3. Auth → Providers → Email: enable, **turn off "Allow new users to sign up"**. Create the owner user in Auth → Users.
4. Copy Project URL + anon key into the frontend env and rebuild.
5. Sign in at `/dashboard/login`. The first account becomes owner+courier (`claim_first_owner()`); later accounts get roles via SQL:
   ```sql
   insert into public.user_roles(user_id, role) values ('<auth user uuid>', 'courier');
   ```
6. Backups: enable daily backups (paid plans) or schedule `pg_dump`.

Verify the database rules locally at any time: `DB=test bash supabase/tests/run.sh` (plain PostgreSQL, uses a small Supabase stub).

### If Supabase is unreachable or unsuitable from Syria

Sanctions/connectivity can block some providers. Options, in order of effort:
* **Self-hosted Supabase** (Docker) on a VPS reachable from Syria (e.g. a Turkish provider). Same migrations, same frontend.
* Plain PostgreSQL + PostgREST + GoTrue (what Supabase uses) — same SQL works.
* Custom API: implement a new `DataProvider` (`src/services/data/`) against your server.

## 3. Maps & geocoding

* Default tiles: `tile.openstreetmap.org` — volunteer-run, acceptable for light use **with attribution** (shown on every map), no offline prefetching (the service worker does not cache tiles). For real traffic use a commercial or self-hosted tile service and set `VITE_MAP_TILE_URL`.
* Search: public Nominatim is only called when the user presses **بحث** (no autocomplete), max 1 request/second, results cached. Autocomplete uses **your own** places directory only. For production volume, self-host Nominatim/Photon or switch `VITE_GEOCODER=none`.
* OSM coverage of Idlib streets is incomplete; the app always allows manual addresses and landmarks.

## 4. WhatsApp

Set the business number in **إعدادات الشغل** (international format, e.g. `963933123456`). Click-to-Chat needs no API key. The WhatsApp Business Platform (Cloud API) adapter is only a placeholder: it needs Meta business verification, an approved number and templates, must run server-side (Supabase Edge Function) and its availability for Syrian businesses must be checked first.

## 5. Production checklist

- [ ] Supabase project created, migrations + seed applied, sign-ups disabled
- [ ] Env vars set; `VITE_APP_ENV=production`; HTTPS domain
- [ ] WhatsApp + phone numbers configured; hours; service area radius checked on the map
- [ ] Real verified places added; categories reviewed; medical specimen transport left **off** until procedures are verified
- [ ] Privacy notice & terms reviewed by the owner (and a lawyer if possible)
- [ ] Tested on real low-end Android phones over local mobile data
- [ ] Tile/geocoder provider suitable for expected traffic
- [ ] Backups enabled; owner password stored safely

## Quick path: Render static site (once the code is on GitHub)

1. Push this folder to a GitHub repo.
2. Render → New → Blueprint → pick the repo. `render.yaml` defines a static site (build `npm ci && npm run build`, publish `dist`, SPA rewrite).
3. Without Supabase env vars the site runs in clearly-labelled demo mode. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (anon key only, never the service-role key) and redeploy to go live.
