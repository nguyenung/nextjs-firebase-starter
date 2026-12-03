"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";

import { Button, buttonClasses } from "@/components/Button";
import { PAGE_SLUG_MAX_LENGTH } from "@/lib/db/types";

import { createPageAction, updatePageAction, type PageFormState, type PageFormValues } from "../_lib/actions";
import { slugify } from "../_lib/slug";
import { RichTextEditor } from "./RichTextEditor";

type Props = {
  mode: "create" | "edit";
  initialValues: PageFormValues;
  /** Whether storage is configured, so images can be inserted. */
  imagesEnabled: boolean;
};

const inputClasses = "mt-1 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";

export function PageForm({ mode, initialValues, imagesEnabled }: Props) {
  const [state, formAction, isPending] = useActionState<PageFormState, FormData>(
    mode === "create" ? createPageAction : updatePageAction,
    { status: "idle" },
  );
  // Same pattern as the product form: the form is remounted with the submitted values after each
  // action, so a rejected save keeps the input. The content and the slug live here, outside the
  // keyed form, so remounting never loses what was typed.
  const values = state.status === "idle" ? initialValues : state.values;
  const formKey = state.status === "idle" ? "initial" : JSON.stringify(state.values);
  const [content, setContent] = useState(initialValues.content);
  const [slug, setSlug] = useState(initialValues.slug);
  // While the admin has not typed a slug, it follows the title
  const [slugTouched, setSlugTouched] = useState(initialValues.slug !== "");
  const contentLabelId = useId();

  return (
    <form key={formKey} action={formAction} className="mt-6 max-w-3xl space-y-5">
      <div>
        <label htmlFor="title" className="block text-sm font-medium">
          Tiêu đề
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={150}
          defaultValue={values.title}
          onChange={(event) => {
            if (mode === "create" && !slugTouched) setSlug(slugify(event.target.value, PAGE_SLUG_MAX_LENGTH));
          }}
          className={inputClasses}
        />
      </div>

      <div>
        <label htmlFor="slug" className="block text-sm font-medium">
          Slug
        </label>
        {mode === "create" ? (
          <>
            <input
              id="slug"
              name="slug"
              required
              maxLength={PAGE_SLUG_MAX_LENGTH}
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              placeholder="gioi-thieu"
              className={inputClasses}
            />
            <p className="mt-1 text-xs text-foreground/60">
              Địa chỉ trang: /{slug || "slug"}. Chữ thường, số và dấu -; không đổi được sau khi tạo.
            </p>
          </>
        ) : (
          <>
            <input type="hidden" name="slug" value={values.slug} />
            <p id="slug" className="mt-1 font-mono text-sm">
              /{values.slug}
            </p>
            <p className="mt-1 text-xs text-foreground/60">Slug không đổi được: menu và link khác trỏ tới trang bằng slug.</p>
          </>
        )}
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium">
          Mô tả (SEO)
        </label>
        <textarea
          id="description"
          name="description"
          rows={2}
          maxLength={300}
          defaultValue={values.description}
          className={inputClasses}
        />
        <p className="mt-1 text-xs text-foreground/60">Hiện trong kết quả tìm kiếm và khi chia sẻ link. Có thể bỏ trống.</p>
      </div>

      <div>
        <span id={contentLabelId} className="block text-sm font-medium">
          Nội dung
        </span>
        <RichTextEditor
          initialValue={content}
          onChange={setContent}
          labelId={contentLabelId}
          imagesEnabled={imagesEnabled}
        />
        <input type="hidden" name="content" value={content} />
      </div>

      <label className="flex gap-3">
        <input type="checkbox" name="published" defaultChecked={values.published} className="mt-1 size-4" />
        <span>
          <span className="block text-sm font-medium">Đã đăng</span>
          <span className="block text-xs text-foreground/60">Bỏ chọn để lưu nháp: trang chưa đăng không xem được.</span>
        </span>
      </label>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Đang lưu..." : mode === "create" ? "Tạo trang" : "Lưu trang"}
        </Button>
        <Link href="/admin/content/pages" className={buttonClasses({ variant: "ghost" })}>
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
