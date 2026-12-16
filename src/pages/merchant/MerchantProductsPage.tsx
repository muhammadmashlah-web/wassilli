import { ProductsManager } from '@/features/market/manage';
import { useMerchant } from './MerchantLayout';

export default function MerchantProductsPage() {
  const { merchant } = useMerchant();
  return (
    <>
      <h1 className="text-[22px] font-extrabold">منتجاتي</h1>
      <ProductsManager merchantId={merchant.id} />
    </>
  );
}
