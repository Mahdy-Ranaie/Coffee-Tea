import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Shared presentation variants for business actions, independent of labels and permissions. */
export type ActionVariant = "positive" | "update" | "recover" | "remove" | "neutral";

type Variant = "primary" | "outline" | ActionVariant;

const actionColors: Record<ActionVariant, string> = {
  positive: "action-positive",
  update: "action-update",
  recover: "action-recover",
  remove: "action-remove",
  neutral: "action-neutral",
};

const variants = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border border-border bg-card text-foreground hover:bg-muted",
};

/** Applies the shared action foreground to a label and its currentColor icon. */
export function actionLabelStyles(variant: ActionVariant) {
  return cn(actionColors[variant], "text-(color:--action-ink)");
}

/** Styles native buttons and links without changing their interactive semantics. */
export function buttonStyles(variant: Variant = "primary", className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 text-sm font-semibold",
    "disabled:pointer-events-none disabled:opacity-60 aria-disabled:opacity-60",
    variant === "primary" || variant === "outline"
      ? variants[variant]
      : cn(actionLabelStyles(variant), "border border-current bg-card hover:bg-muted"),
    className,
  );
}

/** Renders the shared shadcn button with native accessibility and form behavior. */
export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type={type} className={buttonStyles(variant, className)} {...props} />;
}
