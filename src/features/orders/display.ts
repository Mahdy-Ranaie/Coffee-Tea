/** Formats integer-rial amounts for the active interface locale. */
export function rialFormat(amount: string, locale: string) {
  return new Intl.NumberFormat(locale).format(BigInt(amount));
}

/** Formats an integer thousandths quantity in base units for the active locale. */
export function displayQuantity(milli: string, locale: string) {
  const scaled = BigInt(milli);
  const whole = scaled / 1000n;
  const fraction = String(scaled % 1000n)
    .padStart(3, "0")
    .replace(/0+$/, "");
  const integer = new Intl.NumberFormat(locale).format(whole);
  if (!fraction) return integer;
  const plain = new Intl.NumberFormat(locale, { useGrouping: false });
  const separator = plain.formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
  return integer + separator + [...fraction].map((digit) => plain.format(Number(digit))).join("");
}
