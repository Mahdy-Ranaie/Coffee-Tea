import "server-only";

import { demoSample } from "@/application/dto/demo";
import type { DemoItem } from "@/domain/entities/demo-item";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const names = ["House Blend", "Darjeeling", "Espresso", "Jasmine", "Decaf", "Sencha"];
const rows = Array.from({ length: 124 }, (_, index): DemoItem => {
  const id = index + 1;
  return Object.freeze({
    id,
    code: id === demoSample.id ? demoSample.code : `PF-${String(id).padStart(3, "0")}`,
    name: names[index % names.length],
    category: index % 2 === 0 ? "coffee" : "tea",
    status: index % 3 === 0 ? "unavailable" : "available",
    createdOn: new Date(Date.UTC(2026, 0, 1 + index, 12)).toISOString(),
  });
});

/** Map of immutable demo catalog records keyed by their fixture identifiers. */
export type DemoItemSnapshot = Map<number, DemoItem>;

/** Creates an isolated demo snapshot with the supplied label on the editable sample. */
export function createDemoItemSnapshot(label?: string): DemoItemSnapshot {
  const snapshot: DemoItemSnapshot = new Map(rows.map((row) => [row.id, row]));
  const sample = snapshot.get(demoSample.id);
  if (sample && label !== undefined)
    snapshot.set(sample.id, Object.freeze({ ...sample, name: label }));
  return snapshot;
}
