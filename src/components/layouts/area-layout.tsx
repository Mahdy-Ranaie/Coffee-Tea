import Link from "next/link";
import type { ReactNode } from "react";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

export async function AreaLayout({
  area,
  children,
}: {
  area: "signIn" | "customer" | "staff";
  children: ReactNode;
}) {
  const { locale } = await getPreferences();
  const messages = getMessages(locale);

  return (
    <div className="mx-auto max-w-5xl">
      <p className="mb-7 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <Link href="/" className="underline underline-offset-4">
          {messages.home}
        </Link>
        <span aria-hidden="true">/</span>
        <span>{messages[area]}</span>
      </p>
      {children}
    </div>
  );
}
