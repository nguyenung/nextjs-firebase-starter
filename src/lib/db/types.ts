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
  /** Admins only: admin notifications created before this are read. Missing until the first read. */
  notificationsReadAt?: Timestamp;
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
  /**
   * The product's name when the order was created, so renaming or hiding the product later does not
   * change past orders. Missing on orders created before products moved to Firestore (emulator data
   * only); show `productCode` instead.
   */
  productName?: string;
  /** The product's price before any discount. Missing on orders created before discounts existed. */
  listPrice?: number;
  /** VND taken off by the product's own discount; 0 when none applied. Missing like `listPrice`. */
  productDiscount?: number;
  /** Promo code applied when the order was created; null for none. Missing on older orders. */
  promoCode?: string | null;
  /** VND taken off by `promoCode`, after the product discount; 0 without a code. Missing like `promoCode`. */
  promoDiscount?: number;
  /** What the customer must pay: `listPrice - productDiscount - promoDiscount`. Payments are matched against this. */
  amount: number;
  paidAmount: number;
  status: OrderStatus;
  paidAt: Timestamp | null;
  /**
   * An admin should look at the order: set when a payment leaves it short or overpaid, cleared when
   * a payment makes it exactly paid or an admin marks it handled (with a note). Kept apart from
   * `status`, which stays the truth about the money.
   */
  needsAttention: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

/** Product codes are document ids and appear in URLs: lowercase letters, digits and `-` only. */
export const PRODUCT_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Longest product code accepted; keeps ids and URLs short. */
export const PRODUCT_CODE_MAX_LENGTH = 50;
/** Images per product; the first is the cover. */
export const MAX_PRODUCT_IMAGES = 8;

export const DISCOUNT_TYPE = {
  /** `value` is a whole percentage, 1–99, rounded down to whole VND. */
  PERCENT: "percent",
  /** `value` is an amount in VND. */
  FIXED: "fixed",
} as const;

export type DiscountType = (typeof DISCOUNT_TYPE)[keyof typeof DISCOUNT_TYPE];

/** A product's own discount; applies while `startsAt <= now < endsAt` (null = unbounded on that side). */
export type ProductDiscount = {
  type: DiscountType;
  value: number;
  startsAt: Timestamp | null;
  endsAt: Timestamp | null;
};

/**
 * `products/{code}`: something a visitor can buy. The document id is the product code, which orders
 * reference, so it never changes after creation. Products are never deleted: `active: false` hides
 * one from the home page and checkout while past orders keep showing it.
 */
export type ProductDocument = {
  name: string;
  description: string;
  /** VND, positive integer. The price of new orders only; orders keep the amount they were created with. */
  price: number;
  active: boolean;
  /** Ascending order on the home page. */
  sortOrder: number;
  /** Missing on products saved before discounts existed; read it as null. */
  discount?: ProductDiscount | null;
  /** `media` ids in display order; the first is the cover. Missing on products saved before images: read it as []. */
  imageIds?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

/** Promo codes are document ids, stored uppercase; customers may type them in any case. */
export const PROMO_CODE_PATTERN = /^[A-Z0-9_-]{3,32}$/;

/**
 * `promoCodes/{CODE}`: a code a customer types at checkout. Applied after the product's own
 * discount; at most one per order. Validated and redeemed in the transaction that creates the order.
 */
export type PromoCodeDocument = {
  type: DiscountType;
  /** Whole percentage 1–99 for PERCENT, VND for FIXED. */
  value: number;
  /** Cap on the VND taken off by a percentage; null for no cap. */
  maxDiscount: number | null;
  /** Price after the product discount must be at least this; null for no minimum. */
  minOrderAmount: number | null;
  /** Products it applies to; null for all. */
  productCodes: string[] | null;
  startsAt: Timestamp | null;
  endsAt: Timestamp | null;
  /** Total redemptions allowed; null for unlimited. */
  maxRedemptions: number | null;
  /** Redemptions allowed per user; null for unlimited. */
  perUserLimit: number | null;
  /** Orders created with the code so far; counted when the order is created, paid or not. */
  redemptionCount: number;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

/** `promoCodes/{CODE}/redemptions/{orderCode}`: one use of a code, written with the order. */
export type PromoRedemptionDocument = {
  userId: string;
  /** VND the code took off that order. */
  discount: number;
  createdAt: Timestamp;
};

/**
 * `media/{id}`: one uploaded file, shared by every feature that shows images (products today,
 * banners later); features store the media id, never the URL. Created only after the server has
 * checked the uploaded object in the bucket.
 */
export type MediaDocument = {
  /** Object key in the bucket, e.g. `media/<id>.webp`; the URL is built from env when read. */
  key: string;
  contentType: string;
  /** Bytes. */
  size: number;
  /** Pixels, as measured by the admin's browser; null when it could not tell. */
  width: number | null;
  height: number | null;
  /** Alternative text for screen readers and when the image fails to load. */
  alt: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export const ADMIN_NOTIFICATION_TYPE = {
  /** Money arrived and was applied to an order. */
  PAYMENT_RECEIVED: "payment_received",
  /** Money arrived that matches no order. */
  PAYMENT_UNMATCHED: "payment_unmatched",
} as const;

export type AdminNotificationType = (typeof ADMIN_NOTIFICATION_TYPE)[keyof typeof ADMIN_NOTIFICATION_TYPE];

/**
 * `adminNotifications/{id}`: in-app notices for admins, read in realtime by the admin pages through
 * the client SDK (rules allow admins only). Written by the server in the transaction that records
 * the event; the id comes from the event, so a retried event cannot notify twice.
 */
export type AdminNotificationDocument = {
  type: AdminNotificationType;
  amount: number;
  /** The matched order; for an unmatched transfer, the code found in the memo, if any. */
  orderCode: string | null;
  /** The order's status after the payment; null when unmatched. */
  orderStatus: OrderStatus | null;
  /** Who paid, e.g. the customer's email; null when unknown. */
  customer: string | null;
  createdAt: Timestamp;
};

export const ORDER_NOTE_KIND = {
  /** A free-form admin note. */
  NOTE: "note",
  /** Written when an admin marks an order that needed attention as handled. */
  RESOLUTION: "resolution",
} as const;

export type OrderNoteKind = (typeof ORDER_NOTE_KIND)[keyof typeof ORDER_NOTE_KIND];

/** `orders/{orderCode}/notes/{noteId}`: admin-only notes on an order, never shown to the customer. */
export type OrderNoteDocument = {
  kind: OrderNoteKind;
  text: string;
  authorId: string;
  /** Copied at write time, so the note still shows who wrote it if the user changes or goes away. */
  authorEmail: string | null;
  createdAt: Timestamp;
};

export const PAYMENT_TRANSACTION_STATUS = {
  /** Applied to the order in `orderCode`. */
  MATCHED: "matched",
  /** No order code in the transfer, or no such order; left for an admin to reconcile. */
  UNMATCHED: "unmatched",
  /** Unmatched, and an admin decided it belongs to no order (e.g. a mistaken transfer, refunded). */
  IGNORED: "ignored",
} as const;

export type PaymentTransactionStatus = (typeof PAYMENT_TRANSACTION_STATUS)[keyof typeof PAYMENT_TRANSACTION_STATUS];

/**
 * `paymentTransactions/{sepayId}`: one incoming bank transfer reported by SePay. The document id is
 * SePay's transaction id, so a retried webhook finds it and is not applied twice. Amounts are in VND.
 */
export type PaymentTransactionDocument = {
  amount: number;
  /** Transfer memo as sent by the bank. */
  content: string;
  /** Payment code SePay extracted from the memo, if any. */
  code: string | null;
  /** Order the transfer was matched to; for unmatched transfers, the code found but not in `orders`. */
  orderCode: string | null;
  status: PaymentTransactionStatus;
  /** When the bank recorded it; falls back to the time the webhook arrived. */
  transactionDate: Timestamp;
  gateway: string | null;
  accountNumber: string | null;
  referenceCode: string | null;
  createdAt: Timestamp;
  /** Set when an admin settled an unmatched transfer: attached it to an order, or ignored it. */
  resolution?: PaymentResolution;
};

export type PaymentResolution = {
  byId: string;
  /** Copied at write time, so the record still shows who did it if the user changes or goes away. */
  byEmail: string | null;
  at: Timestamp;
  note: string | null;
};

/** Site-wide switches stored in the single `settings/site` document. */
export type SiteSettings = {
  sendUserPaymentEmail: boolean;
  sendAdminPaymentMessage: boolean;
};

export type SiteSettingsDocument = SiteSettings & {
  updatedAt: Timestamp;
};

export const NOTIFICATION_CHANNEL = {
  EMAIL: "email",
  MESSAGE: "message",
} as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNEL)[keyof typeof NOTIFICATION_CHANNEL];

export const NOTIFICATION_JOB_STATUS = {
  /** Waiting to be sent, including retries after a failed attempt. */
  QUEUED: "queued",
  /** Claimed by a processor run; reclaimable once `nextAttemptAt` (the lease) passes. */
  PROCESSING: "processing",
  SENT: "sent",
  /** Processed in dry-run mode: rendered but not handed to the provider. */
  DRY_RUN: "dry_run",
  /** Gave up after the maximum number of attempts. */
  FAILED: "failed",
} as const;

export type NotificationJobStatus = (typeof NOTIFICATION_JOB_STATUS)[keyof typeof NOTIFICATION_JOB_STATUS];

export const NOTIFICATION_TEMPLATE = {
  /** Email to the user when their payment is received. */
  PAYMENT_RECEIVED: "payment_received",
  /** Message to the admin chat when a payment is received. */
  ADMIN_PAYMENT_RECEIVED: "admin_payment_received",
} as const;

export type NotificationTemplate = (typeof NOTIFICATION_TEMPLATE)[keyof typeof NOTIFICATION_TEMPLATE];

/**
 * `notificationJobs/{jobId}`: the outbox shared by all channels. Jobs are written in the same
 * transaction as the change they report and sent later by the cron processor.
 */
export type NotificationJobDocument = {
  channel: NotificationChannel;
  template: NotificationTemplate;
  /** Email address for the email channel; null for the message channel sends to the admin chat. */
  to: string | null;
  /** Template variables. */
  data: Record<string, string | number>;
  status: NotificationJobStatus;
  attemptCount: number;
  /** Earliest time the processor may (re)try the job; while processing, the end of the lease. */
  nextAttemptAt: Timestamp;
  lastError: string | null;
  sentAt: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

/** Page slugs are document ids and the page's URL (`/{slug}`): lowercase letters, digits and `-`. */
export const PAGE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PAGE_SLUG_MAX_LENGTH = 80;

/**
 * `pages/{slug}`: a static page (about us, policies...). Written by admins through the Admin SDK
 * only; the slug never changes, since menus link to pages by slug.
 */
export type PageDocument = {
  title: string;
  /** Meta description for search engines; may be empty. */
  description: string;
  /** Tiptap document JSON, checked by validateRichText before it is stored. A string, not a map:
   *  nested lists could exceed Firestore's 20 levels of nesting. */
  content: string;
  /** Unpublished pages are drafts: their URL is a 404. */
  published: boolean;
  /** Library images in `content`, derived by the server on every save; blocks deleting them. Missing on
   *  pages saved before images: read it as []. */
  mediaIds?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export const MENU_ITEM_TYPE = {
  /** Links to a static page by slug; shown only while that page is published. */
  PAGE: "page",
  /** Links to a URL: `https://...`, `http://...` or a path on this site (`/...`). */
  URL: "url",
} as const;

export type MenuItemType = (typeof MENU_ITEM_TYPE)[keyof typeof MENU_ITEM_TYPE];

export const MAX_MENU_ITEMS = 10;
export const MENU_LABEL_MAX_LENGTH = 40;

export type MenuItem = {
  label: string;
  type: MenuItemType;
  /** Set for PAGE items, null otherwise. */
  pageSlug: string | null;
  /** Set for URL items, null otherwise. */
  url: string | null;
  newTab: boolean;
};

/** The site's menus, stored in the single `settings/menus` document. */
export type SiteMenus = {
  header: MenuItem[];
  footer: MenuItem[];
};

export type SiteMenusDocument = SiteMenus & { updatedAt: Timestamp };

export const ANNOUNCEMENT_MESSAGE_MAX_LENGTH = 200;
export const ANNOUNCEMENT_LINK_LABEL_MAX_LENGTH = 30;

/** Background colors of the announcement bar; a fixed palette keeps the text readable. */
export const ANNOUNCEMENT_COLOR = {
  DARK: "dark",
  BLUE: "blue",
  GREEN: "green",
  AMBER: "amber",
  RED: "red",
  VIOLET: "violet",
} as const;

export type AnnouncementColor = (typeof ANNOUNCEMENT_COLOR)[keyof typeof ANNOUNCEMENT_COLOR];

/** The bar above the header of every public page, stored in the single `settings/announcement` document. */
export type AnnouncementDocument = {
  /** Plain text. */
  message: string;
  /** `https://...`, `http://...` or a path on this site (`/...`); null for no link. */
  linkUrl: string | null;
  /** Text of the link; null shows a default. */
  linkLabel: string | null;
  enabled: boolean;
  color: AnnouncementColor;
  /** Shown from this moment; null for no bound. */
  startsAt: Timestamp | null;
  /** Hidden from this moment (the last millisecond of the chosen minute); null for no bound. */
  endsAt: Timestamp | null;
  /** Also the announcement's version: a visitor who closed it sees it again after an edit. */
  updatedAt: Timestamp;
};

export const MAX_BANNER_SLIDES = 5;
export const BANNER_TITLE_MAX_LENGTH = 80;
export const BANNER_DESCRIPTION_MAX_LENGTH = 200;
export const BANNER_LINK_LABEL_MAX_LENGTH = 30;

/** One slide of the home banner; only the image is required. */
export type BannerSlide = {
  mediaId: string;
  title: string | null;
  description: string | null;
  /** `https://...`, `http://...` or a path on this site (`/...`); null for no button. */
  linkUrl: string | null;
  /** Button text; null shows a default. */
  linkLabel: string | null;
};

/** The home banner as saved: the slides, and whether the home page shows them. */
export type HomeBanner = {
  /** Off hides the banner but keeps its slides (and their images stay in use). */
  enabled: boolean;
  slides: BannerSlide[];
};

/** The home page banner, stored in the single `settings/homeBanner` document. */
export type HomeBannerDocument = HomeBanner & {
  /** Every slide's media id, derived on save, so deleting media can check them. */
  mediaIds: string[];
  updatedAt: Timestamp;
};
