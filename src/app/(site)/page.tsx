import { Suspense } from "react";

import { Container } from "@/components/Container";
import { ProductPrice } from "@/components/ProductPrice";
import { listStorefrontProducts } from "@/lib/products";

import { BuyButton } from "./_components/BuyButton";
import { ProductGallery } from "./_components/ProductGallery";
import { SignInNotice } from "./_components/SignInNotice";

export default async function HomePage() {
  const products = await listStorefrontProducts();

  return (
    <Container className="py-16">
      {/* Reads the query string, so it renders on the client and the page itself stays static */}
      <Suspense>
        <SignInNotice />
      </Suspense>
      <h1 className="text-3xl font-semibold">Firebase Starter</h1>
      <p className="mt-4 text-foreground/70">Landing page.</p>

      {products.length === 0 ? (
        <p className="mt-10 text-foreground/70">Chưa có gói nào.</p>
      ) : (
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {products.map((product) => (
            <div key={product.code} className="flex flex-col overflow-hidden rounded-lg border border-foreground/15 p-6">
              <ProductGallery images={product.images} sizes="(min-width: 640px) 50vw, 100vw" />
              <h2 className="font-medium">{product.name}</h2>
              <p className="mt-1 text-sm text-foreground/70">{product.description}</p>
              <ProductPrice listPrice={product.listPrice} price={product.price} percentOff={product.percentOff} />
              <BuyButton productCode={product.code} />
            </div>
          ))}
        </div>
      )}
    </Container>
  );
}
