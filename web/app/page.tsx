import Link from "next/link";

import { HeroBoard } from "@/components/hero-board";
import { after, RisingWords } from "@/components/page-intro";
import { PreflightApp } from "@/components/preflight-app";

const STEPS = [
  {
    title: "Fetch the law itself",
    text: "A state’s policy index names the statutes, rules and manuals it relies on. Those are fetched, where the site allows it, and stored with the date.",
  },
  {
    title: "Read it into rules",
    text: "A model reads the stored law into rules. Every rule must carry a quote from the law.",
  },
  {
    title: "Check every quote",
    text: "Code looks for each quote, word for word, in the stored text. A rule whose quote is not there is never used.",
  },
  {
    title: "Review each rule",
    text: "A second model checks each rule against the law. Then a person approves or rejects it; only approved rules are used here, and each rule shows how it was checked.",
  },
  {
    title: "Decide with plain code",
    text: "Ordinary code, not a model, applies the rules to the visit and the date. The same visit always gets the same answer.",
  },
];

/** Faint chart lines behind the hero: a graticule and rhumb lines from the board's compass. */
function HeroChart() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 transform-gpu overflow-hidden">
      <svg className="absolute inset-0 size-full" preserveAspectRatio="none">
        <defs>
          <pattern id="hero-graticule" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" fill="none" stroke="rgb(255 255 255 / 0.045)" strokeWidth="1" />
          </pattern>
          <radialGradient id="hero-glow" cx="72%" cy="45%" r="60%">
            <stop offset="0" stopColor="#2b4a40" stopOpacity="0.9" />
            <stop offset="1" stopColor="#14211e" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#hero-glow)" />
        <rect width="100%" height="100%" fill="url(#hero-graticule)" />
      </svg>
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-10 sm:space-y-12">
      {/* The hero: a dark chart table. The headline on the left; on the right every state as a
          block on the table, raised by its real answer from evals/results/states.json. */}
      <section
        aria-labelledby="hero-heading"
        className="relative isolate grid items-center gap-8 bg-ink p-5 [contain:paint] text-white sm:p-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-10 lg:px-12 lg:py-10"
      >
        <HeroChart />
        <div className="relative space-y-6">
          <h1
            id="hero-heading"
            className="max-w-[16ch] text-[40px] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[56px] xl:text-[60px]"
          >
            <RisingWords text="Is this telehealth visit allowed, and will it be paid?" />
          </h1>
          <p className={`max-w-[52ch] text-[17px] leading-[1.6] text-white/80 ${after(0).className}`} style={after(0).style}>
            Describe the visit and pick a date. Each line of the answer opens to the exact words of the law
            behind it. Where the law we hold says nothing, the answer says so.
          </p>
          <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${after(1).className}`} style={after(1).style}>
            <a
              href="#visit"
              className="press group notch-lg inline-flex min-h-12 items-center gap-3 bg-white px-5 text-[16px] font-semibold text-ink hover:bg-signal-soft"
            >
              Check a visit
              <svg viewBox="0 0 20 20" className="tc-nudge size-4 rotate-90" aria-hidden="true">
                <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </a>
            <Link
              href="/findings"
              className="group inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
            >
              Every state, side by side
              <svg viewBox="0 0 20 20" className="tc-nudge size-4" aria-hidden="true">
                <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </Link>
          </div>
        </div>
        <div className="relative">
          <HeroBoard />
        </div>
      </section>

      <PreflightApp />

      <section id="how" aria-labelledby="how-heading" className="scroll-mt-6 border-t border-rule pt-12">
        <div className="grid gap-8 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8">
          <div>
            <h2 id="how-heading" className="text-[28px] leading-tight font-medium tracking-[-0.025em]">
              How an answer is made
            </h2>
            <p className="mt-2 text-[15px] text-ink-soft">
              The model reads; it never decides. Each step leaves a record that can be checked.
            </p>
          </div>
          <div className="tc-steps relative">
            {/* An ink rail that fills down the line as the steps are read (scroll-linked). */}
            <span aria-hidden="true" className="tc-rail absolute top-0 bottom-0 left-0 w-0.5 bg-ink" />
            <ol className="relative space-y-6 border-l border-rule-strong pl-6">
            {STEPS.map((step, index) => (
              <li key={step.title} className="tc-reveal relative">
                <span
                  aria-hidden="true"
                  className="tc-step-mark absolute top-[0.45em] -left-[29px] size-2.5 rotate-45 border-2 border-ink bg-paper"
                />
                <h3 className="flex items-baseline gap-3 text-[17px] font-semibold">
                  <span className="font-mono text-[13px] font-normal text-ink-soft">0{index + 1}</span>
                  {step.title}
                </h3>
                <p className="mt-1 max-w-[62ch] pl-7 text-[15px] text-ink-soft">{step.text}</p>
              </li>
            ))}
          </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
