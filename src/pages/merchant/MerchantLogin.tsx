import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { LogIn, Store, UserPlus } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, Card, Input, Notice, Segmented, Select } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { DemoBanner } from '@/components/layout/Banners';
import { isDemoMode } from '@/config/env';
import { DEMO_MERCHANT } from '@/services/data/demo';
import { usePlaceCategories } from '@/features/places/usePlaceCategories';

export default function MerchantLogin() {
  const { provider } = useApp();
  const navigate = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const cats = usePlaceCategories();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState('pharmacy');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    provider?.currentMerchant().then((m) => m && navigate('/merchant', { replace: true })).catch(() => {});
  }, [provider, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setBusy(true);
    try {
      if (mode === 'login') await provider!.merchantSignIn(phone, password);
      else await provider!.merchantRegister({ phone, password, storeName, ownerName, category, neighborhood, address });
      navigate(loc.state?.from || '/merchant', { replace: true });
    } catch (err) {
      setError((err as Error).message === 'network' ? 'ما في اتصال' : (err as Error).message || 'صار خطأ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh pt-safe">
      <DemoBanner />
      <div className="mx-auto max-w-sm space-y-5 px-4 py-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={64} />
          <h1 className="flex items-center gap-2 text-[22px] font-extrabold">
            <Store className="size-6 text-brand" /> بوابة التجار
          </h1>
          <p className="text-[14px] text-muted">اعرض بضاعتك على وصّللي، ونحنا منوصّلها لزبائنك.</p>
        </div>
        <Segmented
          ariaLabel="دخول أو تسجيل"
          value={mode}
          onChange={(v) => (setMode(v), setError(undefined))}
          options={[
            { value: 'login', label: 'تسجيل دخول' },
            { value: 'register', label: 'سجّل متجرك' },
          ]}
        />
        {isDemoMode && mode === 'login' && (
          <Notice tone="info" title="وضع تجريبي">
            الرقم <span className="ltr font-bold">{DEMO_MERCHANT.phone}</span> وكلمة السر <span className="ltr font-bold">{DEMO_MERCHANT.password}</span>
            <button className="mt-1 block font-bold underline" onClick={() => (setPhone(DEMO_MERCHANT.phone), setPassword(DEMO_MERCHANT.password))}>
              عبّيهم عني
            </button>
          </Notice>
        )}
        <Card className="p-4">
          <form onSubmit={submit} className="space-y-3" noValidate>
            {mode === 'register' && (
              <>
                <Input label="اسم المتجر" value={storeName} onChange={(e) => setStoreName(e.target.value)} maxLength={120} />
                <Select label="نوع المتجر" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {(cats.list || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Input label="اسمك" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} maxLength={80} />
                <Input label="الحي" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} maxLength={80} />
                <Input label="العنوان" optional value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
              </>
            )}
            <Input label="رقم الموبايل" type="tel" dir="ltr" className="text-right" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09XXXXXXXX" autoComplete="username" />
            <Input label="كلمة السر" type="password" dir="ltr" className="text-right" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} hint={mode === 'register' ? '6 أحرف أو أكتر' : undefined} />
            {error && <Notice tone="danger">{error}</Notice>}
            <Button type="submit" block loading={busy} icon={mode === 'login' ? <LogIn className="size-5" /> : <UserPlus className="size-5" />}>
              {mode === 'login' ? 'دخول' : 'سجّل المتجر'}
            </Button>
          </form>
        </Card>
        {mode === 'register' && <p className="text-center text-[13px] text-muted">بعد التسجيل بتضيف منتجاتك، وبس توافق الإدارة بيطلع متجرك للزبائن.</p>}
        {mode === 'login' && <p className="text-center text-[13px] text-muted">نسيت كلمة السر؟ تواصل مع الإدارة لتغيّرها.</p>}
        <Link to="/" className="block text-center text-[14px] font-semibold text-muted">
          رجوع للموقع
        </Link>
      </div>
    </div>
  );
}
