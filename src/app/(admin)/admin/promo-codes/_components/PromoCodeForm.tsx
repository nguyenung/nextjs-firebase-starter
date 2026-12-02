"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button, buttonClasses } from "@/components/Button";
import { DISCOUNT_TYPE } from "@/lib/db/types";

import { DateTimeInput } from "../../_components/DateTimeInput";
import { END_OF_DAY, START_OF_DAY } from "../../_lib/vietnam-time";

import {
  createPromoCodeAction,
  updatePromoCodeAction,
  type PromoCodeFormState,
  type PromoCodeFormValues,
} from "../_lib/actions";

type Props = {
  mode: "create" | "edit";
  initialValues: PromoCodeFormValues;
  /** Every product, hidden ones included, for the "applies to" checkboxes. */
  products: { code: string; name: string; active: boolean }[];
  /** Orders already created with the code; shown next to the total limit when editing. */
  redemptionCount?: number;
};

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";
const hintClasses = "mt-1 text-xs text-foreground/60";

export function PromoCodeForm({ mode, initialValues, products, redemptionCount }: Props) {
  const [state, formAction, isPending] = useActionState<PromoCodeFormState, FormData>(
    mode === "create" ? createPromoCodeAction : updatePromoCodeAction,
    { status: "idle" },
  );
  // React resets the form after every action, back to each field's default. Defaults follow what
  // was last submitted, and the form is remounted whenever that changes, because a <select> (and
  // checkboxes) only take their defaults on mount. See ProductForm for the bug this avoids.
  const values = state.status === "idle" ? initialValues : state.values;
  const formKey = state.status === "idle" ? "initial" : JSON.stringify(state.values);

  return (
    <form key={formKey} action={formAction} className="mt-6 max-w-2xl space-y-5">
      <div>
        <label htmlFor="code" className="block text-sm font-medium">
          Mã
        </label>
        {mode === "create" ? (
          <>
            <input
              id="code"
              name="code"
              required
              maxLength={32}
              autoComplete="off"
              defaultValue={values.code}
              placeholder="TET2027"
              className={`${inputClasses} uppercase`}
            />
            <p className={hintClasses}>3–32 ký tự: chữ, số, dấu - hoặc _. Không đổi được sau khi tạo.</p>
          </>
        ) : (
          <>
            <input type="hidden" name="code" value={values.code} />
            <p id="code" className="mt-1 font-mono text-sm">
              {values.code}
            </p>
            <p className={hintClasses}>Mã không đổi được: đơn hàng và lượt dùng tham chiếu tới mã.</p>
          </>
        )}
      </div>

      <fieldset className="grid gap-4 rounded-lg border border-foreground/15 p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-medium">Mức giảm</legend>
        <div>
          <label htmlFor="type" className="block text-sm">
            Loại
          </label>
          <select id="type" name="type" defaultValue={values.type} className={inputClasses}>
            <option value={DISCOUNT_TYPE.PERCENT}>Phần trăm (%)</option>
            <option value={DISCOUNT_TYPE.FIXED}>Số tiền (VND)</option>
          </select>
        </div>
        <div>
          <label htmlFor="value" className="block text-sm">
            Giá trị
          </label>
          <input
            id="value"
            name="value"
            required
            inputMode="numeric"
            defaultValue={values.value}
            placeholder="10 hoặc 50.000"
            className={inputClasses}
          />
        </div>
        <div>
          <label htmlFor="maxDiscount" className="block text-sm">
            Giảm tối đa (VND)
          </label>
          <input
            id="maxDiscount"
            name="maxDiscount"
            inputMode="numeric"
            defaultValue={values.maxDiscount}
            className={inputClasses}
          />
          <p className={hintClasses}>Chỉ cho loại phần trăm. Bỏ trống: không giới hạn.</p>
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-lg border border-foreground/15 p-4">
        <legend className="px-1 text-sm font-medium">Điều kiện</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="minOrderAmount" className="block text-sm">
              Giá trị đơn tối thiểu (VND)
            </label>
            <input
              id="minOrderAmount"
              name="minOrderAmount"
              inputMode="numeric"
              defaultValue={values.minOrderAmount}
              className={inputClasses}
            />
            <p className={hintClasses}>So với giá sau giảm giá gói. Bỏ trống: không yêu cầu.</p>
          </div>
          <div />
          <DateTimeInput name="startsAt" label="Bắt đầu" defaultValue={values.startsAt} defaultTime={START_OF_DAY} />
          <DateTimeInput name="endsAt" label="Kết thúc" defaultValue={values.endsAt} defaultTime={END_OF_DAY} />
        </div>
        <p className="text-xs text-foreground/60">Giờ Việt Nam. Bỏ trống bắt đầu hoặc kết thúc để không giới hạn phía đó.</p>

        <div>
          <p className="text-sm">Gói áp dụng</p>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
            {products.map((product) => (
              <label key={product.code} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="productCodes"
                  value={product.code}
                  defaultChecked={values.productCodes.includes(product.code)}
                  className="size-4"
                />
                {product.name} <code className="text-xs text-foreground/60">{product.code}</code>
                {!product.active && <span className="text-xs text-foreground/50">(đã ẩn)</span>}
              </label>
            ))}
          </div>
          <p className={hintClasses}>Không chọn gói nào: áp dụng cho mọi gói.</p>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-lg border border-foreground/15 p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">Giới hạn lượt dùng</legend>
        <div>
          <label htmlFor="maxRedemptions" className="block text-sm">
            Tổng số lượt
          </label>
          <input
            id="maxRedemptions"
            name="maxRedemptions"
            inputMode="numeric"
            defaultValue={values.maxRedemptions}
            className={inputClasses}
          />
          <p className={hintClasses}>
            Bỏ trống: không giới hạn.
            {redemptionCount !== undefined &&
              ` Đã dùng ${redemptionCount} lượt; đặt thấp hơn số này thì mã hết lượt ngay.`}
          </p>
        </div>
        <div>
          <label htmlFor="perUserLimit" className="block text-sm">
            Số lượt mỗi người
          </label>
          <input
            id="perUserLimit"
            name="perUserLimit"
            inputMode="numeric"
            defaultValue={values.perUserLimit}
            className={inputClasses}
          />
          <p className={hintClasses}>Bỏ trống: không giới hạn.</p>
        </div>
        <p className="text-xs text-foreground/60 sm:col-span-2">
          Lượt được tính khi đơn được tạo, kể cả đơn chưa thanh toán.
        </p>
      </fieldset>

      <label className="flex gap-3">
        <input type="checkbox" name="active" defaultChecked={values.active} className="mt-1 size-4" />
        <span>
          <span className="block text-sm font-medium">Đang bật</span>
          <span className="block text-xs text-foreground/60">Bỏ chọn để khách không dùng được mã này nữa.</span>
        </span>
      </label>

      {mode === "edit" && (
        <p className="rounded-md bg-foreground/5 p-3 text-xs text-foreground/70">
          Sửa mã chỉ áp dụng cho đơn tạo từ bây giờ; đơn đã tạo giữ nguyên số tiền đã giảm.
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Đang lưu..." : mode === "create" ? "Tạo mã" : "Lưu mã"}
        </Button>
        <Link href="/admin/promo-codes" className={buttonClasses({ variant: "ghost" })}>
          Về danh sách
        </Link>
        {state.status === "saved" && !isPending && (
          <p role="status" className="text-sm text-green-700 dark:text-green-400">
            Đã lưu.
          </p>
        )}
        {state.status === "error" && !isPending && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
