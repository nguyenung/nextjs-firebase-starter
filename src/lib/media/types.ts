/** An image as pages and the browser need it: plain values, the public URL already built. */
export type MediaItem = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  alt: string;
};
