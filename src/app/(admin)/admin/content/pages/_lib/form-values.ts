import type { Page } from "@/lib/db/page-repository";
import { EMPTY_RICH_TEXT } from "@/lib/rich-text/extensions";

import type { PageFormValues } from "./actions";

export const EMPTY_PAGE_VALUES: PageFormValues = {
  slug: "",
  title: "",
  description: "",
  content: JSON.stringify(EMPTY_RICH_TEXT),
  published: false,
};

export function toFormValues(page: Page): PageFormValues {
  return {
    slug: page.slug,
    title: page.title,
    description: page.description,
    content: page.content,
    published: page.published,
  };
}
