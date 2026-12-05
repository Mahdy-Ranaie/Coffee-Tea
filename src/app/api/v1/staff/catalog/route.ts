import { sellerCatalogSchema, toCatalogQuery } from "@/application/validation/catalog";
import { requireOrderApiActor } from "@/server/authorization/orders";
import { createProductCatalogService } from "@/server/composition/orders";
import { businessResponse, orderQuery } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Serves a seller selection page or a separately projected customer presentation page. */
export function GET(request: Request) {
  return businessResponse(async () => {
    const actor = await requireOrderApiActor();
    const input = orderQuery(request, sellerCatalogSchema);
    const service = await createProductCatalogService();
    const query = toCatalogQuery(input);
    return input.mode === "presentation"
      ? service.present(actor, input.customerId, query)
      : service.select(actor, input.customerId, query);
  });
}
