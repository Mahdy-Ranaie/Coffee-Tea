import type { Locale } from "@/lib/preferences";

const translations = {
  en: {
    title: "Change password",
    back: "Back to My Profile",
    currentPassword: "Current password",
    newPassword: "New password",
    confirmPassword: "Confirm new password",
    invalidCurrent: "Enter the current password for this account.",
    invalidNew: "Use 12 to 256 characters and choose a different password.",
    invalidConfirmation: "Enter the same new password again.",
    expired: "Your session ended. Sign in and try again.",
    unavailable: "Password change is temporarily unavailable.",
  },
  fa: {
    title: "تغییر گذرواژه",
    back: "بازگشت به نمایهٔ من",
    currentPassword: "گذرواژهٔ فعلی",
    newPassword: "گذرواژهٔ جدید",
    confirmPassword: "تکرار گذرواژهٔ جدید",
    invalidCurrent: "گذرواژهٔ فعلی این حساب را وارد کنید.",
    invalidNew: "گذرواژه‌ای متفاوت با ۱۲ تا ۲۵۶ نویسه انتخاب کنید.",
    invalidConfirmation: "گذرواژهٔ جدید را دوباره به همان شکل وارد کنید.",
    expired: "نشست شما پایان یافت. وارد شوید و دوباره تلاش کنید.",
    unavailable: "تغییر گذرواژه موقتاً در دسترس نیست.",
  },
  ar: {
    title: "تغيير كلمة المرور",
    back: "العودة إلى ملفي الشخصي",
    currentPassword: "كلمة المرور الحالية",
    newPassword: "كلمة المرور الجديدة",
    confirmPassword: "تأكيد كلمة المرور الجديدة",
    invalidCurrent: "أدخل كلمة المرور الحالية لهذا الحساب.",
    invalidNew: "اختر كلمة مرور مختلفة تتكون من 12 إلى 256 حرفًا.",
    invalidConfirmation: "أعد إدخال كلمة المرور الجديدة نفسها.",
    expired: "انتهت جلستك. سجّل الدخول وحاول مجددًا.",
    unavailable: "تغيير كلمة المرور غير متاح مؤقتًا.",
  },
} as const;

/** Labels and corrective guidance for password changes made from My Profile. */
export function getOwnPasswordChangeMessages(locale: Locale) {
  return translations[locale];
}
