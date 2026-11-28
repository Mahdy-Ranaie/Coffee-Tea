"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";

export const dialogOverlay = "fixed inset-0 z-40 bg-black/55";
export const dialogContent =
  "fixed inset-0 z-50 m-auto h-fit max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl";

type ModalProps = {
  trigger: ReactElement;
  title: string;
  description: string;
  closeLabel: string;
  children?: ReactNode;
};

export function Modal({ trigger, title, description, closeLabel, children }: ModalProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={dialogOverlay} />
        <Dialog.Content className={dialogContent}>
          <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-muted-foreground">
            {description}
          </Dialog.Description>
          {children}
          <div className="mt-5 flex justify-end">
            <Dialog.Close asChild>
              <Button variant="outline">{closeLabel}</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
