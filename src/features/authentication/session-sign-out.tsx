"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import { openAuthenticationDestination, postAuthentication } from "./client";
import type { AuthenticationMessages } from "./messages";

/** Confirms revocation before leaving the current protected application area. */
export function SessionSignOut({ labels }: { labels: AuthenticationMessages }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="mb-4 flex justify-end">
      <Button ref={button} type="button" variant="neutral" onClick={() => setOpen(true)}>
        {labels.signOut}
      </Button>
      <ConfirmDialog
        confirmVariant="neutral"
        open={open}
        onOpenChange={setOpen}
        returnFocus={button}
        title={labels.signOutTitle}
        description={labels.signOutDescription}
        cancelLabel={labels.cancel}
        confirmLabel={labels.signOut}
        pendingLabel={labels.pending}
        errorMessage={labels.unavailable}
        onConfirm={async () => {
          const result = await postAuthentication("logout");
          if (!result.ok) throw new Error("Sign-out failed.");
          openAuthenticationDestination("/auth/login");
        }}
      />
    </div>
  );
}
