"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { listProducts } from "@/lib/db/product-repository";
import {
  createPromoCode,
  isValidPromoCode,
  updatePromoCode,
  type PromoCodeFields,
} from "@/lib/db/promo-code-repository";
import { DISCOUNT_TYPE } from "@/lib/db/types";
import { normalizePromoCode } from "@/lib/pricing";

import { endsAfterStart, parseWholeNumber, vietnamDateTimeField } from "../../_lib/form-fields";

/** What the admin typed, sent back with an error so the form keeps it. */
export type PromoCodeFormValues = {
  code: string;
  /** A DISCOUNT_TYPE value. */
  type: string;
  value: string;
  maxDiscount: string;
  minOrderAmount: string;
  /** Selected products; none means every product. */
  productCodes: string[];
  /** datetime-local values in Vietnam time; "" for no bound. */
  startsAt: string;
  endsAt: string;
  maxRedemptions: string;
  perUserLimit: string;
  active: boolean;
};

export type PromoCodeFormState =
  | { status: "idle" }
  | { status: "saved"; values: PromoCodeFormValues }
  | { status: "error"; message: string; values: PromoCodeFormValues };

const MAX_AMOUNT = 1_000_000_000;

/** An optional whole number at least `min`; "" means none. */
function optionalWholeNumber(message: string, min: number) {
  return z.string().transform((input, ctx) => {
    if (input.trim() === "") return null;
    const value = parseWholeNumber(input);
    if (value === null || value < min || value > MAX_AMOUNT) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return value;
  });
}

const termsSchema = z
  .object({
    type: z.enum([DISCOUNT_TYPE.PERCENT, DISCOUNT_TYPE.FIXED], "Loại giảm giá không hợp lệ."),
    value: z.string(),
    maxDiscount: optionalWholeNumber("Mức giảm tối đa phải là số nguyên dương (VND).", 1),
    minOrderAmount: optionalWholeNumber("Giá trị đơn tối thiểu phải là số nguyên (VND).", 0),
    productCodes: z.array(z.string()),
    startsAt: vietnamDateTimeField("Thời điểm bắt đầu"),
    endsAt: vietnamDateTimeField("Thời điểm kết thúc", { end: true }),
    maxRedemptions: optionalWholeNumber("Tổng số lượt phải là số nguyên từ 1.", 1),
    perUserLimit: optionalWholeNumber("Số lượt mỗi người phải là số nguyên từ 1.", 1),
    active: z.boolean(),
  })
  .transform((input, ctx): PromoCodeFields => {
    const isPercent = input.type === DISCOUNT_TYPE.PERCENT;
    const value = parseWholeNumber(input.value);
    if (value === null || (isPercent ? !(value >= 1 && value <= 99) : !(value >= 1 && value <= MAX_AMOUNT))) {
      ctx.addIssue({
        code: "custom",
        message: isPercent ? "Phần trăm giảm phải là số nguyên từ 1 đến 99." : "Số tiền giảm phải là số nguyên dương (VND).",
      });
      return z.NEVER;
    }
    if (input.startsAt && input.endsAt && !endsAfterStart(input.startsAt, input.endsAt)) {
      ctx.addIssue({ code: "custom", message: "Thời điểm kết thúc phải sau thời điểm bắt đầu." });
      return z.NEVER;
    }
    return {
      type: input.type,
      value,
      // A cap only limits a percentage; a fixed amount is its own cap
      maxDiscount: isPercent ? input.maxDiscount : null,
      minOrderAmount: input.minOrderAmount,
      productCodes: input.productCodes.length > 0 ? [...new Set(input.productCodes)].sort() : null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      maxRedemptions: input.maxRedemptions,
      perUserLimit: input.perUserLimit,
      active: input.active,
    };
  });

const codeSchema = z
  .string()
  .transform(normalizePromoCode)
  .refine(isValidPromoCode, "Mã gồm 3–32 ký tự: chữ, số, dấu - hoặc _ (ví dụ: TET2027).");

function readValues(formData: FormData): PromoCodeFormValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    code: text("code"),
    type: text("type"),
    value: text("value"),
    maxDiscount: text("maxDiscount"),
    minOrderAmount: text("minOrderAmount"),
    productCodes: formData.getAll("productCodes").filter((value): value is string => typeof value === "string"),
    startsAt: text("startsAt"),
    endsAt: text("endsAt"),
    maxRedemptions: text("maxRedemptions"),
    perUserLimit: text("perUserLimit"),
    // An unchecked checkbox is left out of the form data
    active: formData.get("active") === "on",
  };
}

/** Parses the terms and checks the chosen products exist; an error message otherwise. */
async function parseTerms(values: PromoCodeFormValues): Promise<{ ok: true; fields: PromoCodeFields } | { ok: false; message: string }> {
  const parsed = termsSchema.safeParse(values);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." };
  if (parsed.data.productCodes) {
    const known = new Set((await listProducts()).map((product) => product.code));
    if (!parsed.data.productCodes.every((code) => known.has(code))) {
      return { ok: false, message: "Có gói không tồn tại trong danh sách gói áp dụng." };
    }
  }
  return { ok: true, fields: parsed.data };
}

const FAILED_MESSAGE = "Không lưu được mã. Vui lòng thử lại.";

/** Creates a promo code with no redemptions and opens the list. Admins only; the code never changes. */
export async function createPromoCodeAction(
  _previous: PromoCodeFormState,
  formData: FormData,
): Promise<PromoCodeFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const code = codeSchema.safeParse(values.code);
  if (!code.success) return { status: "error", message: code.error.issues[0]?.message ?? "Mã không hợp lệ.", values };
  const terms = await parseTerms(values);
  if (!terms.ok) return { status: "error", message: terms.message, values };

  try {
    if ((await createPromoCode(code.data, terms.fields)) === "already_exists") {
      return { status: "error", message: `Mã ${code.data} đã tồn tại.`, values };
    }
  } catch (error) {
    console.error("[admin/promo-codes] Create failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }
  redirect("/admin/promo-codes");
}

/**
 * Saves the terms of an existing code. Admins only. The code and its redemption count are not
 * editable; new terms apply to orders created from now on, past orders keep their discount.
 */
export async function updatePromoCodeAction(
  _previous: PromoCodeFormState,
  formData: FormData,
): Promise<PromoCodeFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const terms = await parseTerms(values);
  if (!terms.ok) return { status: "error", message: terms.message, values };

  try {
    if ((await updatePromoCode(values.code, terms.fields)) === "not_found") {
      return { status: "error", message: "Không tìm thấy mã.", values };
    }
  } catch (error) {
    console.error("[admin/promo-codes] Update failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }
  // Re-render the page, so the status and usage shown beside the form match what was saved
  refresh();
  return { status: "saved", values };
}

const activeSchema = z.object({
  code: z.string().refine(isValidPromoCode),
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

/** Turns a code on or off. Admins only. Codes are never deleted: orders refer to them. */
export async function setPromoCodeActiveAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = activeSchema.safeParse({ code: formData.get("code"), active: formData.get("active") });
  if (!parsed.success) throw new Error("Invalid promo code switch form");
  if ((await updatePromoCode(parsed.data.code, { active: parsed.data.active })) === "not_found") {
    throw new Error(`Promo code ${parsed.data.code} not found`);
  }
  refresh();
}
