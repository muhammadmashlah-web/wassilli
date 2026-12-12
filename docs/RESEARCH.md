# Research notes (reference sites & UX principles)

Checked on 2026-12-12. Only the sites marked **reachable** were actually read; nothing is claimed about the others.

| Reference | Reachable? | What we took from it |
|---|---|---|
| BikeMessenger24 (courier.bikemessenger24.com) | ✅ Read | Linear flow: addresses → "ready now / schedule later" → service → review with **Edit** per section → contact details. We kept the linear steps + per-section edit, dropped mandatory card payment and email. |
| Mühür Kurye (muhurkurye.com/en) | ✅ Read | WhatsApp as the main booking channel via pre-filled click-to-chat buttons; phone call as fallback; staff confirm details before dispatch. We copy that model: save order first, then WhatsApp draft, courier confirms. We did not copy their price table (Istanbul prices are irrelevant and we never invent prices). |
| Etlbni Syria (etlbni.com/ar) | ✅ Read | Syrian market: store/Instagram-seller deliveries, **cash on delivery** collected for merchants, merchant onboarding, WhatsApp support, Idlib among covered cities. → COD tracked as merchant liability, merchant profiles + QR links, Instagram sellers as target merchants. |
| GoRush (gorush.bike) | ❌ Not accessible (robots disallowed for our fetcher) | Nothing taken. |
| Relay Express Courier (relay.didavie.com) | ✅ Read | Scheduled pickup with a minimum lead time and a max horizon; multi-stop routes under one tracking code. → 15-min minimum lead, 30-day horizon, `order_stops` table ready for multiple stops. |
| Tasheel (app.tasheeltech.sy) | ✅ Read | Local directory organised by category and town (e.g. Idlib city), landmark-based addresses, "call now", on-duty pharmacies, explicit note that listings may be unverified. → places directory with categories, landmark addresses, **verification status + last verified date**. |
| OpenStreetMap Syria (openstreetmap.sy/en) | ✅ Read | Volunteer community tracing roads/buildings via HOT Tasking Manager; no tile/geocoding service offered there. → use OSM data with attribution, assume incomplete street coverage, always allow manual addresses. |

Note: the build server itself could not open these sites (network allowlist); they were read through a separate web-fetch tool. Map tiles were therefore not visible in automated screenshots, but the map logic was tested.

**Idlib coordinates:** 35.93062 N, 36.63393 E (geodatos.net), used as the default map centre. The 6 km service radius is an editable assumption, not verified data.

## UX principles borrowed from Uber, Bolt, Wolt, Glovo, Careem, Yango (general knowledge, no assets copied)

* Map-first location picking with draggable pins and a "my location" button.
* Bottom sheets for secondary actions and confirmations; Android back closes them.
* Minimal steps, one question per screen, progress bar.
* Large service-category tiles with line icons.
* Sticky primary action button above the bottom navigation.
* Order status as a stepped progress bar.
* Driver dashboard: big next-action button ("بدء الاستلام" → "تأكيد الاستلام" → …), one-tap call/WhatsApp/navigate.

The visual identity (logo, palette usage, layout) is original.
