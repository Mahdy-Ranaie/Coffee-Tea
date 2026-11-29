export const locales = ["fa", "ar", "en"] as const;
export const themes = ["system", "light", "dark"] as const;

/** Content palettes that can be paired with any display mode. */
export enum ThemeColor {
  ModernBlue = "modern-blue",
  ClassicCoffee = "classic-coffee",
  ClassicTea = "classic-tea",
}

export const themeColors = [
  ThemeColor.ModernBlue,
  ThemeColor.ClassicCoffee,
  ThemeColor.ClassicTea,
] as const;

/** Supported interface languages, including both text directions. */
export type Locale = (typeof locales)[number];
/** Explicit display brightness or the operating system preference. */
export type Theme = (typeof themes)[number];

export const preferenceCookies = {
  locale: "pf-locale",
  theme: "pf-theme",
  themeColor: "pf-theme-color",
};

/** Resolves an allowlisted preference and defaults to the first option for stale or absent values. */
export function resolvePreference<T extends readonly string[]>(
  options: T,
  value?: string,
): T[number] {
  return options.find((option) => option === value) ?? options[0];
}
