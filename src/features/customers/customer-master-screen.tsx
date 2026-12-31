"use client";

import { useState, useRef, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { CustomerMasterRow, CustomerMasterOption } from "@/application/dto/customer-master";
import {
  customerMobileChange,
  customerMasterSchemas,
  type CustomerMasterOperation,
} from "@/application/validation/customer-master";
import type { Locale } from "@/lib/preferences";
import { getMessages } from "@/lib/messages";
import type { GridPage, GridRequest } from "@/types/data-grid";

import { customerMasterMessages as translations } from "./messages";

type Sort = "name" | "code" | "id" | "statusId";
type Filters = { statusId?: string };
const endpoint = "/api/v1/staff/customers";
const control = "w-full min-h-10 rounded-lg border border-border bg-background px-3 py-2";

/** Requests the selected authorized page, preserving the shared grid search and filter state. */
async function fetchPage(
  request: GridRequest<Sort, Filters>,
  signal: AbortSignal,
): Promise<GridPage<CustomerMasterRow>> {
  const params = new URLSearchParams({
    page: String(request.page),
    pageSize: String(request.pageSize),
    search: request.search,
    sortBy: request.sortBy,
    sortOrder: request.sortOrder,
  });
  if (request.filters.statusId) params.set("statusId", request.filters.statusId);
  const response = await fetch(endpoint + "?" + params, { signal, cache: "no-store" });
  if (!response.ok) throw Error("Customer read unavailable");
  return (await response.json()).data;
}

/** Bounded existing association selector retains its selected value while searching or paging. */
function CustomerAssociation({
  kind,
  label,
  initial,
  locale,
  actorId,
  allowDefault = false,
}: {
  kind: "groups" | "priceLists";
  label: string;
  initial: CustomerMasterOption;
  locale: Locale;
  actorId: number;
  allowDefault?: boolean;
}) {
  const labels = getMessages(locale).grid;
  const [selected, setSelected] = useState(initial);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const result = useQuery({
    queryKey: ["customer-master-options", actorId, kind, search, page],
    queryFn: async ({ signal }): Promise<GridPage<CustomerMasterOption>> => {
      const params = new URLSearchParams({
        kind,
        page: String(page),
        pageSize: "10",
        search,
        sortOrder: "asc",
      });
      const response = await fetch(endpoint + "/options?" + params, { signal, cache: "no-store" });
      if (!response.ok) throw Error("Association unavailable");
      return (await response.json()).data;
    },
    retry: false,
  });
  const items = result.data?.items ?? [];
  const choices =
    selected.value && !items.some((item) => item.value === selected.value)
      ? [selected, ...items]
      : items;
  return (
    <fieldset className="space-y-2">
      <legend>{label}</legend>
      <input
        className={control}
        aria-label={`${label} — ${labels.search}`}
        placeholder={labels.search}
        maxLength={100}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
      />
      <select
        aria-label={label}
        name={kind === "groups" ? "group" : "priceListId"}
        className={control}
        value={selected.value}
        onChange={(event) =>
          setSelected(
            choices.find((item) => item.value === event.target.value) ?? { value: "", label: "" },
          )
        }
        required={!allowDefault}
      >
        {allowDefault && <option value="">{translations[locale].retail}</option>}
        {choices.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <div className="flex gap-2 items-center">
        <Button variant="neutral" disabled={page === 1} onClick={() => setPage(page - 1)}>
          {labels.previous}
        </Button>
        <Button
          variant="neutral"
          disabled={!result.data || page >= result.data.totalPages}
          onClick={() => setPage(page + 1)}
        >
          {labels.next}
        </Button>
        {result.isLoading && <span role="status">{labels.loading}</span>}
        {result.isError && <span role="alert">{labels.error}</span>}
      </div>
    </fieldset>
  );
}

/** Staff Customer master grid and confirmed creation/editing. Keeps drafts after rejected requests and refreshes only scoped queries. */
export function CustomerMasterScreen({
  locale,
  actorId,
  available,
  canCreate,
  canUpdate,
}: {
  locale: Locale;
  actorId: number;
  available: boolean;
  canCreate: boolean;
  canUpdate: boolean;
}) {
  const t = translations[locale],
    queryClient = useQueryClient();
  const [editor, setEditor] = useState<{ row?: CustomerMasterRow }>();
  const [pending, setPending] = useState<{
    operation: CustomerMasterOperation;
    body: Record<string, unknown>;
  }>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  function stage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const row = editor?.row;
    const mobile = String(data.get("mobile") ?? "");
    const price = String(data.get("priceListId") ?? "");
    const base = {
      name: String(data.get("name") ?? ""),
      businessName: String(data.get("businessName") ?? ""),
      group: String(data.get("group") ?? ""),
    };
    const operation = row ? "update" : "create";
    const input = row
      ? {
          ...base,
          id: row.id,
          expectedState: row.expectedState,
          priceListId: Number(price),
          ...customerMobileChange(row, mobile),
        }
      : {
          ...base,
          mobile,
          type: data.get("type"),
          ...(price ? { priceListId: Number(price) } : {}),
        };
    const parsed = customerMasterSchemas[operation].safeParse(input);
    if (!parsed.success) {
      setError(t.invalid);
      return;
    }
    setError("");
    setPending({ operation, body: parsed.data });
  }
  async function save() {
    if (!pending) return;
    const { id, ...body } = pending.body;
    const response = await fetch(pending.operation === "create" ? endpoint : `${endpoint}/${id}`, {
      method: pending.operation === "create" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setError(response.status === 409 ? t.conflict : t.error);
      throw Error("Customer save rejected");
    }
    setPending(undefined);
    setEditor(undefined);
    setError("");
    setSaved(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["customer-master", actorId] }),
      queryClient.invalidateQueries({ queryKey: ["customer-master-options", actorId] }),
      queryClient.invalidateQueries({ queryKey: ["order-customers"] }),
    ]);
    trigger.current?.focus();
  }
  if (!available)
    return (
      <section>
        <h1>{t.title}</h1>
        <p role="status">{t.unavailable}</p>
      </section>
    );
  const row = editor?.row;
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-semibold">{t.title}</h1>
      {saved && <p role="status">{t.saved}</p>}
      {canCreate && (
        <Button
          variant="positive"
          ref={trigger}
          onClick={() => {
            setEditor({});
            setError("");
            setSaved(false);
          }}
        >
          {t.create}
        </Button>
      )}
      {editor && (
        <form
          key={row?.id ?? "create"}
          className="space-y-4 rounded-lg border border-border p-4"
          onSubmit={stage}
        >
          <h2 className="text-xl font-semibold">{row ? `${t.edit} — ${row.code}` : t.create}</h2>
          <label className="block">
            {t.name}
            <input
              className={control}
              name="name"
              defaultValue={row?.name}
              maxLength={100}
              required
            />
          </label>
          <label className="block">
            {t.business}
            <input
              className={control}
              name="businessName"
              defaultValue={row?.businessName ?? ""}
              maxLength={160}
            />
          </label>
          <label className="block">
            {t.mobile}
            <input
              className={control}
              name="mobile"
              defaultValue={row?.mobile ?? ""}
              maxLength={40}
              disabled={row?.linked}
              required={!row}
              inputMode="tel"
            />
          </label>
          {row?.linked && <p>{t.linked}</p>}
          {!row && (
            <label className="block">
              {t.type}
              <select className={control} name="type" defaultValue="individual">
                <option value="individual">{t.individual}</option>
                <option value="business">{t.company}</option>
              </select>
            </label>
          )}
          <CustomerAssociation
            kind="groups"
            label={t.group}
            initial={{ value: row?.group ?? "Retail", label: row?.group ?? "Retail" }}
            locale={locale}
            actorId={actorId}
          />
          <CustomerAssociation
            kind="priceLists"
            label={t.priceList}
            initial={{ value: row ? String(row.priceListId) : "", label: row?.priceListCode ?? "" }}
            locale={locale}
            actorId={actorId}
            allowDefault={!row}
          />
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-2">
            <Button
              variant="neutral"
              onClick={() => {
                setEditor(undefined);
                trigger.current?.focus();
              }}
            >
              {t.cancel}
            </Button>
            <Button ref={submit} type="submit" variant={row ? "update" : "positive"}>
              {t.save}
            </Button>
          </div>
        </form>
      )}
      <ServerDataGrid<CustomerMasterRow, Sort, Filters>
        label={t.title}
        labels={getMessages(locale).grid}
        locale={locale}
        queryKey={["customer-master", actorId]}
        initialRequest={{
          page: 1,
          pageSize: 10,
          search: "",
          sortBy: "name",
          sortOrder: "asc",
          filters: {},
        }}
        fetchPage={fetchPage}
        rowKey={(record) => record.id}
        rowActionSubject={(record) => record.code}
        filters={[
          {
            field: "statusId",
            label: t.status,
            options: [
              { value: "1", label: t.active },
              { value: "2", label: t.inactive },
            ],
          },
        ]}
        columns={[
          { key: "code", header: t.code, sortBy: "code", cell: (record) => record.code },
          { key: "name", header: t.name, sortBy: "name", cell: (record) => record.name },
          { key: "businessName", header: t.business, cell: (record) => record.businessName ?? "—" },
          { key: "mobile", header: t.mobile, cell: (record) => <bdi>{record.mobile ?? "—"}</bdi> },
          { key: "group", header: t.group, cell: (record) => record.group },
          { key: "priceList", header: t.priceList, cell: (record) => record.priceListCode },
          {
            key: "status",
            header: t.status,
            sortBy: "statusId",
            cell: (record) => (record.statusId === 1 ? t.active : t.inactive),
          },
        ]}
        rowActions={
          canUpdate
            ? (record) => [
                {
                  id: "edit",
                  label: t.edit,
                  variant: "update",
                  onSelect: (button) => {
                    trigger.current = button;
                    setEditor({ row: record });
                    setError("");
                    setSaved(false);
                  },
                },
              ]
            : undefined
        }
      />
      <ConfirmDialog
        open={pending !== undefined}
        onOpenChange={(open) => {
          if (!open) setPending(undefined);
        }}
        onConfirm={save}
        returnFocus={submit}
        title={row ? t.edit : t.create}
        description={t.confirm}
        cancelLabel={t.cancel}
        confirmLabel={t.save}
        pendingLabel={t.pending}
        errorMessage={error || t.error}
        confirmVariant={row ? "update" : "positive"}
      />
    </section>
  );
}
