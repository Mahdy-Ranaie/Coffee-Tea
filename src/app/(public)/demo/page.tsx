import { Modal } from "@/components/dialogs/modal";
import { Button } from "@/components/ui/button";
import { DemoExperience } from "@/features/demo/demo-experience";
import { getMessages } from "@/lib/messages";
import { createDemoItemService } from "@/server/composition/demo";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { notFound } from "next/navigation";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export default async function Demo() {
  if (isolatedSqlSelected()) notFound();
  const [{ locale }, label] = await Promise.all([
    getPreferences(),
    createDemoItemService().getSampleLabel(),
  ]);
  const {
    demo,
    demoDescription,
    demoDetails,
    demoDetailsDescription,
    close,
    grid,
    columns,
    categories,
    statuses,
    edit,
  } = getMessages(locale);

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{demo}</h1>
          <p className="mt-3 text-muted-foreground">{demoDescription}</p>
        </div>
        <Modal
          trigger={<Button variant="neutral">{demoDetails}</Button>}
          title={demoDetails}
          description={demoDetailsDescription}
          closeLabel={close}
        />
      </div>
      <DemoExperience
        labels={{ demo, grid, columns, categories, statuses, edit }}
        locale={locale}
        timeZone={getShopTimeZone()}
        initialLabel={label}
      />
    </section>
  );
}
