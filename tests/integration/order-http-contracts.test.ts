import { afterEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/application/services/authorization-service";
import { orderGridSchema } from "@/application/validation/orders";
import { OrderError } from "@/domain/errors/order-error";
import {
  businessResponse,
  invoiceResponse,
  orderBody,
  orderId,
  orderQuery,
} from "@/server/orders/http";

afterEach(() => vi.restoreAllMocks());

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
it("preserves status codes, safe validation fields and private order responses", async () => {
  const invalid = await businessResponse(async () => {
    throw new OrderError("INVALID_INPUT", "revision");
  });
  expect(invalid.status).toBe(400);
  expect(invalid.headers.get("cache-control")).toBe("private, no-store");
  expect(await invalid.json()).toEqual({
    ok: false,
    error: { code: "INVALID_INPUT", fields: { revision: ["INVALID_INPUT"] } },
  });
  for (const [code, status, publicCode] of [
    ["FORBIDDEN", 403, "FORBIDDEN"],
    ["UNAVAILABLE", 503, "INTERNAL_ERROR"],
  ] as const) {
    const response = await businessResponse(async () => {
      throw new AuthorizationError(code);
    });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: false, error: { code: publicCode } });
  }
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const unexpected = await businessResponse(async () => {
    throw new RangeError("private detail");
  });
  expect(await unexpected.json()).toEqual({ ok: false, error: { code: "INTERNAL_ERROR" } });
  expect(unexpected.status).toBe(500);
  expect(log).toHaveBeenCalledWith("Business request failed.", "RangeError");
  const invoice = invoiceResponse({ orderNumber: "test" });
  expect(await businessResponse(async () => invoice)).toBe(invoice);
  expect(invoice.headers.get("content-disposition")).toMatch(/^attachment; filename=/);
});

it("validates order route keys, same-origin input and bounded grid requests", async () => {
  const base = "http://127.0.0.1:3101/api/v1/staff/orders";
  function post(origin?: string, body = '{"revision":1}') {
    const headers = new Headers({ "content-type": "application/json", host: "localhost:3101" });
    if (origin) headers.set("origin", origin);
    return new Request(base, { method: "POST", headers, body });
  }
  await expect(orderBody(post("http://127.0.0.1:3101"))).resolves.toEqual({ revision: 1 });
  await expect(orderBody(post("http://localhost:3101"))).resolves.toEqual({ revision: 1 });
  await expect(orderBody(post("http://127.0.0.1:3101", "{"))).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  await expect(orderBody(post("https://other.invalid"))).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(() => orderId("missing")).toThrow("NOT_FOUND");
  expect(orderId("6e5f8bad-2c10-4f82-a151-823ffb349baa")).toHaveLength(36);
  expect(() => orderQuery(new Request(base + "?page=0"), orderGridSchema)).toThrow("INVALID_INPUT");
  expect(orderQuery(new Request(base + "?page=2&scope=admin"), orderGridSchema)).toMatchObject({
    page: 2,
    scope: "admin",
  });
});
