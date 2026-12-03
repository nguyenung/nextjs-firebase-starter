"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guards";
import { getMediaByIds, isValidMediaId } from "@/lib/db/media-repository";
import { createProduct, isValidProductCode, updateProduct } from "@/lib/db/product-repository";
import { DISCOUNT_TYPE, MAX_PRODUCT_IMAGES } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";
import { MIN_ORDER_AMOUNT } from "@/lib/pricing";
import { PRODUCTS_CACHE_TAG } from "@/lib/products";

import { endsAfterStart, parseWholeNumber, vietnamDateTimeField } from "../../_lib/form-fields";

/** What the admin typed, sent back with an error so the form keeps it. */
export type ProductFormValues = {
  code: string;
  name: string;
  description: string;
  price: string;
  sortOrder: string;
  active: boolean;
  /** "" for no discount, otherwise a DISCOUNT_TYPE value. */
  discountType: string;
  discountValue: string;
  /** datetime-local values in Vietnam time; "" for no bound. */
  discountStartsAt: string;
  discountEndsAt: string;
  /** Chosen `media` ids, cover first. */
  imageIds: string[];
};

export type ProductFormState =
  | { status: "idle" }
  | { status: "saved"; values: ProductFormValues }
  | { status: "error"; message: string; values: ProductFormValues };

const MAX_PRICE = 1_000_000_000;
const MAX_SORT_ORDER = 1_000_000;

const price = z
  .string()
  .transform((value, ctx) => {
    const amount = parseWholeNumber(value);
    if (amount === null) {
      ctx.addIssue({ code: "custom", message: "Giá phải là số nguyên (VND)." });
      return z.NEVER;
    }
    return amount;
  })
  .pipe(
    z
      .number()
      .min(MIN_ORDER_AMOUNT, `Giá phải từ ${formatVnd(MIN_ORDER_AMOUNT)}.`)
      .max(MAX_PRICE, `Giá tối đa ${formatVnd(MAX_PRICE)}.`),
  );

const discountSchema = z
  .object({
    discountType: z.enum(["", DISCOUNT_TYPE.PERCENT, DISCOUNT_TYPE.FIXED], "Loại giảm giá không hợp lệ."),
    discountValue: z.string().trim(),
    discountStartsAt: vietnamDateTimeField("Thời điểm bắt đầu giảm giá"),
    discountEndsAt: vietnamDateTimeField("Thời điểm kết thúc giảm giá", { end: true }),
  })
  .transform((input, ctx) => {
    if (input.discountType === "") return null;

    const isPercent = input.discountType === DISCOUNT_TYPE.PERCENT;
    const value = parseWholeNumber(input.discountValue);
    if (value === null || (isPercent ? !(value >= 1 && value <= 99) : !(value >= 1))) {
      ctx.addIssue({
        code: "custom",
        message: isPercent ? "Phần trăm giảm phải là số nguyên từ 1 đến 99." : "Số tiền giảm phải là số nguyên dương (VND).",
      });
      return z.NEVER;
    }
    if (input.discountStartsAt && input.discountEndsAt && !endsAfterStart(input.discountStartsAt, input.discountEndsAt)) {
      ctx.addIssue({ code: "custom", message: "Thời điểm kết thúc giảm giá phải sau thời điểm bắt đầu." });
      return z.NEVER;
    }
    return {
      type: input.discountType,
      value,
      startsAt: input.discountStartsAt,
      endsAt: input.discountEndsAt,
    };
  });

const fieldsSchema = z
  .object({
    name: z.string().trim().min(1, "Nhập tên gói.").max(100, "Tên gói tối đa 100 ký tự."),
    description: z.string().trim().max(500, "Mô tả tối đa 500 ký tự."),
    price,
    sortOrder: z
      .string()
      .trim()
      .regex(/^\d+$/, "Thứ tự phải là số nguyên từ 0.")
      .transform(Number)
      .pipe(z.number().max(MAX_SORT_ORDER, "Thứ tự quá lớn.")),
    active: z.boolean(),
    discountType: z.string(),
    discountValue: z.string(),
    discountStartsAt: z.string(),
    discountEndsAt: z.string(),
    imageIds: z
      .array(z.string().refine(isValidMediaId, "Ảnh không hợp lệ."))
      .max(MAX_PRODUCT_IMAGES, `Mỗi gói tối đa ${MAX_PRODUCT_IMAGES} ảnh.`)
      .refine((ids) => new Set(ids).size === ids.length, "Một ảnh được chọn hai lần."),
  })
  .transform(({ discountType, discountValue, discountStartsAt, discountEndsAt, ...fields }, ctx) => {
    const discount = discountSchema.safeParse({ discountType, discountValue, discountStartsAt, discountEndsAt });
    if (!discount.success) {
      for (const issue of discount.error.issues) ctx.addIssue({ code: "custom", message: issue.message });
      return z.NEVER;
    }
    // While it applies, the discount must leave at least the minimum order amount to pay
    if (discount.data) {
      const off =
        discount.data.type === DISCOUNT_TYPE.PERCENT
          ? Math.floor((fields.price * discount.data.value) / 100)
          : discount.data.value;
      if (fields.price - off < MIN_ORDER_AMOUNT) {
        ctx.addIssue({
          code: "custom",
          message: `Giá sau giảm phải từ ${formatVnd(MIN_ORDER_AMOUNT)}.`,
        });
        return z.NEVER;
      }
    }
    return { ...fields, discount: discount.data };
  });

// `/admin/products/new` is the create page, so a product coded "new" could not be opened for editing
const RESERVED_CODES = new Set(["new"]);

const codeSchema = z
  .string()
  .trim()
  .refine(isValidProductCode, "Code chỉ gồm chữ thường, số và dấu -, tối đa 50 ký tự (ví dụ: goi-co-ban).")
  .refine((code) => !RESERVED_CODES.has(code), "Code này được dành riêng, hãy chọn code khác.");

function readValues(formData: FormData): ProductFormValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    code: text("code"),
    name: text("name"),
    description: text("description"),
    price: text("price"),
    sortOrder: text("sortOrder"),
    // An unchecked checkbox is left out of the form data
    active: formData.get("active") === "on",
    discountType: text("discountType"),
    discountValue: text("discountValue"),
    discountStartsAt: text("discountStartsAt"),
    discountEndsAt: text("discountEndsAt"),
    imageIds: formData.getAll("imageIds").filter((value) => typeof value === "string"),
  };
}

/** The chosen images must still be in the library (one could be deleted while the form is open). */
async function missingImages(imageIds: string[]): Promise<boolean> {
  if (imageIds.length === 0) return false;
  return (await getMediaByIds(imageIds)).length !== imageIds.length;
}

const MISSING_IMAGES_MESSAGE = "Có ảnh đã bị xoá khỏi thư viện. Hãy bỏ ảnh đó rồi lưu lại.";

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
}

const FAILED_MESSAGE = "Không lưu được gói. Vui lòng thử lại.";

/** Creates a product and opens the list. Admins only; the code is chosen here and never changes. */
export async function createProductAction(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const code = codeSchema.safeParse(values.code);
  if (!code.success) return { status: "error", message: firstIssue(code.error), values };
  const fields = fieldsSchema.safeParse(values);
  if (!fields.success) return { status: "error", message: firstIssue(fields.error), values };

  try {
    if (await missingImages(fields.data.imageIds)) return { status: "error", message: MISSING_IMAGES_MESSAGE, values };
    const result = await createProduct(code.data, fields.data);
    if (result === "already_exists") {
      return { status: "error", message: `Code "${code.data}" đã được dùng cho một gói khác.`, values };
    }
  } catch (error) {
    console.error("[admin/products] Create failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }

  // The home page lists products through a cache tagged with this; expire it now
  updateTag(PRODUCTS_CACHE_TAG);
  redirect("/admin/products");
}

/**
 * Saves an existing product. Admins only. The code identifies the product and is not editable:
 * past orders keep their price and name, so only new orders see the change.
 */
export async function updateProductAction(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
  await requireAdmin();

  const values = readValues(formData);
  const fields = fieldsSchema.safeParse(values);
  if (!fields.success) return { status: "error", message: firstIssue(fields.error), values };

  try {
    if (await missingImages(fields.data.imageIds)) return { status: "error", message: MISSING_IMAGES_MESSAGE, values };
    if ((await updateProduct(values.code, fields.data)) === "not_found") {
      return { status: "error", message: "Không tìm thấy gói.", values };
    }
  } catch (error) {
    console.error("[admin/products] Update failed:", error);
    return { status: "error", message: FAILED_MESSAGE, values };
  }

  updateTag(PRODUCTS_CACHE_TAG);
  // Re-render the page, so the heading and other server-rendered parts show the saved product
  refresh();
  return { status: "saved", values };
}

const activeSchema = z.object({
  code: codeSchema,
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
});

/** Hides a product from the home page and checkout, or puts it back on sale. Admins only. */
export async function setProductActiveAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const parsed = activeSchema.safeParse({ code: formData.get("code"), active: formData.get("active") });
  if (!parsed.success) throw new Error("Invalid product visibility form");

  if ((await updateProduct(parsed.data.code, { active: parsed.data.active })) === "not_found") {
    throw new Error(`Product ${parsed.data.code} not found`);
  }

  updateTag(PRODUCTS_CACHE_TAG);
  refresh();
}
