import { OnboardingPage } from "@/server/provisioning/pages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens verified account activation for the intended recipient. */
export default function Activate() {
  return <OnboardingPage purpose="activation" />;
}
