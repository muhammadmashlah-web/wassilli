import type { GeoPoint } from '@/types/domain';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: 'pickup' | 'dropoff' | 'place' | 'other';
  label?: string;
  color?: string;
  draggable?: boolean;
  onClick?: () => void;
}

export interface MapViewProps {
  center: GeoPoint;
  zoom?: number;
  markers?: MapMarker[];
  onMapClick?: (p: GeoPoint) => void;
  onMarkerDrag?: (id: string, p: GeoPoint) => void;
  serviceArea?: { center: GeoPoint; radiusKm: number };
  className?: string;
  height?: number;
  showLocate?: boolean;
  onLocate?: (p: GeoPoint) => void;
  onLocateError?: (reason: 'denied' | 'unavailable') => void;
  fitMarkers?: boolean;
  interactive?: boolean;
}
