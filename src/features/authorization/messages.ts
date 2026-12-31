import type { Locale } from "@/lib/preferences";

const labels = {
  settings: ["Access settings", "تنظیمات دسترسی", "إعدادات الوصول"],
  roles: ["Roles", "نقش‌ها", "الأدوار"],
  permissions: ["Permissions", "مجوزها", "الصلاحيات"],
  assignments: ["Assignments", "تخصیص‌ها", "التعيينات"],
  actions: ["Action registry", "فهرست عملیات", "سجل العمليات"],
  audit: ["Authorization audit", "گزارش دسترسی", "تدقيق الصلاحيات"],
  accounts: ["Accounts", "حساب‌ها", "الحسابات"],
  userRoles: ["User roles", "نقش‌های کاربران", "أدوار المستخدمين"],
  rolePermissions: ["Role permissions", "مجوزهای نقش", "صلاحيات الدور"],
  accountRoles: ["Account roles", "نقش‌های حساب", "أدوار الحسابات"],
  chooseAssignmentRole: [
    "Choose a role to manage its permissions and accounts.",
    "برای مدیریت مجوزها و حساب‌ها یک نقش انتخاب کنید.",
    "اختر دورًا لإدارة صلاحياته وحساباته.",
  ],
  assignmentState: ["Assignment state", "وضعیت تخصیص", "حالة التعيين"],
  all: ["All", "همه", "الكل"],
  assigned: ["Assigned", "تخصیص‌یافته", "معيّن"],
  unassigned: ["Unassigned", "تخصیص‌نیافته", "غير معيّن"],
  revoked: ["Revoked", "لغوشده", "ملغى"],
  module: ["Module", "بخش", "الوحدة"],
  permissionType: ["Permission type", "نوع مجوز", "نوع الصلاحية"],
  roleDetails: ["Role details", "جزئیات نقش", "تفاصيل الدور"],
  assignedPermissions: ["Assigned permissions", "مجوزهای تخصیص‌یافته", "الصلاحيات المعيّنة"],
  assignedAccounts: ["Assigned accounts", "حساب‌های تخصیص‌یافته", "الحسابات المعيّنة"],
  countRestricted: ["Access required", "نیازمند دسترسی", "يتطلب صلاحية"],
  invalidRole: [
    "This role link is invalid. Open the role again from Roles.",
    "پیوند نقش نامعتبر است. نقش را دوباره از فهرست نقش‌ها باز کنید.",
    "رابط الدور غير صالح. افتح الدور مجددًا من قائمة الأدوار.",
  ],
  missingRole: [
    "This role could not be found. Select an existing role from Roles.",
    "این نقش یافت نشد. نقشی موجود را از فهرست نقش‌ها انتخاب کنید.",
    "تعذّر العثور على الدور. اختر دورًا موجودًا من قائمة الأدوار.",
  ],
  roleUnavailable: [
    "Role details are temporarily unavailable. Reload the page to try again.",
    "جزئیات نقش موقتاً در دسترس نیست. صفحه را دوباره بارگیری کنید.",
    "تفاصيل الدور غير متاحة مؤقتًا. أعد تحميل الصفحة للمحاولة مجددًا.",
  ],
  roleForbidden: [
    "Ask an administrator for permission to view role details.",
    "برای مشاهده جزئیات نقش از مدیر درخواست دسترسی کنید.",
    "اطلب من المسؤول صلاحية عرض تفاصيل الدور.",
  ],
  code: ["Code", "کد", "الرمز"],
  label: ["Display name", "نام نمایشی", "اسم العرض"],
  titleFa: ["Persian title", "عنوان فارسی", "العنوان الفارسي"],
  titleEn: ["English title", "عنوان انگلیسی", "العنوان الإنجليزي"],
  clearTitle: ["Clear title", "پاک کردن عنوان", "مسح العنوان"],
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
  invalidRoleCode: [
    "Start the role code with a Latin letter. Use Latin letters, digits, hyphens or underscores.",
    "کد نقش را با یک حرف لاتین شروع کنید و از حروف لاتین، رقم، خط تیره یا زیرخط استفاده کنید.",
    "ابدأ رمز الدور بحرف لاتيني واستخدم حروفًا لاتينية أو أرقامًا أو شرطات أو شرطات سفلية.",
  ],
  reservedRoleCode: [
    "This role code is reserved. Enter a different code.",
    "این کد نقش رزرو شده است. کد دیگری وارد کنید.",
    "رمز الدور هذا محجوز. أدخل رمزًا مختلفًا.",
  ],
  invalidPermissionCode: [
    "Use a permission code such as orders.viewOwn. Start each segment with a lowercase Latin letter.",
    "از کدی مانند orders.viewOwn استفاده کنید. هر بخش را با یک حرف کوچک لاتین شروع کنید.",
    "استخدم رمز صلاحية مثل orders.viewOwn. ابدأ كل جزء بحرف لاتيني صغير.",
  ],
  maxLength: [
    "Use at most {max} characters.",
    "حداکثر از {max} نویسه استفاده کنید.",
    "استخدم {max} حرفًا كحد أقصى.",
  ],
  requiredValue: ["Enter a value.", "مقداری وارد کنید.", "أدخل قيمة."],
  optionalField: ["(optional)", "(اختیاری)", "(اختياري)"],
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

const localeIndex = { en: 0, fa: 1, ar: 2 } as const;
const modules: Readonly<Record<string, readonly [string, string, string]>> = {
  accounts: labels.accounts,
  rbac: labels.settings,
  audit: labels.audit,
  catalog: ["Catalog", "کاتالوگ", "الكتالوج"],
  customer: labels.customer,
  staff: labels.staff,
  orders: ["Orders", "سفارش‌ها", "الطلبات"],
  other: ["Other", "سایر", "أخرى"],
};
const permissionTypes: Readonly<Record<string, readonly [string, string, string]>> = {
  READ: ["Read", "خواندن", "قراءة"],
  CREATE: ["Create", "ایجاد", "إنشاء"],
  UPDATE: ["Update", "ویرایش", "تحديث"],
  DELETE: ["Delete", "حذف", "حذف"],
  EXECUTE: ["Execute", "اجرا", "تنفيذ"],
  EXPORT: ["Export", "خروجی", "تصدير"],
  APPROVE: ["Approve", "تأیید", "اعتماد"],
  unclassified: ["Unclassified", "طبقه‌بندی‌نشده", "غير مصنف"],
};

/** Translates a stable assignment module for labels and selector options. */
export function assignmentModuleLabels(locale: Locale, code: string) {
  return modules[Object.hasOwn(modules, code) ? code : "other"][localeIndex[locale]];
}

/** Translates a protected permission type while keeping the code used for filtering. */
export function assignmentTypeLabels(locale: Locale, code: string) {
  return permissionTypes[Object.hasOwn(permissionTypes, code) ? code : "unclassified"][
    localeIndex[locale]
  ];
}

/** Selects the active staff locale using the existing display preferences. */
export function getAuthorizationLabels(locale: Locale) {
  const index = localeIndex[locale];
  return Object.fromEntries(
    Object.entries(labels).map(([key, variants]) => [key, variants[index]]),
  ) as AuthorizationLabels;
}
