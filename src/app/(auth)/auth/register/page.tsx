import { OnboardingPage } from "@/server/provisioning/pages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens customer self-registration under the local provisioning gate. */
export default function Register() {
  return <OnboardingPage purpose="registration" />;
}
