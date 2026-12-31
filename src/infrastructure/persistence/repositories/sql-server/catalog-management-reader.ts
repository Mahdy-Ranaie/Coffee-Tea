/** @module catalog-management */
import { Prisma } from "@prisma/client";
import type {
  CatalogLookupOption,
  CatalogManagementDetails,
  CatalogManagementLookupQuery,
  CatalogManagementReadQuery,
  CatalogManagementReadRows,
  CatalogManagementView,
} from "@/application/dto/catalog-management";
import type {
  CatalogManagementReader,
  ManagementPriceScope,
} from "@/application/interfaces/catalog-management-reader";
import type { Locale } from "@/lib/preferences";
import type {
  SupplierDetail,
  SupplierRow,
  SupplierReadQuery,
  SupplierLookupQuery,
  SupplierLookupOption,
} from "@/application/dto/supplier-management";
import type {
  UnitCompatibilityReadQuery,
  UnitCompatibilityRow,
} from "@/application/dto/unit-compatibility";
import type { GridPage, SortOrder } from "@/types/data-grid";
import { gridContains } from "./grid-search";
import {
  sqlLocalizedTitle,
  sqlTitlePairMatches,
  sqlTitleRelevance,
  titleCollations,
} from "./localized-title";

const sql = Prisma.sql;
const empty = Prisma.empty;
type Query = CatalogManagementReadQuery<"categories">;
type PageRequest = Pick<Query, "page" | "pageSize" | "sortOrder" | "search">;
type Projection = { from: Prisma.Sql; id: Prisma.Sql; select: Prisma.Sql };
type Titles = { fa: Prisma.Sql; en: Prisma.Sql };
type ViewQuery<K extends CatalogManagementView> = CatalogManagementReadQuery<K>;
type PriceRead = CatalogManagementReadRows["prices"];
/** Parameterized SQL execution required by the read-only adapter. */
export type CatalogReadSql = {
  /** Executes a projected read with bound values and returns the caller's row type. */
  $queryRaw<T>(query: Prisma.Sql | TemplateStringsArray, ...values: unknown[]): Promise<T>;
};

function where(terms: Prisma.Sql[]) {
  return terms.length ? sql`WHERE ${Prisma.join(terms, " AND ")}` : empty;
}

function direction(order: SortOrder) {
  return order === "desc" ? sql`DESC` : sql`ASC`;
}

/**
 * Prisma-backed management collections with explicit projections and authorized SQL paging.
 * @serviceId cat-read-001
 */
export class SqlServerCatalogManagementReader implements CatalogManagementReader {
  /** Receives the verified pool and a locale only when physical title reads are enabled. */
  constructor(
    private readonly client: CatalogReadSql,
    private readonly titleLocale?: Locale,
    private readonly productLifecycleAvailable = false,
  ) {}

  /** Maintains the projection shape without referencing unavailable legacy columns. */
  private titleFields({ fa, en }: Titles) {
    return this.titleLocale
      ? sql`${fa} AS titleFa, ${en} AS titleEn`
      : sql`CAST(NULL AS nvarchar(160)) AS titleFa, CAST(NULL AS nvarchar(160)) AS titleEn`;
  }

  /** Uses the approved locale collation for display expressions when titles are enabled. */
  private display(titles: Titles, fallback: Prisma.Sql) {
    return this.titleLocale
      ? sql`${sqlLocalizedTitle(this.titleLocale, titles.fa, titles.en, fallback)}
        COLLATE ${titleCollations[this.titleLocale]}`
      : fallback;
  }

  /** Builds one literal search predicate across the allowed projection fields. */
  private search(search: string, columns: Prisma.Sql[], titles: Titles[]) {
    if (!search) return [];
    const pattern = gridContains(search);
    const predicates = columns.map((column) => sql`${column} LIKE ${pattern} ESCAPE '~'`);
    const locale = this.titleLocale;
    if (locale) {
      predicates.push(...titles.map(({ fa, en }) => sqlTitlePairMatches(fa, en, search, locale)));
    }
    return [sql`(${Prisma.join(predicates, " OR ")})`];
  }

  /** Adds Persian-first relevance only to the default ascending display sort. */
  private relevance(search: string, defaultOrder: boolean, titles: Titles[]) {
    return this.titleLocale && search && defaultOrder
      ? sql`${sqlTitleRelevance(
          titles.map(({ fa }) => fa),
          titles.map(({ en }) => en),
          search,
          this.titleLocale,
        )} ASC,`
      : empty;
  }

  /** Reads a bounded page and total with the same authorized predicate. */
  private async page<Row>(
    plan: Projection,
    query: PageRequest,
    terms: Prisma.Sql[],
    sort: Prisma.Sql,
    relevance = empty,
    tieBreakers: Prisma.Sql = sort === plan.id ? empty : sql`, ${plan.id} ASC`,
  ): Promise<GridPage<Row>> {
    const predicate = where(terms);
    const { page, pageSize, sortOrder } = query;
    const [items, totals] = await Promise.all([
      this.client.$queryRaw<Row[]>(sql`
        SELECT ${plan.select} ${plan.from} ${predicate}
        ORDER BY ${relevance} ${sort} ${direction(sortOrder)}
          ${tieBreakers}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`),
      this.client.$queryRaw<{ total: number }[]>(sql`
        SELECT COUNT(*) AS total ${plan.from} ${predicate}`),
    ]);
    const total = totals[0]?.total ?? 0;
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  /** @inheritDoc */
  async unitCompatibilityAvailable(): Promise<boolean> {
    const [row] = await this.client.$queryRaw<{ available: boolean }[]>(sql`
      SELECT CONVERT(bit, CASE WHEN OBJECT_ID(N'dbo.unit_compatibilities',N'U') IS NOT NULL
        AND HAS_PERMS_BY_NAME(N'dbo.unit_compatibilities',N'OBJECT',N'SELECT')=1
        THEN 1 ELSE 0 END) AS available
    `);
    return row?.available === true;
  }

  /** @inheritDoc */
  listUnitCompatibilities(query: UnitCompatibilityReadQuery) {
    const baseTitles = { fa: sql`b.title_fa`, en: sql`b.title_en` };
    const sellingTitles = { fa: sql`s.title_fa`, en: sql`s.title_en` };
    const baseLabel = this.display(baseTitles, sql`b.label`);
    const sellingLabel = this.display(sellingTitles, sql`s.label`);
    const plan = {
      id: sql`uc.base_unit_id`,
      from: sql`FROM dbo.unit_compatibilities uc
        JOIN dbo.units b ON b.id=uc.base_unit_id
        JOIN dbo.units s ON s.id=uc.selling_unit_id`,
      select: sql`uc.base_unit_id AS baseUnitId,b.code AS baseCode,${baseLabel} AS baseLabel,
        uc.selling_unit_id AS sellingUnitId,s.code AS sellingCode,${sellingLabel} AS sellingLabel`,
    };
    const terms = this.search(
      query.search,
      [
        sql`b.code COLLATE Latin1_General_100_CI_AS_SC`,
        sql`s.code COLLATE Latin1_General_100_CI_AS_SC`,
        baseLabel,
        sellingLabel,
      ],
      [baseTitles, sellingTitles],
    );
    if (query.baseUnitId !== undefined) terms.push(sql`uc.base_unit_id = ${query.baseUnitId}`);
    if (query.sellingUnitId !== undefined)
      terms.push(sql`uc.selling_unit_id = ${query.sellingUnitId}`);
    const sorts = { base: baseLabel, selling: sellingLabel };
    return this.page<UnitCompatibilityRow>(
      plan,
      query,
      terms,
      sorts[query.sortBy],
      empty,
      sql`, uc.base_unit_id ASC, uc.selling_unit_id ASC`,
    );
  }

  /** Returns a single projected row with any additional scope requirements applied. */
  private async one<Row>(plan: Projection, id: number, terms: Prisma.Sql[] = []) {
    const [row] = await this.client.$queryRaw<Row[]>(sql`
      SELECT ${plan.select} ${plan.from} ${where([sql`${plan.id} = ${id}`, ...terms])}`);
    return row ?? null;
  }

  /** Supplier titles are physical fields of the new master table, independent of legacy title availability. */
  private supplier() {
    const locale = this.titleLocale ?? "en";
    const titles = { fa: sql`s.title_fa`, en: sql`s.title_en` };
    const display = sql`${sqlLocalizedTitle(locale, titles.fa, titles.en, sql`s.name`)} COLLATE ${titleCollations[locale]}`;
    return {
      locale,
      titles,
      display,
      id: sql`s.id`,
      from: sql`FROM dbo.suppliers s`,
      select: sql`s.id,s.code,s.name,s.contact_name AS contactName,s.phone,s.email,
        s.title_fa AS titleFa,s.title_en AS titleEn,s.active`,
    };
  }

  /** Searches only the allowed projection. Contact search is limited to management, never the active selector. */
  private supplierSearch(search: string, contacts: boolean) {
    if (!search) return [];
    const { titles, locale } = this.supplier();
    const columns = [sql`s.code COLLATE Latin1_General_100_CI_AS_SC`, sql`s.name`];
    if (contacts)
      columns.push(
        sql`s.contact_name`,
        sql`s.phone`,
        sql`s.email COLLATE Latin1_General_100_CI_AS_SC`,
      );
    const pattern = gridContains(search);
    return [
      sql`(${Prisma.join(
        [
          ...columns.map((column) => sql`${column} LIKE ${pattern} ESCAPE '~'`),
          sqlTitlePairMatches(titles.fa, titles.en, search, locale),
        ],
        " OR ",
      )})`,
    ];
  }

  /** @inheritDoc */
  listSuppliers(query: SupplierReadQuery) {
    const plan = this.supplier();
    const terms = this.supplierSearch(query.search, true);
    if (query.active !== undefined) terms.push(sql`s.active = ${query.active === "true"}`);
    const sort = { name: plan.display, code: sql`s.code`, active: sql`s.active`, id: plan.id }[
      query.sortBy
    ];
    const relevance =
      query.search && query.sortBy === "name" && query.sortOrder === "asc"
        ? sql`${sqlTitleRelevance([plan.titles.fa], [plan.titles.en], query.search, plan.locale)} ASC,`
        : empty;
    return this.page<SupplierRow>(plan, query, terms, sort, relevance);
  }

  /** @inheritDoc */
  supplierDetail(id: number) {
    const plan = this.supplier();
    return this.one<SupplierDetail>(
      {
        ...plan,
        select: sql`${plan.select}, CONVERT(varchar(64), HASHBYTES('SHA2_256',
        (SELECT s.id AS id,s.code AS code,s.name AS name,s.contact_name AS contactName,
         s.phone AS phone,s.email AS email,s.title_fa AS titleFa,s.title_en AS titleEn,s.active AS active
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState`,
      },
      id,
    );
  }

  /** @inheritDoc */
  lookupSuppliers(query: SupplierLookupQuery) {
    const plan = this.supplier();
    const terms = [sql`s.active = 1`, ...this.supplierSearch(query.search, false)];
    const relevance =
      query.search && query.sortOrder === "asc"
        ? sql`${sqlTitleRelevance([plan.titles.fa], [plan.titles.en], query.search, plan.locale)} ASC,`
        : empty;
    return this.page<SupplierLookupOption>(
      { ...plan, select: sql`s.id,s.code,${plan.display} AS label` },
      query,
      terms,
      plan.display,
      relevance,
    );
  }

  /** Projects category identity, localized parent and an ancestor path computed in SQL. */
  private category() {
    const titles = { fa: sql`c.title_fa`, en: sql`c.title_en` };
    const parentTitles = { fa: sql`parent.title_fa`, en: sql`parent.title_en` };
    const ancestorTitles = { fa: sql`a.title_fa`, en: sql`a.title_en` };
    const display = this.display(titles, sql`c.label`);
    const breadcrumb = sql`(
      SELECT STRING_AGG(CONVERT(nvarchar(max), ${this.display(ancestorTitles, sql`a.label`)}), N' / ')
        WITHIN GROUP (ORDER BY a.hierarchy_path.GetLevel())
      FROM dbo.product_categories a WHERE c.hierarchy_path.IsDescendantOf(a.hierarchy_path) = 1)`;
    return {
      titles,
      display,
      breadcrumb,
      id: sql`c.id`,
      from: sql`FROM dbo.product_categories c LEFT JOIN dbo.product_categories parent ON parent.id = c.parent_id`,
      select: sql`c.id, c.code, c.label, c.parent_id AS parentId, ${this.titleFields(titles)},
        ${this.display(parentTitles, sql`parent.label`)} AS parentLabel, ${breadcrumb} AS breadcrumb`,
    };
  }

  /** Projects product metadata with a category label and leaves description to detail. */
  private product() {
    const titles = { fa: sql`p.title_fa`, en: sql`p.title_en` };
    const categoryTitles = { fa: sql`c.title_fa`, en: sql`c.title_en` };
    const display = this.display(titles, sql`p.name`);
    const category = this.display(categoryTitles, sql`c.label`);
    return {
      titles,
      categoryTitles,
      display,
      category,
      id: sql`p.id`,
      from: sql`FROM dbo.products p JOIN dbo.product_categories c ON c.id = p.category_id`,
      select: sql`p.id, p.name, p.active, p.published, p.category_id AS categoryId,
        ${category} AS categoryLabel, ${this.titleFields(titles)}${this.productLifecycleAvailable ? sql`, CONVERT(bit, CASE WHEN p.deleted_at IS NOT NULL AND p.deleted_by IS NOT NULL THEN 1 ELSE 0 END) AS lifecycleArchived` : Prisma.empty}`,
    };
  }

  /** Projects variant metadata with its product and base unit labels. */
  private variant() {
    const titles = { fa: sql`v.title_fa`, en: sql`v.title_en` };
    const productTitles = { fa: sql`p.title_fa`, en: sql`p.title_en` };
    const unitTitles = { fa: sql`u.title_fa`, en: sql`u.title_en` };
    const display = this.display(titles, sql`v.name`);
    const product = this.display(productTitles, sql`p.name`);
    const unit = this.display(unitTitles, sql`u.label`);
    return {
      titles,
      productTitles,
      unitTitles,
      display,
      product,
      unit,
      id: sql`v.id`,
      from: sql`FROM dbo.product_variants v JOIN dbo.products p ON p.id = v.product_id
        JOIN dbo.units u ON u.id = v.base_unit_id`,
      select: sql`v.id, v.name, v.sku, v.barcode, v.active, v.product_id AS productId,
        ${product} AS productLabel, v.base_unit_id AS baseUnitId, ${unit} AS baseUnitLabel,
        ${this.titleFields(titles)}`,
    };
  }

  /** Projects unit metadata shared by the grid and selector. */
  private unit() {
    const titles = { fa: sql`u.title_fa`, en: sql`u.title_en` };
    return {
      titles,
      display: this.display(titles, sql`u.label`),
      id: sql`u.id`,
      from: sql`FROM dbo.units u`,
      select: sql`u.id, u.code, u.label, u.max_decimals AS maxDecimals, ${this.titleFields(titles)}`,
    };
  }

  /** Restricts price scope before counting or paging and joins only allowed reference types. */
  private price(scope: ManagementPriceScope) {
    const variantTitles = { fa: sql`v.title_fa`, en: sql`v.title_en` };
    const unitTitles = { fa: sql`u.title_fa`, en: sql`u.title_en` };
    const listTitles = { fa: sql`pl.title_fa`, en: sql`pl.title_en` };
    const variantLabel = this.display(variantTitles, sql`v.name`);
    const unitLabel = this.display(unitTitles, sql`u.label`);
    const listLabel = this.display(listTitles, sql`pl.code`);
    const customerLabel = sql`COALESCE(NULLIF(c.business_name, N''), c.name)`;
    const scopeLabel =
      scope === "list"
        ? listLabel
        : scope === "customer"
          ? customerLabel
          : sql`COALESCE(${listLabel} COLLATE DATABASE_DEFAULT, ${customerLabel} COLLATE DATABASE_DEFAULT)`;
    const listOnly = sql`pp.price_list_id IS NOT NULL AND pp.customer_id IS NULL`;
    const customerOnly = sql`pp.customer_id IS NOT NULL AND pp.price_list_id IS NULL`;
    return {
      variantLabel,
      unitLabel,
      scopeLabel,
      id: sql`pp.id`,
      terms: [
        scope === "list"
          ? listOnly
          : scope === "customer"
            ? customerOnly
            : sql`((${listOnly}) OR (${customerOnly}))`,
      ],
      searchColumns: [
        sql`v.sku`,
        sql`v.name`,
        sql`u.label`,
        sql`u.code`,
        sql`CONVERT(varchar(20), pp.amount)`,
        ...(scope === "customer" ? [] : [sql`pl.code`]),
        ...(scope === "list" ? [] : [sql`c.name`, sql`c.business_name`, sql`c.code`]),
      ],
      titles:
        scope === "customer"
          ? [variantTitles, unitTitles]
          : [variantTitles, unitTitles, listTitles],
      from: sql`FROM dbo.product_prices pp JOIN dbo.product_variants v ON v.id = pp.variant_id
        JOIN dbo.units u ON u.id = pp.unit_id
        ${scope === "customer" ? empty : sql`LEFT JOIN dbo.price_lists pl ON pl.id = pp.price_list_id`}
        ${scope === "list" ? empty : sql`LEFT JOIN dbo.customers c ON c.id = pp.customer_id`}`,
      select: sql`pp.id, pp.variant_id AS variantId, pp.unit_id AS unitId,
        pp.price_list_id AS priceListId, pp.customer_id AS customerId,
        CONVERT(varchar(20), pp.amount) AS amount, v.sku,
        ${variantLabel} AS variantLabel, ${unitLabel} AS unitLabel, ${scopeLabel} AS scopeLabel`,
    };
  }

  /** @inheritDoc */
  readonly list = {
    categories: (query: ViewQuery<"categories">) => {
      const plan = this.category();
      const sortable = { label: plan.display, code: sql`c.code`, id: plan.id };
      const terms = this.search(query.search, [sql`c.code`, sql`c.label`], [plan.titles]);
      if (query.categoryId) terms.push(sql`c.id = ${query.categoryId}`);
      if (query.parent === "root") terms.push(sql`c.parent_id IS NULL`);
      else if (query.parent) terms.push(sql`c.parent_id = ${query.parent}`);
      return this.page<CatalogManagementReadRows["categories"]>(
        plan,
        query,
        terms,
        sortable[query.sortBy],
        this.relevance(query.search, query.sortBy === "label" && query.sortOrder === "asc", [
          plan.titles,
        ]),
      );
    },
    products: (query: ViewQuery<"products">) => {
      const plan = this.product();
      const sortable = {
        name: plan.display,
        category: plan.category,
        active: sql`p.active`,
        published: sql`p.published`,
        id: plan.id,
      };
      const terms = this.search(
        query.search,
        [sql`p.name`, sql`c.label`, sql`c.code`],
        [plan.titles, plan.categoryTitles],
      );
      if (query.categoryId)
        terms.push(
          query.categoryScope === "descendants"
            ? sql`EXISTS (SELECT 1 FROM dbo.product_categories root WHERE root.id = ${query.categoryId}
            AND c.hierarchy_path.IsDescendantOf(root.hierarchy_path) = 1)`
            : sql`p.category_id = ${query.categoryId}`,
        );
      if (query.active !== undefined) terms.push(sql`p.active = ${query.active === "true"}`);
      if (query.published !== undefined)
        terms.push(sql`p.published = ${query.published === "true"}`);
      return this.page<CatalogManagementReadRows["products"]>(
        plan,
        query,
        terms,
        sortable[query.sortBy],
        this.relevance(query.search, query.sortBy === "name" && query.sortOrder === "asc", [
          plan.titles,
          plan.categoryTitles,
        ]),
      );
    },
    variants: (query: ViewQuery<"variants">) => {
      const plan = this.variant();
      const sortable = {
        name: plan.display,
        sku: sql`v.sku`,
        product: plan.product,
        active: sql`v.active`,
        id: plan.id,
      };
      const terms = this.search(
        query.search,
        [sql`v.name`, sql`v.sku`, sql`v.barcode`, sql`p.name`],
        [plan.titles, plan.productTitles],
      );
      if (query.productId) terms.push(sql`v.product_id = ${query.productId}`);
      if (query.baseUnitId) terms.push(sql`v.base_unit_id = ${query.baseUnitId}`);
      if (query.active !== undefined) terms.push(sql`v.active = ${query.active === "true"}`);
      return this.page<CatalogManagementReadRows["variants"]>(
        plan,
        query,
        terms,
        sortable[query.sortBy],
        this.relevance(query.search, query.sortBy === "name" && query.sortOrder === "asc", [
          plan.titles,
          plan.productTitles,
        ]),
      );
    },
    units: (query: ViewQuery<"units">) => {
      const plan = this.unit();
      const sortable = {
        label: plan.display,
        code: sql`u.code`,
        maxDecimals: sql`u.max_decimals`,
        id: plan.id,
      };
      const terms = this.search(query.search, [sql`u.code`, sql`u.label`], [plan.titles]);
      if (query.maxDecimals !== undefined)
        terms.push(sql`u.max_decimals = ${Number(query.maxDecimals)}`);
      return this.page<CatalogManagementReadRows["units"]>(
        plan,
        query,
        terms,
        sortable[query.sortBy],
        this.relevance(query.search, query.sortBy === "label" && query.sortOrder === "asc", [
          plan.titles,
        ]),
      );
    },
    prices: (query: ViewQuery<"prices">, scope: ManagementPriceScope) => {
      const plan = this.price(scope);
      const sortable = {
        variant: plan.variantLabel,
        unit: plan.unitLabel,
        scope: plan.scopeLabel,
        amount: sql`pp.amount`,
        id: plan.id,
      };
      const terms = [...plan.terms, ...this.search(query.search, plan.searchColumns, plan.titles)];
      if (query.variantId) terms.push(sql`pp.variant_id = ${query.variantId}`);
      if (query.scope)
        terms.push(
          query.scope === "list" ? sql`pp.customer_id IS NULL` : sql`pp.price_list_id IS NULL`,
        );
      return this.page<PriceRead>(
        plan,
        query,
        terms,
        sortable[query.sortBy],
        this.relevance(
          query.search,
          query.sortBy === "variant" && query.sortOrder === "asc",
          plan.titles,
        ),
      );
    },
  } satisfies CatalogManagementReader["list"];

  /** @inheritDoc */
  readonly detail = {
    categories: (id: number) => {
      const plan = this.category();
      return this.one<CatalogManagementDetails["categories"]>(
        {
          ...plan,
          select: sql`${plan.select}, CONVERT(varchar(64), HASHBYTES('SHA2_256',
          (SELECT c.id AS id,c.code AS code,c.label AS label,c.parent_id AS parentId,
            c.hierarchy_path.ToString() AS path,CAST(0 AS bit) AS titleCapability
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState`,
        },
        id,
      );
    },
    products: (id: number) => {
      const plan = this.product();
      return this.one<CatalogManagementDetails["products"]>(
        {
          ...plan,
          select: sql`${plan.select}, p.description, CONVERT(varchar(64), HASHBYTES('SHA2_256',
          (SELECT p.id AS id,p.category_id AS categoryId,p.name AS name,p.description AS description,p.active AS active,p.published AS published
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState${
             this.productLifecycleAvailable
               ? sql`, CONVERT(varchar(64), HASHBYTES('SHA2_256',
          (SELECT p.id AS id,p.category_id AS categoryId,p.name AS name,p.description AS description,p.active AS active,p.published AS published,p.deleted_at AS deletedAt,p.deleted_by AS deletedBy
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS lifecycleExpectedState`
               : Prisma.empty
           }`,
        },
        id,
      );
    },
    variants: async (id: number) => {
      const plan = this.variant();
      const { display } = this.unit();
      const variant = await this.one<
        Omit<CatalogManagementDetails["variants"], "sellingUnits"> & {
          sellingUnitsJson: string | null;
        }
      >(
        {
          ...plan,
          select: sql`${plan.select},
          CONVERT(varchar(64), HASHBYTES('SHA2_256',
            (SELECT v.id AS id,v.product_id AS productId,v.sku AS sku,v.name AS name,v.barcode AS barcode,v.active AS active,v.base_unit_id AS baseUnitId,
              JSON_QUERY((SELECT vu.unit_id AS unitId,vu.base_factor AS baseFactor FROM dbo.variant_units vu WITH (HOLDLOCK) WHERE vu.variant_id=v.id ORDER BY vu.unit_id FOR JSON PATH, INCLUDE_NULL_VALUES)) AS sellingUnits
             FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState,
          (SELECT vu.unit_id AS unitId,vu.base_factor AS baseFactor,${display} AS label
            FROM dbo.variant_units vu WITH (HOLDLOCK) JOIN dbo.units u ON u.id=vu.unit_id
            WHERE vu.variant_id=v.id ORDER BY vu.id FOR JSON PATH, INCLUDE_NULL_VALUES) AS sellingUnitsJson`,
        },
        id,
      );
      if (!variant) return null;
      const { sellingUnitsJson, ...metadata } = variant;
      return {
        ...metadata,
        sellingUnits: JSON.parse(
          sellingUnitsJson ?? "[]",
        ) as CatalogManagementDetails["variants"]["sellingUnits"],
      };
    },
    units: (id: number) => {
      const plan = this.unit();
      return this.one<CatalogManagementDetails["units"]>(
        {
          ...plan,
          select: sql`${plan.select}, CONVERT(varchar(64), HASHBYTES('SHA2_256',
          (SELECT u.id AS id,u.code AS code,u.label AS label,u.max_decimals AS maxDecimals
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState`,
        },
        id,
      );
    },
    prices: (id: number, scope: ManagementPriceScope) => {
      const plan = this.price(scope);
      return this.one<CatalogManagementDetails["prices"]>(
        {
          ...plan,
          select: sql`${plan.select}, CONVERT(varchar(64), HASHBYTES('SHA2_256',
          (SELECT pp.id AS id,pp.variant_id AS variantId,pp.unit_id AS unitId,
           pp.price_list_id AS priceListId,pp.customer_id AS customerId,CONVERT(varchar(20),pp.amount) AS amount
           FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES)),2) AS expectedState`,
        },
        id,
        plan.terms,
      );
    },
  } satisfies CatalogManagementReader["detail"];

  /** @inheritDoc */
  lookup(query: CatalogManagementLookupQuery) {
    if (query.kind === "priceLists") {
      const titles = { fa: sql`pl.title_fa`, en: sql`pl.title_en` };
      const display = this.display(titles, sql`pl.code`);
      return this.page<CatalogLookupOption>(
        {
          id: sql`pl.id`,
          from: sql`FROM dbo.price_lists pl`,
          select: sql`pl.id, pl.code, ${display} AS label, ${this.titleFields(titles)}`,
        },
        query,
        this.search(query.search, [sql`pl.code`], [titles]),
        display,
        this.relevance(query.search, query.sortOrder === "asc", [titles]),
      );
    }
    if (query.kind === "customers") {
      const display = sql`COALESCE(NULLIF(c.business_name, N''), c.name)`;
      return this.page<CatalogLookupOption>(
        {
          id: sql`c.id`,
          from: sql`FROM dbo.customers c`,
          select: sql`c.id, c.code, ${display} AS label`,
        },
        query,
        this.search(query.search, [sql`c.code`, sql`c.name`, sql`c.business_name`], []),
        display,
      );
    }
    const plans = {
      categories: () => {
        const plan = this.category();
        return {
          ...plan,
          select: sql`c.id, c.code, ${plan.display} AS label, ${plan.breadcrumb} AS breadcrumb,
          ${this.titleFields(plan.titles)}`,
          columns: [sql`c.code`, sql`c.label`],
        };
      },
      products: () => {
        const plan = this.product();
        return {
          ...plan,
          select: sql`p.id, ${plan.display} AS label, ${this.titleFields(plan.titles)}`,
          columns: [sql`p.name`],
        };
      },
      variants: () => {
        const plan = this.variant();
        return {
          ...plan,
          select: sql`v.id, v.sku AS code, ${plan.display} AS label,
          ${this.titleFields(plan.titles)}`,
          columns: [sql`v.name`, sql`v.sku`, sql`v.barcode`],
        };
      },
      units: () => {
        const plan = this.unit();
        return {
          ...plan,
          select: sql`u.id, u.code, ${plan.display} AS label, u.max_decimals AS maxDecimals,
          ${this.titleFields(plan.titles)}`,
          columns: [sql`u.code`, sql`u.label`],
        };
      },
    };
    const plan = plans[query.kind]();
    return this.page<CatalogLookupOption>(
      plan,
      query,
      this.search(query.search, plan.columns, [plan.titles]),
      plan.display,
      this.relevance(query.search, query.sortOrder === "asc", [plan.titles]),
    );
  }
}
