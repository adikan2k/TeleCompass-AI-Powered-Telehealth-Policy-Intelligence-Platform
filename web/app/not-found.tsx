import type { Metadata } from "next";
import Link from "next/link";

import { PageIntro } from "@/components/page-intro";

export const metadata: Metadata = {
  title: "Not found",
  description: "There is no stored answer or page at this address. The link may be mistyped or cut short.",
};

export default function NotFound() {
  return (
    <div className="space-y-8">
      <PageIntro title="Nothing at this address">
        There is no stored answer or page here. The link may be mistyped or cut short.
      </PageIntro>
      <Link
        href="/"
        className="press notch-lg inline-flex min-h-12 items-center gap-3 bg-ink px-4 text-[15px] font-semibold text-white hover:bg-[#23332f]"
      >
        Check a visit
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
          <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </Link>
    </div>
  );
}
