"use client";

import { useRouter } from "next/navigation";
import {
  locales,
  preferenceCookies,
  themeColors,
  themes,
  type Locale,
  type Theme,
  type ThemeColor,
} from "@/lib/preferences";

const localeNames = { fa: "فارسی", ar: "العربية", en: "English" };

/** Server-resolved locale, independent display and color selections, and localized option labels. */
type Props = {
  locale: Locale;
  theme: Theme;
  themeColor: ThemeColor;
  labels: Record<"language" | "theme" | "themeColor" | Theme | ThemeColor, string>;
};

/** Renders independently persisted preference controls using the server-resolved selections. */
export function PreferencesControls({ locale, theme, themeColor, labels }: Props) {
  const router = useRouter();

  /** Stores only the changed preference, then refreshes the server-rendered document attributes. */
  function changePreference(key: keyof typeof preferenceCookies, value: string) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${preferenceCookies[key]}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <label className="flex items-center gap-2">
        {labels.language}
        <select
          className="control text-sm"
          defaultValue={locale}
          onChange={(event) => changePreference("locale", event.target.value)}
        >
          {locales.map((option) => (
            <option key={option} value={option} lang={option}>
              {localeNames[option]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        {labels.theme}
        <select
          className="control text-sm"
          defaultValue={theme}
          onChange={(event) => changePreference("theme", event.target.value)}
        >
          {themes.map((option) => (
            <option key={option} value={option}>
              {labels[option]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        {labels.themeColor}
        <select
          className="control text-sm"
          defaultValue={themeColor}
          onChange={(event) => changePreference("themeColor", event.target.value)}
        >
          {themeColors.map((option) => (
            <option key={option} value={option}>
              {labels[option]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
