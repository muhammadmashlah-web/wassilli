import { useEffect, useState } from 'react';
import { MessageSquareText, Phone } from 'lucide-react';
import { useApp, useProvider } from '@/app/AppContext';
import { Button, Input, Notice } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { RateLimitError } from '@/services/data';
import { syrianMobile, toLatinDigits } from '@/utils/phone';

/** Sign in / sign up with a Syrian mobile number and a 6-digit code. */
export function PhoneLogin({ onDone }: { onDone?: () => void }) {
  const provider = useProvider();
  const { setCustomer } = useApp();
  const toast = useToast();
  const [step, setStep] = useState<'phone' | 'code' | 'name'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [devCode, setDevCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const intl = syrianMobile(phone.startsWith('9') ? '0' + phone : phone);

  async function send() {
    setError(undefined);
    if (!intl) return setError('اكتب رقم موبايل سوري صحيح، مثل 0933123456');
    setBusy(true);
    try {
      const r = await provider.requestOtp(intl);
      setDevCode(r.devCode);
      setStep('code');
      setWait(60);
    } catch (e) {
      setError(e instanceof RateLimitError ? 'طلبت كود كتير. استنى شوي وجرّب كمان مرة' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError(undefined);
    const c = toLatinDigits(code).replace(/\D/g, '');
    if (c.length !== 6) return setError('الكود من 6 أرقام');
    setBusy(true);
    try {
      const acc = await provider.verifyOtp(intl, c);
      setCustomer(acc);
      if (!acc.name) setStep('name');
      else {
        toast('أهلين فيك 👋');
        onDone?.();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveName() {
    if (name.trim().length < 2) return setError('اكتب اسمك');
    setBusy(true);
    try {
      setCustomer(await provider.updateCustomerName(name));
      toast('انعمل حسابك ✅');
      onDone?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {step === 'phone' && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <p className="text-[14px] text-muted">سجّل برقم موبايلك السوري. منبعتلك كود تأكيد برسالة.</p>
          <div>
            <label htmlFor="login-phone" className="label">
              رقم الموبايل
            </label>
            <div className="flex items-stretch gap-2" dir="ltr">
              <span className="grid place-items-center rounded-xl border border-line bg-gray-50 px-3 font-bold text-muted">+963</span>
              <input id="login-phone" className="input flex-1 text-left" inputMode="tel" autoComplete="tel-national" placeholder="9XX XXX XXX" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={16} />
            </div>
          </div>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" block size="lg" loading={busy} icon={<MessageSquareText className="size-5" />}>
            ابعتلي الكود
          </Button>
        </form>
      )}

      {step === 'code' && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          <p className="text-[14px] text-muted">
            بعتنالك كود على <span className="ltr font-bold text-ink">+{intl}</span>
          </p>
          {devCode && (
            <Notice tone="warning" title="وضع تجريبي">
              خدمة الرسائل لسا مو مفعّلة، الكود هو: <b className="ltr text-[16px]">{devCode}</b>
            </Notice>
          )}
          <Input label="كود التأكيد" inputMode="numeric" autoComplete="one-time-code" dir="ltr" className="text-center text-[22px] tracking-[0.5em]" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" block size="lg" loading={busy}>
            تأكيد
          </Button>
          <div className="flex justify-between text-[13px]">
            <button type="button" className="font-semibold text-muted" onClick={() => (setStep('phone'), setCode(''), setError(undefined))}>
              <Phone className="ml-1 inline size-4" />
              غيّر الرقم
            </button>
            <button type="button" disabled={wait > 0 || busy} className="font-bold text-brand-dark disabled:text-muted" onClick={send}>
              {wait > 0 ? `إعادة الإرسال بعد ${wait} ث` : 'ابعت الكود كمان مرة'}
            </button>
          </div>
        </form>
      )}

      {step === 'name' && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <p className="text-[15px] font-bold">تأكد رقمك ✅ شو اسمك؟</p>
          <Input label="الاسم" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" block size="lg" loading={busy}>
            حفظ
          </Button>
        </form>
      )}
    </div>
  );
}
