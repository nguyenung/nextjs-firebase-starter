"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button, buttonClasses } from "@/components/Button";
import { DISCOUNT_TYPE, MAX_PRODUCT_IMAGES } from "@/lib/db/types";
import { formatVnd } from "@/lib/format";
import type { MediaItem } from "@/lib/media/types";
import { MIN_ORDER_AMOUNT } from "@/lib/pricing";

import { DateTimeInput } from "../../_components/DateTimeInput";
import { MediaPicker } from "../../_components/MediaPicker";
import { END_OF_DAY, START_OF_DAY } from "../../_lib/vietnam-time";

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
  /** The product's images as stored, for the picker. */
  initialImages: MediaItem[];
  /** Whether storage is configured, so images can be picked and uploaded. */
  storageEnabled: boolean;
};

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";

export function ProductForm({ mode, initialValues, priceHint, initialImages, storageEnabled }: Props) {
  const [state, formAction, isPending] = useActionState<ProductFormState, FormData>(
    mode === "create" ? createProductAction : updateProductAction,
    { status: "idle" },
  );
  // React resets the form after every action, back to each field's default. Defaults follow what
  // was last submitted, so a rejected form keeps the admin's input and a saved one shows what was
  // saved. A <select> only takes its defaultValue on mount, so the form is remounted (new key)
  // whenever the submitted values change; otherwise the reset would put the discount type back to
  // the value the page loaded with, and the next save would quietly write that back.
  const values = state.status === "idle" ? initialValues : state.values;
  const formKey = state.status === "idle" ? "initial" : JSON.stringify(state.values);
  // Held here, outside the keyed form, so remounting it keeps the chosen images
  const [images, setImages] = useState(initialImages);

  return (
    <form key={formKey} action={formAction} className="mt-6 max-w-xl space-y-5">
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

      <fieldset className="space-y-4 rounded-lg border border-foreground/15 p-4">
        <legend className="px-1 text-sm font-medium">Giảm giá</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="discountType" className="block text-sm">
              Loại
            </label>
            <select id="discountType" name="discountType" defaultValue={values.discountType} className={inputClasses}>
              <option value="">Không giảm</option>
              <option value={DISCOUNT_TYPE.PERCENT}>Phần trăm (%)</option>
              <option value={DISCOUNT_TYPE.FIXED}>Số tiền (VND)</option>
            </select>
          </div>
          <div>
            <label htmlFor="discountValue" className="block text-sm">
              Mức giảm
            </label>
            <input
              id="discountValue"
              name="discountValue"
              inputMode="numeric"
              defaultValue={values.discountValue}
              placeholder="20 hoặc 50.000"
              className={inputClasses}
            />
          </div>
          <DateTimeInput
            name="discountStartsAt"
            label="Bắt đầu"
            defaultValue={values.discountStartsAt}
            defaultTime={START_OF_DAY}
          />
          <DateTimeInput name="discountEndsAt" label="Kết thúc" defaultValue={values.discountEndsAt} defaultTime={END_OF_DAY} />
        </div>
        <p className="text-xs text-foreground/60">
          Giờ Việt Nam. Bỏ trống bắt đầu hoặc kết thúc để không giới hạn phía đó. Giá sau giảm phải từ{" "}
          {formatVnd(MIN_ORDER_AMOUNT)}. Trang chủ cập nhật trong vài phút khi đợt giảm bắt đầu hay kết thúc.
        </p>
      </fieldset>

      <fieldset className="rounded-lg border border-foreground/15 p-4">
        <legend className="px-1 text-sm font-medium">Ảnh</legend>
        <p className="mb-3 text-xs text-foreground/60">
          Tối đa {MAX_PRODUCT_IMAGES} ảnh. Trang chủ hiện tất cả, ảnh đầu tiên (ảnh đại diện) hiện trước; checkout chỉ hiện ảnh đại diện.
        </p>
        <MediaPicker
          name="imageIds"
          value={images}
          onChange={setImages}
          max={MAX_PRODUCT_IMAGES}
          enabled={storageEnabled}
        />
        {/* Without storage no image can be shown or picked; keep the stored ones instead of clearing them */}
        {!storageEnabled && values.imageIds.map((id) => <input key={id} type="hidden" name="imageIds" value={id} />)}
      </fieldset>

      <label className="flex gap-3">
        <input type="checkbox" name="active" defaultChecked={values.active} className="mt-1 size-4" />
        <span>
          <span className="block text-sm font-medium">Đang bán</span>
          <span className="block text-xs text-foreground/60">Bỏ chọn để ẩn gói khỏi trang chủ và không cho mua.</span>
        </span>
      </label>

      {mode === "edit" && (
        <p className="rounded-md bg-foreground/5 p-3 text-xs text-foreground/70">
          Đổi giá, giảm giá hay tên chỉ áp dụng cho đơn mới; đơn đã tạo giữ giá và tên lúc mua.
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
