import { lazy, Suspense } from 'react';
import { MapPin } from 'lucide-react';
import type { MapViewProps } from './types';
import { useOnline } from '@/hooks/useOnline';

// Leaflet (~150 KB) is only downloaded when a map is actually shown.
const LeafletMap = lazy(() => import('./LeafletMap'));

function Placeholder({ height, text }: { height: number; text: string }) {
  return (
    <div className="grid place-items-center rounded-2xl bg-[#eef0f3] text-muted" style={{ height }}>
      <div className="flex flex-col items-center gap-2 text-sm">
        <MapPin className="size-6 animate-pulse text-brand" aria-hidden />
        {text}
      </div>
    </div>
  );
}

export function MapView(props: MapViewProps) {
  const online = useOnline();
  const h = props.height ?? 260;
  if (!online) return <Placeholder height={h} text="الخريطة بدها إنترنت — فيك تكتب العنوان يدوياً" />;
  return (
    <Suspense fallback={<Placeholder height={h} text="عم نحمّل الخريطة…" />}>
      <LeafletMap {...props} />
    </Suspense>
  );
}

export type { MapMarker, MapViewProps } from './types';
