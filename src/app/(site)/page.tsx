import { Suspense } from "react";

import { Container } from "@/components/Container";
import { formatVnd } from "@/lib/format";
import { PRODUCTS } from "@/lib/products";

import { BuyButton } from "./_components/BuyButton";
import { SignInNotice } from "./_components/SignInNotice";

export default function HomePage() {
  return (
    <Container className="py-16">
      {/* Reads the query string, so it renders on the client and the page itself stays static */}
      <Suspense>
        <SignInNotice />
      </Suspense>
      <h1 className="text-3xl font-semibold">Firebase Starter</h1>
      <p className="mt-4 text-foreground/70">Landing page.</p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {PRODUCTS.map((product) => (
          <div key={product.code} className="flex flex-col rounded-lg border border-foreground/15 p-6">
            <h2 className="font-medium">{product.name}</h2>
            <p className="mt-1 text-sm text-foreground/70">{product.description}</p>
            <p className="mt-4 text-2xl font-semibold">{formatVnd(product.price)}</p>
            <BuyButton productCode={product.code} />
          </div>
        ))}
      </div>
    </Container>
  );
}
