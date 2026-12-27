import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type Language = 'en' | 'ar';

const LANG_STORAGE_KEY = 'arsouq_lang_v1';

const EN = {
  // Navbar
  'nav.home': 'Home',
  'nav.brands': 'Brands',
  'nav.process': 'Process',
  'nav.standards': 'Standards',
  'nav.evaluate': 'Enquire',
  'nav.signIn': 'Sign in',
  'nav.signOut': 'Sign out',
  'nav.myAccount': 'My Account',
  'nav.overview': 'Overview',
  'nav.orders': 'My inquiries',
  'nav.quotes': 'Saved quotes',
  'nav.profile': 'Profile',
  'nav.security': 'Security',

  // Home Hero
  'hero.title1': 'Sell your phone.',
  'hero.title2': 'Collected in Dubai.',
  'hero.subtitle': 'Quick phone enquiry, live AED pricing, and free Dubai collection.',
  'hero.ctaLoggedIn': 'Start Phone Enquiry',
  'hero.ctaGuest': 'Log in to Get Price',
  'hero.trust1': 'Live Pricing',
  'hero.trust2': 'Dubai Collection',
  'hero.trust3': 'Fast Payout',

  // Home Gate & Trust
  'home.supportedLabel': 'Brands we buy across Dubai',
  'home.trustMetric1': 'Live Dubai Rates',
  'home.trustMetric2': 'Same-Day Collection',
  'home.trustMetric3': 'Zero Haggling',
  'home.gateTitle': 'Sign in to browse phone brands & models',
  'home.gateDesc':
    'Create an account or log in to view available brands, models, variants, and live Dubai pricing configured by our team.',
  'home.selectBrand': 'Select your brand',
  'home.startFull': 'Start full enquiry →',
  'home.popularPhones': 'Popular phones',
  'home.howItWorks': 'How it works',
  'home.whyArsouq': 'Why arsouq',
  'home.recentSellers': 'Recent Dubai sellers',
  'home.closingTitle': 'Ready to start your phone enquiry?',

  // Auth Prompt & VerifySheet
  'auth.login': 'Log in',
  'auth.register': 'Create account',
  'auth.step1': 'Select phone',
  'auth.step2': 'Unlock price',
  'auth.step3': 'Arrange pickup',
  'auth.continueTo': 'Continue to',
  'auth.gateNote':
    'Free doorstep collection anywhere in Dubai. You will be returned right back here after signing in.',
  'auth.mobileLabel': 'UAE mobile number',
  'auth.fullNameLabel': 'Full name',
  'auth.areaLabel': 'Your area in Dubai',
  'auth.sendCode': 'Send verification code',
  'auth.sendCodeRegister': 'Send code & create account',
  'auth.verifyContinue': 'Verify & continue',
  'auth.editNumber': 'Edit number',
  'auth.resend': 'Resend code',
  'auth.testMode': 'Test mode: enter',
  'auth.dubaiOnly': 'Free phone collection is available in Dubai only.',

  // SellPage 6 Steps
  'step.brand': 'Brand',
  'step.model': 'Model',
  'step.options': 'Options',
  'step.contact': 'Contact',
  'step.price': 'Price',
  'step.collection': 'Collection',

  'sell.brandTitle': 'Select phone brand',
  'sell.brandSubtitle': 'Choose from currently available brands to start your inquiry.',
  'sell.notListed': 'Brand or model not listed?',
  'sell.phoneNotListed': 'Phone not listed?',
  'sell.customInquiry': 'Custom inquiry',
  'sell.modelTitle': 'Select {brand} model',
  'sell.modelSubtitle': 'Only available models are shown. Prices are unlocked after your contact step.',
  'sell.optionsTitle': 'Choose phone options',
  'sell.storageVariant': 'Storage / Variant',
  'sell.phoneType': 'Phone Type',
  'sell.phoneStyle': 'Phone Style',
  'sell.condition': 'Condition',
  'sell.colorOptional': 'Color (optional)',
  'sell.photosTitle': 'Quick device photos (optional)',
  'sell.photosHint': 'Add 2–3 quick photos to lock your exact price before collection.',
  'sell.addPhotos': 'Upload photos',
  'sell.addAnotherPhone': 'Add another phone',
  'sell.continueUnlock': 'Continue to Unlock Price',
  'sell.lotPill': 'Lot ({count} phones)',

  'sell.contactTitle': 'Confirm your contact details to unlock your price',
  'sell.contactSubtitle': 'Your verified details are pre-filled. Confirm once to view live pricing.',
  'sell.contactPhoneLabel': 'Contact phone number',
  'sell.contactNote':
    'Submitting your name and contact number immediately sends your inquiry to our Dubai team and reveals your applicable price.',
  'sell.confirmViewPrice': 'Confirm & View Price',

  'sell.priceTitle': 'Your applicable price',
  'sell.bonusBadge': '+{amount} Bonus Offer',
  'sell.updatedRateBadge': 'Updated Market Rate',
  'sell.regularPrice': 'Regular rate:',
  'sell.totalPayout': 'Total applicable payout',
  'sell.applicablePrice': 'Applicable price',
  'sell.continueCollection': 'Continue to Collection Details',
  'sell.changeOptions': 'Change options',
  'sell.addAnotherToInquiry': '+ Add another phone to this inquiry',

  'sell.collectionTitle': 'Collection details',
  'sell.collectionSubtitle': 'Share your Dubai shop and collection address so we can coordinate pickup.',
  'sell.shopNumber': 'Shop number',
  'sell.city': 'Emirate / City',
  'sell.dubaiArea': 'Location (Dubai area)',
  'sell.collectionAddress': 'Collection address',
  'sell.landmark': 'Landmark / directions (optional)',
  'sell.mapsPin': 'Google Maps pin / link (optional)',
  'sell.useCurrentLocation': 'Use my current location',
  'sell.locating': 'Getting location...',
  'sell.locationAttached': 'Location pin attached',
  'sell.preferredSlot': 'Preferred collection slot',
  'sell.payoutMethod': 'Preferred payout method',
  'sell.additionalNotes': 'Additional collection notes (optional)',
  'sell.saveDefaultAddress': 'Save as my default Dubai collection address',
  'sell.submitCollection': 'Submit Collection Details',

  'sell.confirmedTitle': 'Collection Details Received',
  'sell.trackInquiry': 'Track Inquiry',
  'sell.newInquiry': 'New Inquiry',

  // Account
  'acct.updatedOfferTitle': 'Updated offer from arsouq',
  'acct.acceptOffer': 'Accept Offer',
  'acct.declineOffer': 'Decline',
  'acct.chatWhatsapp': 'Chat on WhatsApp',
  'acct.offerAccepted': 'You accepted this updated offer',
  'acct.offerDeclined': 'Offer declined — our team will follow up',
  'acct.completeCollection': 'Complete Collection Details →',
  'acct.awaitingResponse': 'Updated offer awaiting response',
} as const;

export type TranslationKey = keyof typeof EN;

const AR: Record<TranslationKey, string> = {
  // Navbar
  'nav.home': 'الرئيسية',
  'nav.brands': 'العلامات التجارية',
  'nav.process': 'كيف نعمل',
  'nav.standards': 'معاييرنا',
  'nav.evaluate': 'ابدأ الاستفسار',
  'nav.signIn': 'تسجيل الدخول',
  'nav.signOut': 'تسجيل الخروج',
  'nav.myAccount': 'حسابي',
  'nav.overview': 'نظرة عامة',
  'nav.orders': 'استفساراتي',
  'nav.quotes': 'الأسعار المحفوظة',
  'nav.profile': 'الملف الشخصي',
  'nav.security': 'الأمان',

  // Home Hero
  'hero.title1': 'بع هاتفك.',
  'hero.title2': 'استلام من بابك في دبي.',
  'hero.subtitle': 'استفسار سريع، تسعير فوري بالدرهم الإماراتي، واستلام مجاني داخل دبي.',
  'hero.ctaLoggedIn': 'ابدأ استفسار الهاتف',
  'hero.ctaGuest': 'سجّل الدخول لمعرفة السعر',
  'hero.trust1': 'أسعار محدثة',
  'hero.trust2': 'استلام من دبي',
  'hero.trust3': 'دفع سريع',

  // Home Gate & Trust
  'home.supportedLabel': 'العلامات التجارية التي نشتريها في دبي',
  'home.trustMetric1': 'أسعار دبي المحدثة',
  'home.trustMetric2': 'استلام في نفس اليوم',
  'home.trustMetric3': 'بدون مساومة',
  'home.gateTitle': 'سجّل الدخول لتصفح الماركات والموديلات',
  'home.gateDesc':
    'أنشئ حساباً أو سجّل الدخول لعرض العلامات التجارية والموديلات والخيارات والأسعار المباشرة في دبي.',
  'home.selectBrand': 'اختر العلامة التجارية',
  'home.startFull': 'ابدأ الاستفسار الكامل ←',
  'home.popularPhones': 'الهواتف الأكثر طلباً',
  'home.howItWorks': 'كيف نعمل',
  'home.whyArsouq': 'لماذا أرسوق',
  'home.recentSellers': 'آراء البائعين في دبي',
  'home.closingTitle': 'هل أنت جاهز لبدء استفسار هاتفك؟',

  // Auth Prompt & VerifySheet
  'auth.login': 'تسجيل الدخول',
  'auth.register': 'إنشاء حساب',
  'auth.step1': 'اختر الهاتف',
  'auth.step2': 'اعرض السعر',
  'auth.step3': 'رتّب الاستلام',
  'auth.continueTo': 'المتابعة إلى',
  'auth.gateNote': 'استلام مجاني داخل دبي. ستعود تلقائياً إلى نفس الصفحة بعد تسجيل الدخول.',
  'auth.mobileLabel': 'رقم الجوال الإماراتي',
  'auth.fullNameLabel': 'الاسم الكامل',
  'auth.areaLabel': 'منطقتك في دبي',
  'auth.sendCode': 'إرسال رمز التحقق',
  'auth.sendCodeRegister': 'إرسال الرمز وإنشاء حساب',
  'auth.verifyContinue': 'تأكيد والمتابعة',
  'auth.editNumber': 'تعديل الرقم',
  'auth.resend': 'إعادة إرسال الرمز',
  'auth.testMode': 'وضع الاختبار: أدخل',
  'auth.dubaiOnly': 'الاستلام المجاني متوفر داخل دبي فقط.',

  // SellPage 6 Steps
  'step.brand': 'الماركة',
  'step.model': 'الموديل',
  'step.options': 'الخيارات',
  'step.contact': 'التواصل',
  'step.price': 'السعر',
  'step.collection': 'الاستلام',

  'sell.brandTitle': 'اختر ماركة الهاتف',
  'sell.brandSubtitle': 'اختر من العلامات التجارية المتاحة حالياً لبدء استفسارك.',
  'sell.notListed': 'الماركة أو الموديل غير موجود؟',
  'sell.phoneNotListed': 'الهاتف غير موجود؟',
  'sell.customInquiry': 'استفسار مخصص',
  'sell.modelTitle': 'اختر موديل {brand}',
  'sell.modelSubtitle': 'يتم عرض الموديلات المتاحة فقط. يظهر السعر بعد تأكيد بيانات التواصل.',
  'sell.optionsTitle': 'اختر مواصفات الهاتف',
  'sell.storageVariant': 'السعة / الإصدار',
  'sell.phoneType': 'نوع الهاتف',
  'sell.phoneStyle': 'ستايل الهاتف',
  'sell.condition': 'الحالة',
  'sell.colorOptional': 'اللون (اختياري)',
  'sell.photosTitle': 'صور سريعة للهاتف (اختياري)',
  'sell.photosHint': 'أضف 2-3 صور سريعة لتثبيت السعر قبل وصول المندوب.',
  'sell.addPhotos': 'رفع صور',
  'sell.addAnotherPhone': 'إضافة هاتف آخر',
  'sell.continueUnlock': 'متابعة لعرض السعر',
  'sell.lotPill': 'مجموعة ({count} هواتف)',

  'sell.contactTitle': 'أكّد بيانات التواصل لعرض السعر',
  'sell.contactSubtitle': 'بياناتك الموثقة مملوءة مسبقاً. أكّدها لعرض السعر المباشر.',
  'sell.contactPhoneLabel': 'رقم التواصل',
  'sell.contactNote':
    'إرسال الاسم ورقم التواصل يُسجّل استفسارك فوراً لدى فريقنا في دبي ويعرض السعر المطبق.',
  'sell.confirmViewPrice': 'تأكيد وعرض السعر',

  'sell.priceTitle': 'السعر المطبق لك',
  'sell.bonusBadge': 'عرض إضافي +{amount}',
  'sell.updatedRateBadge': 'سعر السوق المحدّث',
  'sell.regularPrice': 'السعر الأساسي:',
  'sell.totalPayout': 'إجمالي السعر المطبق',
  'sell.applicablePrice': 'السعر المطبق',
  'sell.continueCollection': 'متابعة لتفاصيل الاستلام',
  'sell.changeOptions': 'تعديل الخيارات',
  'sell.addAnotherToInquiry': '+ إضافة هاتف آخر لنفس الاستفسار',

  'sell.collectionTitle': 'تفاصيل الاستلام',
  'sell.collectionSubtitle': 'أدخل رقم المحل وعنوانك في دبي لتنسيق الاستلام.',
  'sell.shopNumber': 'رقم المحل',
  'sell.city': 'الإمارة / المدينة',
  'sell.dubaiArea': 'المنطقة في دبي',
  'sell.collectionAddress': 'عنوان الاستلام',
  'sell.landmark': 'علامة مميزة (اختياري)',
  'sell.mapsPin': 'رابط أو موقع خرائط جوجل (اختياري)',
  'sell.useCurrentLocation': 'استخدام موقعي الحالي',
  'sell.locating': 'جارٍ تحديد الموقع...',
  'sell.locationAttached': 'تم إرفاق رابط الموقع',
  'sell.preferredSlot': 'موعد الاستلام المفضل',
  'sell.payoutMethod': 'طريقة الدفع المفضلة',
  'sell.additionalNotes': 'ملاحظات إضافية للاستلام (اختياري)',
  'sell.saveDefaultAddress': 'حفظ كعنوان استلام افتراضي في دبي',
  'sell.submitCollection': 'إرسال تفاصيل الاستلام',

  'sell.confirmedTitle': 'تم استلام تفاصيل الاستلام',
  'sell.trackInquiry': 'متابعة الاستفسار',
  'sell.newInquiry': 'استفسار جديد',

  // Account
  'acct.updatedOfferTitle': 'عرض محدّث من أرسوق',
  'acct.acceptOffer': 'قبول العرض',
  'acct.declineOffer': 'رفض',
  'acct.chatWhatsapp': 'تواصل عبر واتساب',
  'acct.offerAccepted': 'تم قبول العرض المحدّث',
  'acct.offerDeclined': 'تم رفض العرض — سيتواصل معك فريقنا',
  'acct.completeCollection': 'أكمل تفاصيل الاستلام ←',
  'acct.awaitingResponse': 'عرض محدّث بانتظار ردك',
};

interface I18nContextValue {
  lang: Language;
  isRtl: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // Ignore storage issues
  }
  return 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => readInitialLang());

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => setLangState(next), []);
  const toggleLang = useCallback(
    () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en')),
    []
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      const dict = lang === 'ar' ? AR : EN;
      let text = dict[key] ?? EN[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return text;
    },
    [lang]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        isRtl: lang === 'ar',
        setLang,
        toggleLang,
        t,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
