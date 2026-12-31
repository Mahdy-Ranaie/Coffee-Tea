// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: CAT-UI-001 - Replace this temporary adapter with the approved /api/v1 catalog operation after API, authorization and persistence approval.
import { z } from "zod";
import type {
  CatalogManagementAdapter,
  CatalogManagementCommand,
  CatalogManagementResult,
  CategoryRow,
  ProductDetail,
  VariantDetail,
  UnitOption,
  ProductPriceValue,
  ProductPriceRow,
  CatalogLookupOption,
  CatalogLookup,
} from "@/application/dto/catalog-management";
import {
  catalogManagementCommands as commands,
  catalogManagementQueries,
} from "@/application/validation/catalog-management";
import { gridQueryFields } from "@/application/validation/grid-query";
import { validationFields } from "@/application/validation/errors";
import {
  normalizeTitleSearch,
  resolveLocalizedTitle,
  type StoredLocalizedTitles,
} from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";

/** Synthetic snapshot and operation blockers supplied by the isolated preview composition. */
export type CatalogManagementFixtures = {
  categories: Omit<CategoryRow, "breadcrumb">[];
  products: Omit<ProductDetail, "categoryLabel">[];
  variants: Omit<VariantDetail, "productLabel" | "baseUnitLabel">[];
  units: UnitOption[];
  priceLists?: CatalogLookupOption[];
  customers?: CatalogLookupOption[];
  prices?: (ProductPriceValue & { id: number })[];
  historicalUnitIds?: readonly number[];
  compatibleUnits: Record<number, readonly number[]>;
  blockedProductArchiveIds?: readonly number[];
  blockedVariantArchiveIds?: readonly number[];
  lockedConversionIds?: readonly number[];
  blockedCategoryMoveIds?: readonly number[];
};

const ok = <T>(data: T): CatalogManagementResult<T> => ({ ok: true, data });
function failure(
  code: "invalid" | "missing" | "conflict" | "blocked",
  field: string,
  reason: string = code,
) {
  return { ok: false as const, code, fields: { [field]: [reason] } };
}
const lookupQuery = z.strictObject(gridQueryFields);
const nextId = (rows: readonly { id: number }[]) => Math.max(0, ...rows.map(({ id }) => id)) + 1;
function titles(
  input: Partial<StoredLocalizedTitles>,
  prior?: StoredLocalizedTitles,
): StoredLocalizedTitles {
  return {
    titleFa: input.titleFa === undefined ? (prior?.titleFa ?? null) : input.titleFa,
    titleEn: input.titleEn === undefined ? (prior?.titleEn ?? null) : input.titleEn,
  };
}
function paginate<T>(rows: T[], page: number, pageSize: number) {
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: rows.length,
    totalPages: Math.ceil(rows.length / pageSize),
  };
}
function validated<S extends z.ZodType, T>(
  schema: S,
  handle: (input: z.output<S>) => CatalogManagementResult<T>,
) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    return parsed.success
      ? handle(parsed.data)
      : {
          ok: false as const,
          code: "invalid" as const,
          fields: validationFields(parsed.error),
        };
  };
}
function checkRevision(row: { revision: number } | undefined, expected: number) {
  if (!row) return failure("missing", "id");
  return row.revision === expected ? undefined : failure("conflict", "expectedRevision");
}

/** Creates an isolated, resettable preview adapter using only supplied fixture data. */
export function createCatalogManagementPreview(
  fixtures: CatalogManagementFixtures,
  locale: Locale,
): CatalogManagementAdapter {
  const {
    categories,
    products,
    variants,
    units: unitFixtures,
    compatibleUnits,
    priceLists = [],
    customers = [],
    prices: priceFixtures = [],
    ...policy
  } = structuredClone(fixtures);
  const units = unitFixtures.map((unit) => ({ ...unit, revision: 0 }));
  const prices = priceFixtures.map((price) => ({ ...price, revision: 0 }));
  let nextUnitId = nextId(units);
  let nextPriceId = nextId(prices);
  const label = (row: StoredLocalizedTitles, fallback: string) =>
    resolveLocalizedTitle(locale, row, fallback);
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const sort = <T extends { id: number }>(
    rows: T[],
    key: (row: T) => string | number | bigint,
    desc = false,
  ) =>
    rows.sort((a, b) => {
      const first = key(a);
      const second = key(b);
      const primary =
        typeof first === "number" && typeof second === "number"
          ? first - second
          : typeof first === "bigint" && typeof second === "bigint"
            ? Number(first > second) - Number(first < second)
            : collator.compare(String(first), String(second));
      return (desc ? -primary : primary) || a.id - b.id;
    });
  const matches = (search: string, row: StoredLocalizedTitles, ...values: string[]) =>
    !search ||
    [...values, row.titleFa ?? "", row.titleEn ?? ""].some((value) =>
      normalizeTitleSearch(value).includes(normalizeTitleSearch(search)),
    );
  function ancestors(id: number | null) {
    const chain = [];
    const seen = new Set<number>();
    for (let current = id; current !== null && !seen.has(current);) {
      seen.add(current);
      const row = categories.find((category) => category.id === current);
      if (!row) break;
      chain.unshift(row);
      current = row.parentId;
    }
    return chain;
  }
  const categoryLabel = (id: number) => {
    const row = categories.find((category) => category.id === id);
    return row ? label(row, row.label) : "";
  };
  const productLabel = (id: number) => {
    const row = products.find((product) => product.id === id);
    return row ? label(row, row.name) : "";
  };
  const unitLabel = (id: number) => {
    const row = units.find((unit) => unit.id === id);
    return row ? label(row, row.label) : "";
  };
  const categoryDetail = (row: (typeof categories)[number]): CategoryRow => ({
    ...row,
    breadcrumb: ancestors(row.id)
      .map((part) => label(part, part.label))
      .join(" / "),
  });
  const productDetail = (row: (typeof products)[number]): ProductDetail => ({
    ...row,
    categoryLabel: categoryLabel(row.categoryId),
  });
  const variantDetail = (row: (typeof variants)[number]): VariantDetail => ({
    ...row,
    productLabel: productLabel(row.productId),
    baseUnitLabel: unitLabel(row.baseUnitId),
  });
  const scopeLabel = (price: ProductPriceValue) => {
    const option =
      price.customerId === null
        ? priceLists.find(({ id }) => id === price.priceListId)
        : customers.find(({ id }) => id === price.customerId);
    return option ? label(option, option.label) : "";
  };
  const priceDetail = (row: (typeof prices)[number]): ProductPriceRow => {
    const variant = variants.find(({ id }) => id === row.variantId);
    return {
      ...row,
      sku: variant?.sku ?? "",
      variantLabel: variant ? label(variant, variant.name) : "",
      unitLabel: unitLabel(row.unitId),
      scopeLabel: scopeLabel(row),
    };
  };
  const unitInUse = (id: number) =>
    variants.some(
      (variant) =>
        variant.baseUnitId === id || variant.sellingUnits.some((unit) => unit.unitId === id),
    ) ||
    prices.some((price) => price.unitId === id) ||
    policy.historicalUnitIds?.includes(id) === true;

  // TODO: CAT-UI-001 - Replace this temporary adapter with the approved /api/v1 catalog operation after API, authorization and persistence approval.
  const readers = {
    // TODO: UNIT-UI-001 - Replace this temporary adapter with the approved /api/v1 unit operation after API, authorization and persistence approval.
    units: validated(catalogManagementQueries.units, (q) => {
      const rows = units
        .filter(
          (row) =>
            (q.maxDecimals === undefined || row.maxDecimals === Number(q.maxDecimals)) &&
            matches(q.search, row, row.label, row.code),
        )
        .map((row) => ({ ...row }));
      return ok(
        paginate(
          sort(
            rows,
            (row) => (q.sortBy === "label" ? label(row, row.label) : row[q.sortBy]),
            q.sortOrder === "desc",
          ),
          q.page,
          q.pageSize,
        ),
      );
    }),
    // TODO: PRICE-UI-001 - Replace this temporary adapter with the approved /api/v1 product price operation after API, authorization and persistence approval.
    prices: validated(catalogManagementQueries.prices, (q) => {
      const rows = prices
        .filter(
          (row) =>
            (q.variantId === undefined || row.variantId === q.variantId) &&
            (q.scope === undefined || (q.scope === "list") === (row.customerId === null)),
        )
        .map(priceDetail)
        .filter((row) =>
          matches(
            q.search,
            { titleFa: null, titleEn: null },
            row.variantLabel,
            row.sku,
            row.unitLabel,
            row.scopeLabel,
            row.amount,
          ),
        );
      return ok(
        paginate(
          sort(
            rows,
            (row) => {
              switch (q.sortBy) {
                case "amount":
                  return BigInt(row.amount);
                case "variant":
                  return row.variantLabel;
                case "unit":
                  return row.unitLabel;
                case "scope":
                  return row.scopeLabel;
                case "id":
                  return row.id;
              }
            },
            q.sortOrder === "desc",
          ),
          q.page,
          q.pageSize,
        ),
      );
    }),
    categories: validated(catalogManagementQueries.categories, (q) => {
      const rows = categories
        .filter(
          (row) =>
            (q.categoryId === undefined || row.id === q.categoryId) &&
            (q.parent === undefined || row.parentId === (q.parent === "root" ? null : q.parent)) &&
            matches(q.search, row, row.label, row.code),
        )
        .map(categoryDetail);
      return ok(
        paginate(
          sort(
            rows,
            (row) => (q.sortBy === "label" ? label(row, row.label) : row[q.sortBy]),
            q.sortOrder === "desc",
          ),
          q.page,
          q.pageSize,
        ),
      );
    }),
    products: validated(catalogManagementQueries.products, (q) => {
      const rows = products
        .filter(
          (row) =>
            (q.categoryId === undefined ||
              (q.categoryScope === "descendants"
                ? ancestors(row.categoryId).some(({ id }) => id === q.categoryId)
                : row.categoryId === q.categoryId)) &&
            (q.active === undefined || row.active === (q.active === "true")) &&
            (q.published === undefined || row.published === (q.published === "true")) &&
            matches(q.search, row, row.name),
        )
        .map((row) => {
          const { id, revision, categoryId, categoryLabel, name, active, published, thumbnail } =
            productDetail(row);
          return {
            id,
            revision,
            categoryId,
            categoryLabel,
            name,
            active,
            published,
            thumbnail,
            ...titles(row),
          };
        });
      return ok(
        paginate(
          sort(
            rows,
            (row) =>
              q.sortBy === "category"
                ? row.categoryLabel
                : q.sortBy === "name"
                  ? label(row, row.name)
                  : Number(row[q.sortBy]),
            q.sortOrder === "desc",
          ),
          q.page,
          q.pageSize,
        ),
      );
    }),
    variants: validated(catalogManagementQueries.variants, (q) => {
      const rows = variants
        .filter(
          (row) =>
            (q.productId === undefined || row.productId === q.productId) &&
            (q.baseUnitId === undefined || row.baseUnitId === q.baseUnitId) &&
            (q.active === undefined || row.active === (q.active === "true")) &&
            matches(q.search, row, row.name, row.sku, row.barcode ?? ""),
        )
        .map((row) => {
          const {
            id,
            revision,
            productId,
            productLabel,
            sku,
            barcode,
            name,
            active,
            baseUnitId,
            baseUnitLabel,
          } = variantDetail(row);
          return {
            id,
            revision,
            productId,
            productLabel,
            sku,
            barcode,
            name,
            active,
            baseUnitId,
            baseUnitLabel,
            ...titles(row),
          };
        });
      return ok(
        paginate(
          sort(
            rows,
            (row) =>
              q.sortBy === "product"
                ? row.productLabel
                : q.sortBy === "name"
                  ? label(row, row.name)
                  : q.sortBy === "active"
                    ? Number(row.active)
                    : row[q.sortBy],
            q.sortOrder === "desc",
          ),
          q.page,
          q.pageSize,
        ),
      );
    }),
  };
  const isCompatible = (baseUnitId: number, unitId: number) =>
    unitId === baseUnitId || compatibleUnits[baseUnitId]?.includes(unitId) === true;
  const compatible = (input: { baseUnitId: number; sellingUnits: { unitId: number }[] }) =>
    input.sellingUnits.every(
      ({ unitId }) =>
        units.some(({ id }) => id === unitId) && isCompatible(input.baseUnitId, unitId),
    );

  // TODO: CAT-UI-001 - Replace this temporary adapter with the approved /api/v1 catalog operation after API, authorization and persistence approval.
  const handlers: Record<
    CatalogManagementCommand,
    (input: unknown) => CatalogManagementResult<{ id: number }>
  > = {
    // TODO: UNIT-UI-001 - Replace this temporary adapter with the approved /api/v1 unit operation after API, authorization and persistence approval.
    createUnit: validated(commands.createUnit, (q) => {
      if (units.some(({ code }) => code === q.code))
        return failure("conflict", "code", "duplicate_unit_code");
      const id = nextUnitId++;
      units.push({ ...q, ...titles(q), id, revision: 0 });
      return ok({ id });
    }),
    editUnit: validated(commands.editUnit, (q) => {
      const row = units.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      if (row.maxDecimals !== q.maxDecimals && unitInUse(row.id))
        return failure("blocked", "maxDecimals", "unit_in_use");
      Object.assign(row, titles(q, row), {
        label: q.label,
        maxDecimals: q.maxDecimals,
        revision: row.revision + 1,
      });
      return ok({ id: row.id });
    }),
    removeUnit: validated(commands.removeUnit, (q) => {
      const index = units.findIndex(({ id }) => id === q.id);
      const error = checkRevision(units[index], q.expectedRevision);
      if (error) return error;
      if (unitInUse(q.id)) return failure("blocked", "id", "unit_in_use");
      units.splice(index, 1);
      return ok({ id: q.id });
    }),
    // TODO: PRICE-UI-001 - Replace this temporary adapter with the approved /api/v1 product price operation after API, authorization and persistence approval.
    createPrice: validated(commands.createPrice, (q) => {
      const variant = variants.find(({ id }) => id === q.variantId);
      if (!variant) return failure("missing", "variantId");
      if (
        !units.some(({ id }) => id === q.unitId) ||
        (variant.baseUnitId !== q.unitId &&
          !variant.sellingUnits.some(({ unitId }) => unitId === q.unitId))
      )
        return failure("invalid", "unitId", "price_unit_incompatible");
      if (q.customerId !== null && !customers.some(({ id }) => id === q.customerId))
        return failure("missing", "customerId");
      if (q.priceListId !== null && !priceLists.some(({ id }) => id === q.priceListId))
        return failure("missing", "priceListId");
      if (
        prices.some(
          (row) =>
            row.variantId === q.variantId &&
            row.unitId === q.unitId &&
            row.priceListId === q.priceListId &&
            row.customerId === q.customerId,
        )
      )
        return failure("conflict", "scope", "duplicate_price_scope");
      const scope =
        q.priceListId !== null
          ? { customerId: null, priceListId: q.priceListId }
          : q.customerId !== null
            ? { customerId: q.customerId, priceListId: null }
            : null;
      if (!scope) return failure("invalid", "scope");
      const id = nextPriceId++;
      prices.push({ ...q, ...scope, id, revision: 0 });
      return ok({ id });
    }),
    editPrice: validated(commands.editPrice, (q) => {
      const row = prices.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      Object.assign(row, { amount: q.amount, revision: row.revision + 1 });
      return ok({ id: row.id });
    }),
    removePrice: validated(commands.removePrice, (q) => {
      const index = prices.findIndex(({ id }) => id === q.id);
      const error = checkRevision(prices[index], q.expectedRevision);
      if (error) return error;
      prices.splice(index, 1);
      return ok({ id: q.id });
    }),
    createCategory: validated(commands.createCategory, (q) => {
      if (categories.some(({ code }) => code === q.code))
        return failure("conflict", "code", "duplicate");
      if (q.parentId !== null && !categories.some(({ id }) => id === q.parentId))
        return failure("missing", "parentId");
      const id = nextId(categories);
      categories.push({ ...q, ...titles(q), id, revision: 0 });
      return ok({ id });
    }),
    editCategory: validated(commands.editCategory, (q) => {
      const row = categories.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      Object.assign(row, titles(q, row), { label: q.label, revision: row.revision + 1 });
      return ok({ id: row.id });
    }),
    moveCategory: validated(commands.moveCategory, (q) => {
      const row = categories.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      if (row.parentId !== q.expectedParentId) return failure("conflict", "parentId");
      if (q.parentId === row.parentId) return ok({ id: row.id });
      const chain = ancestors(q.parentId);
      if (q.parentId !== null && !chain.length) return failure("missing", "parentId");
      if (chain.some(({ id }) => id === q.id))
        return failure("invalid", "parentId", "category_cycle");
      if (policy.blockedCategoryMoveIds?.includes(q.id))
        return failure("blocked", "parentId", "hierarchy_path_limit");
      row.parentId = q.parentId;
      row.revision++;
      return ok({ id: row.id });
    }),
    createProduct: validated(commands.createProduct, (q) => {
      if (!categories.some(({ id }) => id === q.categoryId))
        return failure("missing", "categoryId");
      const id = nextId(products);
      products.push({ ...q, ...titles(q), id, revision: 0, active: true, published: false });
      return ok({ id });
    }),
    editProduct: validated(commands.editProduct, (q) => {
      const row = products.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      if (!categories.some(({ id }) => id === q.categoryId))
        return failure("missing", "categoryId");
      Object.assign(row, titles(q, row), {
        categoryId: q.categoryId,
        name: q.name,
        description: q.description,
        revision: row.revision + 1,
      });
      return ok({ id: row.id });
    }),
    setProductActive: validated(commands.setProductActive, (q) =>
      setFlag(products, q, "active", policy.blockedProductArchiveIds),
    ),
    setProductPublished: validated(commands.setProductPublished, (q) =>
      setFlag(products, q, "published"),
    ),
    createVariant: validated(commands.createVariant, (q) => {
      if (!products.some(({ id }) => id === q.productId)) return failure("missing", "productId");
      if (variants.some(({ sku }) => sku === q.sku)) return failure("conflict", "sku", "duplicate");
      if (!compatible(q)) return failure("invalid", "sellingUnits", "incompatible_unit");
      const id = nextId(variants);
      variants.push({
        ...q,
        ...titles(q),
        id,
        revision: 0,
        active: true,
        barcode: q.barcode ?? null,
      });
      return ok({ id });
    }),
    editVariant: validated(commands.editVariant, (q) => {
      const row = variants.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      const error = checkRevision(row, q.expectedRevision);
      if (error) return error;
      if (!compatible(q)) return failure("invalid", "sellingUnits", "incompatible_unit");
      if (
        prices.some(
          (price) =>
            price.variantId === q.id &&
            price.unitId !== q.baseUnitId &&
            !q.sellingUnits.some(({ unitId }) => unitId === price.unitId),
        )
      )
        return failure("blocked", "sellingUnits", "price_unit_in_use");
      if (
        policy.lockedConversionIds?.includes(row.id) &&
        (row.baseUnitId !== q.baseUnitId ||
          row.sellingUnits.length !== q.sellingUnits.length ||
          q.sellingUnits.some(
            (entry) =>
              !row.sellingUnits.some(
                (old) => old.unitId === entry.unitId && old.baseFactor === entry.baseFactor,
              ),
          ))
      )
        return failure("blocked", "sellingUnits", "history");
      Object.assign(row, titles(q, row), {
        name: q.name,
        baseUnitId: q.baseUnitId,
        sellingUnits: q.sellingUnits,
        barcode: q.barcode === undefined ? row.barcode : q.barcode,
        revision: row.revision + 1,
      });
      return ok({ id: row.id });
    }),
    setVariantActive: validated(commands.setVariantActive, (q) =>
      setFlag(variants, q, "active", policy.blockedVariantArchiveIds),
    ),
  };

  return {
    // Each key selects the paired schema and row projection.
    list: (async (view, input, signal) => {
      signal?.throwIfAborted();
      return readers[view](input);
    }) as CatalogManagementAdapter["list"],
    // TODO: CAT-UI-001 - Replace this temporary adapter with the approved /api/v1 catalog operation after API, authorization and persistence approval.
    async lookup(kind, search, page = 1, signal, compatibleWith) {
      signal?.throwIfAborted();
      const parsed = lookupQuery.safeParse({ search, page: String(page), pageSize: "25" });
      if (!parsed.success)
        return { ok: false, code: "invalid", fields: validationFields(parsed.error) };
      const sources: Record<CatalogLookup, () => CatalogLookupOption[]> = {
        categories: () =>
          categories.map((row) => ({
            id: row.id,
            code: row.code,
            ...titles(row),
            label: categoryLabel(row.id),
            breadcrumb: categoryDetail(row).breadcrumb,
          })),
        products: () =>
          products.map((row) => ({ id: row.id, ...titles(row), label: productLabel(row.id) })),
        units: () =>
          units
            .filter(({ id }) => compatibleWith === undefined || isCompatible(compatibleWith, id))
            .map(({ id, code, maxDecimals, ...row }) => ({
              id,
              code,
              maxDecimals,
              ...titles(row),
              label: unitLabel(id),
            })),
        variants: () =>
          variants.map((row) => ({
            id: row.id,
            code: row.sku,
            ...titles(row),
            label: label(row, row.name),
          })),
        priceLists: () => priceLists.map((row) => ({ ...row, label: label(row, row.label) })),
        customers: () => customers,
      };
      const rows = sources[kind]();
      const options = rows
        .filter((row) => matches(parsed.data.search, row, row.label, row.code ?? ""))
        .map((row) => ({ ...row }));
      return ok(
        paginate(
          sort(options, ({ label: text }) => text),
          page,
          25,
        ),
      );
    },
    category(id) {
      const row = categories.find((category) => category.id === id);
      return row ? ok(categoryDetail(row)) : failure("missing", "id");
    },
    product(id) {
      const row = products.find((p) => p.id === id);
      return row ? ok(productDetail(row)) : failure("missing", "id");
    },
    variant(id) {
      const row = variants.find((v) => v.id === id);
      return row ? ok(structuredClone(variantDetail(row))) : failure("missing", "id");
    },
    unit(id) {
      const row = units.find((unit) => unit.id === id);
      if (!row) return failure("missing", "unitId");
      return ok({
        id,
        code: row.code,
        label: unitLabel(id),
        maxDecimals: row.maxDecimals,
        ...titles(row),
      });
    },
    execute: (operation, input) =>
      Object.hasOwn(handlers, operation)
        ? handlers[operation](input)
        : failure("invalid", "operation"),
  };
}

function setFlag<K extends "active" | "published">(
  rows: ({ id: number; revision: number } & Record<K, boolean>)[],
  input: { id: number; expectedRevision: number; value: boolean },
  field: K,
  blocked?: readonly number[],
) {
  const row = rows.find(({ id }) => id === input.id);
  if (!row) return failure("missing", "id");
  const error = checkRevision(row, input.expectedRevision);
  if (error) return error;
  if (!input.value && blocked?.includes(row.id))
    return failure("blocked", field, "stock_or_allocation");
  const flags: Record<K, boolean> = row;
  flags[field] = input.value;
  row.revision++;
  return ok({ id: row.id });
}
