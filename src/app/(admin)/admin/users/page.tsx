import { requireAdmin } from "@/lib/auth/guards";
import { USER_ROLE } from "@/lib/db/types";
import { listUsers } from "@/lib/db/user-repository";
import { formatDateTime } from "@/lib/format";

import { Pagination } from "../_components/Pagination";
import { pagePosition, parseCursor } from "../_lib/pagination";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

const PAGE_SIZE = 20;

const countFormatter = new Intl.NumberFormat("vi-VN");

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin();
  const after = parseCursor((await searchParams).after);
  const { items: users, offset, total, nextCursor } = await listUsers({ limit: PAGE_SIZE, after });
  const { page, pageCount } = pagePosition(offset, total, PAGE_SIZE);

  return (
    <section className="w-full px-6 py-8">
      <h1 className="text-2xl font-semibold">Người dùng</h1>
      <p className="mt-1 text-sm text-foreground/60">
        {countFormatter.format(total)} người dùng. Mới đăng ký trước.
      </p>

      {users.length === 0 ? (
        <p className="mt-6 text-sm text-foreground/70">Chưa có người dùng nào.</p>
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
