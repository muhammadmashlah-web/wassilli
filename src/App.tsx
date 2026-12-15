import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, MemoryRouter, Route, Routes, useNavigate, Link } from 'react-router';
import { AppProvider, useApp } from '@/app/AppContext';
import { ToastProvider } from '@/components/ui/Toast';
import { Spinner, Notice } from '@/components/ui';
import { UpdatePrompt } from '@/components/layout/Banners';
import CustomerLayout from '@/layouts/CustomerLayout';
import Home from '@/pages/customer/Home';
import { initNative } from '@/native/platform';

// Route-level code splitting keeps the first load small on slow networks.
const Book = lazy(() => import('@/pages/customer/Book'));
const OrderSent = lazy(() => import('@/pages/customer/OrderSent'));
const MyOrders = lazy(() => import('@/pages/customer/MyOrders'));
const Offers = lazy(() => import('@/pages/customer/Offers'));
const Notifications = lazy(() => import('@/pages/customer/Notifications'));
const Account = lazy(() => import('@/pages/customer/Account'));
const Promotions = lazy(() => import('@/pages/dashboard/Promotions'));
const SendNotifications = lazy(() => import('@/pages/dashboard/SendNotifications'));
const StorePage = lazy(() => import('@/pages/customer/StorePage'));
const CartPage = lazy(() => import('@/pages/customer/CartPage'));
const MerchantLayout = lazy(() => import('@/pages/merchant/MerchantLayout'));
const MerchantLogin = lazy(() => import('@/pages/merchant/MerchantLogin'));
const MerchantOrdersPage = lazy(() => import('@/pages/merchant/MerchantOrdersPage'));
const MerchantProductsPage = lazy(() => import('@/pages/merchant/MerchantProductsPage'));
const MerchantStorePage = lazy(() => import('@/pages/merchant/MerchantStorePage'));
const StoreAdmin = lazy(() => import('@/pages/dashboard/StoreAdmin'));
const Contact = lazy(() => import('@/pages/customer/Contact'));
const Privacy = lazy(() => import('@/pages/customer/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('@/pages/customer/Legal').then((m) => ({ default: m.Terms })));
const DashboardLayout = lazy(() => import('@/layouts/DashboardLayout'));
const Login = lazy(() => import('@/pages/dashboard/Login'));
const Overview = lazy(() => import('@/pages/dashboard/Overview'));
const Orders = lazy(() => import('@/pages/dashboard/Orders'));
const OrderDetail = lazy(() => import('@/pages/dashboard/OrderDetail'));
const Schedule = lazy(() => import('@/pages/dashboard/Schedule'));
const Finance = lazy(() => import('@/pages/dashboard/Finance'));
const Settings = lazy(() => import('@/pages/dashboard/Settings'));
const Categories = lazy(() => import('@/pages/dashboard/Categories'));
const Merchants = lazy(() => import('@/pages/dashboard/Merchants'));
const Places = lazy(() => import('@/pages/dashboard/Places'));
const Drivers = lazy(() => import('@/pages/dashboard/Drivers'));
const Audit = lazy(() => import('@/pages/dashboard/Audit'));

function NotFound() {
  return (
    <div className="px-4 py-16 text-center">
      <p className="text-[22px] font-extrabold">الصفحة مو موجودة</p>
      <Link to="/" className="mt-4 inline-block font-bold text-brand-dark">
        رجوع للرئيسية
      </Link>
    </div>
  );
}

function NativeBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    initNative(() => {
      if (window.history.length > 1 && window.location.pathname !== '/') {
        navigate(-1);
        return true;
      }
      return false;
    });
  }, [navigate]);
  return null;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { ready, provider, loadError } = useApp();
  if (!ready || !provider) return <Spinner label="عم نجهّز التطبيق…" />;
  return (
    <>
      {loadError && (
        <div className="p-3">
          <Notice tone="warning">ما قدرنا نتصل بالسيرفر. عم نعرض آخر إعدادات محفوظة، وبعض الأشياء ممكن ما تشتغل لحتى يرجع الاتصال.</Notice>
        </div>
      )}
      {children}
    </>
  );
}

// Embedded/sandboxed hosting (e.g. a preview frame) can't use real URL paths,
// so a build with VITE_ROUTER=memory keeps navigation in memory.
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : BrowserRouter;

export default function App() {
  return (
    <AppProvider>
      <ToastProvider>
        <Router>
          <NativeBridge />
          <Gate>
            <Suspense fallback={<Spinner />}>
              <Routes>
                <Route element={<CustomerLayout />}>
                  <Route index element={<Home />} />
                  <Route path="book" element={<Book />} />
                  <Route path="order-sent/:id" element={<OrderSent />} />
                  <Route path="my-orders" element={<MyOrders />} />
                  <Route path="contact" element={<Contact />} />
                  <Route path="offers" element={<Offers />} />
                  <Route path="store/:id" element={<StorePage />} />
                  <Route path="cart" element={<CartPage />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="account" element={<Account />} />
                  <Route path="privacy" element={<Privacy />} />
                  <Route path="terms" element={<Terms />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
                <Route path="merchant/login" element={<MerchantLogin />} />
                <Route path="merchant" element={<MerchantLayout />}>
                  <Route index element={<MerchantOrdersPage />} />
                  <Route path="products" element={<MerchantProductsPage />} />
                  <Route path="store" element={<MerchantStorePage />} />
                </Route>
                <Route path="dashboard/login" element={<Login />} />
                <Route path="dashboard" element={<DashboardLayout />}>
                  <Route index element={<Overview />} />
                  <Route path="orders" element={<Orders />} />
                  <Route path="orders/:id" element={<OrderDetail />} />
                  <Route path="schedule" element={<Schedule />} />
                  <Route path="finance" element={<Finance />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="categories" element={<Categories />} />
                  <Route path="merchants" element={<Merchants />} />
                  <Route path="stores/:id" element={<StoreAdmin />} />
                  <Route path="places" element={<Places />} />
                  <Route path="promotions" element={<Promotions />} />
                  <Route path="notifications" element={<SendNotifications />} />
                  <Route path="drivers" element={<Drivers />} />
                  <Route path="audit" element={<Audit />} />
                </Route>
              </Routes>
            </Suspense>
          </Gate>
          <UpdatePrompt />
        </Router>
      </ToastProvider>
    </AppProvider>
  );
}
