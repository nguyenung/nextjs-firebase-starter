import Link from "next/link";

import { Container } from "@/components/Container";
import { menuLinkProps } from "@/lib/menu-links";
import { getPublicMenus } from "@/lib/menus";

export async function Footer() {
  const { footer } = await getPublicMenus();
  return (
    <footer className="border-t border-foreground/10 py-6 text-sm text-foreground/60">
      <Container className="flex flex-col items-center gap-3 text-center">
        {footer.length > 0 && (
          <nav aria-label="Menu chân trang">
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
              {footer.map((link) => (
                <li key={`${link.href}-${link.label}`}>
                  <Link href={link.href} className="hover:text-foreground hover:underline" {...menuLinkProps(link)}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <p>© Firebase Starter</p>
      </Container>
    </footer>
  );
}
