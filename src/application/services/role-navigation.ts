import type { AuthorizationAction } from "./authorization-actions";
import { navigationCatalog, type NavigationArea } from "./navigation-catalog";

/** Candidate selected from active compatible roles, or a structural group in the same area. */
export type NavigationCandidate = {
  id: number;
  code: string;
  area: string;
  kind: string;
  parentId: number | null;
  action: string | null;
  routeKey: string | null;
  sortOrder: number;
};

/** Validated navigation group or link. Contextual actions are rendered at their own feature boundary. */
export type NavigationItem = {
  code: string;
  href: string | null;
  children: NavigationItem[];
};

/** Deduplicates role-derived entries and prunes empty or invalid groups before rendering. */
export function resolveRoleNavigation(
  candidates: readonly NavigationCandidate[],
  area: NavigationArea,
  actions: ReadonlySet<AuthorizationAction>,
): NavigationItem[] {
  const known = new Map<number, NavigationCandidate>();
  const codes = new Map<string, number>();
  for (const row of candidates) {
    if (row.area !== area || !Object.hasOwn(navigationCatalog, row.code)) continue;
    const binding = navigationCatalog[row.code];
    if (
      binding.area !== area ||
      row.kind !== binding.kind ||
      row.kind === "ACTION" ||
      row.action !== binding.action ||
      row.routeKey !== (binding.route === null ? null : row.code) ||
      (binding.action !== null && !actions.has(binding.action))
    )
      continue;
    const duplicate = known.get(row.id);
    if (duplicate) {
      if (
        duplicate.code !== row.code ||
        duplicate.parentId !== row.parentId ||
        duplicate.sortOrder !== row.sortOrder
      )
        return [];
      continue;
    }
    if (codes.has(row.code)) return [];
    known.set(row.id, row);
    codes.set(row.code, row.id);
  }

  const children = new Map<number | null, NavigationCandidate[]>();
  for (const row of known.values()) {
    const parent = row.parentId === null ? undefined : known.get(row.parentId);
    const binding = navigationCatalog[row.code];
    if (
      row.parentId === null
        ? binding.parent !== null
        : parent?.kind !== "GROUP" || parent.code !== binding.parent
    )
      continue;
    const siblings = children.get(row.parentId) ?? [];
    siblings.push(row);
    children.set(row.parentId, siblings);
  }
  const tree = (parent: number | null): NavigationItem[] =>
    (children.get(parent) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .flatMap(({ id, code, kind }) => {
        const items = tree(id);
        return kind === "MENU" || items.length
          ? [{ code, href: navigationCatalog[code].route, children: items }]
          : [];
      });
  return tree(null);
}
