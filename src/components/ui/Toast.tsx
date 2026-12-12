import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/utils/format';

type Tone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: Tone;
  text: string;
}
const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, text }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+12px)] z-[2000] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.id} className={cn('animate-fade pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl px-4 py-3 text-[14px] font-medium text-white shadow-[var(--shadow-lift)]', t.tone === 'success' ? 'bg-ink' : t.tone === 'error' ? 'bg-danger' : 'bg-ink')}>
            {t.tone === 'success' ? <CheckCircle2 className="size-5 text-green-400" /> : t.tone === 'error' ? <XCircle className="size-5" /> : <Info className="size-5" />}
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
