"use client"; // Replaces the root layout when it fails, so it renders its own <html> and styles

import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <title>Đã có lỗi xảy ra</title>
        <h1 className="text-2xl font-semibold">Đã có lỗi xảy ra</h1>
        <button type="button" onClick={() => retry()} className="underline">
          Thử lại
        </button>
      </body>
    </html>
  );
}
