import "server-only";

import { z } from "zod";

const shopTimeZone = z.string().refine((zone) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}, "SHOP_TIME_ZONE must be a recognized time zone.");

/** Validates the configured shop time zone used for Jalali display and date filters. */
export function getShopTimeZone() {
  return shopTimeZone.parse(process.env.SHOP_TIME_ZONE ?? "Asia/Tehran");
}
