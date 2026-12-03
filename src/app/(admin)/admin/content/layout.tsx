import { ContentTabs } from "./_components/ContentTabs";

// No data here: each page checks for an admin itself (layouts do not re-render on navigation)
export default function ContentLayout({ children }: LayoutProps<"/admin/content">) {
  return (
    <>
      <ContentTabs />
      {children}
    </>
  );
}
