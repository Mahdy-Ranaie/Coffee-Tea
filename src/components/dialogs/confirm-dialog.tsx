/**
 * Provides accessible shared controls for consequential UI actions.
 * @module presentation
 */

"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useRef, useState, type RefObject } from "react";
import { dialogContent, dialogOverlay } from "@/components/dialogs/modal";
import { Button } from "@/components/ui/button";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void>;
  returnFocus: RefObject<HTMLElement | null>;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  pendingLabel: string;
  errorMessage: string;
  destructive?: boolean;
};

/**
 * Confirms an action before invoking it, prevents duplicate submissions, and returns focus on close.
 * Keeps the confirmation open after a failed action so the caller can show feedback and allow retry.
 * @serviceId shared-presentation
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  returnFocus,
  title,
  description,
  cancelLabel,
  confirmLabel,
  pendingLabel,
  errorMessage,
  destructive,
}: ConfirmDialogProps) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => {
    setFailed(false);
    onOpenChange(false);
  };

  const confirm = async () => {
    if (locked.current) return;
    locked.current = true;
    setFailed(false);
    setPending(true);
    try {
      await onConfirm();
      close();
    } catch {
      setFailed(true);
    } finally {
      locked.current = false;
      setPending(false);
    }
  };

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked.current) close();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={dialogOverlay} />
        <AlertDialog.Content
          className={dialogContent}
          aria-busy={pending}
          onEscapeKeyDown={(event) => {
            if (locked.current) event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            if (returnFocus.current) {
              event.preventDefault();
              returnFocus.current.focus();
            }
          }}
        >
          <AlertDialog.Title className="text-xl font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted-foreground">
            {description}
          </AlertDialog.Description>
          {failed && (
            <p role="alert" className="mt-3 text-destructive">
              {errorMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" aria-disabled={pending}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={destructive ? "destructive" : "primary"}
              aria-disabled={pending}
              onClick={confirm}
            >
              {pending ? pendingLabel : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
