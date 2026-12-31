"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { OrderMessages } from "./messages";

/** Downloads the authenticated PDF without leaving the order or losing its current form state. */
export function InvoiceDownload({ url, labels }: { url: string; labels: OrderMessages }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch(url, {
        cache: "no-store",
      });
      if (!response.ok || response.headers.get("content-type") !== "application/pdf") {
        throw new Error("Invoice download failed.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "product-flow-invoice.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Button variant="neutral" disabled={pending} onClick={download} aria-busy={pending}>
        {pending ? labels.preparingPdf : labels.downloadPdf}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {labels.failed}
        </p>
      )}
    </div>
  );
}
