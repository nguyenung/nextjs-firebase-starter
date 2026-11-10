import type { Timestamp } from "firebase-admin/firestore";

export const USER_ROLE = {
  USER: "user",
  ADMIN: "admin",
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

/** `users/{uid}`: written only by the server; the document id is the Firebase Auth uid. */
export type UserDocument = {
  email: string | null;
  name: string | null;
  role: UserRole;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export const ORDER_STATUS = {
  /** No money received yet. */
  PENDING: "pending",
  /** Received less than the order amount. */
  PARTIAL: "partial",
  /** Received exactly the order amount. */
  PAID: "paid",
  /** Received more than the order amount. */
  OVERPAID: "overpaid",
} as const;

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

/**
 * `orders/{orderCode}`: the document id is the order code, so the payment webhook can find the
 * order straight from the transfer description. Amounts are in VND.
 */
export type OrderDocument = {
  orderCode: string;
  userId: string;
  productCode: string;
  amount: number;
  paidAmount: number;
  status: OrderStatus;
  paidAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

/** Site-wide switches stored in the single `settings/site` document. */
export type SiteSettings = {
  sendUserPaymentEmail: boolean;
  sendAdminPaymentMessage: boolean;
};

export type SiteSettingsDocument = SiteSettings & {
  updatedAt: Timestamp;
};
