import type { Metadata } from "next";

// A page that sets its own openGraph replaces the layout's whole openGraph, image included
// (Next.js does not merge nested fields). So every page builds its preview here, and each
// keeps the one picture made by app/opengraph-image.tsx.
const image = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "TeleCompass: a preflight check for telehealth visits",
};

export function pageMetadata(title: string, previewTitle: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: { title: previewTitle, description, siteName: "TeleCompass", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title: previewTitle, description, images: [image] },
  };
}
