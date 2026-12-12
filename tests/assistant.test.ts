import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/config/defaults';
import { INITIAL_STATE, respond, extractRoute, buildAssistantWhatsApp, withPlace, type BotState } from '@/features/assistant/engine';

const S = DEFAULT_SETTINGS;
function chat(...inputs: string[]) {
  let st: BotState = INITIAL_STATE;
  let last = '';
  for (const i of inputs) {
    const r = respond(st, i, S);
    st = r.state;
    last = r.messages.map((m) => m.text).join('\n');
  }
  return { st, last };
}

describe('assistant engine', () => {
  it('"توصيلي هلا" starts a delivery and asks from where', () => {
    const { st, last } = chat('توصيلي هلا');
    expect(st.step).toBe('from');
    expect(st.when).toBe('now');
    expect(last).toContain('من وين');
  });

  it('walks through from → to → what and offers actions', () => {
    const { st, last } = chat('توصيلي هلا', 'دوار المحراب', 'حي الثورة', 'كرتونة صغيرة');
    expect(st.from?.text).toBe('دوار المحراب');
    expect(st.to?.text).toBe('حي الثورة');
    expect(st.what).toBe('كرتونة صغيرة');
    expect(st.step).toBe('confirm');
    expect(last).toContain('ملخص');
  });

  it('understands a full sentence in one go', () => {
    const r = extractRoute('بدي ابعت غرض من دوار المحراب لحي الثورة هلق');
    expect(r).toEqual({ from: 'دوار المحراب', to: 'حي الثورة' });
    const { st } = chat('بدي ابعت أوراق من دوار المحراب إلى حي الثورة بكرا');
    expect(st.kind).toBe('documents');
    expect(st.when).toBe('later');
    expect(st.step).toBe('what');
  });

  it('answers FAQs without inventing prices', () => {
    expect(chat('قديش الأجرة؟').last).toContain('ما منحط سعر وهمي');
    expect(chat('شو أوقات الدوام').last).toContain('الجمعة: مسكّر');
  });

  it('can restart and fill a slot with GPS', () => {
    expect(chat('توصيلي هلا', 'الغاء').st.step).toBe('idle');
    const r = withPlace({ step: 'from', when: 'now' }, { text: 'موقعي الحالي', lat: 35.9, lng: 36.6 }, S);
    expect(r.state.step).toBe('to');
  });

  it('builds the WhatsApp text in the requested format', () => {
    const msg = buildAssistantWhatsApp({ step: 'confirm', from: { text: 'أ' }, to: { text: 'ب' }, when: 'now', what: 'غرض' }, 'وصّللي');
    expect(msg.split('\n').slice(0, 4)).toEqual(['🛵 عندك طلب توصيل جديد', 'من: أ', 'إلى: ب', 'لازم يوصل: بأقرب وقت ممكن']);
  });
});
