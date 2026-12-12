# Android build (Capacitor)

> **Status:** the Android project is generated and synced in `android/` (app id `com.wassilli.delivery`, name `وصّللي`, location + network permissions, launcher icons, splash). **The APK has NOT been compiled or tested on a device** — the build environment used for this delivery had no Android SDK. Follow the steps below on a machine with Android Studio.

## Requirements

* Node.js 24+ (Capacitor 9 CLI), JDK 21, Android Studio (latest) with Android SDK Platform 36/37 and Build-Tools.

## Workflow

```bash
npm install
npm run build              # builds dist/
# npx cap add android      # ONLY if the android/ folder does not exist yet
npx cap sync android       # copies dist/ + plugins into the native project
npx cap open android       # opens Android Studio
```

After changing icons/splash sources: `npm run icons && npm run android:assets`.

Change the app id/name **before the first Play Store release** (it cannot change afterwards): edit `capacitor.config.ts` (or set `CAP_APP_ID` / `CAP_APP_NAME`), `android/app/build.gradle` (`applicationId`, `namespace`) and `android/app/src/main/res/values/strings.xml`.

Point the app at production: build with production env vars (`VITE_SUPABASE_URL`, …) before `cap sync`.

## Debug APK

Android Studio → **Build → Build Bundle(s) / APK(s) → Build APK(s)**, or:
```bash
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```
Install: `adb install app-debug.apk` or copy the file to the phone (allow "install unknown apps").

## Signed release APK / AAB

1. **Build → Generate Signed Bundle / APK…** → create a new keystore (`wassilli-release.jks`). Store it and its passwords **outside the repository** (password manager + offline backup). Losing it means you cannot update the app.
2. Choose **Android App Bundle** (Google Play) or **APK** (direct distribution), variant `release`.
3. Or from the command line with `android/keystore.properties` (git-ignored):
   ```properties
   storeFile=/secure/path/wassilli-release.jks
   storePassword=…
   keyAlias=wassilli
   keyPassword=…
   ```
   and a `signingConfigs.release` block in `android/app/build.gradle` reading that file, then `./gradlew bundleRelease` / `assembleRelease`.
4. Bump `versionCode`/`versionName` in `android/app/build.gradle` for every release.

## What is wired natively

* Android back button: closes open sheets/fullscreen map first, then navigates back, then exits (`src/native/platform.ts`).
* GPS: `@capacitor/geolocation`, requested only when the user taps "موقعي الحالي"; no background location.
* Network status: `@capacitor/network`.
* External links (WhatsApp, Google Maps, dialer) open outside the WebView; `<queries>` added for Android 11+.
* Status bar + splash: `@capacitor/status-bar`, `@capacitor/splash-screen`.
* Safe areas: `viewport-fit=cover` + CSS `env(safe-area-inset-*)`.
* Future push notifications: add `@capacitor/push-notifications` + Firebase project (not included).

## Device test checklist

- [ ] Install on Android 8+ low-end phone; first launch offline shows the app shell
- [ ] Booking with and without GPS permission; map pinch/drag
- [ ] WhatsApp opens the WhatsApp app with the message; back returns to the app
- [ ] Back button behaviour on sheets, map fullscreen, and root screen
- [ ] Keyboard does not hide the sticky action buttons
