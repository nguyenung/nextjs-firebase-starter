import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Không tìm thấy trang</h1>
      <p className="text-foreground/70">Trang bạn tìm không tồn tại hoặc đã bị di chuyển.</p>
      <Link href="/" className="underline">
        Về trang chủ
      </Link>
    </main>
  );
}
