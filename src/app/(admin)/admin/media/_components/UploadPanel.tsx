"use client";

import { useRouter } from "next/navigation";

import { ImageUploader } from "../../_components/ImageUploader";

/** The library's upload button: re-renders the page so new images show at the top. */
export function UploadPanel() {
  const router = useRouter();
  return <ImageUploader onUploaded={() => router.refresh()} />;
}
