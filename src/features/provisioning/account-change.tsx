"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import {
  provisioningAdminSchemas,
  type ProvisioningAdminAction,
} from "@/application/validation/provisioning";
import { changeAccount, provisioningGridKey } from "./client";
import type { ProvisioningLabels } from "./messages";

/** Coordinates confirmed writes and targeted query refresh without discarding form state. */
export function useAccountChange(labels: ProvisioningLabels, pendingLabel: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const trigger = useRef<HTMLElement | null>(null);
  const [change, setChange] = useState<{
    action: ProvisioningAdminAction;
    body: unknown;
    title: string;
    target: string;
  }>();
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");

  /** Reviews validated inputs and keeps their exact values until after confirmation. */
  function review(
    action: ProvisioningAdminAction,
    body: unknown,
    title: string,
    target: string,
    origin: HTMLElement,
  ) {
    const parsed = provisioningAdminSchemas[action].safeParse(body);
    if (!parsed.success) {
      setFeedback(labels.invalid);
      return;
    }
    trigger.current = origin;
    setChange({ action, body: parsed.data, title, target });
    setFailure("");
    setFeedback("");
  }

  const dialog = (
    <ConfirmDialog
      open={Boolean(change)}
      onOpenChange={(open) => {
        if (!open) setChange(undefined);
      }}
      returnFocus={trigger}
      title={change?.title ?? labels.review}
      description={change ? change.target + ". " + labels.confirm : labels.confirm}
      cancelLabel={labels.cancel}
      confirmLabel={labels.apply}
      pendingLabel={pendingLabel}
      errorMessage={failure || labels.failure}
      destructive={change?.action === "account.deactivate"}
      onConfirm={async () => {
        if (!change) return;
        try {
          await changeAccount(change.action, change.body);
          await queryClient.invalidateQueries({ queryKey: provisioningGridKey });
          router.refresh();
          setFeedback(labels.saved);
        } catch (error) {
          const code = error instanceof Error ? error.message : "";
          setFailure(
            code === "FORBIDDEN"
              ? labels.forbidden
              : code === "CONFLICT"
                ? labels.conflict
                : labels.failure,
          );
          throw error;
        }
      }}
    />
  );
  return { review, feedback, dialog };
}
