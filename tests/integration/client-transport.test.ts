import { afterEach, describe, expect, it, vi } from "vitest";
import {
  authenticationFeedback,
  openAuthenticationDestination,
  postAuthentication,
} from "@/features/authentication/client";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { changeAuthorization, fetchAuthorizationPage } from "@/features/authorization/client";
import { getOrderMessages } from "@/features/orders/messages";
import {
  orderErrorMessage,
  orderFetch,
  OrderApiError,
  orderMutation,
} from "@/features/orders/order-api";
import { changeAccount, fetchAccounts, onboardingStep } from "@/features/provisioning/client";
import { gridSearchParams } from "@/lib/data-grid-url";
import type { RequestError } from "@/types/api";
import { AccountStatus } from "@/domain/entities/account";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
describe("browser transport and feedback contracts", () => {
  afterEach(() => vi.unstubAllGlobals());
  const query = {
    page: 2,
    pageSize: 10,
    search: " account ",
    sortBy: "status",
    sortOrder: "desc",
    filters: { status: AccountStatus.INACTIVE, ignored: undefined },
  } as const;

  it("encodes grid query and presents account and authorization transport failures", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    expect(gridSearchParams(query).get("filter.ignored")).toBeNull();
    fetch.mockResolvedValueOnce(Response.json({ ok: true, data: { items: [], total: 0 } }));
    await expect(fetchAccounts("list", query, signal)).resolves.toMatchObject({ items: [] });
    const [url, options] = fetch.mock.calls[0];
    expect(new URL(url, "http://localhost").searchParams.get("filter.status")).toBe("INACTIVE");
    expect(options).toMatchObject({ cache: "no-store", signal });
    fetch.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(fetchAccounts("list", query, signal)).rejects.toThrow("Account list unavailable");
    fetch.mockResolvedValueOnce(Response.json({ ok: false, error: { code: "FORBIDDEN" } }));
    await expect(fetchAccounts("roles", query, signal)).rejects.toThrow("FORBIDDEN");
    fetch.mockResolvedValueOnce(new Response("not JSON", { status: 503 }));
    await expect(
      fetchAuthorizationPage("roles", { ...query, filters: { status: "active" } }, signal),
    ).rejects.toThrow("UNAVAILABLE");
    fetch.mockResolvedValueOnce(
      Response.json({ ok: false, error: { code: "CONFLICT" } }, { status: 409 }),
    );
    await expect(changeAuthorization("role.deactivate", { id: 8 })).rejects.toThrow("CONFLICT");
    fetch.mockResolvedValueOnce(Response.json({ ok: true, data: { id: 8 } }, { status: 503 }));
    await expect(changeAuthorization("role.deactivate", { id: 8 })).rejects.toThrow("UNAVAILABLE");
    fetch.mockRejectedValueOnce(new Error("network"));
    await expect(
      onboardingStep("activation", "request", { mobile: "+12025550130" }),
    ).resolves.toEqual({ ok: false, error: { code: "UNAVAILABLE" } });
    fetch.mockResolvedValueOnce(Response.json({ ok: false, error: { code: "CONFLICT" } }));
    await expect(changeAccount("account.deactivate", { id: 8 })).rejects.toThrow("CONFLICT");
  });

  it("maps failed orders to distinct feedback and preserves safe request details", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const labels = getOrderMessages("en");
    const messages: [RequestError["code"], string][] = [
      ["UNAUTHENTICATED", labels.forbidden],
      ["FORBIDDEN", labels.forbidden],
      ["CONFLICT", labels.conflict],
      ["SHORT_STOCK", labels.shortStock],
      ["ACCEPTANCE_REQUIRED", labels.acceptRequired],
      ["UNAVAILABLE_PRODUCT", labels.unavailable],
      ["INVALID_INPUT", labels.invalid],
      ["INTERNAL_ERROR", labels.failed],
    ];
    for (const [code, label] of messages) {
      expect(orderErrorMessage(new OrderApiError({ code }), labels)).toBe(label);
    }
    expect(orderErrorMessage(new Error("offline"), labels)).toBe(labels.failed);
    fetch.mockResolvedValueOnce(
      Response.json(
        { ok: false, error: { code: "CONFLICT", fields: { revision: ["stale"] } } },
        { status: 409 },
      ),
    );
    await expect(
      orderMutation("/api/v1/staff/orders/example", "PATCH", { revision: 1 }),
    ).rejects.toMatchObject({ error: { code: "CONFLICT", fields: { revision: ["stale"] } } });
    expect(fetch).toHaveBeenLastCalledWith("/api/v1/staff/orders/example", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: '{"revision":1}',
      cache: "no-store",
    });
    fetch.mockResolvedValueOnce(Response.json({ ok: true, data: [] }, { status: 503 }));
    await expect(orderFetch("/api/v1/staff/orders")).rejects.toThrow("Order request failed");
  });

  it("refuses unknown sign-in destinations and returns localized generic failures", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });
    for (const destination of [undefined, "/staff/dashboard?unexpected=1", "/catalog"])
      expect(openAuthenticationDestination(destination)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    expect(openAuthenticationDestination("/auth/login")).toBe(true);
    expect(assign).toHaveBeenCalledWith("/auth/login");
    const labels = getAuthenticationMessages("fa");
    expect(authenticationFeedback("RATE_LIMITED", labels)).toBe(labels.limited);
    expect(authenticationFeedback("INVALID_INPUT", labels)).toBe(labels.invalid);
    expect(authenticationFeedback("INVALID_CREDENTIALS", labels)).toBe(labels.rejected);
    expect(authenticationFeedback("UNKNOWN", labels)).toBe(labels.unavailable);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(postAuthentication("refresh")).resolves.toEqual({
      ok: false,
      error: { code: "UNAVAILABLE" },
    });
  });
});
