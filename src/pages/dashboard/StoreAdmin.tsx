import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, ExternalLink, KeyRound } from 'lucide-react';
import { useProvider } from '@/app/AppContext';
import type { Merchant } from '@/types/domain';
import { Button, Card, Input, Notice, Segmented, Spinner, Toggle } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { formatPhone } from '@/utils/phone';
import { MerchantOrdersList, ProductsManager, StoreProfileForm } from '@/features/market/manage';
import { StoreLogo } from '@/features/market/components';

type Tab = 'products' | 'profile' | 'orders' | 'login';

/** Admin view of one store: everything the store owner can do, plus approval and login. */
export default function StoreAdmin() {
  const { id = '' } = useParams();
  const provider = useProvider();
  const toast = useToast();
  const [m, setM] = useState<Merchant | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('products');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    provider
      .listMerchants()
      .then((l) => setM(l.find((x) => x.id === id) ?? null))
      .catch(() => setM(null));
  }, [provider, id]);

  if (m === undefined) return <Spinner />;
  if (!m) return <Notice tone="danger">المتجر مو موجود</Notice>;

  async function setListed(v: boolean) {
    try {
      setM(await provider.saveMerchant({ ...m!, listed: v }));
      toast(v ? 'صار المتجر ظاهر للزبائن' : 'انخفى المتجر عن الزبائن');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function saveLogin() {
    setBusy(true);
    try {
      await provider.setMerchantLogin(m!.id, phone, password);
      toast('انحفظ دخول التاجر');
      const l = await provider.listMerchants();
      setM(l.find((x) => x.id === id) ?? m);
      setPassword('');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link to="/dashboard/merchants" className="flex items-center gap-1 text-[14px] font-semibold text-muted">
        <ArrowRight className="size-4" /> كل المتاجر
      </Link>
      <div className="flex items-center gap-3">
        <StoreLogo store={m} size={56} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[20px] font-extrabold">{m.name}</h2>
          <Link to={`/store/${m.id}`} className="flex items-center gap-1 text-[13px] font-bold text-brand-dark">
            <ExternalLink className="size-4" /> صفحة المتجر عند الزبون
          </Link>
        </div>
      </div>
      <Card className="p-3">
        <Toggle checked={m.listed !== false} onChange={setListed} label="المتجر ظاهر للزبائن" description={m.listed === false ? 'المتجر مخفي. فعّله لما توافق عليه.' : 'الزبائن بيشوفوه وبيطلبوا منه.'} />
      </Card>
      <Segmented
        ariaLabel="أقسام المتجر"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'products', label: 'المنتجات' },
          { value: 'profile', label: 'المعلومات' },
          { value: 'orders', label: 'الطلبات' },
          { value: 'login', label: 'الدخول' },
        ]}
      />
      {tab === 'products' && <ProductsManager merchantId={m.id} />}
      {tab === 'profile' && <StoreProfileForm merchant={m} onSaved={setM} />}
      {tab === 'orders' && <MerchantOrdersList merchantId={m.id} />}
      {tab === 'login' && (
        <Card className="space-y-3 p-4">
          <p className="text-[14px]">
            {m.loginPhone ? (
              <>
                صاحب المتجر بيدخل برقم <span className="ltr font-bold">{formatPhone(m.loginPhone)}</span>. فيك تغيّر الرقم أو كلمة السر من هون.
              </>
            ) : (
              'هالمتجر ما إله دخول لسا. اعطي صاحبه رقم وكلمة سر ليدخل على "بوابة التجار" ويضيف منتجاته.'
            )}
          </p>
          <Input label="رقم موبايل صاحب المتجر" type="tel" dir="ltr" className="text-right" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09XXXXXXXX" />
          <Input label="كلمة سر جديدة" type="text" dir="ltr" className="text-right" value={password} onChange={(e) => setPassword(e.target.value)} hint="6 أحرف أو أكتر. ابعتها لصاحب المتجر." />
          <Button block onClick={saveLogin} loading={busy} icon={<KeyRound className="size-5" />}>
            {m.loginPhone ? 'غيّر الدخول' : 'اعمل دخول للتاجر'}
          </Button>
          <p className="text-[12px] text-muted">صفحة دخول التجار: /merchant</p>
        </Card>
      )}
    </div>
  );
}
