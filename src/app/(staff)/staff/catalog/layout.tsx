import type { ReactNode } from "react";
import { CatalogPreviewProvider } from "@/features/catalog/catalog-preview-provider";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";
import { getPreferences } from "@/server/composition/preferences";

/** Selects authorized live reads or the explicit development fixture mode for this subtree. */
export default async function CatalogLayout({ children }: { children: ReactNode }) {
  const [context, { locale }] = await Promise.all([requireCatalogScreen(), getPreferences()]);
  const { id, mode } = context;
  return (
    <StaffQueryProvider key={id + ":" + locale + ":" + mode}>
      <CatalogPreviewProvider
        locale={locale}
        actorId={id}
        mode={mode}
        categoryWrites={mode === "live" ? context.categoryWrites : []}
        unitWrites={mode === "live" ? context.unitWrites : []}
        productVariantWrites={mode === "live" ? context.productVariantWrites : []}
        priceWrites={mode === "live" ? context.priceWrites : []}
        supplierWrites={mode === "live" ? context.supplierWrites : []}
      >
        {children}
      </CatalogPreviewProvider>
    </StaffQueryProvider>
  );
}
