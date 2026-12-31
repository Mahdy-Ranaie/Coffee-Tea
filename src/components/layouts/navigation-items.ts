/** Localized presentation tree supplied by an authorized server layout. */
export type NavigationLink = {
  id: string;
  label: string;
} & ({ href: string; children?: never } | { children: readonly NavigationLink[]; href?: never });

/** Finds the most specific link whose path owns the current route. */
export function activeNavigationHref(
  items: readonly NavigationLink[],
  pathname: string,
): string | undefined {
  let active: string | undefined;
  for (const item of items) {
    const href = item.children
      ? activeNavigationHref(item.children, pathname)
      : pathname === item.href || pathname.startsWith(item.href + "/")
        ? item.href
        : undefined;
    if (href && (!active || href.length > active.length)) active = href;
  }
  return active;
}

/** Indicates whether the active link belongs to this group or leaf. */
export function containsNavigationHref(item: NavigationLink, href: string | undefined): boolean {
  if (!href) return false;
  return item.children
    ? item.children.some((child) => containsNavigationHref(child, href))
    : item.href === href;
}
