import { MerchantOrdersList } from '@/features/market/manage';

export default function MerchantOrdersPage() {
  return (
    <>
      <h1 className="text-[22px] font-extrabold">طلبات متجري</h1>
      <MerchantOrdersList />
    </>
  );
}
