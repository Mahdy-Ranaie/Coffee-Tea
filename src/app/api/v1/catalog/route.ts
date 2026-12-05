import { publicCatalogSchema, toCatalogQuery } from "@/application/validation/catalog";
import { createProductCatalogService } from "@/server/composition/orders";
import { businessResponse, orderQuery } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Serves a bounded public page with only customer-visible product data. */
export function GET(request: Request) {
  return businessResponse(async () =>
    (await createProductCatalogService()).browse(
      toCatalogQuery(orderQuery(request, publicCatalogSchema)),
    ),
  );
}
