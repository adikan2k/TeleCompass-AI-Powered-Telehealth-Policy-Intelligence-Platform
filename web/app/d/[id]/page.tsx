import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Checklist } from "@/components/checklist";
import { RisingWords } from "@/components/page-intro";
import { apiUrl, type Decision } from "@/lib/api";
import { formatDate, readable } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";

// A stored answer, shown exactly as it was given. The page and its link preview make the
// same request; Next.js makes it once.
async function getDecision(id: string): Promise<Decision> {
  const response = await fetch(`${apiUrl()}/decisions/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`The answer could not be loaded (${response.status}).`);
  return response.json();
}

export async function generateMetadata({ params }: PageProps<"/d/[id]">): Promise<Metadata> {
  const { id } = await params;
  const decision = await getDecision(id);
  const description = `${decision.summary}. Each answer shows the words of the law behind it.`;
  return pageMetadata("A stored preflight answer", "TeleCompass: a stored preflight answer", description);
}

async function Stored({ params }: Pick<PageProps<"/d/[id]">, "params">) {
  const { id } = await params;
  const decision = await getDecision(id);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8">
      <aside className="space-y-4 border border-rule bg-sheet p-5 lg:sticky lg:top-4">
        <h2 className="text-[20px] font-semibold">The visit</h2>
        <p className="text-[15px]">{readable(decision.summary)}.</p>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-rule pt-3 text-[14px]">
          <dt className="text-ink-soft">Answered</dt>
          <dd className="font-mono">{formatDate(decision.created_at)}</dd>
          <dt className="text-ink-soft">Link</dt>
          <dd className="font-mono [overflow-wrap:anywhere]">/d/{decision.id}</dd>
        </dl>
        <p className="text-[14px] text-ink-soft">
          This page keeps the answer exactly as it was given, with the rules it rested on then, even if
          the rules change later.
        </p>
      </aside>
      <Checklist decision={decision} runKey="stored" firstRun />
    </div>
  );
}

export default function Page({ params }: PageProps<"/d/[id]">) {
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[56px]">
          <RisingWords text="A stored answer" />
        </h1>
        <Link
          href="/"
          className="press group notch-lg inline-flex min-h-12 items-center gap-3 bg-ink px-4 text-[15px] font-semibold text-white hover:bg-[#23332f]"
        >
          Check a visit of your own
          <svg viewBox="0 0 20 20" className="tc-nudge size-4" aria-hidden="true">
            <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </Link>
      </div>
      <Suspense
        fallback={
          // Shaped like the answer it waits for, so nothing jumps when the answer arrives.
          <div className="grid items-start gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8">
            <div className="space-y-3 border border-rule bg-sheet p-5">
              <p role="status" className="text-[15px] text-ink-soft">
                Loading the stored answer…
              </p>
              <span aria-hidden="true" className="block h-24 animate-pulse bg-paper motion-reduce:animate-none" />
            </div>
            <div aria-hidden="true" className="animate-pulse border border-rule bg-sheet motion-reduce:animate-none">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="space-y-2 border-b border-rule px-5 py-5 last:border-0">
                  <span className="block h-4 w-2/5 bg-paper" />
                  <span className="block h-3 w-4/5 bg-paper" />
                </div>
              ))}
            </div>
          </div>
        }
      >
        <Stored params={params} />
      </Suspense>
    </div>
  );
}
