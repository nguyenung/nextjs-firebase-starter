import { Container } from "@/components/Container";
import { requireUser } from "@/lib/auth/guards";

// The guard redirects signed-out visitors, so instant navigation cannot be validated here
export const instant = false;

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <Container className="py-16">
      <h1 className="text-2xl font-semibold">Tài khoản</h1>
      <p className="mt-2 text-foreground/70">{user.email}</p>
    </Container>
  );
}
