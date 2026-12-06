import "server-only";

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { OnboardingForm } from "@/features/provisioning/onboarding-form";
import { getPreferences } from "@/server/composition/preferences";
import { getApplicationAuthentication } from "@/server/composition/application-authentication";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Resolves onboarding services only for the approved local credential environment. */
export async function requireProvisioningRuntime() {
  const runtime = await getApplicationAuthentication((await headers()).get("host"));
  if (!runtime) notFound();
  return runtime;
}

/** Renders the same localized form for customer registration and invited recipient activation. */
export async function OnboardingPage({ purpose }: { purpose: ProvisioningPurpose }) {
  const [{ locale }] = await Promise.all([getPreferences(), requireProvisioningRuntime()]);
  return (
    <OnboardingForm
      purpose={purpose}
      labels={getProvisioningLabels(locale)}
      authentication={getAuthenticationMessages(locale)}
      extensionEnabled={accountExtensionsEnabled()}
    />
  );
}
