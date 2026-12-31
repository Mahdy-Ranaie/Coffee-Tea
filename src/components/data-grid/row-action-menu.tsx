"use client";

import Link from "next/link";
import { useId, useRef, type ReactNode } from "react";
import { actionLabelStyles, Button, type ActionVariant } from "@/components/ui/button";
import styles from "./row-action-menu.module.css";

/** An authorized row action. Callbacks receive the persistent trigger for dialog focus recovery. */
export type GridRowAction = {
  id: string;
  label: string;
  variant: ActionVariant;
  icon?: ReactNode;
} & (
  | { href: string }
  | { onSelect: (trigger: HTMLButtonElement) => void }
  | { disabled: true; reason: string }
);

/** Reveals existing row actions in a keyboard-accessible popover outside the table's scroll area. */
export function RowActionMenu({
  label,
  actions,
}: {
  label: string;
  actions: readonly GridRowAction[];
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const itemClass =
    "flex w-full items-center gap-2 rounded px-3 py-2 text-start hover:bg-muted focus-visible:bg-muted";

  if (!actions.length) return null;

  return (
    <>
      <Button
        ref={trigger}
        id={id + "-trigger"}
        popoverTarget={id}
        variant="neutral"
        className="min-w-11 px-2"
        aria-label={label}
      >
        <span aria-hidden="true" className="text-xl leading-none">
          ⋮
        </span>
      </Button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-labelledby={id + "-trigger"}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          menu.current?.hidePopover();
          trigger.current?.focus({ preventScroll: true });
        }}
        className={`${styles.menu} w-max max-w-[calc(100vw-1rem)] rounded-md border border-border bg-card p-1 text-sm text-foreground shadow-lg`}
      >
        {actions.map((action) => {
          const className = itemClass + " " + actionLabelStyles(action.variant);
          const content = (
            <>
              {action.icon && <span aria-hidden="true">{action.icon}</span>}
              {action.label}
            </>
          );
          if ("disabled" in action)
            return (
              <button key={action.id} type="button" className={className + " opacity-70"} disabled>
                <span>
                  {content}
                  <span className="block text-xs">{action.reason}</span>
                </span>
              </button>
            );
          return "href" in action ? (
            <Link
              key={action.id}
              className={className}
              href={action.href}
              onClick={() => menu.current?.hidePopover()}
            >
              {content}
            </Link>
          ) : (
            <button
              key={action.id}
              type="button"
              className={className}
              onClick={() => {
                if (!trigger.current) return;
                menu.current?.hidePopover();
                trigger.current.focus({ preventScroll: true });
                action.onSelect(trigger.current);
              }}
            >
              {content}
            </button>
          );
        })}
      </div>
    </>
  );
}
