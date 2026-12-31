import { expect, it } from "vitest";
import {
  activeNavigationHref,
  containsNavigationHref,
  type NavigationLink,
} from "@/components/layouts/navigation-items";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const links: NavigationLink[] = [
  { id: "orders", label: "Orders", href: "/staff/orders" },
  {
    id: "catalog",
    label: "Catalog",
    children: [
      { id: "products", label: "Products", href: "/staff/catalog/products" },
      { id: "variants", label: "Variants", href: "/staff/catalog/products/variants" },
    ],
  },
];

it("selects the most specific descendant and marks its parent without prefix collisions", () => {
  const current = activeNavigationHref(links, "/staff/catalog/products/variants/10/edit");
  expect(current).toBe("/staff/catalog/products/variants");
  expect(containsNavigationHref(links[1], current)).toBe(true);
  expect(containsNavigationHref(links[0], current)).toBe(false);
  expect(activeNavigationHref(links, "/staff/orders-archive")).toBeUndefined();
  expect(activeNavigationHref(links, "/staff/orders")).toBe("/staff/orders");
});
