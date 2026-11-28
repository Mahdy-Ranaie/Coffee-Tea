"use client";

import { useRouter } from "next/navigation";
import { locales, preferenceCookies, themes, type Locale, type Theme } from "@/lib/preferences";

const localeNames = { fa: "فارسی", ar: "العربية", en: "English" };

type Props = {
  locale: Locale;
  theme: Theme;
  labels: Record<"language" | "theme" | Theme, string>;
};

export function PreferencesControls({ locale, theme, labels }: Props) {
  const router = useRouter();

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
    </div>
  );
}
