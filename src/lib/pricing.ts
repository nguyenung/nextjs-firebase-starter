/**
 * Smallest amount an order may cost, in VND. Payments are bank transfers and a paid order is one
 * that received money, so there are no free orders; product prices (and, later, discounts) must
 * keep every order at or above this.
 */
export const MIN_ORDER_AMOUNT = 10_000;
