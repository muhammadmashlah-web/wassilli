import { useLocation } from 'react-router';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Bot, MessageCircleMore, Send, X } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { saveDraft } from '@/services/drafts';
import { waLink } from '@/integrations/whatsapp';
import { getCurrentPosition, openExternal } from '@/native/platform';
import { cn } from '@/utils/format';
import type { Stop } from '@/types/domain';
import { buildAssistantWhatsApp, INITIAL_STATE, respond, welcome, withPlace, type BotMsg, type BotState, type Chip } from './engine';

interface Line extends BotMsg {
  id: number;
  from: 'bot' | 'me';
}

let seq = 0;
const OPEN_EVENT = 'wassilli:assistant';

/** Open the assistant from anywhere, optionally with a first message. */
export function openAssistant(text?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: text }));
}

const stop = (p?: { text: string; lat?: number | null; lng?: number | null }): Stop => ({
  name: '',
  phone: '',
  neighborhood: '',
  street: p?.text && p.text !== 'موقعي الحالي' ? p.text : '',
  details: '',
  lat: p?.lat ?? null,
  lng: p?.lng ?? null,
});

export function AssistantChat() {
  const { pathname } = useLocation();
  const { settings, categories, status } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [state, setState] = useState<BotState>(INITIAL_STATE);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const push = useCallback((msgs: BotMsg[], from: Line['from'] = 'bot') => {
    setLines((l) => [...l, ...msgs.map((m) => ({ ...m, id: ++seq, from }))]);
  }, []);

  const send = useCallback(
    (raw: string, shown = raw) => {
      const v = raw.trim();
      if (!v) return;
      push([{ text: shown }], 'me');
      setTyping(true);
      const r = respond(stateRef.current, v, settings, status ? status.open : null);
      stateRef.current = r.state;
      setState(r.state);
      window.setTimeout(() => {
        setTyping(false);
        push(r.messages);
      }, 350);
    },
    [push, settings, status],
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      setOpen(true);
      const first = (e as CustomEvent<string | undefined>).detail;
      setLines((l) => (l.length ? l : [{ ...welcome(settings), id: ++seq, from: 'bot' }]));
      if (first) window.setTimeout(() => send(first), 50);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [send, settings]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines, typing]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 150);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => (window.clearTimeout(t), window.removeEventListener('keydown', onKey));
  }, [open]);

  async function onChip(c: Chip) {
    if ('send' in c) return send(c.send);
    const st = stateRef.current;
    switch (c.action) {
      case 'gps':
        try {
          const p = await getCurrentPosition();
          push([{ text: '📍 موقعي الحالي' }], 'me');
          const r = withPlace(st, { text: 'موقعي الحالي', lat: p.lat, lng: p.lng }, settings);
          stateRef.current = r.state;
          setState(r.state);
          push(r.messages);
        } catch {
          push([{ text: 'ما قدرت جيب موقعك 🙏 اكتبلي اسم الحي أو أقرب مَعلم.' }]);
        }
        return;
      case 'book': {
        const cat = categories.find((x) => x.kind === st.kind) ?? categories.find((x) => x.kind === 'parcel');
        saveDraft({
          step: cat ? 2 : 1,
          data: {
            categoryId: cat?.id ?? null,
            pickup: stop(st.from),
            dropoff: stop(st.to),
            schedule: { mode: st.when === 'later' ? 'scheduled' : 'asap' },
            details: { description: st.kind === 'medical' ? '' : st.what ?? '', size: 'small', fragile: false, feePayer: 'sender', notes: st.when === 'later' && st.whenText ? `الوقت المطلوب: ${st.whenText}` : undefined },
          },
        });
        setOpen(false);
        navigate('/book');
        return;
      }
      case 'whatsapp': {
        const url = waLink(settings.whatsappNumber, buildAssistantWhatsApp(st, settings.brandName));
        if (url) {
          openExternal(url);
          push([{ text: 'فتحتلك رسالة جاهزة بالواتساب. لازم تضغط «إرسال» هنيك لتوصلنا ✅\nإذا بدك نسجّل الطلب بالنظام كمان، كمّل الطلب من الزر.', chips: [{ label: '📝 كمّل الطلب', action: 'book' }] }]);
        }
        return;
      }
      case 'contact': {
        const url = waLink(settings.whatsappNumber, `مرحبا ${settings.brandName}، عندي سؤال`);
        if (url) openExternal(url);
        else navigate('/contact');
        return;
      }
      case 'orders':
        setOpen(false);
        navigate('/my-orders');
        return;
      case 'restart':
        stateRef.current = INITIAL_STATE;
        setState(INITIAL_STATE);
        push([{ text: 'تمام، احكيلي من جديد شو بدك 👇' }, welcome(settings)]);
        return;
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(text);
    setText('');
  }

  const last = lines[lines.length - 1];
  // the store and cart pages have their own bottom bar
  const hideFab = /^\/(store|cart)/.test(pathname);

  return (
    <>
      {!open && !hideFab && (
        <button
          onClick={() => openAssistant()}
          aria-label="افتح المساعد"
          className="fixed bottom-[calc(var(--nav-h)+16px+var(--safe-bottom))] left-4 z-[950] flex items-center gap-2 rounded-full bg-ink py-3 pl-4 pr-3 text-[14px] font-bold text-white shadow-lg shadow-ink/25 transition active:scale-95"
        >
          <span className="grid size-8 place-items-center rounded-full bg-brand">
            <MessageCircleMore className="size-[18px]" aria-hidden />
          </span>
          اسألني
        </button>
      )}
      {open && (
        <div className="fixed inset-0 z-[1000] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="مساعد الطلبات">
          <button aria-label="إغلاق" className="animate-fade absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="animate-sheet relative flex h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#f6f6f7] sm:h-[80dvh] sm:rounded-3xl">
            <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
              <span className="grid size-10 place-items-center rounded-full bg-brand text-white">
                <Bot className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold">مساعد {settings.brandName}</p>
                <p className="text-[12px] text-muted">مساعد آلي، بيرد فوراً</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="إغلاق" className="grid size-10 place-items-center rounded-full hover:bg-gray-100">
                <X className="size-5" />
              </button>
            </header>
            <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto px-3 py-4" aria-live="polite">
              {lines.map((l) => (
                <div key={l.id} className={cn('flex', l.from === 'me' ? 'justify-start' : 'justify-end')}>
                  <div
                    className={cn(
                      'max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed shadow-sm',
                      l.from === 'me' ? 'rounded-br-md bg-brand text-white' : 'rounded-bl-md bg-white text-ink',
                    )}
                  >
                    {l.text}
                  </div>
                </div>
              ))}
              {typing && (
                <div className="flex justify-end">
                  <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 shadow-sm" aria-label="عم يكتب">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />
                    ))}
                  </div>
                </div>
              )}
              {!typing && last?.from === 'bot' && last.chips && (
                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {last.chips.map((c) => (
                    <button
                      key={c.label}
                      onClick={() => onChip(c)}
                      className={cn(
                        'min-h-10 rounded-full border px-3.5 text-[13.5px] font-semibold transition active:scale-95',
                        'action' in c && (c.action === 'book' || c.action === 'whatsapp') ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink',
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-line bg-white px-3 py-2.5 pb-[calc(10px+var(--safe-bottom))]">
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="اكتب هون… مثلاً: توصيلي هلق"
                aria-label="رسالتك"
                maxLength={300}
                className="min-h-11 flex-1 rounded-full border border-line bg-gray-50 px-4 text-[15px] outline-none focus:border-brand"
              />
              <button type="submit" aria-label="إرسال" disabled={!text.trim()} className="grid size-11 place-items-center rounded-full bg-brand text-white disabled:opacity-40">
                <Send className="size-5 -scale-x-100" aria-hidden />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
