"use client";

import { createContext, useContext, type ReactNode } from "react";
import { containsNavigationHref, type NavigationLink } from "./navigation-items";

const Coverage = createContext<readonly NavigationLink[]>([]);

/** Shares the displayed navigation with feature views without re-resolving grants or querying data. */
export function NavigationCoverage({
  items,
  children,
}: {
  items: readonly NavigationLink[];
  children: ReactNode;
}) {
  return <Coverage.Provider value={items}>{children}</Coverage.Provider>;
}

/** Returns the primary links for suppression of exact duplicates in local navigation. */
export function usePrimaryNavigationContains() {
  const items = useContext(Coverage);
  return (href: string) => items.some((item) => containsNavigationHref(item, href));
}
