import type { BusinessSettings, CategoryKind } from '@/types/domain';

/**
 * "مساعد وصّللي" – a rule-based, offline-capable chat assistant.
 * It understands short Syrian-Arabic requests ("توصيلي هلا", "بدي ابعت غرض من الصليبة للثورة"),
 * asks only for what is missing (from where, to where, when, what) and then offers two
 * real actions: continue the full booking form, or open a ready WhatsApp message.
 * No AI service and no API key are needed, and it never claims anything was sent.
 */

export interface Place {
  text: string;
  lat?: number | null;
  lng?: number | null;
}

export type Step = 'idle' | 'from' | 'to' | 'when' | 'what' | 'confirm';

export interface BotState {
  step: Step;
  kind?: CategoryKind;
  from?: Place;
  to?: Place;
  when?: 'now' | 'later';
  whenText?: string;
  what?: string;
}

export type Chip =
  | { label: string; send: string }
  | { label: string; action: 'gps' | 'book' | 'whatsapp' | 'restart' | 'contact' | 'orders' };

export interface BotMsg {
  text: string;
  chips?: Chip[];
}

export interface BotResult {
  state: BotState;
  messages: BotMsg[];
}

export const INITIAL_STATE: BotState = { step: 'idle' };

/** Normalise Arabic so matching ignores hamza forms, taa marbuta, diacritics and tatweel. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[؟?!.،,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whole-word match that tolerates common Arabic prefixes/suffixes ("بالصيدلية"، "أغراضي") but not other words ("دوار" ≠ "دوا"). */
const wordRe = (w: string) => new RegExp(`(^|\\s)(و|ف|ب|ل|ال|بال|لل|وال)?${w}(ي|ك|ه|ها|ات|ين|لي|نا)?(?=\\s|$)`);
const has = (t: string, words: string[]) => words.some((w) => wordRe(w).test(t));

const W = {
  greet: ['مرحبا', 'اهلين', 'اهلا', 'السلام', 'سلام', 'مسا الخير', 'صباح الخير', 'hi', 'hello'],
  delivery: ['توصيل', 'توصيلي', 'وصل', 'وصلي', 'وصلني', 'وصللي', 'وصليلي', 'ابعت', 'بعت', 'ارسل', 'جيب', 'جيبلي', 'طلب', 'اطلب', 'مشوار', 'طرد', 'غرض', 'اغراض', 'دليفري', 'delivery', 'شحن', 'استلم', 'اشتري', 'اشتريلي'],
  now: ['هلا', 'هلق', 'هلء', 'هلاء', 'الان', 'حالا', 'فورا', 'مستعجل', 'بسرعه', 'هلاق', 'now'],
  later: ['بكرا', 'بكره', 'بعدين', 'بعد شوي', 'المسا', 'الصبح', 'العصر', 'الضهر', 'الظهر', 'موعد', 'الساعه', 'بعد بكرا'],
  price: ['سعر', 'اسعار', 'الاسعار', 'كم الاجره', 'اجره', 'الاجره', 'تكلفه', 'بكم', 'قديش', 'كم بتاخد', 'حق التوصيل'],
  hours: ['دوام', 'الدوام', 'ساعات', 'فاتحين', 'مفتوح', 'شغالين', 'متى بتفتحو', 'اوقات'],
  area: ['مناطق', 'وين بتوصلو', 'لوين بتوصلو', 'تغطيه', 'برا ادلب', 'الريف', 'منطقه'],
  track: ['وين طلبي', 'تتبع', 'حاله الطلب', 'طلبي وين', 'طلباتي', 'رقم الطلب', 'وصل طلبي'],
  pay: ['الدفع', 'ادفع', 'كاش', 'نقدي', 'عند الاستلام', 'تحويل', 'دولار', 'تركي'],
  human: ['موظف', 'شخص', 'حدا', 'اتصل', 'رقمكم', 'واتساب', 'واتس', 'تواصل', 'كلم'],
  cancel: ['الغاء', 'الغي', 'خلص', 'من جديد', 'ابدا من جديد', 'لا شكرا', 'رجوع', 'بلش من جديد'],
  thanks: ['شكرا', 'يسلمو', 'تسلم', 'مشكور', 'الله يعطيك العافيه'],
  yes: ['اي', 'ايه', 'ايوا', 'نعم', 'اكيد', 'تمام', 'ماشي', 'صح', 'yes', 'ok'],
};

const KIND_WORDS: [CategoryKind, string[]][] = [
  ['shein', ['شي ان', 'شين', 'shein', 'شيين']],
  ['medical', ['دوا', 'دواء', 'صيدليه', 'تحليل', 'تحاليل', 'مخبر', 'طبي', 'مشفى', 'مستشفى', 'صوره اشعه', 'وصفه']],
  ['documents', ['ورق', 'اوراق', 'وثيقه', 'وثايق', 'معامله', 'مغلف', 'ظرف', 'شهاده']],
  ['purchases', ['اشتري', 'اشتريلي', 'مشتريات', 'تسوق', 'خضره', 'سوبر ماركت', 'ماركت']],
  ['shop', ['محل', 'مطعم', 'اكل', 'وجبه', 'فروج', 'شاورما', 'بيتزا', 'حلويات']],
  ['parcel', ['طرد', 'غرض', 'اغراض', 'كرتونه', 'شنته', 'شنطه', 'جهاز', 'موبايل', 'هديه']],
];

export const KIND_LABEL: Partial<Record<CategoryKind, string>> = {
  parcel: 'توصيل طرد أو غرض',
  shop: 'طلب من محل',
  shein: 'طلبات شي إن',
  documents: 'أوراق ووثائق',
  medical: 'توصيل طبي',
  purchases: 'مشتريات',
  scheduled: 'توصيل مجدول',
  custom: 'طلب خاص',
};

export function detectKind(t: string): CategoryKind | undefined {
  for (const [k, ws] of KIND_WORDS) if (has(t, ws)) return k;
  return undefined;
}

const TIME_TAIL = new RegExp(`\\s+(${[...W.now, ...W.later].join('|')})(\\s.*)?$`);

function cleanPlace(raw: string): string {
  return raw
    .replace(TIME_TAIL, '')
    .replace(/^(عند|حي|منطقه)\s+/, (m) => m) // keep "حي"/"منطقة" – they are part of the address
    .replace(/\s+(لو سمحت|من فضلك|بليز|please)$/, '')
    .trim();
}

/** Extract "من X لـ/إلى Y" from the original (un-normalised) text so names keep their spelling. */
export function extractRoute(original: string): { from?: string; to?: string } {
  const text = original.replace(/[؟?!.]/g, ' ').replace(/\s+/g, ' ').trim();
  const m = text.match(/(?:^|\s)من\s+(?:عند\s+)?(.+?)\s+(?:إلى|الى|لعند|ل(?:ـ)?\s*عند|على|ع|لـ|ل)\s*(.+)$/);
  if (m) {
    const from = cleanPlace(m[1]);
    const to = cleanPlace(m[2]);
    if (from && to) return { from, to };
  }
  const onlyFrom = text.match(/(?:^|\s)من\s+(?:عند\s+)?(.+)$/);
  if (onlyFrom) {
    const from = cleanPlace(onlyFrom[1]);
    if (from && from.split(' ').length <= 6) return { from };
  }
  const onlyTo = text.match(/(?:^|\s)(?:على|إلى|الى|لعند)\s+(.+)$/);
  if (onlyTo) return { to: cleanPlace(onlyTo[1]) };
  return {};
}

function whenFrom(t: string, original: string): { when?: 'now' | 'later'; whenText?: string } {
  if (has(t, W.now)) return { when: 'now', whenText: 'هلق، بأقرب وقت' };
  if (has(t, W.later)) {
    const m = original.match(/(بكرا|بكرة|بعد بكرا|بعدين|المسا|الصبح|العصر|الضهر|الظهر|الساعة\s*[\d٠-٩]+(?::[\d٠-٩]+)?(?:\s*(?:الصبح|المسا|العصر|الضهر))?)/);
    return { when: 'later', whenText: m ? m[0] : original.trim() };
  }
  return {};
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function hoursText(s: BusinessSettings): string {
  const order = [6, 0, 1, 2, 3, 4, 5]; // week starts Saturday
  const groups: { days: number[]; v: string }[] = [];
  for (const d of order) {
    const h = s.hours[d];
    const v = h ? `${h.open} – ${h.close}` : 'مسكّر';
    const last = groups[groups.length - 1];
    if (last && last.v === v) last.days.push(d);
    else groups.push({ days: [d], v });
  }
  return groups
    .map((g) => `${g.days.length > 2 ? `${DAYS[g.days[0]]} لـ ${DAYS[g.days[g.days.length - 1]]}` : g.days.map((d) => DAYS[d]).join(' و')}: ${g.v}`)
    .join('\n');
}

const START_CHIPS: Chip[] = [
  { label: '🛵 بدي توصيل هلق', send: 'بدي توصيل هلق' },
  { label: '📅 بدي احجز لبعدين', send: 'بدي احجز توصيل لبعدين' },
  { label: '💰 قديش الأجرة؟', send: 'قديش الأجرة' },
  { label: '🕘 أوقات الدوام', send: 'شو أوقات الدوام' },
  { label: '📦 وين طلبي؟', send: 'وين طلبي' },
];

export function welcome(s: BusinessSettings): BotMsg {
  return {
    text: `أهلين فيك بـ${s.brandName} 👋\nأنا المساعد. احكيلي شو بدك توصّل ومن وين لوين، مثلاً:\n«بدي ابعت غرض من دوار المحراب لحي الثورة هلق»`,
    chips: START_CHIPS,
  };
}

function ask(state: BotState, s: BusinessSettings): BotMsg {
  switch (state.step) {
    case 'from':
      return { text: 'تمام 👍 من وين منستلم؟ اكتب الحي أو أقرب مَعلم أو اسم المحل.', chips: [{ label: '📍 موقعي الحالي', action: 'gps' }] };
    case 'to':
      return { text: `ولوين بدك نوصّل؟`, chips: [{ label: '📍 موقعي الحالي', action: 'gps' }] };
    case 'when':
      return {
        text: 'إيمتى بدك ياه؟',
        chips: [
          { label: '⚡ هلق', send: 'هلق' },
          { label: 'اليوم المسا', send: 'اليوم المسا' },
          { label: 'بكرا', send: 'بكرا' },
        ],
      };
    case 'what':
      return {
        text: state.kind === 'medical' ? 'شو نوع الغرض الطبي؟ (بدون تفاصيل حساسة، منكتبها بالنظام بس)' : 'شو الغرض اللي منوصّله؟ (مثلاً: كرتونة صغيرة، أوراق، أكل…)',
        chips: [
          { label: 'غرض صغير', send: 'غرض صغير' },
          { label: 'أوراق', send: 'أوراق' },
          { label: 'أكل', send: 'أكل' },
        ],
      };
    case 'confirm':
      return summary(state, s);
    default:
      return welcome(s);
  }
}

function nextStep(st: BotState): Step {
  if (!st.from) return 'from';
  if (!st.to) return 'to';
  if (!st.when) return 'when';
  if (!st.what) return 'what';
  return 'confirm';
}

function summary(st: BotState, s: BusinessSettings): BotMsg {
  const lines = [
    'هاد ملخص طلبك ✅',
    `• من: ${st.from?.text}`,
    `• إلى: ${st.to?.text}`,
    `• الوقت: ${st.whenText || (st.when === 'now' ? 'هلق' : 'بعدين')}`,
    `• الغرض: ${st.what}`,
    st.kind ? `• نوع الخدمة: ${KIND_LABEL[st.kind] ?? ''}` : '',
    '',
    'الأجرة بيأكدها المندوب قبل ما يتحرك، وما في شي بينبعت لحالو.',
    'كيف بتحب تكمّل؟',
  ].filter((l) => l !== '');
  const chips: Chip[] = [{ label: '📝 كمّل الطلب وحدد عالخريطة', action: 'book' }];
  if (s.whatsappNumber) chips.push({ label: '💬 ابعت عالواتساب', action: 'whatsapp' });
  chips.push({ label: '↺ عدّل من الأول', action: 'restart' });
  return { text: lines.join('\n'), chips };
}

function faq(t: string, s: BusinessSettings, openNow: boolean | null): BotMsg | null {
  if (has(t, W.track)) return { text: 'طلباتك المحفوظة على هالجهاز موجودة بصفحة «طلباتي»، وفيك تشوف حالة كل طلب هنيك.', chips: [{ label: '📦 افتح طلباتي', action: 'orders' }] };
  if (has(t, W.price)) {
    const p = s.pricing;
    const txt =
      p.enabled && p.baseFee
        ? `الأجرة بتبلّش من ${p.baseFee} ${s.currency.label}${p.perKm ? ` وبتزيد ${p.perKm} لكل كيلومتر${p.includedKm ? ` بعد أول ${p.includedKm} كم` : ''}` : ''}. السعر النهائي بيأكده المندوب.`
        : 'الأجرة بتتحدد حسب المسافة ونوع الطلب، والمندوب بيأكدلك ياها قبل ما يتحرك. ما منحط سعر وهمي.';
    return { text: txt, chips: [{ label: '🛵 اطلب توصيل', send: 'بدي توصيل' }] };
  }
  if (has(t, W.hours)) {
    const now = openNow == null ? '' : openNow ? '\nهلق نحنا شغّالين ✅' : '\nهلق نحنا مسكّرين، بس فيك تبعت طلبك ومنرد أول ما نفتح.';
    return { text: `أوقات الدوام:\n${hoursText(s)}${now}` };
  }
  if (has(t, W.area)) return { text: `منوصّل داخل ${s.cityName} وحواليها (تقريباً ${s.serviceArea.radiusKm} كم من المركز). إذا المكان أبعد، ابعت طلبك ومنأكدلك إذا ممكن.` };
  if (has(t, W.pay)) return { text: 'الدفع كاش عند الاستلام أو التسليم، وبتتفق مع المندوب مين بيدفع الأجرة (المرسل أو المستلم). إذا في مبلغ لازم نحصّله من الزبون، اكتبه بالطلب.' };
  if (has(t, W.human)) {
    return s.whatsappNumber
      ? { text: 'أكيد، فيك تحكي معنا مباشرة عالواتساب.', chips: [{ label: '💬 احكي معنا', action: 'contact' }] }
      : { text: 'فيك تلاقي طرق التواصل بصفحة «تواصل معنا».', chips: [{ label: 'تواصل معنا', action: 'contact' }] };
  }
  return null;
}

/** Fill as many slots as possible from one free-text message. */
function absorb(st: BotState, original: string, t: string): BotState {
  const next = { ...st };
  next.kind = next.kind ?? detectKind(t);
  const r = extractRoute(original);
  if (r.from && !next.from) next.from = { text: r.from };
  if (r.to && !next.to) next.to = { text: r.to };
  const w = whenFrom(t, original);
  if (w.when && !next.when) Object.assign(next, w);
  return next;
}

export function respond(state: BotState, input: string, s: BusinessSettings, openNow: boolean | null = null): BotResult {
  const original = input.trim();
  const t = norm(original);
  if (!t) return { state, messages: [] };

  if (has(t, W.cancel) && t.split(' ').length <= 4) {
    return { state: INITIAL_STATE, messages: [{ text: 'تمام، بلّشنا من جديد.', chips: START_CHIPS }] };
  }

  // Waiting for a specific answer: the message fills that slot.
  if (state.step !== 'idle' && state.step !== 'confirm') {
    const q = faq(t, s, openNow);
    if (q && (original.includes('؟') || original.includes('?'))) return { state, messages: [q, ask(state, s)] };
    let st = absorb(state, original, t);
    if (state.step === 'from' && !st.from) st.from = { text: cleanPlace(original.replace(/^من\s+/, '')) || original };
    else if (state.step === 'to' && !st.to) st.to = { text: cleanPlace(original.replace(/^(على|إلى|الى|لعند)\s+/, '')) || original };
    else if (state.step === 'when' && !st.when) st = { ...st, when: has(t, W.now) || t === 'اليوم' ? 'now' : 'later', whenText: original };
    else if (state.step === 'what' && !st.what) st.what = original;
    st.kind = st.kind ?? detectKind(norm(st.what || ''));
    st.step = nextStep(st);
    return { state: st, messages: [ask(st, s)] };
  }

  const q = faq(t, s, openNow);
  const wantsDelivery = has(t, W.delivery) || !!detectKind(t) || /(^|\s)من\s/.test(t) || (state.step === 'idle' && has(t, W.now));
  if (q && !wantsDelivery) return { state, messages: [q] };

  if (wantsDelivery) {
    let st: BotState = absorb({ ...INITIAL_STATE }, original, t);
    if (state.step === 'confirm') st = absorb({ ...state, step: 'idle' }, original, t);
    st.step = nextStep(st);
    const intro = st.step === 'from' ? [] : [{ text: 'فهمت عليك 👌' }];
    return { state: st, messages: [...intro, ...(q ? [q] : []), ask(st, s)] };
  }

  if (state.step === 'confirm' && has(t, W.yes)) return { state, messages: [summary(state, s)] };
  if (has(t, W.thanks)) return { state, messages: [{ text: 'تكرم عينك 🌸 إذا بدك شي تاني أنا هون.' }] };
  if (has(t, W.greet)) return { state, messages: [welcome(s)] };

  return {
    state,
    messages: [
      {
        text: 'ما فهمت عليك منيح 🙏 فيك تكتبلي مثلاً: «بدي توصيل من سوق الهال لحي القصور هلق»، أو اختار من هون:',
        chips: START_CHIPS,
      },
    ],
  };
}

/** WhatsApp draft in the business's requested format. The customer sends it themselves. */
export function buildAssistantWhatsApp(st: BotState, brand: string): string {
  return [
    '🛵 عندك طلب توصيل جديد',
    `من: ${st.from?.text ?? '—'}${st.from?.lat != null ? ` (https://maps.google.com/?q=${st.from.lat},${st.from.lng})` : ''}`,
    `إلى: ${st.to?.text ?? '—'}${st.to?.lat != null ? ` (https://maps.google.com/?q=${st.to.lat},${st.to.lng})` : ''}`,
    `لازم يوصل: ${st.whenText || (st.when === 'now' ? 'بأقرب وقت ممكن' : '—')}`,
    `الغرض: ${st.kind === 'medical' ? 'طلب طبي' : st.what ?? '—'}`,
    st.kind ? `نوع الخدمة: ${KIND_LABEL[st.kind] ?? ''}` : '',
    '',
    `(مرسل من مساعد ${brand}. يرجى تأكيد الطلب والأجرة.)`,
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
}

/** Fill the slot being asked (from/to) with a GPS point, then ask for what is still missing. */
export function withPlace(state: BotState, place: Place, s: BusinessSettings): BotResult {
  const key = state.step === 'to' || (state.from && !state.to) ? 'to' : 'from';
  const st: BotState = { ...state, [key]: place };
  st.step = nextStep(st);
  return { state: st, messages: [ask(st, s)] };
}
