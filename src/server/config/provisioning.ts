import "server-only";

import { z } from "zod";
import type { ProvisioningPolicy } from "@/application/services/provisioning-policy";

const minute = 60_000;

/** Approved provisioning policy, independent from the UC-006 access and refresh lifetimes. */
export const provisioningPolicy: ProvisioningPolicy = Object.freeze(
  z
    .strictObject({
      verificationMs: z.number().int().positive(),
      invitationMs: z.number().int().positive(),
    })
    .refine(({ verificationMs, invitationMs }) => verificationMs < invitationMs)
    .parse({
      verificationMs: 10 * minute,
      invitationMs: 24 * 60 * minute,
    }),
);
