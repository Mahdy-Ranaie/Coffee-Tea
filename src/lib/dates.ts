/** Creates a Persian-calendar formatter for the requested locale and display time zone. */
export function createJalaliDateFormatter(locale: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, {
    calendar: "persian",
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
