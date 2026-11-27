import type { Metadata } from "next";
import Link from "next/link";

import { formatDate } from "@/lib/format";
import { percent, placeName, type Share, summary } from "@/lib/results";

const description =
  "How well TeleCompass reads the law: answer-key accuracy with intervals, the quote check, how often it says silent, and what failed.";

export const metadata: Metadata = {
  title: "Evals: how well it reads the law",
  description,
  openGraph: { title: "TeleCompass evals", description },
};

const OUTCOME_WORDS: Record<string, string> = {
  rules: "Read into rules",
  silent_no_reference: "Policy index says no reference",
  silent_model: "Law read, nothing on the point",
  no_rules: "Law read, no rule fitted",
  source_not_fetchable: "Site forbids fetching",
  source_not_fetched: "Law could not be fetched",
  no_source_line: "No source given",
  model_failed: "Model call failed",
  cap_reached: "Stopped by the cost cap",
};

function Stat({ label, share, note }: { label: string; share: Share; note: string }) {
  return (
    <div className="space-y-1 border-t-2 border-ink pt-3">
      <p className="text-[14px] text-ink-soft">{label}</p>
      <p className="text-[40px] leading-none font-medium tracking-[-0.03em]">{percent(share.share)}</p>
      <p className="font-mono text-[13px] text-ink-soft">
        {share.count} of {share.total}
        {share.low !== null ? ` · 95% ${percent(share.low)}–${percent(share.high)}` : ""}
      </p>
      <p className="text-[13px] text-ink-soft">{note}</p>
    </div>
  );
}

/** One share as a dot on a 0–100% line, with its 95% interval as a bar behind it. */
function IntervalRow({ label, share }: { label: string; share: Share }) {
  const at = (value: number | null) => `${((value ?? 0) * 100).toFixed(2)}%`;
  const text =
    share.share === null
      ? `${label}: no lines`
      : `${label}: ${share.count} of ${share.total} matched, ${percent(share.share)}, 95% interval ${percent(share.low)} to ${percent(share.high)}`;
  return (
    <li
      className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_9rem] sm:items-center"
      aria-label={text}
    >
      <span className="text-[15px] font-medium">{label}</span>
      <span aria-hidden="true" className="relative h-5">
        <span className="absolute top-1/2 h-px w-full bg-rule-strong" />
        {[0, 0.5, 1].map((tick) => (
          <span
            key={tick}
            className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-rule-strong"
            style={{ left: at(tick) }}
          />
        ))}
        {share.share !== null ? (
          <>
            <span
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink/25"
              style={{ left: at(share.low), width: `calc(${at(share.high)} - ${at(share.low)})` }}
            />
            <span
              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-sheet"
              style={{ left: at(share.share) }}
            />
          </>
        ) : null}
      </span>
      <span className="font-mono text-[13px] text-ink-soft sm:text-right">
        {share.share === null
          ? "no lines"
          : `${share.count}/${share.total} · ${percent(share.low)}–${percent(share.high)}`}
      </span>
    </li>
  );
}

export default function Page() {
  const all = summary.answer_key.all;
  const types = Object.entries(summary.answer_key.by_rule_type);
  const outcomes = Object.entries(summary.entries.by_outcome);
  return (
    <div className="space-y-12">
      <div className="max-w-[62rem] space-y-4">
        <p className="font-mono text-[13px] text-signal-ink">Evals · {formatDate(summary.generated_at)}</p>
        <h1 className="max-w-[20ch] text-[40px] leading-[1.02] font-medium tracking-[-0.035em] sm:text-[54px]">
          How well it reads the law
        </h1>
        <p className="max-w-[64ch] text-[17px] text-ink-soft">
          Measured over {summary.states} {summary.states === 1 ? "state" : "states"}. Every number below is
          read from <span className="font-mono">evals/results/summary.json</span>, written by{" "}
          <span className="font-mono">make evals</span>. Ranges are 95% Wilson intervals: with few lines they
          are wide, and they say so.
        </p>
      </div>

      <section aria-labelledby="headline" className="space-y-4">
        <h2 id="headline" className="sr-only">
          Headline numbers
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Quotes found word for word"
            share={summary.quote_check}
            note="Code looks for every quote in the stored law. A rule whose quote is not there is never used."
          />
          <Stat
            label="Answer key matched"
            share={all.matched}
            note="Lines where TeleCompass agrees with the policy index's own yes or no."
          />
          <Stat
            label="Says &ldquo;silent&rdquo;"
            share={all.silent}
            note="Answer-key lines where it holds no rule, so it says so instead of guessing."
          />
          <Stat
            label="Right, per a second model"
            share={summary.automated_review.right}
            note="An automated check of each rule against the law. Not a human review."
          />
        </div>
        <p className="text-[14px] text-ink-soft">
          Wrong against the answer key: {all.wrong.count} of {all.wrong.total} lines. Human labels so far:{" "}
          {summary.human_labels.labelled}. {summary.human_labels.note} Model cost for these states: $
          {summary.cost_usd.toFixed(2)}.
        </p>
      </section>

      <section aria-labelledby="by-type" className="space-y-4 border-t border-rule pt-10">
        <div className="space-y-1">
          <h2 id="by-type" className="text-[28px] font-medium tracking-[-0.025em]">
            Answer-key match, by kind of rule
          </h2>
          <p className="max-w-[70ch] text-[15px] text-ink-soft">{summary.answer_key.what_it_is}</p>
        </div>
        <ul className="divide-y divide-rule border-y border-rule">
          <li className="hidden py-2 font-mono text-[12px] text-ink-soft sm:grid sm:grid-cols-[14rem_minmax(0,1fr)_9rem]">
            <span />
            <span className="flex justify-between">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </span>
            <span className="text-right">matched · 95%</span>
          </li>
          {types.map(([key, value]) => (
            <IntervalRow key={key} label={value.label} share={value.matched} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="entries" className="grid gap-10 border-t border-rule pt-10 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 id="entries" className="text-[22px] font-medium tracking-[-0.02em]">
            What happened to each policy entry
          </h2>
          <p className="text-[14px] text-ink-soft">
            {summary.entries.in_scope} entries fall in the five kinds of rule. Each ends one way:
          </p>
          <table className="w-full text-[14px]">
            <tbody className="divide-y divide-rule">
              {outcomes.map(([key, count]) => (
                <tr key={key}>
                  <th scope="row" className="py-1.5 text-left font-normal">
                    {OUTCOME_WORDS[key] ?? key}
                  </th>
                  <td className="py-1.5 text-right font-mono tabular">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-3">
          <h2 className="text-[22px] font-medium tracking-[-0.02em]">By state</h2>
          <div className="overflow-x-auto" role="region" aria-label="Results by state" tabIndex={0}>
            <table className="w-full min-w-[24rem] text-[14px]">
              <thead className="text-left text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className="py-1.5 font-medium">
                    State
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Matched
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Wrong
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Entries with no rules
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {summary.failures.per_state.map((row) => (
                  <tr key={row.jurisdiction}>
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {placeName(row.jurisdiction)}
                    </th>
                    <td className="py-1.5 text-right font-mono tabular">
                      {row.matched}/{row.total}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular">{row.wrong}</td>
                    <td className="py-1.5 text-right font-mono tabular">{row.entries_without_rules}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-labelledby="failed" className="space-y-3 border-t border-rule pt-10">
        <h2 id="failed" className="text-[22px] font-medium tracking-[-0.02em]">
          What failed
        </h2>
        <p className="max-w-[70ch] text-[14px] text-ink-soft">
          Every answer-key line where TeleCompass disagreed (wrong) or found nothing while the index says yes
          (missed). Most misses trace to law a site would not let us fetch.
        </p>
        {summary.failures.answer_key.length === 0 ? (
          <p className="text-[15px]">None.</p>
        ) : (
          <div
            className="overflow-x-auto border border-rule bg-sheet"
            role="region"
            aria-label="Answer-key lines that failed"
            tabIndex={0}
          >
            <table className="w-full min-w-[36rem] text-[14px]">
              <thead className="border-b border-rule text-left text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    State
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Question
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Index says
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    TeleCompass
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Outcome
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {summary.failures.answer_key.map((line, index) => (
                  <tr key={index}>
                    <td className="px-3 py-2">{placeName(line.jurisdiction)}</td>
                    <td className="px-3 py-2">
                      {line.section.toLowerCase()}: {line.question}
                    </td>
                    <td className="px-3 py-2 font-mono">{line.cchp}</td>
                    <td className="px-3 py-2 font-mono">{line.ours}</td>
                    <td className="px-3 py-2">{line.outcome === "wrong" ? "Wrong" : "Missed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="border-t border-rule pt-6 text-[14px] text-ink-soft">
        <Link className="underline" href="/findings">
          What the law shows across states
        </Link>{" "}
        · Not legal advice.
      </p>
    </div>
  );
}
