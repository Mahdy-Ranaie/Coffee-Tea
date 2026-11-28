import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <AreaLayout area="customer">{children}</AreaLayout>;
}
