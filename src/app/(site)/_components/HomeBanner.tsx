"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type PointerEvent } from "react";

import type { PublicBannerSlide } from "@/lib/home-banner";

const AUTOPLAY_MS = 5000;
/** How far a finger must move, in pixels, for a swipe. */
const SWIPE_PX = 50;
const DEFAULT_LINK_LABEL = "Xem thêm";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the visitor asked for less motion; assumed on the server, so nothing moves before hydration. */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}

/**
 * The home page banner: slides that change every few seconds (not for visitors who reduce motion,
 * and not while the pointer or focus is on it), with previous/next buttons, dots and touch swipe.
 */
export function HomeBanner({ slides }: { slides: PublicBannerSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [swipeStart, setSwipeStart] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();
  const count = slides.length;
  const autoplay = count > 1 && !reducedMotion && !paused;

  const go = (next: number) => setIndex(((next % count) + count) % count);

  useEffect(() => {
    if (!autoplay) return;
    const timer = setInterval(() => {
      // A hidden tab keeps its slide, instead of jumping ahead when the visitor comes back
      if (document.visibilityState === "visible") setIndex((current) => (current + 1) % count);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [autoplay, count, index]);

  if (count === 0) return null;

  function onPointerUp(event: PointerEvent) {
    if (swipeStart === null) return;
    const distance = event.clientX - swipeStart;
    setSwipeStart(null);
    if (Math.abs(distance) >= SWIPE_PX) go(index + (distance < 0 ? 1 : -1));
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Banner"
      className="relative overflow-hidden rounded-xl bg-foreground/5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div
        // Announces the slide a visitor moves to, but not every automatic change
        aria-live={autoplay ? "off" : "polite"}
        className="flex touch-pan-y motion-safe:transition-transform motion-safe:duration-500"
        style={{ transform: `translateX(-${index * 100}%)` }}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse") setSwipeStart(event.clientX);
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setSwipeStart(null)}
      >
        {slides.map((slide, i) => {
          const active = i === index;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${count}`}
              aria-hidden={!active}
              // Links of hidden slides stay out of the tab order
              inert={!active}
              className="relative aspect-[4/3] w-full shrink-0 sm:aspect-[21/9]"
            >
              <Image
                src={slide.image.url}
                alt={slide.image.alt}
                fill
                // The content column: 1024px wide less its 16px padding on each side
                sizes="(min-width: 1024px) 992px, calc(100vw - 32px)"
                loading={i === 0 ? "eager" : "lazy"}
                className="object-cover"
              />
              {(slide.title || slide.description || slide.linkUrl) && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-5 pt-16 pb-10 text-white sm:px-10 sm:pb-12">
                  {slide.title && <h2 className="max-w-2xl text-xl font-semibold sm:text-3xl">{slide.title}</h2>}
                  {slide.description && (
                    <p className="mt-2 line-clamp-3 max-w-2xl text-sm text-white/85 sm:text-base">{slide.description}</p>
                  )}
                  {slide.linkUrl && (
                    <Link
                      href={slide.linkUrl}
                      className="mt-4 inline-flex h-9 items-center rounded-md bg-white px-4 text-sm font-medium text-neutral-950 hover:bg-white/90"
                    >
                      {slide.linkLabel || DEFAULT_LINK_LABEL}
                    </Link>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Slide trước"
            onClick={() => go(index - 1)}
            className="absolute top-1/2 left-3 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white hover:bg-black/60 sm:block"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Slide sau"
            onClick={() => go(index + 1)}
            className="absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white hover:bg-black/60 sm:block"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Xem slide ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => go(i)}
                className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
