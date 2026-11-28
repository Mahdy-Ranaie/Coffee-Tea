import { redirect } from "next/navigation";
import { getMessages } from "@/lib/messages";
import { getStaffIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
export default async function Login() {
  if (await getStaffIdentity()) redirect("/staff/dashboard");

  const { locale } = await getPreferences();
  const labels = getMessages(locale);

  return (
    <section>
      <h1 className="text-4xl font-semibold">{labels.signIn}</h1>
      <p className="mt-3 text-muted-foreground">{labels.signInDescription}</p>
    </section>
  );
}
