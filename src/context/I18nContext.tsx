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
  'hero.eyebrow': 'Dubai Phone Buyback · Same-Day Collection',
  'hero.title1': 'Sell your phone.',
  'hero.title2': 'Collected in Dubai.',
  'hero.subtitle': 'Quick phone enquiry, live AED pricing, and free Dubai collection.',
  'hero.ctaLoggedIn': 'Start Phone Enquiry',
  'hero.ctaGuest': 'Log in to Get Price',
  'hero.secondaryCta': 'How it works',
  'hero.liveLabel': 'Popular in Dubai',
  'hero.liveSub1': 'Ready for Dubai pickup',
  'hero.liveSub2': 'Free doorstep collection',
  'hero.liveSub3': 'Fast AED payout',
  'hero.liveSub4': 'Instant WhatsApp quote',
  'hero.stageBadge': 'Dubai Pickup',
  'hero.prevDevice': 'Previous phone',
  'hero.nextDevice': 'Next phone',
  'hero.ctaHint': 'Enter your WhatsApp number · Takes 15 seconds · No email needed',
  'hero.trust1': 'Live Pricing',
  'hero.trust2': 'Dubai Collection',
  'hero.trust3': 'Fast Payout',

  // Home Gate & Trust
  'home.brandsHeading': 'Unlock live Dubai prices',
  'home.brandsSub': 'Enter your WhatsApp number to browse all brands, models, and live AED rates.',
  'home.supportedLabel': 'Brands we buy across Dubai',
  'home.trustMetric1': 'Live Dubai Rates',
  'home.trustMetric2': 'Same-Day Collection',
  'home.trustMetric3': 'Zero Haggling',
  'home.gateTitle': 'Enter your WhatsApp number to see prices',
  'home.gateDesc':
    'Type your normal WhatsApp number below to unlock all phone brands, models, and live Dubai AED rates.',
  'home.selectBrand': 'Select your brand',
  'home.allBrands': 'All',
  'home.startFull': 'Start full enquiry →',
  'home.popularPhones': 'Popular phones',
  'home.eyebrowProcess': 'Simple 4-step flow',
  'home.howItWorks': 'How it works',
  'home.step1Title': 'Enter WhatsApp',
  'home.step1Desc': 'Verify with your WhatsApp number in seconds.',
  'home.step2Title': 'Select phone',
  'home.step2Desc': 'Pick brand, model, variant & style.',
  'home.step3Title': 'Unlock price',
  'home.step3Desc': 'Confirm your name & number to view your offer.',
  'home.step4Title': 'Arrange collection',
  'home.step4Desc': 'Submit Dubai shop & address details.',
  'home.eyebrowStandards': 'Trusted across Dubai',
  'home.whyArsouq': 'Why arsouq',
  'home.std1': 'Transparent AED pricing upfront',
  'home.std2': 'Free doorstep collection anywhere in Dubai',
  'home.std3': 'Certified data erasure on every device',
  'home.std4': 'Cash at collection or instant UAE bank transfer',
  'home.eyebrowReviews': 'Verified payouts',
  'home.recentSellers': 'Recent Dubai sellers',
  'home.review1Body': 'Took less than a minute and got the exact AED transfer at collection.',
  'home.review2Body': 'Clear price upfront with zero haggling when the team arrived.',
  'home.review3Body': 'Quick inquiry online and smooth collection straight from my shop.',
  'home.closingTitle': 'Ready to start your phone enquiry?',
  'home.closingSubtitle': 'Verify your WhatsApp number in seconds to browse live AED prices.',
  'home.coverageHeading': 'Free pickup across Dubai',
  'home.coverageSub': 'Check your Dubai community for free same-day doorstep or shop collection.',
  'home.areaSearchPlaceholder': 'Search your Dubai area (e.g. Marina, Deira)...',
  'home.areaAvailable': 'Free same-day collection in {area}',
  'home.areaPayoutNote': 'Cash at handover or instant UAE IBAN transfer · Zero pickup fee',
  'home.areaNoMatch': 'We collect anywhere in Dubai — select "Other area in Dubai" during booking.',
  'home.faqHeading': 'Questions answered',
  'home.faqSub': 'Everything you need to know before starting your enquiry.',
  'home.faq1Q': 'Which phone brands and conditions do you buy?',
  'home.faq1A':
    'We buy Apple, Samsung, Google, OnePlus, Xiaomi, Nothing, OPPO, and vivo — from brand-new sealed phones to used or cracked devices. You can also submit multiple phones in one enquiry.',
  'home.faq2Q': 'Why do I verify with WhatsApp first?',
  'home.faq2A':
    'WhatsApp verification takes 15 seconds with no email or password needed. It unlocks live Dubai AED buyback rates and lets our team coordinate your collection directly on WhatsApp.',
  'home.faq3Q': 'How and when do I get paid?',
  'home.faq3A':
    'You get paid on the spot at handover once our team completes a quick check — choose cash at collection or an instant UAE bank (IBAN) transfer.',
  'home.faq4Q': 'Is collection really free anywhere in Dubai?',
  'home.faq4A':
    'Yes. Doorstep and shop collection across Dubai is 100% free with no hidden charges or obligation if you decide not to sell.',
  'home.faq5Q': 'What happens to my personal data?',
  'home.faq5A':
    'Every device undergoes certified data erasure so your accounts, photos, and personal files are permanently removed.',

  // Footer
  'footer.tagline': 'Instant smartphone buyback valuations and free doorstep pickup across Dubai.',
  'footer.brands': 'Brands',
  'footer.navigation': 'Navigation',
  'footer.dubaiService': 'Dubai Service',
  'footer.supportedBrands': 'Supported Brands',
  'footer.sellingProcess': 'Selling Process',
  'footer.standards': 'Standards',
  'footer.sellerFeedback': 'Seller Feedback',
  'footer.dubaiItem1': 'All Dubai communities',
  'footer.dubaiItem2': 'Cash at pickup · UAE Bank IBAN',
  'footer.dubaiItem3': 'Certified Data Erasure',
  'footer.copyright': '© {year} arsouq.com — Online Mobile Store. All prices in AED.',
  'footer.trademarks': 'Brand names and marks belong to their respective owners.',

  // Auth Prompt & VerifySheet
  'auth.login': 'Log in',
  'auth.register': 'Create account',
  'auth.step1': 'Select phone',
  'auth.step2': 'Unlock price',
  'auth.step3': 'Arrange pickup',
  'auth.continueTo': 'Continue to',
  'auth.gateNote':
    'Free doorstep collection anywhere in Dubai. You will be returned right back here after signing in.',
  'auth.whatsappTitle': 'Enter your WhatsApp number',
  'auth.whatsappSubtitle':
    'Type your WhatsApp number to browse phone models and unlock live Dubai prices.',
  'auth.whatsappLabel': 'WhatsApp number',
  'auth.whatsappPlaceholder': '050 123 4567',
  'auth.whatsappHint': 'UAE (e.g. 050 123 4567) or international WhatsApp (+971...)',
  'auth.whatsappInvalid': 'Enter a valid WhatsApp number (e.g. 050 123 4567).',
  'auth.continue': 'Continue',
  'auth.sending': 'Sending code...',
  'auth.verifying': 'Verifying...',
  'auth.otpTitle': 'Enter verification code',
  'auth.otpSubtitle': 'We sent a 6-digit code to {phone}.',
  'auth.nameTitle': 'Almost there — your name',
  'auth.nameSubtitle': 'So our Dubai team knows who to message on WhatsApp.',
  'auth.namePlaceholder': 'e.g. Omar Al Hashimi',
  'auth.nameInvalid': 'Enter your full name.',
  'auth.finishContinue': 'Continue to phone prices',
  'auth.resendIn': 'Resend in {sec}s',
  'auth.noEmailNote': 'No email or password required · Free Dubai collection',
  'auth.fillTestCode': 'Use code',
  'auth.mobileLabel': 'WhatsApp number',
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
  'step.phone': 'Phone',
  'step.storage': 'Storage',
  'step.condition': 'Condition',
  'step.video': 'Video',
  'step.offer': 'Offer',
  'step.model': 'Model',
  'step.options': 'Options',
  'step.contact': 'Contact',
  'step.price': 'Price',
  'step.collection': 'Collection',

  'sell.storageTitle': 'Select storage',
  'sell.storageContinue': 'Continue',
  'sell.optional': 'Optional',
  'sell.noDeduction': 'No deduction',
  'sell.agentReview': 'Agent review',
  'sell.changePhone': 'Change',
  'sell.clear': 'Clear',
  'sell.conditionTitle': 'Phone condition',
  'sell.conditionSubtitle': 'Choose the option that best matches your phone.',
  'sell.conditionContinue': 'Continue',
  'sell.videoTitle': 'Quick inspection',
  'sell.videoChapter1': 'Screen',
  'sell.videoChapter2': 'Battery',
  'sell.videoChapter3': 'Features',
  'sell.continueToOffer': 'Continue to Offer',
  'sell.offerTitle': 'Your offer',
  'sell.unlockOfferBtn': 'Unlock My Offer',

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
  'sell.contactPhoneLabel': 'WhatsApp number',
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
  'hero.eyebrow': 'شراء الهواتف في دبي · استلام في نفس اليوم',
  'hero.title1': 'بع هاتفك.',
  'hero.title2': 'استلام من بابك في دبي.',
  'hero.subtitle': 'استفسار سريع، تسعير فوري بالدرهم الإماراتي، واستلام مجاني داخل دبي.',
  'hero.ctaLoggedIn': 'ابدأ استفسار الهاتف',
  'hero.ctaGuest': 'سجّل الدخول لمعرفة السعر',
  'hero.secondaryCta': 'كيف نعمل',
  'hero.liveLabel': 'الأكثر طلباً في دبي',
  'hero.liveSub1': 'جاهز للاستلام في دبي',
  'hero.liveSub2': 'استلام مجاني من بابك',
  'hero.liveSub3': 'دفع سريع بالدرهم',
  'hero.liveSub4': 'عرض فوري عبر واتساب',
  'hero.stageBadge': 'استلام دبي',
  'hero.prevDevice': 'الهاتف السابق',
  'hero.nextDevice': 'الهاتف التالي',
  'hero.ctaHint': 'أدخل رقم الواتساب · يستغرق 15 ثانية · بدون بريد إلكتروني',
  'hero.trust1': 'أسعار محدثة',
  'hero.trust2': 'استلام من دبي',
  'hero.trust3': 'دفع سريع',

  // Home Gate & Trust
  'home.brandsHeading': 'افتح أسعار دبي المباشرة',
  'home.brandsSub': 'أدخل رقم الواتساب لتصفح جميع الماركات والموديلات وأسعار الدرهم المباشرة.',
  'home.supportedLabel': 'العلامات التجارية التي نشتريها في دبي',
  'home.trustMetric1': 'أسعار دبي المحدثة',
  'home.trustMetric2': 'استلام في نفس اليوم',
  'home.trustMetric3': 'بدون مساومة',
  'home.gateTitle': 'أدخل رقم الواتساب لعرض الأسعار',
  'home.gateDesc':
    'أدخل رقم الواتساب أدناه لفتح جميع العلامات التجارية والموديلات وأسعار دبي المباشرة.',
  'home.selectBrand': 'اختر العلامة التجارية',
  'home.allBrands': 'الكل',
  'home.startFull': 'ابدأ الاستفسار الكامل ←',
  'home.popularPhones': 'الهواتف الأكثر طلباً',
  'home.eyebrowProcess': '4 خطوات بسيطة',
  'home.howItWorks': 'كيف نعمل',
  'home.step1Title': 'أدخل الواتساب',
  'home.step1Desc': 'تحقق برقم الواتساب خلال ثوانٍ.',
  'home.step2Title': 'اختر الهاتف',
  'home.step2Desc': 'حدد الماركة والموديل والسعة والحالة.',
  'home.step3Title': 'اعرض السعر',
  'home.step3Desc': 'أكّد اسمك ورقمك لعرض السعر المباشر.',
  'home.step4Title': 'رتّب الاستلام',
  'home.step4Desc': 'أدخل رقم المحل وعنوانك في دبي.',
  'home.eyebrowStandards': 'موثوق في جميع أنحاء دبي',
  'home.whyArsouq': 'لماذا أرسوق',
  'home.std1': 'أسعار واضحة ومباشرة بالدرهم الإماراتي',
  'home.std2': 'استلام مجاني من بابك في أي مكان بدبي',
  'home.std3': 'مسح معتمد للبيانات من كل جهاز',
  'home.std4': 'دفع نقدي عند الاستلام أو تحويل بنكي فوري',
  'home.eyebrowReviews': 'دفعات موثقة',
  'home.recentSellers': 'آراء البائعين في دبي',
  'home.review1Body': 'استغرق أقل من دقيقة واستلمت نفس المبلغ بالتحويل عند الاستلام.',
  'home.review2Body': 'سعر واضح من البداية وبدون أي مساومة عند وصول الفريق.',
  'home.review3Body': 'استفسار سريع عبر الموقع واستلام سلس مباشرة من محلي.',
  'home.closingTitle': 'هل أنت جاهز لبدء استفسار هاتفك؟',
  'home.closingSubtitle': 'تحقق من رقم الواتساب خلال ثوانٍ لعرض أسعار الدرهم المباشرة.',
  'home.coverageHeading': 'استلام مجاني في جميع أنحاء دبي',
  'home.coverageSub': 'تحقق من منطقتك في دبي للاستلام المجاني في نفس اليوم من بابك أو محلك.',
  'home.areaSearchPlaceholder': 'ابحث عن منطقتك في دبي (مثل المارينا، ديرة)...',
  'home.areaAvailable': 'استلام مجاني في نفس اليوم في {area}',
  'home.areaPayoutNote': 'نقداً عند الاستلام أو تحويل بنكي إماراتي فوري · بدون رسوم استلام',
  'home.areaNoMatch': 'نستلم من أي مكان في دبي — اختر "منطقة أخرى في دبي" عند الحجز.',
  'home.faqHeading': 'إجابات سريعة',
  'home.faqSub': 'كل ما تحتاج معرفته قبل بدء استفسارك.',
  'home.faq1Q': 'ما هي الماركات وحالات الهواتف التي تشترونها؟',
  'home.faq1A':
    'نشتري هواتف Apple وSamsung وGoogle وOnePlus وXiaomi وNothing وOPPO وvivo — من الأجهزة الجديدة المغلقة إلى المستعملة أو المتضررة. يمكنك أيضاً إضافة عدة هواتف في استفسار واحد.',
  'home.faq2Q': 'لماذا أتحقق برقم الواتساب أولاً؟',
  'home.faq2A':
    'يستغرق التحقق عبر واتساب 15 ثانية فقط بدون بريد إلكتروني أو كلمة مرور، ويفتح لك أسعار الدرهم المباشرة في دبي لتنسيق الاستلام مع فريقنا.',
  'home.faq3Q': 'كيف ومتى أستلم المبلغ؟',
  'home.faq3A':
    'يتم الدفع فوراً عند الاستلام بعد فحص سريع للجهاز — يمكنك اختيار الدفع نقداً أو تحويل بنكي إماراتي فوري (IBAN).',
  'home.faq4Q': 'هل الاستلام مجاني فعلاً في أي مكان بدبي؟',
  'home.faq4A':
    'نعم، الاستلام من المنزل أو المحل في جميع أنحاء دبي مجاني بالكامل بدون أي رسوم خفية أو التزام بالبيع.',
  'home.faq5Q': 'ماذا يحدث لبياناتي الشخصية؟',
  'home.faq5A':
    'يخضع كل جهاز لمسح معتمد للبيانات لضمان إزالة حساباتك وصورك وملفاتك الشخصية بشكل دائم.',

  // Footer
  'footer.tagline': 'تقييم فوري لشراء الهواتف الذكية واستلام مجاني من بابك في دبي.',
  'footer.brands': 'العلامات التجارية',
  'footer.navigation': 'التنقل',
  'footer.dubaiService': 'خدمة دبي',
  'footer.supportedBrands': 'الماركات المدعومة',
  'footer.sellingProcess': 'خطوات البيع',
  'footer.standards': 'المعايير',
  'footer.sellerFeedback': 'آراء البائعين',
  'footer.dubaiItem1': 'جميع مناطق دبي',
  'footer.dubaiItem2': 'نقداً عند الاستلام · تحويل بنكي إماراتي',
  'footer.dubaiItem3': 'مسح معتمد للبيانات',
  'footer.copyright': '© {year} arsouq.com — متجر الهواتف الإلكتروني. جميع الأسعار بالدرهم الإماراتي.',
  'footer.trademarks': 'أسماء العلامات التجارية مملوكة لأصحابها.',

  // Auth Prompt & VerifySheet
  'auth.login': 'تسجيل الدخول',
  'auth.register': 'إنشاء حساب',
  'auth.step1': 'اختر الهاتف',
  'auth.step2': 'اعرض السعر',
  'auth.step3': 'رتّب الاستلام',
  'auth.continueTo': 'المتابعة إلى',
  'auth.gateNote': 'استلام مجاني داخل دبي. ستعود تلقائياً إلى نفس الصفحة بعد تسجيل الدخول.',
  'auth.whatsappTitle': 'أدخل رقم الواتساب',
  'auth.whatsappSubtitle': 'أدخل رقم الواتساب لتصفح الموديلات ومعرفة أسعار دبي المباشرة.',
  'auth.whatsappLabel': 'رقم الواتساب',
  'auth.whatsappPlaceholder': '050 123 4567',
  'auth.whatsappHint': 'رقم إماراتي (مثل 050 123 4567) أو واتساب دولي',
  'auth.whatsappInvalid': 'أدخل رقم واتساب صحيحاً (مثل 050 123 4567).',
  'auth.continue': 'متابعة',
  'auth.sending': 'جارٍ إرسال الرمز...',
  'auth.verifying': 'جارٍ التحقق...',
  'auth.otpTitle': 'أدخل رمز التحقق',
  'auth.otpSubtitle': 'أرسلنا رمزاً من 6 أرقام إلى {phone}.',
  'auth.nameTitle': 'خطوة أخيرة — اسمك الكامل',
  'auth.nameSubtitle': 'ليتمكن فريقنا في دبي من التواصل معك عبر واتساب.',
  'auth.namePlaceholder': 'مثال: عمر الهاشمي',
  'auth.nameInvalid': 'أدخل اسمك الكامل.',
  'auth.finishContinue': 'متابعة لأسعار الهواتف',
  'auth.resendIn': 'إعادة الإرسال بعد {sec} ث',
  'auth.noEmailNote': 'بدون بريد إلكتروني أو كلمة مرور · استلام مجاني في دبي',
  'auth.fillTestCode': 'استخدام الرمز',
  'auth.mobileLabel': 'رقم الواتساب',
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
  'step.phone': 'الهاتف',
  'step.storage': 'السعة',
  'step.condition': 'الحالة',
  'step.video': 'الفيديو',
  'step.offer': 'العرض',
  'step.model': 'الموديل',
  'step.options': 'الخيارات',
  'step.contact': 'التواصل',
  'step.price': 'السعر',
  'step.collection': 'الاستلام',

  'sell.storageTitle': 'اختر السعة',
  'sell.storageContinue': 'متابعة',
  'sell.optional': 'اختياري',
  'sell.noDeduction': 'بدون خصم',
  'sell.agentReview': 'تقييم من الفريق',
  'sell.changePhone': 'تغيير',
  'sell.clear': 'مسح',
  'sell.conditionTitle': 'حالة الهاتف',
  'sell.conditionSubtitle': 'اختر الحالة التي تطابق هاتفك.',
  'sell.conditionContinue': 'متابعة',
  'sell.videoTitle': 'فحص سريع',
  'sell.videoChapter1': 'الشاشة',
  'sell.videoChapter2': 'البطارية',
  'sell.videoChapter3': 'المميزات',
  'sell.continueToOffer': 'المتابعة إلى العرض',
  'sell.offerTitle': 'عرضك',
  'sell.unlockOfferBtn': 'اعرض السعر المطبق',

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
  'sell.contactPhoneLabel': 'رقم الواتساب',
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
