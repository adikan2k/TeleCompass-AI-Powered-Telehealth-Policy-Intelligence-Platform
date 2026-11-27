"use client"; // Error boundaries must be Client Components

import { PageIntro } from "@/components/page-intro";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="space-y-8">
      <PageIntro title="That did not load">
        The service behind this page did not answer. It may be starting up after a quiet spell. Try again in a
        few seconds.
      </PageIntro>
      <button
        type="button"
        onClick={() => retry()}
        className="press notch-lg inline-flex min-h-12 items-center bg-ink px-4 text-[15px] font-semibold text-white hover:bg-[#23332f]"
      >
        Try again
      </button>
    </div>
  );
}
