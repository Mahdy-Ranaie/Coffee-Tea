"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import { demoLabelSchema } from "@/application/validation/demo";
import { demoSample } from "@/application/dto/demo";
import type { getMessages } from "@/lib/messages";
import { updateDemoLabel } from "@/server/actions/demo";

type EditLabels = ReturnType<typeof getMessages>["edit"];

type Props = {
  labels: EditLabels;
  initialLabel: string;
  gridKey: readonly string[];
};

export function DemoLabelForm({ labels, initialLabel, gridKey }: Props) {
  const queryClient = useQueryClient();
  const reviewButton = useRef<HTMLButtonElement>(null);
  const [label, setLabel] = useState(initialLabel);
  const [draft, setDraft] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [saved, setSaved] = useState(false);

  function fieldMessage(code?: string) {
    if (!code || !Object.hasOwn(labels.fields, code)) return labels.error;
    return labels.fields[code as keyof EditLabels["fields"]];
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const input = demoLabelSchema.safeParse({ label });
    if (!input.success) {
      setFieldError(input.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setDraft(input.data.label);
  }

  // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
  async function save() {
    const result = await updateDemoLabel({ label: draft });
    if (!result.ok) {
      setFieldError(result.error.fields?.label?.[0]);
      throw new Error(result.error.code);
    }
    setLabel(result.data.label);
    setSaved(true);
    void queryClient.invalidateQueries({ queryKey: gridKey });
  }

  return (
    <section className="mt-8 rounded-lg border border-border bg-card p-5">
      <h2 className="mb-3 text-lg font-semibold">
        {labels.heading.replace("{code}", demoSample.code)}
      </h2>
      <form onSubmit={review} noValidate>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid w-full max-w-xs gap-1 text-sm font-medium">
            {labels.field}
            <input
              name="label"
              dir="auto"
              className="control"
              required
              value={label}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={fieldError ? "demo-label-error" : undefined}
              onChange={(event) => {
                setLabel(event.target.value);
                setFieldError(undefined);
                setSaved(false);
              }}
            />
          </label>
          <Button type="submit" variant="update" ref={reviewButton}>
            {labels.review}
          </Button>
        </div>
        {fieldError && (
          <p id="demo-label-error" role="alert" className="mt-2 text-destructive">
            {fieldMessage(fieldError)}
          </p>
        )}
        {saved && (
          <p role="status" className="mt-2 text-success">
            {labels.saved}
          </p>
        )}
      </form>
      <ConfirmDialog
        confirmVariant="update"
        open={draft !== null}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
        onConfirm={save}
        returnFocus={reviewButton}
        title={labels.title}
        description={labels.description.replace("{code}", demoSample.code)}
        cancelLabel={labels.cancel}
        confirmLabel={labels.confirm}
        pendingLabel={labels.saving}
        errorMessage={labels.error}
      />
    </section>
  );
}
