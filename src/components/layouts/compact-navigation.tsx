"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import {
  activeNavigationHref,
  containsNavigationHref,
  type NavigationLink,
} from "./navigation-items";
import styles from "./compact-navigation.module.css";

/** Renders horizontal navigation with native, default-closed disclosure popovers. */
export function CompactNavigation({
  items,
  label,
}: {
  items: readonly NavigationLink[];
  label: string;
}) {
  const pathname = usePathname() ?? "";
  if (!items.length) return null;
  const current = activeNavigationHref(items, pathname);
  return (
    <nav aria-label={label} className="mb-5 border-b border-border/60 pb-2 text-sm font-semibold">
      <ul className="flex flex-wrap gap-1" key={pathname}>
        {items.map((item) => (
          <NavigationEntry key={item.id} item={item} current={current} pathname={pathname} />
        ))}
      </ul>
    </nav>
  );
}

/** Keeps group children outside document flow and preserves native link and button semantics. */
function NavigationEntry({
  item,
  current,
  pathname,
}: {
  item: NavigationLink;
  current?: string;
  pathname: string;
}) {
  const id = useId();
  const active = containsNavigationHref(item, current);
  const control =
    "flex min-h-10 items-center gap-2 rounded-md px-3 py-1 text-start hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring data-[active=true]:bg-muted data-[active=true]:underline data-[active=true]:underline-offset-4";
  if (!item.children) {
    return (
      <li>
        <Link
          href={item.href}
          prefetch={false}
          aria-current={active ? (pathname === current ? "page" : "location") : undefined}
          data-active={active}
          className={control}
          onClick={(event) => {
            let panel = event.currentTarget.closest<HTMLElement>("[popover]");
            while (panel) {
              panel.hidePopover();
              panel = panel.parentElement?.closest<HTMLElement>("[popover]") ?? null;
            }
          }}
        >
          {item.label}
        </Link>
      </li>
    );
  }
  if (!item.children.length) return null;
  return (
    <li>
      <button
        id={id + "-trigger"}
        type="button"
        className={control}
        data-active={active}
        popoverTarget={id}
        aria-controls={id}
      >
        {item.label}
        <span className={styles.chevron} aria-hidden="true">
          ⌄
        </span>
      </button>
      <ul
        id={id}
        aria-labelledby={id + "-trigger"}
        popover="auto"
        className={
          styles.panel + " rounded-lg border border-border bg-card p-1 text-foreground shadow-lg"
        }
      >
        {item.children.map((child) => (
          <NavigationEntry key={child.id} item={child} current={current} pathname={pathname} />
        ))}
      </ul>
    </li>
  );
}
