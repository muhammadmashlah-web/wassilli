import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bookmark, Briefcase, CheckCircle2, Home as HomeIcon, ChevronLeft, Crosshair, Loader2, MapPin, MapPinned, Search, Store, X } from 'lucide-react';
import { MapView, type MapMarker } from '@/components/map/MapView';
import { Button, Input, Notice, Textarea } from '@/components/ui';
import { useApp, useProvider } from '@/app/AppContext';
import { dropoffSchema, pickupSchema } from './schema';
import type { CustomerAddress, GeoPoint, Place, Stop } from '@/types/domain';
import { ADDRESS_KIND_LABEL } from '@/features/account/addressKinds';
import { listSavedLocations } from '@/services/drafts';
import { geocoder, type GeoResult } from '@/services/geocoding';
import { getCurrentPosition, GeoDeniedError } from '@/native/platform';
import { isInsideServiceArea } from '@/integrations/geo';
import { PlacePicker } from '@/features/places/PlacePicker';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';
import { useOnline } from '@/hooks/useOnline';
import { cn } from '@/utils/format';

interface Props {
  kind: 'pickup' | 'dropoff';
  value: Stop;
  other?: Stop; // to show the other marker for context
  onNext: (s: Stop) => void;
  onBack: () => void;
  onChange: (s: Stop) => void;
}

export function LocationStep({ kind, value, other, onNext, onBack, onChange }: Props) {
  const { settings, customer } = useApp();
  const provider = useProvider();
  const [accountAddresses, setAccountAddresses] = useState<CustomerAddress[]>([]);
  useEffect(() => {
    if (customer) provider.listAddresses().then(setAccountAddresses).catch(() => {});
  }, [customer, provider]);
  const online = useOnline();
  const isPickup = kind === 'pickup';
  const form = useForm<Stop>({
    resolver: zodResolver(isPickup ? pickupSchema : dropoffSchema) as never,
    defaultValues: value,
    mode: 'onTouched',
  });
  const { register, handleSubmit, setValue, watch, formState } = form;
  const lat = watch('lat');
  const lng = watch('lng');
  const point: GeoPoint | null = lat != null && lng != null ? { lat, lng } : null;

  // persist to the draft as the user types
  useEffect(() => {
    const sub = watch((v) => onChange(v as Stop));
    return () => sub.unsubscribe();
  }, [watch, onChange]);

  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [geoResults, setGeoResults] = useState<GeoResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [gpsState, setGpsState] = useState<'idle' | 'loading' | 'denied' | 'unavailable'>('idle');
  const [center, setCenter] = useState<GeoPoint>(point || settings.serviceArea.center);
  const saved = useMemo(() => listSavedLocations(), []);
  const placeCats = usePlaceCategories();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [hasPlaces, setHasPlaces] = useState(false);
  const placeId = watch('placeId');
  const placeName = watch('name');
  useEffect(() => {
    provider
      .browsePlaces(undefined, 1)
      .then((r) => setHasPlaces(r.length > 0))
      .catch(() => {});
  }, [provider]);
  const reverseSeq = useRef(0);

  // local directory autocomplete (our own database – allowed to autocomplete)
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) {
      setPlaces([]);
      return;
    }
    const t = setTimeout(() => provider.searchPlaces(s).then(setPlaces).catch(() => setPlaces([])), 250);
    return () => clearTimeout(t);
  }, [q, provider]);

  function setPoint(p: GeoPoint, opts: { reverse?: boolean; recenter?: boolean } = {}) {
    setValue('lat', +p.lat.toFixed(6), { shouldDirty: true });
    setValue('lng', +p.lng.toFixed(6), { shouldDirty: true });
    if (opts.recenter) setCenter(p);
    if (opts.reverse && online && geocoder.name !== 'none') {
      const seq = ++reverseSeq.current;
      geocoder
        .reverse(p)
        .then((r) => {
          if (!r || seq !== reverseSeq.current) return;
          if (!form.getValues('neighborhood') && r.neighborhood) setValue('neighborhood', r.neighborhood);
          if (!form.getValues('street') && r.street) setValue('street', r.street);
        })
        .catch(() => {});
    }
  }

  function pickPlace(p: Place) {
    setValue('name', p.nameAr);
    if (p.neighborhood) setValue('neighborhood', p.neighborhood);
    setValue('details', p.address);
    if (p.phone && (isPickup || !form.getValues('phone'))) setValue('phone', p.phone);
    setValue('placeId', p.id);
    if (p.lat != null && p.lng != null) setPoint({ lat: p.lat, lng: p.lng }, { recenter: true });
    setQ('');
    setPlaces([]);
    setPickerOpen(false);
  }

  async function searchMap() {
    if (q.trim().length < 2) return;
    setSearching(true);
    try {
      setGeoResults(await geocoder.search(q, settings.serviceArea.center, settings.serviceArea.radiusKm));
    } catch {
      setGeoResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function useGps() {
    setGpsState('loading');
    try {
      const p = await getCurrentPosition();
      setPoint(p, { reverse: true, recenter: true });
      setGpsState('idle');
    } catch (e) {
      setGpsState(e instanceof GeoDeniedError ? 'denied' : 'unavailable');
    }
  }

  const markers: MapMarker[] = [];
  if (point) markers.push({ id: kind, kind, ...point, draggable: true, label: isPickup ? 'الاستلام' : 'التسليم' });
  if (other?.lat != null && other?.lng != null) markers.push({ id: 'other', kind: isPickup ? 'dropoff' : 'pickup', lat: other.lat, lng: other.lng, label: isPickup ? 'التسليم' : 'الاستلام', color: '#9CA3AF' });

  const outside = point && !isInsideServiceArea(point, settings.serviceArea.center, settings.serviceArea.radiusKm);

  return (
    <form onSubmit={handleSubmit((v) => onNext(v))} noValidate className="space-y-4">
      <h2 className="text-[22px] font-extrabold">{isPickup ? 'من وين بدنا نستلم الطلب؟' : 'لوين بدك نوصّل الطلب؟'}</h2>

      {hasPlaces && (
        <button type="button" onClick={() => setPickerOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-brand/30 bg-brand-50 p-3 text-right">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-white">
            <MapPinned className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{isPickup ? 'اختار المكان يلي بدنا نستلم منه' : 'اختار المكان يلي بدنا نوصل له'}</span>
            <span className="block text-[12px] text-muted">محلات، مخابر، مشافي، صيدليات… من دليل وصّللي</span>
          </span>
          <ChevronLeft className="size-5 text-brand" />
        </button>
      )}
      {placeId && (
        <div className="flex items-center gap-2 rounded-xl bg-green-50 p-2.5 text-[13px] text-green-800">
          <CheckCircle2 className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            اخترت: <b>{placeName}</b>
          </span>
          <button type="button" className="font-semibold text-danger" onClick={() => setValue('placeId', null)}>
            إلغاء
          </button>
        </div>
      )}
      {pickerOpen && <PlacePicker title={isPickup ? 'مكان الاستلام' : 'مكان التسليم'} onPick={pickPlace} onClose={() => setPickerOpen(false)} />}

      {/* honeypot-free search: local directory autocomplete + explicit map search */}
      <div className="relative">
        <label htmlFor={`${kind}-search`} className="sr-only">
          ابحث عن محل أو مكان
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              id={`${kind}-search`}
              className="input pr-10"
              placeholder="ابحث عن محل أو مكان معروف"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setGeoResults(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  searchMap();
                }
              }}
              autoComplete="off"
            />
            {q && (
              <button type="button" aria-label="مسح" onClick={() => setQ('')} className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted">
                <X className="size-4" />
              </button>
            )}
          </div>
          {geocoder.name !== 'none' && (
            <Button variant="outline" onClick={searchMap} disabled={q.trim().length < 2 || !online} loading={searching} aria-label="بحث عالخريطة">
              بحث
            </Button>
          )}
        </div>
        {(places.length > 0 || geoResults) && (
          <div className="card absolute inset-x-0 top-full z-[600] mt-1 max-h-72 overflow-y-auto p-1">
            {places.map((p) => (
              <button type="button" key={p.id} onClick={() => pickPlace(p)} className="flex w-full items-start gap-2 rounded-xl p-2.5 text-right hover:bg-gray-50">
                <Store className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{p.nameAr}</span>
                  <span className="block truncate text-[12px] text-muted">
                    {placeCats.label(p.category)}
                    {p.address ? ` · ${p.address}` : ''}
                    {p.verification === 'verified' ? ' · موثّق' : ''}
                  </span>
                </span>
              </button>
            ))}
            {geoResults?.map((r, i) => (
              <button
                type="button"
                key={i}
                onClick={() => {
                  setPoint(r, { recenter: true });
                  if (r.neighborhood && !form.getValues('neighborhood')) setValue('neighborhood', r.neighborhood);
                  if (r.street && !form.getValues('street')) setValue('street', r.street);
                  setGeoResults(null);
                  setQ('');
                }}
                className="flex w-full items-start gap-2 rounded-xl p-2.5 text-right hover:bg-gray-50"
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                <span className="line-clamp-2 text-[13px]">{r.label}</span>
              </button>
            ))}
            {geoResults && geoResults.length === 0 && places.length === 0 && <p className="p-3 text-[13px] text-muted">ما لقينا نتائج. حدد عالخريطة أو اكتب العنوان.</p>}
            {geoResults && geoResults.length > 0 && <p className="px-3 pb-2 pt-1 text-[10px] text-muted">{geocoder.attribution}</p>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={useGps} loading={gpsState === 'loading'} icon={<Crosshair className="size-4" />}>
          موقعي الحالي
        </Button>
        {accountAddresses.map((a) => (
          <Button
            key={a.id}
            variant="outline"
            size="sm"
            icon={a.kind === 'home' ? <HomeIcon className="size-4" /> : a.kind === 'work' ? <Briefcase className="size-4" /> : <Bookmark className="size-4" />}
            onClick={() => {
              setValue('neighborhood', a.neighborhood);
              setValue('street', a.street);
              setValue('details', a.details);
              setValue('placeId', null);
              if (!isPickup && customer && !form.getValues('name')) setValue('name', customer.name);
              if (customer && !form.getValues('phone')) setValue('phone', '0' + customer.phone.slice(3));
              if (a.lat != null && a.lng != null) setPoint({ lat: a.lat, lng: a.lng }, { recenter: true });
              else {
                setValue('lat', null);
                setValue('lng', null);
              }
            }}
          >
            <span className="max-w-[140px] truncate">{a.label || ADDRESS_KIND_LABEL[a.kind]}</span>
          </Button>
        ))}
        {saved.slice(0, accountAddresses.length ? 2 : 4).map((s, i) => (
          <Button
            key={i}
            variant="outline"
            size="sm"
            icon={<Bookmark className="size-4" />}
            onClick={() => {
              (['name', 'neighborhood', 'street', 'details'] as const).forEach((k) => setValue(k, s[k] || ''));
              if (s.phone) setValue('phone', s.phone);
              if (s.lat != null && s.lng != null) setPoint({ lat: s.lat, lng: s.lng }, { recenter: true });
              else {
                setValue('lat', null);
                setValue('lng', null);
              }
            }}
          >
            <span className="max-w-[140px] truncate">{s.label}</span>
          </Button>
        ))}
      </div>
      {gpsState === 'denied' && <Notice tone="warning">ما سمحت بالوصول للموقع. مو مشكلة: اضغط عالخريطة أو اكتب العنوان تحت.</Notice>}
      {gpsState === 'unavailable' && <Notice tone="warning">ما قدرنا نحدد موقعك. حدد عالخريطة أو اكتب العنوان.</Notice>}

      <div>
        <MapView
          center={center}
          zoom={point ? 16 : settings.serviceArea.zoom}
          markers={markers}
          serviceArea={settings.serviceArea}
          onMapClick={(p) => setPoint(p, { reverse: true })}
          onMarkerDrag={(_, p) => setPoint(p, { reverse: true })}
          onLocate={(p) => setPoint(p, { reverse: true })}
          onLocateError={(r) => setGpsState(r)}
          height={220}
        />
        <div className="mt-1.5 flex items-center justify-between text-[12px] text-muted">
          <span>{point ? `📍 محدد: ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}` : 'اضغط عالخريطة لتحط الدبوس (اختياري)'}</span>
          {point && (
            <button
              type="button"
              className="font-semibold text-danger"
              onClick={() => {
                setValue('lat', null);
                setValue('lng', null);
              }}
            >
              شيل الدبوس
            </button>
          )}
        </div>
        {outside && <Notice tone="warning" className="mt-2">هالموقع برّا منطقة الخدمة المعتادة. فيك تكمّل، والمندوب بيأكدلك إذا ممكن.</Notice>}
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Input label={isPickup ? 'اسم المحل أو الشخص' : 'اسم المستلم'} optional={isPickup} {...register('name')} error={formState.errors.name?.message} autoComplete="name" />
          <Input label={isPickup ? 'رقم هاتف للتواصل' : 'رقم هاتف المستلم'} optional={isPickup} type="tel" inputMode="tel" dir="ltr" className="text-right" placeholder="09xx xxx xxx" {...register('phone')} error={formState.errors.phone?.message} autoComplete="tel" />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Input label="الحي" {...register('neighborhood')} error={formState.errors.neighborhood?.message} placeholder="مثلاً: حي ..." />
          <Input label="الشارع أو أقرب معلم" {...register('street')} error={formState.errors.street?.message} placeholder="مثلاً: جنب الجامع" />
        </div>
        <Textarea label="العنوان بالتفصيل" rows={2} {...register('details')} error={formState.errors.details?.message} placeholder="البناية، الطابق، لون الباب…" />
        {!isPickup && <Textarea label="تعليمات التسليم" optional rows={2} {...register('instructions')} placeholder="مثلاً: اتصل قبل ما توصل بخمس دقايق" />}
      </div>

      <div className={cn('sticky bottom-[calc(var(--nav-h)+var(--safe-bottom))] -mx-4 flex gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur')}>
        <Button variant="outline" onClick={onBack} className="w-28">
          رجوع
        </Button>
        <Button type="submit" block>
          {formState.isSubmitting ? <Loader2 className="size-5 animate-spin" /> : 'التالي'}
        </Button>
      </div>
    </form>
  );
}
