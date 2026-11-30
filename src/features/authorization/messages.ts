import type { Locale } from "@/lib/preferences";

const labels = {
  settings: ["Access settings", "تنظیمات دسترسی", "إعدادات الوصول"],
  roles: ["Roles", "نقش‌ها", "الأدوار"],
  permissions: ["Permissions", "مجوزها", "الصلاحيات"],
  assignments: ["Assignments", "تخصیص‌ها", "التعيينات"],
  actions: ["Action registry", "فهرست عملیات", "سجل العمليات"],
  controls: ["Actions", "عملیات", "الإجراءات"],
  audit: ["Authorization audit", "گزارش دسترسی", "تدقيق الصلاحيات"],
  accounts: ["Accounts", "حساب‌ها", "الحسابات"],
  userRoles: ["User roles", "نقش‌های کاربران", "أدوار المستخدمين"],
  rolePermissions: ["Role permissions", "مجوزهای نقش", "صلاحيات الدور"],
  code: ["Code", "کد", "الرمز"],
  label: ["Display name", "نام نمایشی", "اسم العرض"],
  description: ["Description", "توضیحات", "الوصف"],
  status: ["Status", "وضعیت", "الحالة"],
  classification: ["Account type", "نوع حساب", "نوع الحساب"],
  staff: ["Staff", "کارکنان", "الموظفون"],
  customer: ["Customer", "مشتری", "العميل"],
  active: ["Active", "فعال", "نشط"],
  inactive: ["Inactive", "غیرفعال", "غير نشط"],
  applied: ["Applied", "انجام شد", "مطبّق"],
  rejected: ["Rejected", "رد شد", "مرفوض"],
  id: ["ID", "شناسه", "المعرّف"],
  roleId: ["Role ID", "شناسه نقش", "معرّف الدور"],
  permissionId: ["Permission ID", "شناسه مجوز", "معرّف الصلاحية"],
  userId: ["Account ID", "شناسه حساب", "معرّف الحساب"],
  createRole: ["Create role", "ایجاد نقش", "إنشاء دور"],
  createPermission: ["Create permission", "ایجاد مجوز", "إنشاء صلاحية"],
  edit: ["Edit", "ویرایش", "تعديل"],
  deactivate: ["Deactivate", "غیرفعال کردن", "إلغاء التفعيل"],
  grantRole: ["Assign role", "تخصیص نقش", "تعيين دور"],
  grantPermission: ["Assign permission", "تخصیص مجوز", "تعيين صلاحية"],
  revoke: ["Revoke", "لغو تخصیص", "إلغاء التعيين"],
  superAdmin: ["Super Admin", "مدیر ارشد", "المشرف الأعلى"],
  enableSuperAdmin: ["Grant Super Admin", "اعطای دسترسی مدیر ارشد", "منح صلاحية المشرف الأعلى"],
  disableSuperAdmin: ["Remove Super Admin", "حذف دسترسی مدیر ارشد", "سحب صلاحية المشرف الأعلى"],
  save: ["Review change", "بررسی تغییر", "مراجعة التغيير"],
  cancel: ["Cancel", "انصراف", "إلغاء"],
  confirm: ["Apply change", "اعمال تغییر", "تطبيق التغيير"],
  confirming: ["Applying…", "در حال اعمال…", "جارٍ التطبيق…"],
  confirmation: [
    "Apply this change to the current access settings?",
    "این تغییر در تنظیمات دسترسی اعمال شود؟",
    "هل تريد تطبيق هذا التغيير على إعدادات الوصول الحالية؟",
  ],
  saved: ["Change applied.", "تغییر اعمال شد.", "تم تطبيق التغيير."],
  invalid: [
    "Check the required values and formats.",
    "مقادیر الزامی و قالب آن‌ها را بررسی کنید.",
    "تحقّق من القيم المطلوبة وتنسيقاتها.",
  ],
  conflict: [
    "The change conflicts with an existing record or protected rule.",
    "تغییر با رکورد موجود یا یک قانون محافظت‌شده تعارض دارد.",
    "يتعارض التغيير مع سجل موجود أو قاعدة محمية.",
  ],
  forbidden: [
    "Your current access does not allow this change.",
    "دسترسی فعلی شما اجازه این تغییر را نمی‌دهد.",
    "صلاحيتك الحالية لا تسمح بهذا التغيير.",
  ],
  failed: ["The change could not be saved.", "تغییر ذخیره نشد.", "تعذّر حفظ التغيير."],
  time: ["Date and time", "تاریخ و زمان", "التاريخ والوقت"],
  actor: ["Actor ID", "شناسه اقدام‌کننده", "معرّف المنفّذ"],
  resource: ["Record ID", "شناسه رکورد", "معرّف السجل"],
  system: ["System", "سامانه", "النظام"],
  details: ["Details", "جزئیات", "التفاصيل"],
  before: ["Before", "قبل", "قبل"],
  after: ["After", "بعد", "بعد"],
  reason: ["Reason", "دلیل", "السبب"],
  registryStatus: [
    "Synchronized with executable actions",
    "هماهنگ با عملیات قابل اجرا",
    "متزامن مع العمليات القابلة للتنفيذ",
  ],
} as const;

/** Localized text shown by the administration forms, grids and navigation. */
export type AuthorizationLabels = Record<keyof typeof labels, string>;

/** Selects the active staff locale using the existing display preferences. */
export function getAuthorizationLabels(locale: Locale) {
  const index = { en: 0, fa: 1, ar: 2 }[locale];
  return Object.fromEntries(
    Object.entries(labels).map(([key, variants]) => [key, variants[index]]),
  ) as AuthorizationLabels;
}
