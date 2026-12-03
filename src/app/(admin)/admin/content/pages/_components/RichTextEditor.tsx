"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/Button";
import { isAllowedLinkHref, RICH_TEXT_EXTENSIONS } from "@/lib/rich-text/extensions";

type Props = {
  /** Document JSON the editor starts from; later changes come from the editor itself. */
  initialValue: string;
  onChange: (json: string) => void;
  labelId: string;
};

function ToolButton({
  icon: Icon,
  label,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the editor's selection: a click would otherwise move focus to the button first
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`rounded p-1.5 hover:bg-foreground/10 disabled:opacity-30 ${active ? "bg-foreground/10" : ""}`}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

/** A bare domain typed into the link box ("example.com") becomes an https link. */
function normalizeHref(input: string): string {
  const href = input.trim();
  if (href === "" || href.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  return `https://${href}`;
}

function Toolbar({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  // The editor does not re-render React on every keystroke; read only what the buttons show
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      strike: current.isActive("strike"),
      h2: current.isActive("heading", { level: 2 }),
      h3: current.isActive("heading", { level: 3 }),
      bulletList: current.isActive("bulletList"),
      orderedList: current.isActive("orderedList"),
      blockquote: current.isActive("blockquote"),
      link: current.isActive("link"),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-foreground/15 p-1" role="toolbar" aria-label="Định dạng">
      <ToolButton icon={Heading2} label="Tiêu đề lớn" active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()} />
      <ToolButton icon={Heading3} label="Tiêu đề nhỏ" active={state.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()} />
      <span className="mx-1 h-5 w-px bg-foreground/15" aria-hidden />
      <ToolButton icon={Bold} label="Đậm" active={state.bold} onClick={() => chain().toggleBold().run()} />
      <ToolButton icon={Italic} label="Nghiêng" active={state.italic} onClick={() => chain().toggleItalic().run()} />
      <ToolButton icon={Underline} label="Gạch chân" active={state.underline} onClick={() => chain().toggleUnderline().run()} />
      <ToolButton icon={Strikethrough} label="Gạch ngang" active={state.strike} onClick={() => chain().toggleStrike().run()} />
      <ToolButton icon={Link2} label="Link" active={state.link} onClick={onLink} />
      <span className="mx-1 h-5 w-px bg-foreground/15" aria-hidden />
      <ToolButton icon={List} label="Danh sách" active={state.bulletList} onClick={() => chain().toggleBulletList().run()} />
      <ToolButton icon={ListOrdered} label="Danh sách số" active={state.orderedList} onClick={() => chain().toggleOrderedList().run()} />
      <ToolButton icon={Quote} label="Trích dẫn" active={state.blockquote} onClick={() => chain().toggleBlockquote().run()} />
      <ToolButton icon={Minus} label="Đường kẻ ngang" onClick={() => chain().setHorizontalRule().run()} />
      <span className="mx-1 h-5 w-px bg-foreground/15" aria-hidden />
      <ToolButton icon={Undo2} label="Hoàn tác" disabled={!state.canUndo} onClick={() => chain().undo().run()} />
      <ToolButton icon={Redo2} label="Làm lại" disabled={!state.canRedo} onClick={() => chain().redo().run()} />
    </div>
  );
}

/**
 * The page content editor (Tiptap) with the formatting of RICH_TEXT_EXTENSIONS. Reports the
 * document as JSON on every change; the server checks it again before saving.
 */
export function RichTextEditor({ initialValue, onChange, labelId }: Props) {
  const linkDialogRef = useRef<HTMLDialogElement>(null);
  const [linkInput, setLinkInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const editor = useEditor({
    extensions: RICH_TEXT_EXTENSIONS,
    content: JSON.parse(initialValue),
    // Rendered on the server first; creating the editor there would mismatch on hydration
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "rich-text min-h-64 px-4 py-3 focus:outline-none",
        "aria-labelledby": labelId,
        "aria-multiline": "true",
        role: "textbox",
      },
    },
    onUpdate: ({ editor: current }) => onChange(JSON.stringify(current.getJSON())),
  });

  function openLinkDialog() {
    if (!editor) return;
    setLinkInput((editor.getAttributes("link").href as string | undefined) ?? "");
    setLinkError(null);
    linkDialogRef.current?.showModal();
  }

  function applyLink(event: FormEvent) {
    event.preventDefault();
    if (!editor) return;
    const href = normalizeHref(linkInput);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (href === "") {
      chain.unsetLink().run();
    } else if (!isAllowedLinkHref(href)) {
      setLinkError("Chỉ nhận link http(s)://, mailto:, tel: hoặc đường dẫn bắt đầu bằng /.");
      return;
    } else {
      chain.setLink({ href }).run();
    }
    linkDialogRef.current?.close();
  }

  return (
    <div className="mt-1 overflow-hidden rounded-md border border-foreground/20 bg-background">
      {editor ? <Toolbar editor={editor} onLink={openLinkDialog} /> : <div className="h-[41px] border-b border-foreground/15" />}
      <EditorContent editor={editor} />

      <dialog
        ref={linkDialogRef}
        aria-label="Link"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg border border-foreground/15 bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40"
      >
        {/* Not a nested <form>: the editor sits inside the page form, and forms cannot nest */}
        <div
          onKeyDown={(event) => {
            if (event.key === "Enter") applyLink(event);
          }}
        >
          <label htmlFor="rich-text-link" className="block text-base font-semibold">
            Link
          </label>
          <p className="mt-1 text-sm text-foreground/70">
            Ví dụ: https://example.com, /gioi-thieu, mailto:ban@example.com. Để trống rồi lưu để bỏ link.
          </p>
          <input
            id="rich-text-link"
            value={linkInput}
            onChange={(event) => setLinkInput(event.target.value)}
            autoComplete="off"
            className="mt-3 w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm"
          />
          {linkError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {linkError}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => linkDialogRef.current?.close()}>
              Huỷ
            </Button>
            <Button size="sm" onClick={applyLink}>
              Lưu link
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
