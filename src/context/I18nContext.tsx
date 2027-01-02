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
  'hero.eyebrow': 'UAE · Oman · Qatar · Phone Buyback',
  'hero.title1': 'Sell your phone.',
  'hero.title2': 'UAE, Oman & Qatar.',
  'hero.subtitle': 'Quick device enquiry, live AED pricing, and pickup or shipping across the UAE, Oman, Qatar & beyond.',
  'hero.ctaLoggedIn': 'Sell your device',
  'hero.ctaGuest': 'Sell your device',
  'hero.secondaryCta': 'How it works',
  'hero.liveLabel': 'Popular devices',
  'hero.liveSub1': 'Pickup & shipping available',
  'hero.liveSub2': 'UAE, Oman & Qatar shipping',
  'hero.liveSub3': 'Safe & secure data',
  'hero.liveSub4': 'Instant WhatsApp quote',
  'hero.stageBadge': 'UAE · Oman · Qatar',
  'hero.prevDevice': 'Previous phone',
  'hero.nextDevice': 'Next phone',
  'hero.ctaHint': 'Enter your WhatsApp number · Takes 15 seconds · No email needed',
  'hero.trust1': 'Live Pricing',
  'hero.trust2': 'UAE · Oman · Qatar',
  'hero.trust3': 'Safe & Secure Data',

  // Home Gate & Trust
  'home.brandsHeading': 'Check live buyback prices',
  'home.brandsSub': 'Enter your WhatsApp number to browse all brands, models, and live AED rates.',
  'home.supportedLabel': 'Brands we buy across UAE, Oman & Qatar',
  'home.trustMetric1': 'Live AED Rates',
  'home.trustMetric2': 'UAE · Oman · Qatar',
  'home.trustMetric3': 'Zero Haggling',
  'home.gateTitle': 'Enter your WhatsApp number to see prices',
  'home.gateDesc':
    'Type your WhatsApp number below to browse all phone brands, models, and live AED prices.',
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
  'home.step3Title': 'See your price',
  'home.step3Desc': 'View your final AED payout instantly based on storage & condition.',
  'home.step4Title': 'Arrange pickup / ship',
  'home.step4Desc': 'Share your address for pickup or shipping in UAE, Oman, Qatar & beyond.',
  'home.eyebrowStandards': 'Trusted across the region',
  'home.whyArsouq': 'Why arsouq',
  'home.std1': 'Transparent AED pricing upfront',
  'home.std2': 'Pickup & shipping across UAE, Oman, Qatar & beyond',
  'home.std3': 'Certified data erasure on every device',
  'home.std4': 'Cash at collection or instant bank transfer',
  'home.eyebrowReviews': 'Verified payouts',
  'home.recentSellers': 'Recent verified sellers',
  'home.review1Body': 'Took less than a minute and got the exact AED transfer at collection.',
  'home.review2Body': 'Clear price upfront with zero haggling and smooth shipping.',
  'home.review3Body': 'Quick inquiry online and smooth handover straight from my shop.',
  'home.closingTitle': 'Ready to sell your device?',
  'home.closingSubtitle': 'Get live AED pricing with pickup or shipping across the UAE, Oman, Qatar & beyond.',
  'home.coverageHeading': 'Pickup & shipping coverage',
  'home.coverageSub': 'Check your city or community across UAE, Oman, Qatar, and beyond.',
  'home.areaSearchPlaceholder': 'Search city or area (e.g. Dubai, Muscat, Doha)...',
  'home.areaAvailable': 'Pickup & shipping available in {area}',
  'home.areaPayoutNote': 'Cash at pickup or instant bank transfer (IBAN)',
  'home.areaNoMatch': 'We cover UAE, Oman, Qatar & beyond — enter your city during booking.',
  'home.faqHeading': 'Questions answered',
  'home.faqSub': 'Everything you need to know before starting your enquiry.',
  'home.faq1Q': 'Which phone brands and conditions do you buy?',
  'home.faq1A':
    'We buy Apple, Samsung, Google, OnePlus, Xiaomi, Nothing, OPPO, and vivo — from brand-new sealed phones to used or cracked devices. You can also submit multiple phones in one enquiry.',
  'home.faq2Q': 'Why do I verify with WhatsApp first?',
  'home.faq2A':
    'WhatsApp verification takes 15 seconds with no email or password needed. It shows live AED buyback rates and lets our team coordinate your pickup or shipping directly on WhatsApp.',
  'home.faq3Q': 'How and when do I get paid?',
  'home.faq3A':
    'You get paid once our team completes a quick check — choose cash at pickup or an instant bank transfer (IBAN) across the UAE, Oman, Qatar, and beyond.',
  'home.faq4Q': 'Where do you offer pickup and shipping?',
  'home.faq4A':
    'We serve all of the UAE, Oman, Qatar, and beyond with doorstep pickup and convenient courier shipping coordination. There is zero obligation if you decide not to sell.',
  'home.faq5Q': 'What happens to my personal data?',
  'home.faq5A':
    'Every device undergoes certified data erasure so your accounts, photos, and personal files are permanently removed.',

  // Footer
  'footer.tagline': 'Instant smartphone buyback valuations with pickup and shipping across the UAE, Oman, Qatar & beyond.',
  'footer.brands': 'Brands',
  'footer.navigation': 'Navigation',
  'footer.dubaiService': 'Coverage & Payout',
  'footer.supportedBrands': 'Supported Brands',
  'footer.sellingProcess': 'Selling Process',
  'footer.standards': 'Standards',
  'footer.sellerFeedback': 'Seller Feedback',
  'footer.dubaiItem1': 'UAE, Oman, Qatar & beyond',
  'footer.dubaiItem2': 'Cash at pickup · Bank transfer (IBAN)',
  'footer.dubaiItem3': 'Certified Data Erasure',
  'footer.copyright': '© {year} STARPHONES GENERAL TRADING LLC. All rights reserved.',
  'footer.trademarks': 'arsouq.com — All prices in AED. Brand names and marks belong to their respective owners.',

  // Auth Prompt & VerifySheet
  'auth.login': 'Log in',
  'auth.register': 'Create account',
  'auth.step1': 'Select phone',
  'auth.step2': 'See your price',
  'auth.step3': 'Arrange pickup',
  'auth.continueTo': 'Continue to',
  'auth.gateNote':
    'Pickup and shipping across UAE, Oman, Qatar & beyond. You will be returned right back here after signing in.',
  'auth.whatsappTitle': 'Enter your WhatsApp number',
  'auth.whatsappSubtitle':
    'Type your WhatsApp number to browse phone models and view live AED prices.',
  'auth.whatsappLabel': 'WhatsApp number',
  'auth.whatsappPlaceholder': '+971 50 123 4567',
  'auth.whatsappHint': 'UAE (+971), Oman (+968), Qatar (+974), or any WhatsApp number',
  'auth.whatsappInvalid': 'Enter a valid WhatsApp number (e.g. +971 50 123 4567).',
  'auth.continue': 'Continue',
  'auth.sending': 'Sending code...',
  'auth.verifying': 'Verifying...',
  'auth.otpTitle': 'Enter verification code',
  'auth.otpSubtitle': 'We sent a 6-digit code to {phone}.',
  'auth.nameTitle': 'Almost there — your name',
  'auth.nameSubtitle': 'So our team knows who to message on WhatsApp.',
  'auth.namePlaceholder': 'e.g. Omar Al Hashimi',
  'auth.nameInvalid': 'Enter your full name.',
  'auth.finishContinue': 'Continue to phone prices',
  'auth.resendIn': 'Resend in {sec}s',
  'auth.noEmailNote': 'No email or password required · UAE, Oman, Qatar & beyond',
  'auth.fillTestCode': 'Use code',
  'auth.mobileLabel': 'WhatsApp number',
  'auth.fullNameLabel': 'Full name',
  'auth.areaLabel': 'Your city / area',
  'auth.sendCode': 'Send verification code',
  'auth.sendCodeRegister': 'Send code & create account',
  'auth.verifyContinue': 'Verify & continue',
  'auth.editNumber': 'Edit number',
  'auth.resend': 'Resend code',
  'auth.testMode': 'Test mode: enter',
  'auth.dubaiOnly': 'Pickup and shipping available across UAE, Oman, Qatar & beyond.',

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
  'sell.contactAgent': 'Contact Agent',
  'sell.chatAgentWhatsapp': 'Chat with Agent on WhatsApp',
  'sell.continueAgentQuote': 'Continue for Agent Quote',
  'sell.inspectorHelpTitle': 'Need help inspecting your phone?',
  'sell.inspectorHelpDesc':
    'Not sure how to check your phone or need an agent? Message our inspector directly on WhatsApp.',
  'sell.contactInspectorBtn': 'Contact Inspector on WhatsApp',
  'sell.inspectionRemarksTitle': 'Any issues or remarks? (optional)',
  'sell.inspectionRemarksHint':
    'After watching the video, please describe any specific issues you notice so our team can review them quickly. The quoted price may be adjusted if any additional faults or malfunctions are discovered during pickup.',
  'sell.inspectionRemarksPlaceholder':
    'e.g. Volume up button not working, weak e speaker, 2x Camera not functioning, etc....',
  'sell.inspectionRemarksHelper': 'Shared directly with our inspection team',
  'sell.inspectionRemarksLabel': 'Inspection remarks',
  'sell.changePhone': 'Change',
  'sell.clear': 'Clear',
  'sell.conditionTitle': 'Phone condition',
  'sell.conditionSubtitle': 'Choose the condition that best matches your phone to see the exact amount you will receive.',
  'sell.conditionContinue': 'Continue',
  'sell.videoTitle': 'Quick inspection',
  'sell.videoChapter1': 'Screen',
  'sell.videoChapter2': 'Battery',
  'sell.videoChapter3': 'Features',
  'sell.continueToOffer': 'Continue to Pickup & Payout',
  'sell.offerTitle': 'Your final price',
  'sell.unlockOfferBtn': 'Continue to Pickup Details',

  'sell.brandTitle': 'Select phone brand',
  'sell.brandSubtitle': 'Choose from currently available brands to start your inquiry.',
  'sell.notListed': 'Brand or model not listed?',
  'sell.phoneNotListed': 'Phone not listed?',
  'sell.customInquiry': 'Custom inquiry',
  'sell.modelTitle': 'Select {brand} model',
  'sell.modelSubtitle': 'Select your phone model to see live AED pricing.',
  'sell.optionsTitle': 'Choose phone options',
  'sell.storageVariant': 'Storage / Variant',
  'sell.phoneType': 'Phone Type',
  'sell.phoneStyle': 'Phone Style',
  'sell.condition': 'Condition',
  'sell.colorOptional': 'Color (optional)',
  'sell.photosTitle': 'Device photos (optional)',
  'sell.photosHint': 'Add 2–3 quick photos to lock your exact price before collection.',
  'sell.addPhotos': 'Upload photos',
  'sell.addAnotherPhone': 'Add another phone',
  'sell.continueUnlock': 'Continue to Final Price',
  'sell.lotPill': 'Lot ({count} phones)',
  'sell.lotPillSingle': 'Lot (1 phone)',

  'sell.contactTitle': 'Confirm your contact details',
  'sell.contactSubtitle': 'Your verified details are pre-filled so our team can coordinate pickup or shipping.',
  'sell.contactPhoneLabel': 'WhatsApp number',
  'sell.contactNote':
    'Confirming your name and WhatsApp number logs your inquiry so our team can coordinate pickup or shipping.',
  'sell.confirmViewPrice': 'Confirm & View Price',

  'sell.priceTitle': 'Your final price',
  'sell.selectedDevices': 'Selected devices',
  'sell.noPhonesTitle': 'No phones in your offer',
  'sell.noPhonesDesc': 'Add a phone to see your final price and schedule collection.',
  'sell.addPhoneBtn': 'Add a phone',
  'sell.youReceive': 'You will receive',
  'sell.totalYouReceive': 'Total you will receive',
  'sell.upTo': 'Up to',
  'sell.totalPayout': 'Total you will receive',
  'sell.applicablePrice': 'You will receive',
  'sell.continueCollection': 'Continue to Pickup / Shipping Details',
  'sell.changeOptions': 'Change options',
  'sell.addAnotherToInquiry': '+ Add another phone to this inquiry',

  'sell.collectionTitle': 'Pickup / shipping details',
  'sell.collectionSubtitle': 'Share your address in the UAE, Oman, Qatar, or anywhere so we can coordinate pickup or shipping.',
  'sell.shopNumber': 'Shop / Office / Apartment / Villa No.',
  'sell.city': 'Country / Region',
  'sell.dubaiArea': 'City',
  'sell.collectionAddress': 'Street name',
  'sell.landmark': 'Landmark (optional)',
  'sell.mapsPin': 'Location pin / Google Maps link (optional)',
  'sell.openMap': 'Pick on map',
  'sell.hideMap': 'Hide map',
  'sell.mapDragHint': 'Drag pin or tap map to set exact spot',
  'sell.useCurrentLocation': 'Use my current location',
  'sell.locating': 'Getting location...',
  'sell.locationAttached': 'Location pin attached',
  'sell.preferredSlot': 'Date you are free for pickup / shipping',
  'sell.otherDate': 'Or pick another date',
  'sell.sectionContact': 'Contact details',
  'sell.sectionLocation': 'Pickup / shipping address',
  'sell.sectionDate': 'Available date',
  'sell.sectionPayout': 'Payout method',
  'sell.payoutMethod': 'Preferred payout method',
  'sell.additionalNotes': 'Additional pickup / shipping notes (optional)',
  'sell.saveDefaultAddress': 'Save as my default pickup / shipping address',
  'sell.submitCollection': 'Submit Collection Details',

  'sell.confirmedTitle': 'Collection Details Received',
  'sell.trackInquiry': 'Check Inquiry',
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
  'hero.eyebrow': 'الإمارات · عُمان · قطر · شراء الهواتف',
  'hero.title1': 'بع هاتفك.',
  'hero.title2': 'الإمارات وعُمان وقطر.',
  'hero.subtitle': 'استفسار سريع، تسعير فوري بالدرهم، واستلام أو شحن في الإمارات وعُمان وقطر وخارجها.',
  'hero.ctaLoggedIn': 'بع جهازك',
  'hero.ctaGuest': 'بع جهازك',
  'hero.secondaryCta': 'كيف نعمل',
  'hero.liveLabel': 'الأكثر طلباً',
  'hero.liveSub1': 'متاح للاستلام والشحن',
  'hero.liveSub2': 'شحن للإمارات وعُمان وقطر',
  'hero.liveSub3': 'بيانات آمنة ومحمية',
  'hero.liveSub4': 'عرض فوري عبر واتساب',
  'hero.stageBadge': 'الإمارات · عُمان · قطر',
  'hero.prevDevice': 'الهاتف السابق',
  'hero.nextDevice': 'الهاتف التالي',
  'hero.ctaHint': 'أدخل رقم الواتساب · يستغرق 15 ثانية · بدون بريد إلكتروني',
  'hero.trust1': 'أسعار محدثة',
  'hero.trust2': 'الإمارات · عُمان · قطر',
  'hero.trust3': 'بيانات آمنة ومحمية',

  // Home Gate & Trust
  'home.brandsHeading': 'تحقق من أسعار الشراء المباشرة',
  'home.brandsSub': 'أدخل رقم الواتساب لتصفح جميع الماركات والموديلات وأسعار الدرهم المباشرة.',
  'home.supportedLabel': 'العلامات التجارية التي نشتريها',
  'home.trustMetric1': 'أسعار مباشرة بالدرهم',
  'home.trustMetric2': 'الإمارات · عُمان · قطر',
  'home.trustMetric3': 'بدون مساومة',
  'home.gateTitle': 'أدخل رقم الواتساب لعرض الأسعار',
  'home.gateDesc':
    'أدخل رقم الواتساب أدناه لتصفح جميع العلامات التجارية والموديلات والأسعار المباشرة بالدرهم.',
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
  'home.step3Title': 'اعرف سعرك',
  'home.step3Desc': 'شاهد المبلغ النهائي بالدرهم فوراً بناءً على السعة والحالة.',
  'home.step4Title': 'رتّب الاستلام أو الشحن',
  'home.step4Desc': 'أدخل عنوانك للاستلام أو الشحن في الإمارات وعُمان وقطر وخارجها.',
  'home.eyebrowStandards': 'موثوق في المنطقة',
  'home.whyArsouq': 'لماذا أرسوق',
  'home.std1': 'أسعار واضحة ومباشرة بالدرهم الإماراتي',
  'home.std2': 'استلام وشحن في الإمارات وعُمان وقطر وخارجها',
  'home.std3': 'مسح معتمد للبيانات من كل جهاز',
  'home.std4': 'دفع نقدي عند الاستلام أو تحويل بنكي فوري',
  'home.eyebrowReviews': 'دفعات موثقة',
  'home.recentSellers': 'آراء البائعين الموثقين',
  'home.review1Body': 'استغرق أقل من دقيقة واستلمت نفس المبلغ بالتحويل عند الاستلام.',
  'home.review2Body': 'سعر واضح من البداية وبدون أي مساومة مع شحن سلس وسريع.',
  'home.review3Body': 'استفسار سريع عبر الموقع وتسليم سلس مباشرة من محلي.',
  'home.closingTitle': 'هل أنت جاهز لبيع جهازك؟',
  'home.closingSubtitle': 'احصل على أسعار مباشرة بالدرهم مع الاستلام أو الشحن في الإمارات وعُمان وقطر وخارجها.',
  'home.coverageHeading': 'تغطية الاستلام والشحن',
  'home.coverageSub': 'تحقق من مدينتك أو منطقتك في الإمارات وعُمان وقطر وخارجها.',
  'home.areaSearchPlaceholder': 'ابحث عن مدينتك أو منطقتك (مثل دبي، مسقط، الدوحة)...',
  'home.areaAvailable': 'الاستلام والشحن متوفر في {area}',
  'home.areaPayoutNote': 'نقداً عند الاستلام أو تحويل بنكي فوري (IBAN)',
  'home.areaNoMatch': 'نخدم الإمارات وعُمان وقطر وخارجها — أدخل مدينتك عند الحجز.',
  'home.faqHeading': 'إجابات سريعة',
  'home.faqSub': 'كل ما تحتاج معرفته قبل بدء استفسارك.',
  'home.faq1Q': 'ما هي الماركات وحالات الهواتف التي تشترونها؟',
  'home.faq1A':
    'نشتري هواتف Apple وSamsung وGoogle وOnePlus وXiaomi وNothing وOPPO وvivo — من الأجهزة الجديدة المغلقة إلى المستعملة أو المتضررة. يمكنك أيضاً إضافة عدة هواتف في استفسار واحد.',
  'home.faq2Q': 'لماذا أتحقق برقم الواتساب أولاً؟',
  'home.faq2A':
    'يستغرق التحقق عبر واتساب 15 ثانية فقط بدون بريد إلكتروني أو كلمة مرور، ويفتح لك أسعار الدرهم المباشرة لتنسيق الاستلام أو الشحن مع فريقنا.',
  'home.faq3Q': 'كيف ومتى أستلم المبلغ؟',
  'home.faq3A':
    'يتم الدفع بعد فحص سريع للجهاز — يمكنك اختيار الدفع نقداً عند الاستلام أو تحويل بنكي فوري (IBAN) في الإمارات وعُمان وقطر وخارجها.',
  'home.faq4Q': 'أين يتوفر الاستلام والشحن؟',
  'home.faq4A':
    'نخدم جميع أنحاء الإمارات وعُمان وقطر وخارجها مع استلام من بابك أو تنسيق شحن سريع ومريح. بدون أي التزام بالبيع.',
  'home.faq5Q': 'ماذا يحدث لبياناتي الشخصية؟',
  'home.faq5A':
    'يخضع كل جهاز لمسح معتمد للبيانات لضمان إزالة حساباتك وصورك وملفاتك الشخصية بشكل دائم.',

  // Footer
  'footer.tagline': 'تقييم فوري لشراء الهواتف الذكية مع الاستلام والشحن في الإمارات وعُمان وقطر وخارجها.',
  'footer.brands': 'العلامات التجارية',
  'footer.navigation': 'التنقل',
  'footer.dubaiService': 'التغطية والدفع',
  'footer.supportedBrands': 'الماركات المدعومة',
  'footer.sellingProcess': 'خطوات البيع',
  'footer.standards': 'المعايير',
  'footer.sellerFeedback': 'آراء البائعين',
  'footer.dubaiItem1': 'الإمارات وعُمان وقطر وخارجها',
  'footer.dubaiItem2': 'نقداً عند الاستلام · تحويل بنكي (IBAN)',
  'footer.dubaiItem3': 'مسح معتمد للبيانات',
  'footer.copyright': '© {year} STARPHONES GENERAL TRADING LLC. جميع الحقوق محفوظة.',
  'footer.trademarks': 'arsouq.com — جميع الأسعار بالدرهم الإماراتي. أسماء العلامات التجارية مملوكة لأصحابها.',

  // Auth Prompt & VerifySheet
  'auth.login': 'تسجيل الدخول',
  'auth.register': 'إنشاء حساب',
  'auth.step1': 'اختر الهاتف',
  'auth.step2': 'اعرف سعرك',
  'auth.step3': 'رتّب الاستلام',
  'auth.continueTo': 'المتابعة إلى',
  'auth.gateNote': 'استلام وشحن في الإمارات وعُمان وقطر وخارجها. ستعود تلقائياً إلى نفس الصفحة بعد تسجيل الدخول.',
  'auth.whatsappTitle': 'أدخل رقم الواتساب',
  'auth.whatsappSubtitle': 'أدخل رقم الواتساب لتصفح الموديلات ومعرفة الأسعار المباشرة بالدرهم.',
  'auth.whatsappLabel': 'رقم الواتساب',
  'auth.whatsappPlaceholder': '+971 50 123 4567',
  'auth.whatsappHint': 'الإمارات (+971) أو عُمان (+968) أو قطر (+974) أو أي رقم واتساب',
  'auth.whatsappInvalid': 'أدخل رقم واتساب صحيحاً (مثل +971 50 123 4567).',
  'auth.continue': 'متابعة',
  'auth.sending': 'جارٍ إرسال الرمز...',
  'auth.verifying': 'جارٍ التحقق...',
  'auth.otpTitle': 'أدخل رمز التحقق',
  'auth.otpSubtitle': 'أرسلنا رمزاً من 6 أرقام إلى {phone}.',
  'auth.nameTitle': 'خطوة أخيرة — اسمك الكامل',
  'auth.nameSubtitle': 'ليتمكن فريقنا من التواصل معك عبر واتساب.',
  'auth.namePlaceholder': 'مثال: عمر الهاشمي',
  'auth.nameInvalid': 'أدخل اسمك الكامل.',
  'auth.finishContinue': 'متابعة لأسعار الهواتف',
  'auth.resendIn': 'إعادة الإرسال بعد {sec} ث',
  'auth.noEmailNote': 'بدون بريد إلكتروني أو كلمة مرور · الإمارات وعُمان وقطر وخارجها',
  'auth.fillTestCode': 'استخدام الرمز',
  'auth.mobileLabel': 'رقم الواتساب',
  'auth.fullNameLabel': 'الاسم الكامل',
  'auth.areaLabel': 'المدينة / المنطقة',
  'auth.sendCode': 'إرسال رمز التحقق',
  'auth.sendCodeRegister': 'إرسال الرمز وإنشاء حساب',
  'auth.verifyContinue': 'تأكيد والمتابعة',
  'auth.editNumber': 'تعديل الرقم',
  'auth.resend': 'إعادة إرسال الرمز',
  'auth.testMode': 'وضع الاختبار: أدخل',
  'auth.dubaiOnly': 'الاستلام والشحن متوفر في الإمارات وعُمان وقطر وخارجها.',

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
  'sell.contactAgent': 'تواصل مع الموظف',
  'sell.chatAgentWhatsapp': 'تحدث مع الموظف عبر واتساب',
  'sell.continueAgentQuote': 'المتابعة لطلب تقييم',
  'sell.inspectorHelpTitle': 'هل تحتاج مساعدة في فحص هاتفك؟',
  'sell.inspectorHelpDesc':
    'لست متأكداً من كيفية فحص هاتفك أو تحتاج مساعدة؟ تواصل مع المختص مباشرة عبر واتساب.',
  'sell.contactInspectorBtn': 'تواصل مع المختص عبر واتساب',
  'sell.inspectionRemarksTitle': 'هل توجد مشاكل أو ملاحظات؟ (اختياري)',
  'sell.inspectionRemarksHint':
    'بعد مشاهدة الفيديو، اذكر أي مشاكل أو ملاحظات محددة على الهاتف ليراجعها فريقنا.',
  'sell.inspectionRemarksPlaceholder':
    'مثال: شرخ بسيط بجانب زر الصوت، ضعف السماعة، صحة البطارية 78%...',
  'sell.inspectionRemarksHelper': 'تظهر مباشرة لفريق الفحص والإدارة',
  'sell.inspectionRemarksLabel': 'ملاحظات الفحص',
  'sell.changePhone': 'تغيير',
  'sell.clear': 'مسح',
  'sell.conditionTitle': 'حالة الهاتف',
  'sell.conditionSubtitle': 'اختر الحالة التي تطابق هاتفك لمعرفة المبلغ النهائي الذي ستستلمه.',
  'sell.conditionContinue': 'متابعة',
  'sell.videoTitle': 'فحص سريع',
  'sell.videoChapter1': 'الشاشة',
  'sell.videoChapter2': 'البطارية',
  'sell.videoChapter3': 'المميزات',
  'sell.continueToOffer': 'المتابعة للاستلام والدفع',
  'sell.offerTitle': 'السعر النهائي',
  'sell.unlockOfferBtn': 'متابعة لتفاصيل الاستلام',

  'sell.brandTitle': 'اختر ماركة الهاتف',
  'sell.brandSubtitle': 'اختر من العلامات التجارية المتاحة حالياً لبدء استفسارك.',
  'sell.notListed': 'الماركة أو الموديل غير موجود؟',
  'sell.phoneNotListed': 'الهاتف غير موجود؟',
  'sell.customInquiry': 'استفسار مخصص',
  'sell.modelTitle': 'اختر موديل {brand}',
  'sell.modelSubtitle': 'اختر موديل هاتفك لمشاهدة الأسعار المباشرة بالدرهم.',
  'sell.optionsTitle': 'اختر مواصفات الهاتف',
  'sell.storageVariant': 'السعة / الإصدار',
  'sell.phoneType': 'نوع الهاتف',
  'sell.phoneStyle': 'ستايل الهاتف',
  'sell.condition': 'الحالة',
  'sell.colorOptional': 'اللون (اختياري)',
  'sell.photosTitle': 'صور الهاتف (اختياري)',
  'sell.photosHint': 'أضف 2-3 صور سريعة لتثبيت السعر قبل وصول المندوب.',
  'sell.addPhotos': 'رفع صور',
  'sell.addAnotherPhone': 'إضافة هاتف آخر',
  'sell.continueUnlock': 'متابعة للسعر النهائي',
  'sell.lotPill': 'مجموعة ({count} هواتف)',
  'sell.lotPillSingle': 'مجموعة (هاتف واحد)',

  'sell.contactTitle': 'أكّد بيانات التواصل',
  'sell.contactSubtitle': 'بياناتك الموثقة مملوءة مسبقاً ليتمكن فريقنا من تنسيق الاستلام أو الشحن.',
  'sell.contactPhoneLabel': 'رقم الواتساب',
  'sell.contactNote':
    'تأكيد الاسم ورقم الواتساب يُسجّل استفسارك ليتمكن فريقنا من تنسيق الاستلام أو الشحن.',
  'sell.confirmViewPrice': 'تأكيد وعرض السعر',

  'sell.priceTitle': 'السعر النهائي',
  'sell.selectedDevices': 'الأجهزة المختارة',
  'sell.noPhonesTitle': 'لا توجد هواتف في عرضك',
  'sell.noPhonesDesc': 'أضف هاتفاً لمعرفة السعر النهائي وترتيب الاستلام.',
  'sell.addPhoneBtn': 'إضافة هاتف',
  'sell.youReceive': 'المبلغ الذي ستستلمه',
  'sell.totalYouReceive': 'إجمالي المبلغ الذي ستستلمه',
  'sell.upTo': 'حتى',
  'sell.totalPayout': 'إجمالي المبلغ الذي ستستلمه',
  'sell.applicablePrice': 'المبلغ الذي ستستلمه',
  'sell.continueCollection': 'متابعة لتفاصيل الاستلام أو الشحن',
  'sell.changeOptions': 'تعديل الخيارات',
  'sell.addAnotherToInquiry': '+ إضافة هاتف آخر لنفس الاستفسار',

  'sell.collectionTitle': 'تفاصيل الاستلام أو الشحن',
  'sell.collectionSubtitle': 'أدخل عنوانك في الإمارات أو عُمان أو قطر أو أي دولة لتنسيق الاستلام أو الشحن.',
  'sell.shopNumber': 'رقم المحل / المكتب / الشقة / الفيلا',
  'sell.city': 'الدولة / المنطقة',
  'sell.dubaiArea': 'المدينة',
  'sell.collectionAddress': 'اسم الشارع',
  'sell.landmark': 'علامة مميزة (اختياري)',
  'sell.mapsPin': 'الموقع على الخريطة / رابط خرائط جوجل (اختياري)',
  'sell.openMap': 'تحديد على الخريطة',
  'sell.hideMap': 'إخفاء الخريطة',
  'sell.mapDragHint': 'اسحب الدبوس أو اضغط على الخريطة لتحديد موقعك',
  'sell.useCurrentLocation': 'استخدام موقعي الحالي',
  'sell.locating': 'جارٍ تحديد الموقع...',
  'sell.locationAttached': 'تم تحديد الموقع على الخريطة',
  'sell.preferredSlot': 'التاريخ المناسب للاستلام أو الشحن',
  'sell.otherDate': 'أو اختر تاريخاً آخر',
  'sell.sectionContact': 'بيانات التواصل',
  'sell.sectionLocation': 'عنوان الاستلام أو الشحن',
  'sell.sectionDate': 'التاريخ المناسب',
  'sell.sectionPayout': 'طريقة الدفع',
  'sell.payoutMethod': 'طريقة الدفع المفضلة',
  'sell.additionalNotes': 'ملاحظات إضافية للاستلام أو الشحن (اختياري)',
  'sell.saveDefaultAddress': 'حفظ كعنوان استلام / شحن افتراضي',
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
