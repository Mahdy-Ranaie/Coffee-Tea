"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogManagementApi } from "./catalog-management-api";
import { getMessages } from "@/lib/messages";
import type {
  ProductPriceRow,
  UnitRow,
  CatalogManagementDetails,
} from "@/application/dto/catalog-management";
import { Button } from "@/components/ui/button";
import {
  PreviewField,
  PreviewLookup,
  PreviewTitles,
  previewControl,
  type SubmitPriceCommand,
  type SubmitUnitCommand,
} from "./catalog-preview-forms";
import { useCatalogPreview } from "./catalog-preview-provider";

/** Edits supported Unit metadata and displays the immutable code, using the current legacy capability. */
export function UnitPreviewForm({
  row,
  submit,
  close,
}: {
  row?: UnitRow | CatalogManagementDetails["units"];
  submit: SubmitUnitCommand;
  close: () => void;
}) {
  const { labels, fixtures } = useCatalogPreview();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const values = {
          label: String(data.get("label") ?? ""),
          maxDecimals: Number(data.get("maxDecimals")),
          ...(fixtures
            ? {
                titleFa: String(data.get("titleFa") ?? ""),
                titleEn: String(data.get("titleEn") ?? ""),
              }
            : {}),
        };
        const options = {
          label: row ? labels.save : labels.create,
          detail: fixtures
            ? labels.preview
            : `${row?.code ?? data.get("code")}: ${values.label} (${labels.maxDecimals}: ${values.maxDecimals})`,
          variant: row ? ("update" as const) : ("positive" as const),
          after: close,
          affected: ["units", "variants", "prices"] as const,
        };
        if (row)
          submit(
            "editUnit",
            {
              ...values,
              id: row.id,
              ...("revision" in row
                ? { expectedRevision: row.revision }
                : { expectedState: row.expectedState }),
            },
            options,
          );
        else submit("createUnit", { ...values, code: String(data.get("code") ?? "") }, options);
      }}
    >
      <PreviewField name="code" label={labels.code} hint={labels.unitCodeHint} required>
        {(props) => (
          <input
            {...props}
            className={previewControl}
            name="code"
            dir="ltr"
            maxLength={24}
            readOnly={!!row}
            defaultValue={row?.code}
          />
        )}
      </PreviewField>
      <PreviewField name="label" label={labels.label} required>
        {(props) => (
          <input
            {...props}
            className={previewControl}
            name="label"
            maxLength={100}
            defaultValue={row?.label}
          />
        )}
      </PreviewField>
      {fixtures && <PreviewTitles titleFa={row?.titleFa} titleEn={row?.titleEn} />}
      <PreviewField name="maxDecimals" label={labels.maxDecimals} required>
        {(props) => (
          <select
            {...props}
            className={previewControl}
            name="maxDecimals"
            defaultValue={row?.maxDecimals ?? 0}
          >
            {[0, 1, 2, 3].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        )}
      </PreviewField>
      <EditorButtons editing={!!row} close={close} />
    </form>
  );
}

/** Only configured selling Units and authorized scope selectors are available for a new Price. */
function PriceReferences({
  initialVariant,
  priceScopes,
}: {
  initialVariant: string;
  priceScopes: readonly ("list" | "customer")[];
}) {
  const { fixtures, labels, locale } = useCatalogPreview();
  const [variant, setVariant] = useState(initialVariant);
  const [unit, setUnit] = useState("");
  const [scope, setScope] = useState<"list" | "customer">(priceScopes[0]);
  const [scopeId, setScopeId] = useState("");
  // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
  const adapter = fixtures?.adapter;
  const variantResult = variant && adapter ? adapter.variant(Number(variant)) : undefined;
  const detail = useQuery({
    queryKey: ["catalog-management-detail", "variants", Number(variant)],
    enabled: !fixtures && !!variant,
    queryFn: ({ signal }) => catalogManagementApi.detail("variants", Number(variant), signal),
  });
  const fixtureUnits = variantResult?.ok
    ? Array.from(
        new Set([
          variantResult.data.baseUnitId,
          ...variantResult.data.sellingUnits.map(({ unitId }) => unitId),
        ]),
      )
    : [];
  const units = fixtures
    ? fixtureUnits.flatMap((id) => {
        const result = adapter?.unit(id);
        return result?.ok ? [{ unitId: id, label: result.data.label }] : [];
      })
    : detail.data?.ok
      ? detail.data.data.sellingUnits
      : [];
  return (
    <>
      <PreviewLookup
        kind="variants"
        name="variantId"
        label={labels.variants}
        value={variant}
        onChange={(value) => {
          setVariant(value);
          setUnit("");
        }}
        required
      />
      <input type="hidden" name="variantId" value={variant} />
      <PreviewField name="unitId" label={labels.unit} hint={labels.priceUnitHint} required>
        {(props) => (
          <select
            {...props}
            className={previewControl}
            name="unitId"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
          >
            <option value="">{labels.choose}</option>
            {units.map(({ unitId, label }) => (
              <option value={unitId} key={unitId}>
                {label}
              </option>
            ))}
          </select>
        )}
      </PreviewField>
      {!fixtures && variant && (detail.isPending || !detail.data?.ok) && (
        <p role="status">{detail.isPending ? getMessages(locale).grid.loading : labels.failed}</p>
      )}
      <PreviewField name="scope" label={labels.priceScope} required>
        {(props) => (
          <select
            {...props}
            className={previewControl}
            name="scope"
            value={scope}
            onChange={(event) => {
              setScope(event.target.value === "customer" ? "customer" : "list");
              setScopeId("");
            }}
          >
            {priceScopes.includes("list") && <option value="list">{labels.priceList}</option>}
            {priceScopes.includes("customer") && (
              <option value="customer">{labels.fixedCustomerPrice}</option>
            )}
          </select>
        )}
      </PreviewField>
      <PreviewLookup
        key={scope}
        kind={scope === "list" ? "priceLists" : "customers"}
        name={scope === "list" ? "priceListId" : "customerId"}
        label={scope === "list" ? labels.priceList : labels.customer}
        value={scopeId}
        onChange={setScopeId}
        required
      />
      <input type="hidden" name="scopeId" value={scopeId} />
    </>
  );
}

/** Creates a scoped Price or edits only its amount, using the current authorized state. */
export function PricePreviewForm({
  row,
  initialVariant,
  priceScopes,
  submit,
  close,
}: {
  row?: ProductPriceRow | CatalogManagementDetails["prices"];
  initialVariant: string;
  priceScopes: readonly ("list" | "customer")[];
  submit: SubmitPriceCommand;
  close: () => void;
}) {
  const { labels, fixtures } = useCatalogPreview();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const amount = String(data.get("amount") ?? "");
        const options = {
          label: row ? labels.save : labels.create,
          detail: fixtures
            ? labels.preview
            : row
              ? [row.sku, row.unitLabel, row.scopeLabel, amount].join(" · ")
              : [
                  `${labels.variants} #${data.get("variantId")}`,
                  `${labels.unit} #${data.get("unitId")}`,
                  `${data.get("scope") === "list" ? labels.priceList : labels.fixedCustomerPrice} #${data.get("scopeId")}`,
                  amount,
                ].join(" · "),
          variant: row ? ("update" as const) : ("positive" as const),
          after: close,
          affected: ["prices"] as const,
        };
        if (row)
          submit(
            "editPrice",
            {
              id: row.id,
              amount,
              ...("revision" in row
                ? { expectedRevision: row.revision }
                : { expectedState: row.expectedState }),
            },
            options,
          );
        else {
          const scopeId = Number(data.get("scopeId"));
          const isList = data.get("scope") === "list";
          submit(
            "createPrice",
            {
              variantId: Number(data.get("variantId")),
              unitId: Number(data.get("unitId")),
              amount,
              priceListId: isList ? scopeId : null,
              customerId: isList ? null : scopeId,
            },
            options,
          );
        }
      }}
    >
      {row ? (
        <dl className="space-y-1">
          <dt className="font-medium">{labels.variants}</dt>
          <dd>
            <bdi>
              {row.variantLabel} ({row.sku})
            </bdi>
          </dd>
          <dt className="font-medium">{labels.unit}</dt>
          <dd>
            <bdi>{row.unitLabel}</bdi>
          </dd>
          <dt className="font-medium">
            {row.customerId === null ? labels.priceList : labels.fixedCustomerPrice}
          </dt>
          <dd>
            <bdi>{row.scopeLabel}</bdi>
          </dd>
        </dl>
      ) : (
        <PriceReferences initialVariant={initialVariant} priceScopes={priceScopes} />
      )}
      <PreviewField name="amount" label={labels.priceAmount} hint={labels.priceAmountHint} required>
        {(props) => (
          <input
            {...props}
            className={previewControl}
            name="amount"
            dir="ltr"
            inputMode="numeric"
            defaultValue={row?.amount}
          />
        )}
      </PreviewField>
      <EditorButtons editing={!!row} close={close} />
    </form>
  );
}

/** Keeps the confirmed editor submit and draft cancellation controls consistent. */
function EditorButtons({ editing, close }: { editing: boolean; close: () => void }) {
  const { labels } = useCatalogPreview();
  return (
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <Button type="submit" variant={editing ? "update" : "positive"}>
        {editing ? labels.save : labels.create}
      </Button>
      <Button variant="neutral" onClick={close}>
        {labels.cancel}
      </Button>
    </div>
  );
}
