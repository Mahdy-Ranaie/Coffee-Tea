import type { OrderStatus } from "@/domain/entities/order";

/** Customer-visible profile and bounded order summaries with no internal data. */
export type CustomerDashboardData = {
  profile: { name: string; code: string; mobile: string };
  orders: {
    number: string;
    status: OrderStatus;
    createdAt: string;
    total: string;
    invoiceNumber?: string;
  }[];
};

/** Reads the profile and visible order history for a verified customer scope. */
export interface ICustomerDashboardRepository {
  /** Returns the active customer's read model or null when its profile is unavailable. */
  readDashboard(customerId: number): Promise<CustomerDashboardData | null>;
}
