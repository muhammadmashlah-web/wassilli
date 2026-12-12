import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Loader2, Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { env } from '@/config/env';
import { cn } from '@/utils/format';
import type { MapViewProps } from './types';
import { getCurrentPosition, GeoDeniedError } from '@/native/platform';

function pinIcon(color: string, label: string) {
  return L.divIcon({
    className: 'wassilli-pin',
    iconSize: [38, 48],
    iconAnchor: [19, 46],
    html: `<svg width="38" height="48" viewBox="0 0 38 48" xmlns="http://www.w3.org/2000/svg" aria-label="${label}">
      <path d="M19 47c-1-1-17-16.5-17-28a17 17 0 1 1 34 0c0 11.5-16 27-17 28z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
      <circle cx="19" cy="19" r="6.5" fill="#fff"/></svg>`,
  });
}
const dotIcon = (color: string) =>
  L.divIcon({ className: 'wassilli-pin', iconSize: [16, 16], iconAnchor: [8, 8], html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>` });

export default function LeafletMap({
  center,
  zoom = 14,
  markers = [],
  onMapClick,
  onMarkerDrag,
  serviceArea,
  className,
  height = 260,
  showLocate = true,
  onLocate,
  onLocateError,
  fitMarkers,
  interactive = true,
}: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const clickRef = useRef(onMapClick);
  const dragRef = useRef(onMarkerDrag);
  clickRef.current = onMapClick;
  dragRef.current = onMarkerDrag;
  const [full, setFull] = useState(false);
  const [locating, setLocating] = useState(false);
  const meRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: true,
      dragging: interactive,
      scrollWheelZoom: interactive ? 'center' : false,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      tap: true,
    } as L.MapOptions);
    m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.tileLayer(env.tileUrl, { maxZoom: 19, attribution: env.tileAttribution, crossOrigin: true }).addTo(m);
    if (serviceArea) {
      L.circle([serviceArea.center.lat, serviceArea.center.lng], {
        radius: serviceArea.radiusKm * 1000,
        color: getComputedStyle(document.documentElement).getPropertyValue('--color-brand').trim() || '#FF6B00',
        weight: 1.5,
        dashArray: '6 6',
        fillOpacity: 0.04,
        interactive: false,
      }).addTo(m);
    }
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => clickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // markers
  useEffect(() => {
    const m = map.current;
    const lg = layer.current;
    if (!m || !lg) return;
    lg.clearLayers();
    const pts: L.LatLngExpression[] = [];
    for (const mk of markers) {
      const ll: L.LatLngExpression = [mk.lat, mk.lng];
      pts.push(ll);
      const icon = mk.kind === 'place' ? dotIcon(mk.color || '#2563eb') : pinIcon(mk.color || (mk.kind === 'pickup' ? '#FF6B00' : '#17212B'), mk.label || '');
      const marker = L.marker(ll, { icon, draggable: !!mk.draggable, title: mk.label, keyboard: true });
      if (mk.label) marker.bindTooltip(mk.label, { direction: 'top', offset: [0, -40] });
      if (mk.draggable) marker.on('dragend', () => {
        const p = marker.getLatLng();
        dragRef.current?.(mk.id, { lat: p.lat, lng: p.lng });
      });
      if (mk.onClick) marker.on('click', mk.onClick);
      marker.addTo(lg);
    }
    if (fitMarkers && pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
    else if (fitMarkers && pts.length === 1) m.setView(pts[0], Math.max(m.getZoom(), 15));
  }, [markers, fitMarkers]);

  // recenter when center prop changes (e.g. search result)
  useEffect(() => {
    map.current?.setView([center.lat, center.lng], map.current.getZoom() < 15 && !fitMarkers ? zoom : map.current.getZoom());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng]);

  useEffect(() => {
    setTimeout(() => map.current?.invalidateSize(), 50);
    if (!full) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setFull(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('wassilli:back', onBack);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wassilli:back', onBack);
      window.removeEventListener('keydown', onKey);
    };
  }, [full]);

  async function locate() {
    setLocating(true);
    try {
      const p = await getCurrentPosition();
      const m = map.current;
      if (m) {
        m.setView([p.lat, p.lng], 17);
        meRef.current?.remove();
        meRef.current = L.marker([p.lat, p.lng], { icon: dotIcon('#2563eb'), interactive: false }).addTo(m);
      }
      onLocate?.({ lat: p.lat, lng: p.lng });
    } catch (e) {
      onLocateError?.(e instanceof GeoDeniedError ? 'denied' : 'unavailable');
    } finally {
      setLocating(false);
    }
  }

  const btn = 'grid size-11 place-items-center rounded-xl bg-white text-ink shadow-[var(--shadow-soft)] active:scale-95';
  return (
    <div className={cn(full ? 'fixed inset-0 z-[1500] bg-white pt-safe' : 'relative overflow-hidden rounded-2xl', className)} style={full ? undefined : { height }}>
      <div ref={el} className="absolute inset-0" role="application" aria-label="خريطة مدينة إدلب" />
      <div className="absolute left-3 top-3 z-[500] flex flex-col gap-2" dir="ltr">
        <button type="button" className={btn} aria-label={full ? 'تصغير الخريطة' : 'تكبير الخريطة لملء الشاشة'} onClick={() => setFull((f) => !f)}>
          {full ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
        </button>
        <button type="button" className={btn} aria-label="تكبير" onClick={() => map.current?.zoomIn()}>
          <Plus className="size-5" />
        </button>
        <button type="button" className={btn} aria-label="تصغير" onClick={() => map.current?.zoomOut()}>
          <Minus className="size-5" />
        </button>
      </div>
      {showLocate && (
        <button type="button" onClick={locate} disabled={locating} className={cn(btn, 'absolute bottom-6 left-3 z-[500] text-brand')} aria-label="موقعي الحالي">
          {locating ? <Loader2 className="size-5 animate-spin" /> : <Crosshair className="size-5" />}
        </button>
      )}
      {full && (
        <button type="button" onClick={() => setFull(false)} className="absolute bottom-[calc(24px+var(--safe-bottom))] right-1/2 z-[500] translate-x-1/2 rounded-2xl bg-brand px-6 py-3 font-bold text-white shadow-[var(--shadow-lift)]">
          تم
        </button>
      )}
    </div>
  );
}
