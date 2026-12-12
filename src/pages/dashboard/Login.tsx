import { useState } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, KeyRound } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, Card, Input, Notice } from '@/components/ui';
import { Logo } from '@/components/layout/Logo';
import { DemoBanner } from '@/components/layout/Banners';
import { isDemoMode } from '@/config/env';
import { DEMO_CREDENTIALS } from '@/services/data/demo';

const schema = z.object({ email: z.string().trim().email('الإيميل مو صحيح'), password: z.string().min(6, 'كلمة السر قصيرة') });
type F = z.infer<typeof schema>;

export default function Login() {
  const { provider, user, setUser } = useApp();
  const navigate = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string>();
  const [setup, setSetup] = useState(false);
  const [code, setCode] = useState('');
  const { register, handleSubmit, formState, setValue } = useForm<F>({ resolver: zodResolver(schema) });
  if (user) return <Navigate to={loc.state?.from || '/dashboard'} replace />;
  const onSubmit = async (v: F) => {
    setError(undefined);
    try {
      if (setup) {
        if (v.password.length < 8) throw new Error('كلمة السر لازم تكون 8 أحرف أو أكتر');
        await provider!.completeAdminSetup!(v.email, code, v.password);
      }
      const u = await provider!.signIn(v.email, v.password);
      setUser(u);
      navigate(loc.state?.from || '/dashboard', { replace: true });
    } catch (e) {
      setError((e as Error).message === 'network' ? 'ما في اتصال' : (e as Error).message || 'ما قدرنا ندخل');
    }
  };
  return (
    <div className="min-h-dvh pt-safe">
      <DemoBanner />
      <div className="mx-auto max-w-sm space-y-5 px-4 pt-10">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={64} />
          <h1 className="text-[22px] font-extrabold">دخول المندوب والإدارة</h1>
          <p className="text-[13px] text-muted">هالقسم محمي، للموظفين بس.</p>
        </div>
        {isDemoMode && (
          <Notice tone="info" title="وضع تجريبي">
            ادخل بـ <span className="ltr font-bold">{DEMO_CREDENTIALS.email}</span> وكلمة السر <span className="ltr font-bold">{DEMO_CREDENTIALS.password}</span>
            <button
              className="mt-1 block font-bold underline"
              onClick={() => {
                setValue('email', DEMO_CREDENTIALS.email);
                setValue('password', DEMO_CREDENTIALS.password);
              }}
            >
              عبّيهم عني
            </button>
          </Notice>
        )}
        <Card className="p-4">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
            <Input label="الإيميل" type="email" dir="ltr" className="text-right" autoComplete="username" {...register('email')} error={formState.errors.email?.message} />
            {setup && (
              <Input label="كود التفعيل" dir="ltr" className="text-right uppercase" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} hint="الكود اللي وصلك لتفعيل حساب المسؤول" />
            )}
            <Input label={setup ? 'اختار كلمة سر جديدة' : 'كلمة السر'} type="password" dir="ltr" className="text-right" autoComplete={setup ? 'new-password' : 'current-password'} {...register('password')} error={formState.errors.password?.message} hint={setup ? '8 أحرف أو أكتر' : undefined} />
            {error && <Notice tone="danger">{error}</Notice>}
            <Button type="submit" block loading={formState.isSubmitting} icon={<Lock className="size-4" />}>
              {setup ? 'فعّل الحساب وادخل' : 'دخول'}
            </Button>
          </form>
        </Card>
        {!isDemoMode && provider?.completeAdminSetup && (
          <button onClick={() => (setSetup((x) => !x), setError(undefined))} className="flex w-full items-center justify-center gap-2 text-[14px] font-semibold text-brand-dark">
            <KeyRound className="size-4" aria-hidden />
            {setup ? 'عندي حساب، بدي ادخل' : 'أول مرة؟ فعّل حساب المسؤول بكود التفعيل'}
          </button>
        )}
        <Link to="/" className="block text-center text-[14px] font-semibold text-muted">
          رجوع لواجهة الزبون
        </Link>
      </div>
    </div>
  );
}
