import type { Messages } from './en';

export const AR_MESSAGES: Messages = {
  common: { tryAgain: 'إعادة المحاولة', client: 'عميل' },
  language: {
    title: 'اللغة',
    description:
      'اختر لغة بوابة العميل. تنطبق على هذه البوابة ورسائل بريدك الإلكتروني وردود الذكاء الاصطناعي، لحسابك فقط.',
    label: 'لغة البوابة',
    updated: 'تم تحديث اللغة',
    failed: 'تعذّر تغيير اللغة. يُرجى المحاولة مرة أخرى.',
  },
  nav: {
    dashboard: 'لوحة التحكم',
    invoices: 'الفواتير',
    files: 'الملفات',
    contracts: 'العقود',
    jobs: 'الأعمال',
    messages: 'الرسائل',
    contacts: 'جهات الاتصال',
    profile: 'الملف الشخصي',
    security: 'الأمان',
  },
  sidebar: {
    portalName: 'بوابة العميل',
    lightMode: 'الوضع الفاتح',
    darkMode: 'الوضع الداكن',
    signOut: 'تسجيل الخروج',
    openMenu: 'فتح القائمة',
    openMenuUnread: 'فتح القائمة، {count} رسائل غير مقروءة',
    unreadMessage: 'رسالة واحدة غير مقروءة',
    unreadMessages: '{count} رسائل غير مقروءة',
  },
  header: { welcome: 'مرحبًا بعودتك!', clientAccount: 'حساب عميل' },
  profile: {
    title: 'الملف الشخصي',
    subtitle: 'أدر بياناتك الشخصية وكلمة المرور',
    loading: 'جارٍ تحميل ملفك الشخصي...',
    loadFailed: 'تعذّر تحميل ملفك الشخصي.',
    personalDetails: 'البيانات الشخصية',
    changePassword: 'تغيير كلمة المرور',
    changePasswordDescription: 'يؤدي تغيير كلمة المرور إلى تسجيل خروجك من جميع أجهزتك الأخرى.',
    passwordUpdated: 'تم تحديث كلمة المرور. تم تسجيل خروجك من أجهزتك الأخرى.',
  },
};
