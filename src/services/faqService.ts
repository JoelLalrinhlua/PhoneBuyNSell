import { randomId, readJson, removeKey, writeJson } from '../lib/storage';

export const FAQ_STORAGE_KEY = 'arsouq_home_faq_v1';

export interface FaqItem {
  id: string;
  questionEn: string;
  answerEn: string;
  questionAr: string;
  answerAr: string;
}

export const DEFAULT_FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    questionEn: 'Which phone brands and conditions do you buy?',
    answerEn:
      'We buy Apple, Samsung, Google, OnePlus, Xiaomi, Nothing, OPPO, and vivo — from brand-new sealed phones to used or cracked devices. You can also submit multiple phones in one enquiry.',
    questionAr: 'ما هي الماركات وحالات الهواتف التي تشترونها؟',
    answerAr:
      'نشتري هواتف Apple وSamsung وGoogle وOnePlus وXiaomi وNothing وOPPO وvivo — من الأجهزة الجديدة المغلقة إلى المستعملة أو المتضررة. يمكنك أيضاً إضافة عدة هواتف في استفسار واحد.',
  },
  {
    id: 'faq-2',
    questionEn: 'Why do I verify with WhatsApp first?',
    answerEn:
      'WhatsApp verification takes 15 seconds with no email or password needed. It unlocks live AED buyback rates and lets our team coordinate your pickup or shipping directly on WhatsApp.',
    questionAr: 'لماذا أتحقق برقم الواتساب أولاً؟',
    answerAr:
      'يستغرق التحقق عبر واتساب 15 ثانية فقط بدون بريد إلكتروني أو كلمة مرور، ويفتح لك أسعار الدرهم المباشرة لتنسيق الاستلام أو الشحن مع فريقنا.',
  },
  {
    id: 'faq-3',
    questionEn: 'How and when do I get paid?',
    answerEn:
      'You get paid once our team completes a quick check — choose cash at pickup or an instant bank transfer (IBAN) across the UAE, Oman, Qatar, and beyond.',
    questionAr: 'كيف ومتى أستلم المبلغ؟',
    answerAr:
      'يتم الدفع بعد فحص سريع للجهاز — يمكنك اختيار الدفع نقداً عند الاستلام أو تحويل بنكي فوري (IBAN) في الإمارات وعُمان وقطر وخارجها.',
  },
  {
    id: 'faq-4',
    questionEn: 'Where do you offer pickup and shipping?',
    answerEn:
      'We serve all of the UAE, Oman, Qatar, and beyond with doorstep pickup and convenient courier shipping coordination. There is zero obligation if you decide not to sell.',
    questionAr: 'أين يتوفر الاستلام والشحن؟',
    answerAr:
      'نخدم جميع أنحاء الإمارات وعُمان وقطر وخارجها مع استلام من بابك أو تنسيق شحن سريع ومريح. بدون أي التزام بالبيع.',
  },
  {
    id: 'faq-5',
    questionEn: 'What happens to my personal data?',
    answerEn:
      'Every device undergoes certified data erasure so your accounts, photos, and personal files are permanently removed.',
    questionAr: 'ماذا يحدث لبياناتي الشخصية؟',
    answerAr:
      'يخضع كل جهاز لمسح معتمد للبيانات لضمان إزالة حساباتك وصورك وملفاتك الشخصية بشكل دائم.',
  },
];

function cloneDefaults(): FaqItem[] {
  return DEFAULT_FAQ_ITEMS.map((item) => ({ ...item }));
}

function isValidFaqItem(value: unknown): value is FaqItem {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.questionEn === 'string' &&
    typeof candidate.answerEn === 'string' &&
    typeof candidate.questionAr === 'string' &&
    typeof candidate.answerAr === 'string'
  );
}

export function listFaqItems(): FaqItem[] {
  const stored = readJson<unknown>(localStorage, FAQ_STORAGE_KEY, null);
  if (!Array.isArray(stored)) {
    return cloneDefaults();
  }
  return stored.filter(isValidFaqItem).map((item) => ({ ...item }));
}

export function saveFaqItems(items: FaqItem[]): FaqItem[] {
  const cleaned = items
    .map((item) => ({
      id: item.id,
      questionEn: item.questionEn.trim(),
      answerEn: item.answerEn.trim(),
      questionAr: item.questionAr.trim(),
      answerAr: item.answerAr.trim(),
    }))
    .filter((item) => item.questionEn.length > 0 || item.questionAr.length > 0);
  writeJson(localStorage, FAQ_STORAGE_KEY, cleaned);
  return cleaned;
}

export function addFaqItem(input: Omit<FaqItem, 'id'>): FaqItem[] {
  const current = listFaqItems();
  const next: FaqItem = {
    id: randomId('faq_'),
    questionEn: input.questionEn,
    answerEn: input.answerEn,
    questionAr: input.questionAr,
    answerAr: input.answerAr,
  };
  return saveFaqItems([...current, next]);
}

export function updateFaqItem(
  id: string,
  patch: Partial<Omit<FaqItem, 'id'>>
): FaqItem[] {
  const current = listFaqItems();
  const next = current.map((item) => (item.id === id ? { ...item, ...patch } : item));
  return saveFaqItems(next);
}

export function deleteFaqItem(id: string): FaqItem[] {
  const current = listFaqItems();
  return saveFaqItems(current.filter((item) => item.id !== id));
}

export function moveFaqItem(id: string, direction: 'up' | 'down'): FaqItem[] {
  const current = listFaqItems();
  const index = current.findIndex((item) => item.id === id);
  if (index === -1) return current;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= current.length) return current;

  const copy = [...current];
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIndex, 0, moved);
  return saveFaqItems(copy);
}

export function resetDefaultFaqItems(): FaqItem[] {
  removeKey(localStorage, FAQ_STORAGE_KEY);
  return cloneDefaults();
}
