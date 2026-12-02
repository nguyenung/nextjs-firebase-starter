"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button, buttonClasses } from "@/components/Button";

import {
  createProductAction,
  updateProductAction,
  type ProductFormState,
  type ProductFormValues,
} from "../_lib/actions";

type Props = {
  mode: "create" | "edit";
  initialValues: ProductFormValues;
  /** Shown under the price, e.g. the minimum amount. */
  priceHint: string;
};

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";

export function ProductForm({ mode, initialValues, priceHint }: Props) {
  const [state, formAction, isPending] = useActionState<ProductFormState, FormData>(
    mode === "create" ? createProductAction : updateProductAction,
    { status: "idle" },
  );
  // React resets the form after the action; defaults follow what was last submitted, so a
  // rejected form keeps the admin's input
  const values = state.status === "idle" ? initialValues : state.values;

  return (
    <form action={formAction} className="mt-6 max-w-xl space-y-5">
      <div>
        <label htmlFor="code" className="block text-sm font-medium">
          Code
        </label>
        {mode === "create" ? (
          <>
            <input
              id="code"
              name="code"
              required
              maxLength={50}
              defaultValue={values.code}
              placeholder="goi-co-ban"
              className={inputClasses}
            />
            <p className="mt-1 text-xs text-foreground/60">
              Chữ thường, số và dấu -. Dùng trong đường dẫn và đơn hàng; không đổi được sau khi tạo.
            </p>
          </>
        ) : (
          <>
            <input type="hidden" name="code" value={values.code} />
            <p id="code" className="mt-1 font-mono text-sm">
              {values.code}
            </p>
            <p className="mt-1 text-xs text-foreground/60">Code không đổi được: đơn hàng tham chiếu gói bằng code.</p>
          </>
        )}
      </div>

      <div>
        <label htmlFor="name" className="block text-sm font-medium">
          Tên gói
        </label>
        <input id="name" name="name" required maxLength={100} defaultValue={values.name} className={inputClasses} />
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium">
          Mô tả
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={500}
          defaultValue={values.description}
          className={inputClasses}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="price" className="block text-sm font-medium">
            Giá (VND)
          </label>
          <input
            id="price"
            name="price"
            required
            inputMode="numeric"
            defaultValue={values.price}
            className={inputClasses}
          />
          <p className="mt-1 text-xs text-foreground/60">{priceHint}</p>
        </div>
        <div>
          <label htmlFor="sortOrder" className="block text-sm font-medium">
            Thứ tự
          </label>
          <input
            id="sortOrder"
            name="sortOrder"
            required
            inputMode="numeric"
            defaultValue={values.sortOrder}
            className={inputClasses}
          />
          <p className="mt-1 text-xs text-foreground/60">Số nhỏ hiện trước trên trang chủ.</p>
        </div>
      </div>

      <label className="flex gap-3">
        <input type="checkbox" name="active" defaultChecked={values.active} className="mt-1 size-4" />
        <span>
          <span className="block text-sm font-medium">Đang bán</span>
          <span className="block text-xs text-foreground/60">Bỏ chọn để ẩn gói khỏi trang chủ và không cho mua.</span>
        </span>
      </label>

      {mode === "edit" && (
        <p className="rounded-md bg-foreground/5 p-3 text-xs text-foreground/70">
          Đổi giá hay tên chỉ áp dụng cho đơn mới; đơn đã tạo giữ giá và tên lúc mua.
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Đang lưu..." : mode === "create" ? "Tạo gói" : "Lưu gói"}
        </Button>
        <Link href="/admin/products" className={buttonClasses({ variant: "ghost" })}>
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
