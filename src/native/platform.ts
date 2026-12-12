import { Capacitor } from '@capacitor/core';

/**
 * Thin wrapper around native capabilities so screens never import Capacitor
 * directly. Works identically in the browser (PWA) and the Android app.
 */
export const isNative = () => Capacitor.isNativePlatform();

/** Open external links (WhatsApp, maps, phone) outside the WebView. */
export function openExternal(url: string) {
  if (isNative()) {
    // In Capacitor, _system target hands the URL to Android (WhatsApp app, Maps…)
    window.open(url, '_system');
  } else if (/^(tel|mailto|sms):/.test(url)) {
    window.location.href = url;
  } else {
    // An anchor click inside the user's tap is not popup-blocked, and on
    // phones wa.me / maps links are handed to the installed app.
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export interface Position {
  lat: number;
  lng: number;
  accuracy: number;
}

export class GeoDeniedError extends Error {}
export class GeoUnavailableError extends Error {}

/** One-shot location (no continuous tracking). Asked only when the user taps the button. */
export async function getCurrentPosition(): Promise<Position> {
  if (isNative()) {
    const { Geolocation } = await import('@capacitor/geolocation');
    try {
      const perm = await Geolocation.requestPermissions({ permissions: ['location'] });
      if (perm.location === 'denied') throw new GeoDeniedError();
      const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 });
      return { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
    } catch (e) {
      if (e instanceof GeoDeniedError) throw e;
      if (/denied|permission/i.test(String((e as Error)?.message))) throw new GeoDeniedError();
      throw new GeoUnavailableError();
    }
  }
  if (!('geolocation' in navigator)) throw new GeoUnavailableError();
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (err) => reject(err.code === err.PERMISSION_DENIED ? new GeoDeniedError() : new GeoUnavailableError()),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Native setup: Android back button, status bar, splash. No-op on the web. */
export async function initNative(navigateBack: () => boolean) {
  if (!isNative()) return;
  const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
    import('@capacitor/app'),
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
  ]);
  App.addListener('backButton', () => {
    // close open sheets/dialogs first (they listen for this event)
    const ev = new CustomEvent('wassilli:back', { cancelable: true });
    if (!window.dispatchEvent(ev)) return;
    if (!navigateBack()) App.exitApp();
  });
  App.addListener('appUrlOpen', (e) => {
    try {
      const u = new URL(e.url);
      window.location.assign(u.pathname + u.search);
    } catch {
      /* ignore */
    }
  });
  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
  } catch {
    /* not supported */
  }
  await SplashScreen.hide();
}
