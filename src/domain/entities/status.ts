/** Immutable descriptor contract for a persisted status and its presentation key. */
export interface EnumClassStatus<Id extends number, Code extends string, Key extends string> {
  readonly id: Id;
  readonly code: Code;
  readonly description: string;
  readonly localizationKey: Key;
}

/** Freezes each descriptor and validates identifiers before returning a domain-specific status. */
function defineStatuses<
  const Domain extends string,
  const Entries extends Record<string, EnumClassStatus<number, string, string>>,
>(domain: Domain, entries: Entries) {
  const statuses = Object.fromEntries(
    Object.entries(entries).map(([code, value]) => [code, Object.freeze({ ...value, domain })]),
  ) as { readonly [Code in keyof Entries]: Entries[Code] & { readonly domain: Domain } };
  const all = Object.values(statuses) as (typeof statuses)[keyof Entries][];
  return Object.freeze({
    ...statuses,
    /** Rejects unknown persisted integer values without defaulting to an active state. */
    fromId(id: number) {
      const status = all.find((entry) => entry.id === id);
      if (!status) throw new RangeError("Unknown " + domain + " status ID.");
      return status;
    },
  });
}

/** User lifecycle codes. Availability still requires separate session and authorization checks. */
export const UserStatus = Object.freeze({
  ACTIVE: Object.freeze({
    code: "ACTIVE",
    description: "Active account lifecycle state.",
    localizationKey: "userStatus.active",
  } as const),
  INACTIVE: Object.freeze({
    code: "INACTIVE",
    description: "Account access disabled.",
    localizationKey: "userStatus.inactive",
  } as const),
  PENDING_ACTIVATION: Object.freeze({
    code: "PENDING_ACTIVATION",
    description: "Account awaiting recipient activation.",
    localizationKey: "userStatus.pendingActivation",
  } as const),
  /** Rejects unknown persisted lifecycle codes. */
  fromCode(code: string): UserStatus {
    switch (code) {
      case "ACTIVE":
      case "INACTIVE":
      case "PENDING_ACTIVATION":
        return UserStatus[code];
      default:
        throw new RangeError("Unknown user lifecycle status.");
    }
  },
});

/** Customer availability IDs. A reserved customer is inactive until its invitation completes. */
export const CustomerStatus = defineStatuses("customer", {
  ACTIVE: {
    id: 1,
    code: "ACTIVE",
    description: "Customer available to eligible business workflows.",
    localizationKey: "customerStatus.active",
  },
  INACTIVE: {
    id: 2,
    code: "INACTIVE",
    description: "Customer unavailable to active workflows.",
    localizationKey: "customerStatus.inactive",
  },
});

/** User status values cannot be consumed as Customer status values. */
export type UserStatus = (typeof UserStatus)["ACTIVE" | "INACTIVE" | "PENDING_ACTIVATION"];

/** Customer status values cannot be consumed as User status values. */
export type CustomerStatus = (typeof CustomerStatus)["ACTIVE" | "INACTIVE"];
