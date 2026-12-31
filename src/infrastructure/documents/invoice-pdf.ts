import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import type { RenderInvoicePdf } from "@/application/interfaces/order-documents";
import { rialFormat, displayQuantity } from "@/features/orders/display";
import { getOrderMessages } from "@/features/orders/messages";
import { createJalaliDateFormatter } from "@/lib/dates";

/** Keeps snapshot text inert even when names contain HTML or mixed-direction identifiers. */
function text(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Embeds the same local font subsets as the order UI, with no network or asset requests. */
async function fonts() {
  const directory = join(process.cwd(), "node_modules/@fontsource-variable/vazirmatn/files");
  const [arabic, latin] = await Promise.all([
    readFile(join(directory, "vazirmatn-arabic-wght-normal.woff2"), "base64"),
    readFile(join(directory, "vazirmatn-latin-wght-normal.woff2"), "base64"),
  ]);
  return `
    @font-face { font-family: Vazirmatn; font-weight: 100 900;
      src: url(data:font/woff2;base64,${latin}) format("woff2"); }
    @font-face { font-family: Vazirmatn; font-weight: 100 900;
      src: url(data:font/woff2;base64,${arabic}) format("woff2");
      unicode-range: U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC; }
  `;
}

/** Prints a finalized invoice from saved values only. Chromium shapes RTL text and paginates rows. */
export const renderInvoicePdf: RenderInvoicePdf = async (invoice, locale, timeZone) => {
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, timeZone);
  const { customer } = invoice.revision;
  const { totals } = invoice;
  const amount = (value: string) => rialFormat(value, locale);
  const rows = invoice.items
    .map(
      (item) => `
    <tr>
      <td><bdi>${text(item.productName)}</bdi><br><bdi>${text(item.variantName)}</bdi>
        <small><bdi>${text(item.sku)}</bdi></small></td>
      <td>${displayQuantity(item.quantityMilli, locale)}<br><bdi>${text(item.unitLabel)}</bdi></td>
      <td>${amount(item.price)}</td><td>${amount(item.itemDiscount)}</td><td>${amount(item.gross)}</td>
    </tr>`,
    )
    .join("");
  const summary = [
    [labels.subtotal, totals.subtotal],
    [labels.itemDiscount, totals.itemDiscount],
    [labels.orderDiscount, totals.orderDiscount],
    [labels.customerOffer, totals.customerDiscount],
    [labels.finalOffer, totals.finalDiscount],
    [labels.discounts, totals.discountTotal],
    [labels.taxes, totals.taxTotal],
    [labels.charges, totals.chargeTotal],
    [labels.total, totals.total],
  ];
  const html = `<!doctype html>
    <html lang="${locale}" dir="${locale === "en" ? "ltr" : "rtl"}">
    <head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:">
    <style>
      ${await fonts()}
      body { font: 10pt/1.5 Vazirmatn, sans-serif; color: #172f36; margin: 0; overflow-wrap: anywhere; }
      header { border-block-start: 4px solid #16625c; padding-top: 12pt; margin-bottom: 16pt; }
      h1 { font-size: 19pt; margin: 0 0 8pt; color: #16564f; }
      p { margin: 3pt 0; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9pt; }
      thead { display: table-header-group; }
      tr, header, dl { break-inside: avoid; }
      th, td { padding: 6pt 4pt; text-align: end; vertical-align: top; border-bottom: 1px solid #d5e0df; }
      th { background: #e7f2ef; font-weight: 650; }
      th:first-child, td:first-child { text-align: start; width: 30%; }
      th:nth-child(2) { width: 15%; }
      small { display: block; color: #465e65; }
      dl { width: 58%; margin: 14pt 0 0; margin-inline-start: auto; }
      dl div { display: flex; justify-content: space-between; gap: 8pt; padding: 2pt 5pt; }
      dl div:last-child { background: #16564f; color: white; font-weight: 700; font-size: 11pt; padding: 6pt; }
      dd { margin: 0; }
    </style></head>
    <body>
      <header>
        <h1>${labels.invoice} <bdi>${text(invoice.number)}</bdi></h1>
        <p>${date.format(new Date(invoice.at))}</p>
        <p>${labels.orderNumber} <bdi>${text(invoice.orderNumber)}</bdi></p>
        <p>${labels.customer} <bdi>${text(customer.name)}</bdi></p>
        <p>${labels.customerCode} <bdi>${text(customer.code)}</bdi></p>
      </header>
      <table>
        <thead><tr><th>${labels.product}</th><th>${labels.quantity} / ${labels.unit}</th>
          <th>${labels.price} (${labels.rial})</th><th>${labels.itemDiscount}</th><th>${labels.subtotal}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <dl>${summary.map(([label, value]) => `<div><dt>${label}</dt><dd><bdi>${amount(value)}</bdi> ${labels.rial}</dd></div>`).join("")}</dl>
    </body></html>`;
  const browser = await chromium.launch({
    channel:
      process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === "win32" ? "chrome" : undefined),
    chromiumSandbox: true,
    headless: true,
    timeout: 15_000,
  });
  try {
    const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
    await page.setContent(html, { timeout: 10_000 });
    await page.evaluate(() => document.fonts.ready);
    return await page.pdf({
      format: "A4",
      margin: { top: "16mm", right: "15mm", bottom: "18mm", left: "15mm" },
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="font-size:9pt;width:100%;text-align:center;color:#465e65"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    });
  } finally {
    await browser.close();
  }
};
