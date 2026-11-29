import "server-only";

import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rmdir,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type { OrderCatalog, OrderState } from "@/application/interfaces/order-repository";
import type { CatalogCategory } from "@/application/dto/catalog";

const collections = {
  orders: "orders",
  items: "order-items",
  revisions: "order-revisions",
  history: "order-status-history",
  acceptances: "order-acceptances",
  invoices: "invoices",
  allocations: "seller-allocations",
  movements: "inventory-movements",
  audit: "audit-logs",
} as const satisfies Record<keyof OrderState, string>;
const filePath = (root: string, name: string) => join(root, name + ".json");
const snapshotPattern = /^r-[0-9]{10}$/;

/** Parses one UTF-8 collection from the selected seed or committed snapshot directory. */
async function readJson<T>(root: string, name: string): Promise<T> {
  return JSON.parse(await readFile(filePath(root, name), "utf8")) as T;
}

function missing(error: unknown) {
  return !!error && typeof error === "object" && "code" in error && error.code === "ENOENT";
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads immutable seed data and publishes complete versioned order snapshots to a separate runtime directory. */
export class JsonOrderStore {
  constructor(
    readonly runtimeRoot: string,
    private readonly seedRoot = join(process.cwd(), "data", "mock"),
  ) {}

  /** Loads the synthetic category hierarchy independently of the product collection. */
  readCategories() {
    return readJson<CatalogCategory[]>(this.seedRoot, "product-categories");
  }

  /** Loads current seed references for customer selection, order pricing and stock eligibility. */
  async readCatalog(): Promise<OrderCatalog> {
    const [customers, products, variants, units, prices, batches, policy] = await Promise.all([
      readJson<OrderCatalog["customers"]>(this.seedRoot, "customers"),
      readJson<OrderCatalog["products"]>(this.seedRoot, "products"),
      readJson<OrderCatalog["variants"]>(this.seedRoot, "product-variants"),
      readJson<OrderCatalog["units"]>(this.seedRoot, "units"),
      readJson<OrderCatalog["prices"]>(this.seedRoot, "product-prices"),
      readJson<OrderCatalog["batches"]>(this.seedRoot, "inventory-batches"),
      readJson<OrderCatalog["policy"]>(this.seedRoot, "pricing-policy"),
    ]);
    return { customers, products, variants, units, prices, batches, policy };
  }

  /** Reads the newest committed snapshot or the seed when no version has been published. */
  async readState() {
    let names: string[];
    try {
      names = await readdir(this.runtimeRoot);
    } catch (error) {
      if (!missing(error)) throw error;
      names = [];
    }
    const latest = names
      .filter((name) => snapshotPattern.test(name))
      .sort()
      .at(-1);
    const root = latest ? join(this.runtimeRoot, latest) : this.seedRoot;
    const values = await Promise.all(
      Object.entries(collections).map(async ([key, name]) => {
        const rows = await readJson<unknown>(root, name);
        if (!Array.isArray(rows)) throw new Error("Invalid order collection: " + name);
        return [key, rows] as const;
      }),
    );
    return {
      version: latest ? Number(latest.slice(2)) : 0,
      state: Object.fromEntries(values) as OrderState,
    };
  }

  /**
   * Writes every collection into a staging directory and atomically renames it into the next version.
   * @param version - Version the transaction read before it started.
   * @param state - Complete snapshot to publish.
   * @returns True after publication or false if another writer won that version.
   * @remarks Staging files are cleaned after failure or a conflicting publication.
   */
  async publish(version: number, state: OrderState) {
    const next = "r-" + String(version + 1).padStart(10, "0");
    if (!snapshotPattern.test(next)) throw new Error("Order snapshot version exhausted.");
    await mkdir(this.runtimeRoot, { recursive: true });
    const staged = await mkdtemp(join(this.runtimeRoot, ".pending-"));
    const destination = join(this.runtimeRoot, next);
    let committed = false;
    try {
      // Wait for every write before publishing or cleaning up the staging directory.
      const writes = await Promise.allSettled(
        (Object.keys(collections) as (keyof OrderState)[]).map((key) =>
          writeFile(
            filePath(staged, collections[key]),
            JSON.stringify(state[key], null, 2) + "\n",
            { flag: "wx", flush: true },
          ),
        ),
      );
      const failed = writes.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;

      try {
        // A committed directory is nonempty and immutable. Competing publishers cannot replace it.
        await rename(staged, destination);
        committed = true;
        return true;
      } catch (error) {
        try {
          if ((await stat(destination)).isDirectory()) return false;
        } catch (lookupError) {
          if (!missing(lookupError)) throw lookupError;
        }
        throw error;
      }
    } finally {
      if (!committed) {
        await Promise.all(
          Object.values(collections).map(async (name) => {
            try {
              await unlink(filePath(staged, name));
            } catch (error) {
              if (!missing(error)) throw error;
            }
          }),
        );
        await rmdir(staged);
      }
    }
  }
}
