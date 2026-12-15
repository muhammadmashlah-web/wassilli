import { StoreProfileForm } from '@/features/market/manage';
import { useMerchant } from './MerchantLayout';

export default function MerchantStorePage() {
  const { merchant, setMerchant } = useMerchant();
  return (
    <>
      <h1 className="text-[22px] font-extrabold">معلومات متجري</h1>
      <StoreProfileForm merchant={merchant} onSaved={setMerchant} />
    </>
  );
}
