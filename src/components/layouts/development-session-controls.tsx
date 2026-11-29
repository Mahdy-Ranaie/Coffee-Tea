import Link from "next/link";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Identifies an active local session and links to the explicit identity switcher. */
export function DevelopmentSessionControls({
  label,
  switchLabel,
}: {
  label: string;
  switchLabel: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
      <span className="rounded-md bg-muted px-2.5 py-1 font-medium text-muted-foreground">
        {label}
      </span>
      <Link
        href="/auth/login?switch=1"
        prefetch={false}
        className="font-semibold text-primary underline underline-offset-4"
      >
        {switchLabel}
      </Link>
    </div>
  );
}
