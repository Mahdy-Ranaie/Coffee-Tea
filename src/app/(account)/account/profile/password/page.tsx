import { notFound } from "next/navigation";
import { OwnPasswordForm } from "@/features/authentication/own-password-form";
import { requireOwnProfileIdentity } from "@/server/composition/profile";
import { getPreferences } from "@/server/composition/preferences";
import { ownPasswordChangeEnabled } from "@/server/config/authentication";

/** Opens the own-password page only for an eligible signed-in profile after cutover. */
export default async function Page() {
  if (!ownPasswordChangeEnabled()) notFound();
  await requireOwnProfileIdentity();
  const { locale } = await getPreferences();
  return <OwnPasswordForm locale={locale} />;
}
