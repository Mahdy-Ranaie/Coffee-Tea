import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { FinalInvoiceDocuments } from "@/application/services/final-invoice-documents";
import { getOrderMessages } from "@/features/orders/messages";
import { OrderPricingService } from "@/application/services/order-pricing-service";
import type { OrderInvoice } from "@/domain/entities/order";
import {
  LocalInvoicePdfStore,
  S3InvoicePdfStore,
} from "@/infrastructure/documents/invoice-pdf-store";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const pdf = Buffer.from("%PDF-1.7\n%%EOF");
const key = "a".repeat(64);
let root: string;
let snapshot: OrderInvoice;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "invoice-pdf-"));
  const catalog = await new JsonOrderStore(root).readCatalog();
  const at = "2026-11-28T12:00:00.000Z";
  const orderId = "6e5f8bad-2c10-4f82-a151-823ffb349baa";
  const orderDiscount = { kind: "fixed", value: "5000" } as const;
  const { lines, totals } = new OrderPricingService().quote(
    catalog,
    [],
    2,
    {
      customerId: 1,
      lines: [
        {
          variantId: 101,
          unitId: "kg",
          quantity: "1.25",
          discount: { kind: "percent", value: "10" },
        },
      ],
      orderDiscount,
      useCustomerOffer: false,
      notes: "",
    },
    at,
  );
  snapshot = {
    orderId,
    number: "INV-001",
    orderNumber: "ORD-001",
    at,
    kind: "final",
    items: lines,
    totals,
    revision: {
      orderId,
      revision: 1,
      createdAt: at,
      customer: catalog.customers[0],
      notes: "",
      orderDiscount,
      useCustomerOffer: false,
      customerOfferBps: 0,
      policy: catalog.policy,
      totals,
    },
  };
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it("uses the localized PDF action and progress messages", () => {
  for (const locale of ["en", "fa", "ar"] as const) {
    const labels = getOrderMessages(locale);
    expect(labels.downloadPdf).toEqual(labels.download.replace("JSON", "PDF"));
    expect(labels.preparingPdf).not.toContain("?");
  }
});

it("deduplicates concurrent and repeated localized invoice generation", async () => {
  const render = vi.fn().mockResolvedValue(pdf);
  const documents = new FinalInvoiceDocuments(
    new LocalInvoicePdfStore(root),
    render,
    "Asia/Tehran",
  );
  const results = await Promise.all(
    Array.from({ length: 8 }, () => documents.forAuthorizedInvoice(snapshot, "fa")),
  );
  expect(results.every((bytes) => pdf.equals(bytes))).toBe(true);
  expect(render).toHaveBeenCalledTimes(1);
  expect(await readdir(root)).toHaveLength(1);
  await documents.forAuthorizedInvoice(snapshot, "fa");
  expect(render).toHaveBeenCalledTimes(1);
  await documents.forAuthorizedInvoice(snapshot, "en");
  expect(render).toHaveBeenCalledTimes(2);
  expect(await readdir(root)).toHaveLength(2);
  expect((await readdir(root)).every((name) => /^[a-f0-9]{64}\.pdf$/.test(name))).toBe(true);
});

it("rejects nonfinal and incomplete output and retries after a failed render", async () => {
  const render = vi
    .fn()
    .mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValueOnce(Buffer.from("%PDF-1.7"))
    .mockResolvedValue(pdf);
  const documents = new FinalInvoiceDocuments(
    new LocalInvoicePdfStore(root),
    render,
    "Asia/Tehran",
  );
  await expect(
    documents.forAuthorizedInvoice({ ...snapshot, kind: "confirmed" }, "fa"),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(documents.forAuthorizedInvoice(snapshot, "fa")).rejects.toThrow("Unavailable");
  await expect(documents.forAuthorizedInvoice(snapshot, "fa")).rejects.toThrow(
    "Incomplete invoice PDF",
  );
  expect(await readdir(root)).toEqual([]);
  expect(await documents.forAuthorizedInvoice(snapshot, "fa")).toEqual(pdf);
  expect(render).toHaveBeenCalledTimes(3);
});

it("rejects arbitrary paths and atomically publishes a single local winner", async () => {
  const store = new LocalInvoicePdfStore(root);
  await expect(store.read("../invoice")).rejects.toThrow("Invalid invoice key");
  await expect(store.putIfAbsent("a".repeat(64) + "/../public", pdf)).rejects.toThrow(
    "Invalid invoice key",
  );
  const results = await Promise.all([
    store.putIfAbsent(key, pdf),
    store.putIfAbsent(key, Buffer.from("%PDF-1.4\n%%EOF")),
  ]);
  expect(results[0]).toEqual(results[1]);
  expect(await store.read(key)).toEqual(results[0]);
  expect(await readdir(root)).toEqual([key + ".pdf"]);
});

it("uses private conditional S3 writes and reads the winner on a collision", async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(
      new S3ServiceException({
        name: "PreconditionFailed",
        $fault: "client",
        $metadata: { httpStatusCode: 412 },
      }),
    )
    .mockResolvedValueOnce({
      ContentLength: pdf.length,
      ContentType: "application/pdf",
      Body: { transformToByteArray: async () => pdf },
    });
  const storage = new S3InvoicePdfStore({ send } as unknown as S3Client, "private-test");
  expect(await storage.putIfAbsent(key, pdf)).toEqual(pdf);
  const [put, get] = send.mock.calls.map(([command]) => command);
  expect(put).toBeInstanceOf(PutObjectCommand);
  expect(put.input).toMatchObject({
    IfNoneMatch: "*",
    Key: "invoices/" + key + ".pdf",
    ContentType: "application/pdf",
  });
  expect(put.input).not.toHaveProperty("ACL");
  expect(get).toBeInstanceOf(GetObjectCommand);
  await expect(storage.read("../invoice")).rejects.toThrow("Invalid invoice key");
  expect(send).toHaveBeenCalledTimes(2);
});
