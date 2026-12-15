import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Bell, Bookmark, Briefcase, ClipboardList, Home as HomeIcon, LogOut, MapPin, Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import type { AddressKind, CustomerAddress } from '@/types/domain';
import { Button, Card, ConfirmDialog, Input, Segmented, Sheet, Spinner, Textarea } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { MapView } from '@/components/map/MapView';
import { formatPhone } from '@/utils/phone';
import { PhoneLogin } from '@/features/account/PhoneLogin';
import { ADDRESS_KIND_LABEL } from '@/features/account/addressKinds';
import { askNotificationPermission, canAskNotificationPermission } from '@/features/notifications/NotificationsContext';

const blank = (kind: AddressKind = 'home'): CustomerAddress => ({ id: '', kind, label: '', neighborhood: '', street: '', details: '', lat: null, lng: null });
const KIND_ICON = { home: HomeIcon, work: Briefcase, other: Bookmark };

export default function Account() {
  const { customer } = useApp();
  if (!customer)
    return (
      <div className="space-y-4 px-4 pt-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-16 place-items-center rounded-full bg-brand-50 text-brand">
            <UserRound className="size-8" />
          </span>
          <h1 className="text-[22px] font-extrabold">حسابي</h1>
          <p className="text-[14px] text-muted">احفظ عناوينك (البيت، الشغل…)، وتابع طلباتك من أي جهاز، وصلك إشعارات بحالة الطلب.</p>
        </div>
        <Card className="p-4">
          <PhoneLogin />
        </Card>
        <p className="text-center text-[12px] text-muted">فيك تطلب كمان بدون حساب.</p>
      </div>
    );
  return <Profile />;
}

function Profile() {
  const { customer, setCustomer, settings } = useApp();
  const provider = useProvider();
  const toast = useToast();
  const [addresses, setAddresses] = useState<CustomerAddress[] | null>(null);
  const [edit, setEdit] = useState<CustomerAddress | null>(null);
  const [del, setDel] = useState<CustomerAddress | null>(null);
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [canNotify, setCanNotify] = useState(canAskNotificationPermission());

  const load = () =>
    provider
      .listAddresses()
      .then(setAddresses)
      .catch(() => setAddresses([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!edit) return;
    if ((edit.neighborhood + edit.street + edit.details).trim().length < 3 && edit.lat == null) return toast('اكتب العنوان أو حدده عالخريطة', 'error');
    setSaving(true);
    try {
      await provider.saveAddress(edit);
      toast('انحفظ العنوان');
      setEdit(null);
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!customer) return null;
  return (
    <div className="space-y-5 px-4 pt-4">
      <Card className="flex items-center gap-3 p-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand text-[22px] font-extrabold text-white">{(customer.name || '؟').slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[18px] font-extrabold">{customer.name || 'بدون اسم'}</p>
          <p className="ltr text-right text-[13px] text-muted">{formatPhone(customer.phone)}</p>
        </div>
        <Button variant="ghost" size="sm" aria-label="تعديل الاسم" icon={<Pencil className="size-4" />} onClick={() => setNameEdit(customer.name)} />
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Link to="/my-orders" className="card flex items-center gap-2 p-3 font-bold">
          <ClipboardList className="size-5 text-brand" /> طلباتي
        </Link>
        <Link to="/notifications" className="card flex items-center gap-2 p-3 font-bold">
          <Bell className="size-5 text-brand" /> الإشعارات
        </Link>
      </div>

      {canNotify && (
        <Card className="flex items-center gap-3 p-3">
          <Bell className="size-6 shrink-0 text-brand" />
          <p className="flex-1 text-[13px]">فعّل الإشعارات لتعرف أول بأول وين صار طلبك والعروض الجديدة.</p>
          <Button size="sm" onClick={() => askNotificationPermission().then(() => setCanNotify(false))}>
            تفعيل
          </Button>
        </Card>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[17px] font-bold">عناويني</h2>
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEdit(blank(addresses?.some((a) => a.kind === 'home') ? (addresses.some((a) => a.kind === 'work') ? 'other' : 'work') : 'home'))}>
            عنوان جديد
          </Button>
        </div>
        {!addresses ? (
          <Spinner />
        ) : addresses.length === 0 ? (
          <Card className="p-4 text-center text-[14px] text-muted">ما في عناوين محفوظة. ضيف عنوان البيت والشغل لتطلب أسرع.</Card>
        ) : (
          <ul className="space-y-2">
            {addresses.map((a) => {
              const I = KIND_ICON[a.kind];
              return (
                <li key={a.id}>
                  <Card className="flex items-center gap-3 p-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                      <I className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{a.label || ADDRESS_KIND_LABEL[a.kind]}</p>
                      <p className="truncate text-[12px] text-muted">{[a.neighborhood, a.street, a.details].filter(Boolean).join('، ') || (a.lat != null ? 'محدد عالخريطة' : '')}</p>
                    </div>
                    <Button variant="ghost" size="sm" aria-label="تعديل" icon={<Pencil className="size-4" />} onClick={() => setEdit(a)} />
                    <Button variant="ghost" size="sm" aria-label="حذف" icon={<Trash2 className="size-4 text-danger" />} onClick={() => setDel(a)} />
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Button
        variant="outline"
        block
        icon={<LogOut className="size-4" />}
        onClick={async () => {
          await provider.customerSignOut();
          setCustomer(null);
          toast('طلعت من الحساب');
        }}
      >
        تسجيل خروج
      </Button>

      {edit && (
        <Sheet
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'تعديل العنوان' : 'عنوان جديد'}
          footer={
            <Button block loading={saving} onClick={save}>
              حفظ
            </Button>
          }
        >
          <div className="space-y-3">
            <Segmented<AddressKind> ariaLabel="نوع العنوان" value={edit.kind} onChange={(kind) => setEdit({ ...edit, kind })} options={(['home', 'work', 'other'] as const).map((k) => ({ value: k, label: ADDRESS_KIND_LABEL[k] }))} />
            {edit.kind === 'other' && <Input label="اسم العنوان" placeholder="مثلاً: بيت أهلي" value={edit.label} maxLength={40} onChange={(e) => setEdit({ ...edit, label: e.target.value })} />}
            <div className="grid grid-cols-2 gap-3">
              <Input label="الحي" value={edit.neighborhood} maxLength={80} onChange={(e) => setEdit({ ...edit, neighborhood: e.target.value })} />
              <Input label="الشارع" optional value={edit.street} maxLength={120} onChange={(e) => setEdit({ ...edit, street: e.target.value })} />
            </div>
            <Textarea label="تفاصيل (بناء، طابق، علامة مميزة)" rows={2} value={edit.details} maxLength={300} onChange={(e) => setEdit({ ...edit, details: e.target.value })} />
            <p className="label flex items-center gap-1">
              <MapPin className="size-4" /> الموقع عالخريطة (اختياري)
            </p>
            <MapView
              center={edit.lat != null ? { lat: edit.lat, lng: edit.lng! } : settings.serviceArea.center}
              zoom={edit.lat != null ? 16 : settings.serviceArea.zoom}
              markers={edit.lat != null ? [{ id: 'a', kind: 'dropoff', lat: edit.lat, lng: edit.lng!, draggable: true }] : []}
              onMapClick={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })}
              onMarkerDrag={(_, p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })}
              onLocate={(p) => setEdit({ ...edit, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) })}
              height={200}
            />
          </div>
        </Sheet>
      )}

      {nameEdit != null && (
        <Sheet
          open
          onClose={() => setNameEdit(null)}
          title="الاسم"
          footer={
            <Button
              block
              disabled={nameEdit.trim().length < 2}
              onClick={async () => {
                try {
                  setCustomer(await provider.updateCustomerName(nameEdit));
                  setNameEdit(null);
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }}
            >
              حفظ
            </Button>
          }
        >
          <Input label="الاسم" value={nameEdit} maxLength={80} onChange={(e) => setNameEdit(e.target.value)} />
        </Sheet>
      )}

      <ConfirmDialog
        open={!!del}
        title="حذف العنوان؟"
        message={`رح ينحذف "${del ? del.label || ADDRESS_KIND_LABEL[del.kind] : ''}".`}
        confirmLabel="احذف"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return;
          await provider.deleteAddress(del.id).catch(() => toast('ما قدرنا نحذف', 'error'));
          setDel(null);
          load();
        }}
      />
    </div>
  );
}
