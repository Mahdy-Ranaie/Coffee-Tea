import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AreaLayout area="signIn">{children}</AreaLayout>;
}
