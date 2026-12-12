# Known limitations & production requirements

## Not done / not verified
* **APK not compiled or device-tested.** The `android/` project is generated and synced; build it with Android Studio (docs/ANDROID.md).
* **Live deployment runs in demo mode.** No Supabase project was created (needs the owner's account). Demo data lives only in each visitor's browser.
* **SQL tested on local PostgreSQL 16 with a Supabase stub**, not yet on a real Supabase project.
* **Map tiles** use the public OSM server — fine for testing, not for production traffic. Tiles could not be displayed in automated screenshots (sandbox network).
* **GoRush reference site** could not be accessed.
* WhatsApp Business API: placeholder adapter only.
* No push notifications, no customer live tracking, no route optimisation, no multi-stop UI (DB ready).
* Rate limiting is per phone/IP inside the database; add a CDN/WAF rule (e.g. Cloudflare) for heavier abuse.
* No real Idlib businesses are included (by design). The owner must add and verify them.
* The service radius (6 km) and default hours (09:00–21:00, Friday off) are placeholders.
* Currency label is configurable; no exchange rates are stored or assumed.
* Accessibility: semantic labels and large targets are in place; not audited with TalkBack.

## Required before real customers
1. Supabase (or self-hosted) backend + env vars; public sign-ups disabled.
2. WhatsApp business number and phone set in settings.
3. HTTPS domain; set `VITE_PUBLIC_BASE_URL` so merchant QR codes point to it.
4. Production map tile + geocoding provider (or self-hosted).
5. Confirm the chosen providers are reachable from Idlib mobile networks.
6. Owner review of privacy notice and terms.
7. Real-device testing on low-end Android phones.

## Online preview (current deployment)

- A live demo preview is published as a private Claude artifact: https://claude.ai/artifact/PhZGvuFXiav4QCgC58TNYV
  (built with `VITE_ROUTER=memory VITE_BASE_PATH=./ npx vite build`).
- Inside the preview: no service worker / PWA install, map tiles are blocked by the viewer's CSP (pins and controls still work),
  no deep links, and demo data lives only in each viewer's browser.
- Real public hosting was not possible from the build session: creating a GitHub repository and creating a Neon/Supabase
  project were both refused there. Follow docs/DEPLOYMENT.md once a GitHub repo exists.
