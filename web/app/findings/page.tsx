import type { Metadata } from "next";

import { Dot, NextPage, PageIntro } from "@/components/page-intro";
import { StateMap, StateTable } from "@/components/state-map";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { answerFor, comparison, QUESTIONS, tally } from "@/lib/results";

const description =
  "The same invented telehealth visits, decided in every state TeleCompass has read, from the law itself.";

export const metadata: Metadata = pageMetadata(
  "Findings: the same visit in every state",
  "TeleCompass: the same visit in every state",
  description,
);

function plural(count: number, one: string, many: string = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Three findings, each sentence built from the counts in states.json. */
function findings() {
  const read = comparison.states.length;
  const [licensure, , audio, stimulant] = QUESTIONS;
  const phone = tally(audio);
  const rx = tally(stimulant);
  const routes = comparison.states.filter(
    (state) => (answerFor(state, licensure)?.routes.length ?? 0) > 0,
  ).length;
  const blocked = tally(licensure).not_allowed;
  return [
    {
      title: "Phone-only therapy is where states split",
      body:
        `For a Medicaid patient seen by phone with no video, ${plural(phone.allowed + phone.allowed_with_conditions, "state")} ` +
        `of the ${read} read pay (${phone.allowed_with_conditions} with conditions), ${phone.not_allowed} refuse, and in ` +
        `${phone.silent} the law we hold says nothing either way. For a company with phone-heavy care, this is the line to check state by state.`,
    },
    {
      title: "Out of state, a licence is not the only door",
      body:
        `A psychiatrist licensed elsewhere is stopped in ${plural(blocked, "state")} as the visit is described. ` +
        `In ${plural(routes, "state")}, the law we hold names a way in short of a full licence, such as a telehealth ` +
        `registration or a licensure compact; each one is listed on the map with the rule it comes from.`,
    },
    {
      title: "Stimulant renewals by video come with strings",
      body:
        `Renewing a Schedule II stimulant by video is allowed outright in ${plural(rx.allowed, "state")}, allowed with ` +
        `conditions in ${rx.allowed_with_conditions}, not allowed in ${rx.not_allowed}, and the state law we hold is silent in ` +
        `${rx.silent}. Federal DEA rules apply on top in every state.`,
    },
  ];
}

export default function Page() {
  const read = comparison.states.length;
  const approved = comparison.states.reduce((sum, state) => sum + state.approved_by_a_person, 0);
  const rules = comparison.states.reduce((sum, state) => sum + state.rules, 0);
  return (
    <div className="space-y-14">
      <PageIntro
        title="The same visit, in every state"
        meta={
          <>
            <span>Results of {formatDate(comparison.generated_at)}</span>
            <Dot />
            <span>Visits dated {formatDate(comparison.visit_date)}</span>
            <Dot />
            <span>evals/results/states.json</span>
          </>
        }
      >
        Three invented visits, decided by the same plain code in {read === 1 ? "the one state" : `each of the ${read} states`}{" "}
        read so far, from the rules in each state&rsquo;s own law. Pick a question; hover or tap a state for the
        reason and what the law offers instead.
      </PageIntro>

      <section aria-labelledby="map-heading" className="space-y-4">
        <h2 id="map-heading" className="sr-only">
          Map
        </h2>
        <StateMap />
      </section>

      <section aria-labelledby="findings-heading" className="space-y-6 border-t border-rule pt-10">
        <h2 id="findings-heading" className="text-[28px] font-medium tracking-[-0.025em]">
          Three things the law shows
        </h2>
        <ol className="grid gap-3 lg:grid-cols-3">
          {findings().map((finding, index) => (
            <li key={finding.title} className="tc-reveal space-y-2 border border-rule bg-sheet p-4 sm:p-5">
              <p className="font-mono text-[13px] text-ink-soft">0{index + 1}</p>
              <h3 className="text-[19px] leading-snug font-semibold tracking-[-0.01em]">{finding.title}</h3>
              <p className="text-[15px] text-ink-soft">{finding.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <details className="group">
        <summary className="press inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-[15px] font-medium underline decoration-rule-strong underline-offset-4 hover:decoration-ink [&::-webkit-details-marker]:hidden">
          <svg
            viewBox="0 0 16 16"
            className="size-3.5 transition-transform duration-200 ease-[var(--ease-out)] group-open:rotate-90 motion-reduce:transition-none"
            aria-hidden="true"
          >
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          See every answer as a table
        </summary>
        <div className="pt-3">
          <StateTable />
        </div>
      </details>

      <section aria-labelledby="how-to-read" className="space-y-2 border-t border-rule pt-8">
        <h2 id="how-to-read" className="text-[17px] font-semibold">
          How to read this
        </h2>
        <p className="max-w-[80ch] text-[14px] text-ink-soft">
          Each answer comes from the {approved} of {rules} quote-checked rules that the project&rsquo;s author
          approved for use, the same set the live check uses, so an answer here and its check agree. Approval is a
          publication step, not an independent review. Where the law could not be fetched or says nothing, the
          answer is &ldquo;silent&rdquo;, not a guess.
        </p>
      </section>

      <NextPage href="/evals">How accurate is the reading?</NextPage>
    </div>
  );
}
