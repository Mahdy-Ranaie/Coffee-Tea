import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RowActionMenu } from "@/components/data-grid/row-action-menu";
import { actionLabelStyles, Button, type ActionVariant } from "@/components/ui/button";

const palette = {
  positive: "#16a34a",
  update: "#2563eb",
  recover: "#d97706",
  remove: "#dc2626",
  neutral: "#64748b",
} satisfies Record<ActionVariant, string>;

const theme = readFileSync("src/app/globals.css", "utf8");

function channels(hex: string) {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
}

function luminance(rgb: number[]) {
  return rgb
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index]!, 0);
}

describe("semantic business buttons", () => {
  it.each(Object.keys(palette) as ActionVariant[])(
    "%s uses its approved palette with readable text on all card and hover surfaces",
    (variant) => {
      expect(theme).toContain(`--action-${variant}: ${palette[variant]};`);
      const weights = [...theme.matchAll(/var\(--action-base\) (\d+)%\s*,\s*(black|white)/g)];
      const surfaces = [
        ...theme.matchAll(/--(?:card|muted): light-dark\((#[\da-f]{6}), (#[\da-f]{6})\)/g),
      ];
      expect(weights).toHaveLength(2);
      expect(surfaces).toHaveLength(6);
      for (const surface of surfaces) {
        weights.forEach(([, percent, mix], mode) => {
          const fraction = Number(percent) / 100;
          const ink = channels(palette[variant]).map(
            (channel) => channel * fraction + (mix === "white" ? 1 - fraction : 0),
          );
          const foreground = luminance(ink) + 0.05;
          const background = luminance(channels(surface[mode + 1]!)) + 0.05;
          expect(
            Math.max(foreground, background) / Math.min(foreground, background),
          ).toBeGreaterThanOrEqual(4.5);
        });
      }
    },
  );

  it("uses the same ink for text and borders while retaining native disabled behavior", () => {
    const html = renderToStaticMarkup(
      createElement(Button, { variant: "update", disabled: true }, "Save"),
    );
    expect(html).toContain(actionLabelStyles("update"));
    expect(html).toContain("border-current");
    expect(html).toContain('disabled=""');
    expect(html).toContain("Save");
  });

  it("omits the action trigger when a row has no available actions", () => {
    expect(
      renderToStaticMarkup(createElement(RowActionMenu, { label: "Role actions", actions: [] })),
    ).toBe("");
  });

  it("renders labeled menu actions and decorative icons using the same semantic ink", () => {
    const html = renderToStaticMarkup(
      createElement(RowActionMenu, {
        label: "Role actions",
        actions: [
          { id: "view", label: "View", variant: "neutral", href: "/account/profile" },
          {
            id: "revoke",
            label: "Revoke",
            variant: "remove",
            icon: createElement("span", null, "−"),
            onSelect: () => undefined,
          },
        ],
      }),
    );
    expect(html).toContain(actionLabelStyles("neutral"));
    expect(html).toContain(actionLabelStyles("remove"));
    expect(html).toContain('aria-label="Role actions"');
    expect(html).toContain('<span aria-hidden="true"><span>−</span></span>Revoke');
    expect(html).toContain('href="/account/profile"');
  });
});
