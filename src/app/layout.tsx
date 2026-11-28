import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { PreferencesControls } from "@/components/layouts/preferences-controls";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

export const metadata: Metadata = {
  title: "Product Flow",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, theme } = await getPreferences();
  const labels = getMessages(locale);
  const direction = locale === "en" ? "ltr" : "rtl";

  return (
    <html lang={locale} dir={direction} data-theme={theme}>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:inset-s-4 focus:top-4 focus:z-50 focus:bg-card focus:p-3"
        >
          {labels.skipToContent}
        </a>
        <header className="border-b border-border/55 bg-card">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-3 sm:px-8">
            <Link
              href="/"
              lang="en"
              dir="ltr"
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight"
            >
              <span aria-hidden="true" className="size-3 rounded-sm bg-gold" />
              Product Flow
            </Link>
            <PreferencesControls
              locale={locale}
              theme={theme}
              labels={{
                language: labels.language,
                theme: labels.theme,
                system: labels.system,
                light: labels.light,
                dark: labels.dark,
              }}
            />
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
          {children}
        </main>
      </body>
    </html>
  );
}
