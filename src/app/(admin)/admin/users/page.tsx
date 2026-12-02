import Form from "next/form";
import Link from "next/link";

import { Button, buttonClasses } from "@/components/Button";
import { requireAdmin } from "@/lib/auth/guards";
import type { Page } from "@/lib/db/pagination";
import { USER_ROLE, type UserDocument } from "@/lib/db/types";
import { findUserIdByEmail, getUserById, listUsers } from "@/lib/db/user-repository";
import { formatDateTime } from "@/lib/format";

import { Pagination } from "../_components/Pagination";
import { pagePosition, parseCursor } from "../_lib/pagination";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

const countFormatter = new Intl.NumberFormat("vi-VN");

/**
 * The user with exactly this email (case and surrounding spaces aside), as a one-item page.
 * Firestore cannot search inside a string, so the filter matches whole addresses only.
 */
async function findByEmail(email: string): Promise<Page<UserDocument>> {
  const userId = await findUserIdByEmail(email);
  const user = userId ? await getUserById(userId) : null;
  return { items: user && userId ? [{ ...user, id: userId }] : [], offset: 0, total: user ? 1 : 0, nextCursor: null };
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin();
  const params = await searchParams;
  const email = typeof params.email === "string" ? params.email.trim().slice(0, 254) : "";
  const after = parseCursor(params.after);
  const { items: users, offset, total, nextCursor } = email
    ? await findByEmail(email)
    : await listUsers({ limit: PAGE_SIZE, after });
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Người dùng</h1>
      <p className="mt-1 text-sm text-foreground/60">
        {email ? `Lọc theo email ${email}.` : `${countFormatter.format(total)} người dùng. Mới đăng ký trước.`}
      </p>

      {/* next/form navigates on the client instead of reloading the page */}
      <Form key={email} action="/admin/users" className="mt-4 flex max-w-md gap-2" role="search">
        <input
          name="email"
          defaultValue={email}
          placeholder="Nhập đúng email, vd. khach@example.com"
          aria-label="Lọc theo email"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 rounded-md border border-foreground/20 bg-background px-3 text-sm"
        />
        <Button type="submit" variant="secondary" size="sm" className="h-9">
          Lọc
        </Button>
        {email && (
          <Link href="/admin/users" className={buttonClasses({ variant: "ghost", size: "sm" })}>
            Xoá lọc
          </Link>
        )}
      </Form>

      {users.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">
          {email ? `Không có người dùng nào có email ${email}.` : "Chưa có người dùng nào."}
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-foreground/5 text-foreground/70">
              <tr>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Tên</th>
                <th className="px-4 py-2 font-medium">Vai trò</th>
                <th className="px-4 py-2 font-medium">Đăng ký lúc</th>
                <th className="px-4 py-2 font-medium">User ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="px-4 py-2">{user.email ?? "-"}</td>
                  <td className="px-4 py-2">{user.name ?? "-"}</td>
                  <td className="px-4 py-2">
                    {user.role === USER_ROLE.ADMIN ? (
                      <span className="inline-flex rounded-full bg-blue-600/15 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                        Admin
                      </span>
                    ) : (
                      <span className="text-foreground/70">Người dùng</span>
                    )}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(user.createdAt.toDate())}</td>
                  <td className="px-4 py-2">
                    <code className="text-xs text-foreground/70">{user.id}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={page}
        pageCount={pageCount}
        firstHref="/admin/users"
        nextHref={nextCursor ? `/admin/users?after=${nextCursor}` : null}
      />
    </section>
  );
}
