import type { Locale } from "@/lib/preferences";
import { CustomerStatus, UserStatus } from "@/domain/entities/status";

const labels = {
  lifecycleActions: ["Account lifecycle actions", "اقدامات چرخه حساب", "إجراءات دورة حياة الحساب"],
  email: [
    "Contact email (optional)",
    "ایمیل تماس (اختیاری)",
    "البريد الإلكتروني للتواصل (اختياري)",
  ],
  emailInvalid: [
    "Enter a valid email address up to 254 characters, or leave it blank.",
    "یک ایمیل معتبر با حداکثر ۲۵۴ نویسه وارد کنید یا آن را خالی بگذارید.",
    "أدخل بريدًا إلكترونيًا صالحًا لا يتجاوز 254 حرفًا أو اتركه فارغًا.",
  ],
  updateDetails: ["Update account details", "به‌روزرسانی جزئیات حساب", "تحديث تفاصيل الحساب"],
  restore: [
    "Restore pending activation",
    "بازگردانی به انتظار فعال‌سازی",
    "إعادة الحساب إلى انتظار التفعيل",
  ],
  assisted: [
    "Activate without OTP",
    "فعال‌سازی بدون رمز یک‌بارمصرف",
    "التفعيل بدون رمز لمرة واحدة",
  ],
  assistedBlocked: [
    "Private password enrollment is not available yet.",
    "تعیین خصوصی گذرواژه هنوز در دسترس نیست.",
    "إعداد كلمة المرور بشكل خاص غير متاح بعد.",
  ],
  registration: ["Create customer account", "ایجاد حساب مشتری", "إنشاء حساب عميل"],
  activation: ["Activate account", "فعال‌سازی حساب", "تفعيل الحساب"],
  accounts: ["Accounts", "حساب‌ها", "الحسابات"],
  manageAccounts: ["Manage accounts", "مدیریت حساب‌ها", "إدارة الحسابات"],
  provision: ["Provision account", "ساخت حساب", "إنشاء حساب"],
  staff: ["Staff", "کارکنان", "موظف"],
  customer: ["Customer", "مشتری", "عميل"],
  id: ["Account ID", "شناسه حساب", "معرّف الحساب"],
  name: ["Display name", "نام نمایشی", "اسم العرض"],
  classification: ["Account type", "نوع حساب", "نوع الحساب"],
  roles: ["Roles", "نقش‌ها", "الأدوار"],
  staffRoles: ["Select staff roles", "انتخاب نقش‌های کارکنان", "اختيار أدوار الموظف"],
  status: ["Status", "وضعیت", "الحالة"],
  [UserStatus.ACTIVE.localizationKey]: ["Active", "فعال", "نشط"],
  [UserStatus.INACTIVE.localizationKey]: ["Inactive", "غیرفعال", "غير نشط"],
  [UserStatus.PENDING_ACTIVATION.localizationKey]: [
    "Pending activation",
    "در انتظار فعال‌سازی",
    "بانتظار التفعيل",
  ],
  [CustomerStatus.ACTIVE.localizationKey]: ["Active", "فعال", "نشط"],
  [CustomerStatus.INACTIVE.localizationKey]: ["Inactive", "غیرفعال", "غير نشط"],
  confirmation: ["Confirm password", "تکرار گذرواژه", "تأكيد كلمة المرور"],
  passwordMismatch: [
    "Enter matching passwords.",
    "گذرواژه‌ها باید یکسان باشند.",
    "أدخل كلمتي مرور متطابقتين.",
  ],
  review: ["Review change", "بررسی تغییر", "مراجعة التغيير"],
  cancel: ["Cancel", "انصراف", "إلغاء"],
  apply: ["Apply change", "اعمال تغییر", "تطبيق التغيير"],
  confirm: [
    "Apply this account change?",
    "تغییر حساب اعمال شود؟",
    "هل تريد تطبيق هذا التغيير على الحساب؟",
  ],
  verified: [
    "Mobile verified. Set your password.",
    "شماره تأیید شد. گذرواژه را تعیین کنید.",
    "تم التحقق من رقم الهاتف. عيّن كلمة مرورك.",
  ],
  proofInvalid: [
    "Verify your mobile again to continue.",
    "برای ادامه شماره را دوباره تأیید کنید.",
    "تحقّق من رقم هاتفك مجددًا للمتابعة.",
  ],
  reviewRequired: [
    "Ask an authorized staff member to review this mobile.",
    "از مسئول مجاز بخواهید این شماره را بررسی کند.",
    "اطلب من موظف مخوّل مراجعة هذا الرقم.",
  ],
  existingCustomer: [
    "Reviewed customer record ID",
    "شناسه پروندهٔ بررسی‌شده مشتری",
    "معرّف سجل العميل الذي تمت مراجعته",
  ],
  existingOptional: [
    "Enter an ID only after reviewing the matching customer record.",
    "شناسه را پس از بررسی پروندهٔ مطابق وارد کنید.",
    "أدخل المعرّف بعد مراجعة سجل العميل المطابق.",
  ],
  selected: ["Selected roles", "نقش‌های انتخاب‌شده", "الأدوار المختارة"],
  details: ["Details", "جزئیات", "التفاصيل"],
  update: ["Update display name", "تغییر نام نمایشی", "تحديث اسم العرض"],
  deactivate: ["Deactivate account", "غیرفعال کردن حساب", "إلغاء تفعيل الحساب"],
  superAdminDeactivationProtected: [
    "A Super Admin must remove this account’s Super Admin flag before deactivation. At least one active Super Admin must remain.",
    "پیش از غیرفعال‌سازی، یک مدیر ارشد باید پرچم مدیر ارشد این حساب را بردارد. دست‌کم یک مدیر ارشد فعال باید باقی بماند.",
    "يجب أن يزيل مسؤول أعلى علامة المسؤول الأعلى من هذا الحساب قبل إلغاء تفعيله. يجب أن يبقى مسؤول أعلى نشط واحد على الأقل.",
  ],
  openAssignments: ["Open assignments", "باز کردن تخصیص‌ها", "فتح التعيينات"],
  superAdminDeactivationSteps: [
    "Choose an assigned role, open Account Roles and use the protected Super Admin action. Then return to this account.",
    "یک نقش تخصیص‌یافته را انتخاب کنید، نقش‌های حساب را باز کنید و از عملیات محافظت‌شدهٔ مدیر ارشد استفاده کنید. سپس به این حساب بازگردید.",
    "اختر دورًا معينًا وافتح أدوار الحساب واستخدم إجراء المسؤول الأعلى المحمي. ثم ارجع إلى هذا الحساب.",
  ],
  reactivate: ["Reactivate account", "فعال‌سازی دوباره حساب", "إعادة تفعيل الحساب"],
  renew: ["Renew invitation", "تمدید دعوت‌نامه", "تجديد الدعوة"],
  invitation: ["Invitation expires", "انقضای دعوت‌نامه", "انتهاء الدعوة"],
  inviteInstructions: [
    "Ask the recipient to open Activate account and verify the provisioned mobile.",
    "از دریافت‌کننده بخواهید با گزینهٔ فعال‌سازی حساب، شماره را تأیید کند.",
    "اطلب من المستلم فتح صفحة تفعيل الحساب والتحقق من رقم الهاتف.",
  ],
  saved: ["Change applied.", "تغییر اعمال شد.", "تم تطبيق التغيير."],
  conflict: [
    "This change conflicts with a record or protected account rule.",
    "این تغییر با یک پرونده یا قاعدهٔ محافظت‌شده ناسازگار است.",
    "يتعارض هذا التغيير مع سجل أو قاعدة حساب محمية.",
  ],
  forbidden: [
    "Your current access does not allow this change.",
    "دسترسی فعلی شما اجازهٔ این تغییر را نمی‌دهد.",
    "صلاحيتك الحالية لا تسمح بهذا التغيير.",
  ],
  failure: [
    "The account change could not be saved.",
    "تغییر حساب ذخیره نشد.",
    "تعذّر حفظ تغيير الحساب.",
  ],
  invalid: [
    "Check the required fields.",
    "فیلدهای الزامی را بررسی کنید.",
    "تحقّق من الحقول المطلوبة.",
  ],
} as const;

/** Localized account lifecycle, provisioning and verified onboarding labels. */
export type ProvisioningLabels = Record<keyof typeof labels, string>;

/** Resolves the labels for the current display locale. */
export function getProvisioningLabels(locale: Locale): ProvisioningLabels {
  const index = { en: 0, fa: 1, ar: 2 }[locale];
  return Object.fromEntries(
    Object.entries(labels).map(([key, values]) => [key, values[index]]),
  ) as ProvisioningLabels;
}
