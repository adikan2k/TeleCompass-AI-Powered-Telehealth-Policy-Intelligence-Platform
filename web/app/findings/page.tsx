import type { Metadata } from "next";
import Link from "next/link";

import { StateMap, StateTable } from "@/components/state-map";
import { formatDate } from "@/lib/format";
import { answerFor, comparison, QUESTIONS, tally } from "@/lib/results";

const description =
  "The same invented telehealth visits, decided in every state TeleCompass has read, from the law itself.";

export const metadata: Metadata = {
  title: "Findings: the same visit in every state",
  description,
  openGraph: { title: "TeleCompass: the same visit in every state", description },
};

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
    <div className="space-y-12">
      <div className="max-w-[62rem] space-y-4">
        <p className="font-mono text-[13px] text-signal-ink">
          Findings · {formatDate(comparison.generated_at)}
        </p>
        <h1 className="max-w-[20ch] text-[40px] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[54px]">
          The same visit, in every state
        </h1>
        <p className="max-w-[64ch] text-[17px] text-ink-soft">
          Three invented visits, decided by the same plain code in each of the {read} states read so far, from
          the rules in each state&rsquo;s own law. Pick a question; hover or tap a state for the reason and
          what the law offers instead.
        </p>
      </div>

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
        <ol className="grid gap-6 lg:grid-cols-3">
          {findings().map((finding, index) => (
            <li key={finding.title} className="space-y-2 border-t-2 border-ink pt-4">
              <p className="font-mono text-[13px] text-ink-soft">0{index + 1}</p>
              <h3 className="text-[19px] font-semibold">{finding.title}</h3>
              <p className="text-[15px] text-ink-soft">{finding.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <details className="group space-y-3">
        <summary className="cursor-pointer text-[15px] font-medium underline decoration-rule-strong">
          See every answer as a table
        </summary>
        <div className="pt-3">
          <StateTable />
        </div>
      </details>

      <section className="space-y-2 border-t border-rule pt-6 text-[14px] text-ink-soft">
        <p>
          How to read this: each answer comes from quote-checked rules; {approved} of the {rules} rules behind
          these states have been approved by a person so far, and the live checker uses approved rules only.
          Where the law could not be fetched or says nothing, the answer is &ldquo;silent&rdquo;, not a guess.
          Visits dated {formatDate(comparison.visit_date)}. Numbers from{" "}
          <span className="font-mono">evals/results/states.json</span>.
        </p>
        <p>
          <Link className="underline" href="/evals">
            How accurate is the reading?
          </Link>{" "}
          · Not legal advice.
        </p>
      </section>
    </div>
  );
}
