import { expect, test } from "@playwright/test";
import { themeColors, themes } from "../../src/lib/preferences";

const familyColors = {
  "modern-blue": {
    light: { canvas: "#eff5fb", primary: "#215a97", overlay: "#15263c" },
    dark: { canvas: "#101a29", primary: "#9cc8fb", overlay: "#101a29" },
  },
  "classic-coffee": {
    light: { canvas: "#f5f0e8", primary: "#765335", overlay: "#38271e" },
    dark: { canvas: "#231911", primary: "#e1b280", overlay: "#231911" },
  },
  "classic-tea": {
    light: { canvas: "#f0f6ef", primary: "#39734d", overlay: "#1f3729" },
    dark: { canvas: "#122219", primary: "#86c99a", overlay: "#122219" },
  },
};

/** Formats a six-digit palette color for comparison with browser-computed sRGB. */
function rgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16}, ${(value >> 8) & 255}, ${value & 255})`;
}

/** Computes relative luminance from a browser-computed sRGB color. */
function luminance(color: string) {
  const channels = color.match(/\d+/g)?.map((part) => Number(part) / 255);
  if (channels?.length !== 3) throw new Error("Expected an RGB color, received " + color);
  const [r, g, b] = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Returns the contrast ratio for two opaque sRGB colors. */
function contrast(a: string, b: string) {
  const levels = [luminance(a), luminance(b)].sort((first, second) => second - first);
  return (levels[0] + 0.05) / (levels[1] + 0.05);
}

test("persists separate display and color preferences with accessible palettes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "system");
  await expect(html).toHaveAttribute("data-theme-color", "modern-blue");
  await expect(html).toHaveAttribute("dir", "rtl");
  const language = page.getByRole("combobox").first();
  await language.focus();
  await expect(language).toHaveCSS("outline-style", "solid");
  await language.selectOption("en");
  await expect(html).toHaveAttribute("dir", "ltr");
  const entry = page.locator(".entry-link").first();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(entry).toHaveCSS(
    "border-block-start-color",
    rgb(familyColors["modern-blue"].light.primary),
  );
  await page.goto("/demo");
  const color = page.getByRole("combobox", { name: "Content color" });
  const mode = page.getByRole("combobox", { name: "Theme", exact: true });
  const openDialog = page.getByRole("button", { name: "About the sample records" });
  const dialog = page.getByRole("dialog", { name: "About the sample records" });
  const surfacesByScheme = { light: new Set<string>(), dark: new Set<string>() };
  const semanticColors = new Map<string, string[]>();

  for (const palette of themeColors) {
    await color.selectOption(palette);
    await expect(html).toHaveAttribute("data-theme-color", palette);
    for (const display of themes) {
      await mode.selectOption(display);
      await expect(html).toHaveAttribute("data-theme", display);
      for (const scheme of display === "system" ? (["light", "dark"] as const) : [display]) {
        const deviceScheme = display === "system" ? scheme : scheme === "light" ? "dark" : "light";
        await page.emulateMedia({ colorScheme: deviceScheme });
        await expect(html).toHaveCSS("color-scheme", scheme);
        const expected = familyColors[palette][scheme];
        const canvas = rgb(
          display === "system" ? expected.canvas : display === "light" ? "#ffffff" : "#000000",
        );
        await expect(html).toHaveCSS("background-color", canvas);
        await expect(page.locator("body")).toHaveCSS("background-color", canvas);
        const resolved = await html.evaluate(
          (root, names) => {
            const probe = document.createElement("span");
            probe.hidden = true;
            root.append(probe);
            const values = names.map((name) => {
              probe.style.color = "var(--" + name + ")";
              return getComputedStyle(probe).color;
            });
            probe.remove();
            return values;
          },
          [
            "primary",
            "primary-foreground",
            "card",
            "background",
            "foreground",
            "muted",
            "muted-foreground",
            "success",
            "warning",
            "destructive",
            "info",
            "ring",
            "border",
            "destructive-foreground",
          ],
        );
        const [
          primary,
          primaryText,
          card,
          background,
          foreground,
          muted,
          mutedText,
          success,
          warning,
          error,
          info,
          ring,
          border,
          errorText,
        ] = resolved;
        expect(primary).toBe(rgb(expected.primary));
        expect(background).toBe(canvas);
        await expect(page.locator("header").first()).toHaveCSS("background-color", card);
        await expect(color).toHaveCSS("background-color", card);
        await expect(color).toHaveCSS("border-top-color", border);
        await expect(page.locator("thead")).toHaveCSS("background-color", muted);
        await expect(page.getByRole("table")).toHaveCSS("color", foreground);
        await expect(page.getByRole("link", { name: "Product Flow" }).locator("span")).toHaveCSS(
          "background-color",
          primary,
        );
        if (display === "system") {
          surfacesByScheme[scheme].add(card);
          await openDialog.click();
          await expect(dialog).toHaveCSS("background-color", card);
          await expect(dialog).toHaveCSS("border-top-color", border);
          await expect(page.locator(".bg-overlay")).toHaveCSS(
            "background-color",
            rgb(expected.overlay),
          );
          const close = dialog.getByRole("button", { name: "Close" });
          await expect(close).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(dialog).toHaveCount(0);
          await expect(openDialog).toBeFocused();
        }
        for (const [ink, surface] of [
          [primaryText, primary],
          [foreground, card],
          [foreground, background],
          [foreground, muted],
          [mutedText, card],
          [mutedText, muted],
          [success, card],
          [warning, card],
          [error, card],
          [info, card],
          [errorText, error],
        ]) {
          expect(
            contrast(ink, surface),
            [palette, display, scheme, ink, surface].join(" "),
          ).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(ring, card)).toBeGreaterThanOrEqual(3);
        expect(contrast(ring, background)).toBeGreaterThanOrEqual(3);
        expect(contrast(border, card)).toBeGreaterThanOrEqual(3);
        const semantics = [success, warning, error, info];
        if (semanticColors.has(scheme)) expect(semantics).toEqual(semanticColors.get(scheme));
        else semanticColors.set(scheme, semantics);
      }
    }
  }

  expect(surfacesByScheme.light.size).toBe(themeColors.length);
  expect(surfacesByScheme.dark.size).toBe(themeColors.length);
  await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await expect(html).toHaveAttribute("dir", "rtl");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-theme-color", "classic-tea");
  await expect(html).toHaveAttribute("lang", "ar");
  expect(await html.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(375);
});
