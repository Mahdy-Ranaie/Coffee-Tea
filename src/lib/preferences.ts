export const locales = ["fa", "ar", "en"] as const;
export const themes = ["system", "light", "dark"] as const;

export type Locale = (typeof locales)[number];
export type Theme = (typeof themes)[number];

export const preferenceCookies = { locale: "pf-locale", theme: "pf-theme" };

export function resolvePreference<T extends readonly string[]>(
  options: T,
  value?: string,
): T[number] {
  return options.find((option) => option === value) ?? options[0];
}
