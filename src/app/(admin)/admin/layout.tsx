// TODO(task 4.4): require the admin role on the server before rendering.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <main className="flex flex-1 flex-col">{children}</main>;
}
