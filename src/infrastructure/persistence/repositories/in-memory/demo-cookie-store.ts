import "server-only";

import { cookies } from "next/headers";
import { demoSample } from "@/application/dto/demo";
import { demoLabelSchema } from "@/application/validation/demo";
import { DemoItemNotFoundError } from "@/domain/errors/demo-item-not-found";
import {
  createDemoItemSnapshot,
  type DemoItemSnapshot,
} from "@/infrastructure/persistence/repositories/in-memory/demo-fixtures";
import type { InMemorySnapshotStore } from "@/infrastructure/persistence/unit-of-work/in-memory-unit-of-work";

const cookieName = "product-flow-demo-label";
const labelLifetimeSeconds = 60 * 60;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Adapts request cookie preferences to the isolated demo snapshot store. */
export class DemoCookieSnapshotStore implements InMemorySnapshotStore<DemoItemSnapshot> {
  /** {@inheritDoc infrastructure/persistence/unit-of-work/in-memory-unit-of-work!InMemorySnapshotStore#read} */
  async read() {
    const jar = await cookies();
    const result = demoLabelSchema.safeParse({ label: jar.get(cookieName)?.value });
    return createDemoItemSnapshot(result.success ? result.data.label : undefined);
  }

  /** {@inheritDoc infrastructure/persistence/unit-of-work/in-memory-unit-of-work!InMemorySnapshotStore#commit} */
  async commit(snapshot: DemoItemSnapshot) {
    const sample = snapshot.get(demoSample.id);
    if (!sample) throw new DemoItemNotFoundError();
    const jar = await cookies();
    jar.set(cookieName, sample.name, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: labelLifetimeSeconds,
    });
  }
}
