import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";

import { Dot, NextPage, PageIntro } from "@/components/page-intro";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import {
  answerText,
  percent,
  placeName,
  type Share,
  summary,
} from "@/lib/results";

const description =
  "How well TeleCompass reads the law: answer-key accuracy with intervals, the quote check, a planted-mistake test of the second model, and why lines failed.";

export const metadata: Metadata = pageMetadata(
  "Evals: how well it reads the law",
  "TeleCompass evals",
  description,
);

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

// Short names for why an answer-key line did not match; the results file holds the full sentence.
const CAUSE_WORDS: Record<string, string> = {
  rules_disagree: "A rule says the opposite",
  rules_do_not_answer: "Rules read, none on this question",
  law_says_nothing: "Law read, silent on the point",
  law_not_fetched: "Law could not be fetched",
  site_forbids: "Site forbids fetching",
  not_read: "Entry not read",
  index_has_no_reference: "Index says no reference",
  no_entry: "No index entry to follow",
  not_worked_out: "Not worked out",
};

const at = (value: number | null) => `${((value ?? 0) * 100).toFixed(2)}%`;

/**
 * One share drawn on a 0–100% scale: the 95% interval as a band with end caps, the share
 * itself as a diamond. Purely visual; the numbers are always written out beside it.
 */
function IntervalBar({
  share,
  compact = false,
  order,
}: {
  share: Share;
  compact?: boolean;
  /** Its place among the headline figures, which draw in on load; others grow as scrolled to. */
  order?: number;
}) {
  const onLoad = order !== undefined;
  const step = { "--i": order ?? 0 } as CSSProperties;
  return (
    <span
      aria-hidden="true"
      className={`relative block ${compact ? "h-4" : "h-8"}`}
    >
      {(compact ? [0, 1] : [0, 0.25, 0.5, 0.75, 1]).map((tick) => (
        <span
          key={tick}
          className={`absolute inset-y-0 w-px ${tick === 0.5 || tick === 0 || tick === 1 ? "bg-rule-strong" : "bg-rule"}`}
          style={{ left: at(tick) }}
        />
      ))}
      <span className="absolute inset-x-0 top-1/2 h-px bg-rule-strong" />
      {share.share !== null ? (
        <>
          <span
            className={`absolute top-1/2 -translate-y-1/2 border-x-2 border-ink/55 bg-ink/15 ${compact ? "h-2" : "h-3"} ${onLoad ? "tc-grow-now" : "tc-grow-scroll"}`}
            style={{
              ...step,
              left: at(share.low),
              width: `calc(${at(share.high)} - ${at(share.low)})`,
            }}
          />
          <span
            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-ink ring-2 ring-sheet ${compact ? "size-2" : "size-2.5"} ${onLoad ? "tc-drop-now" : ""}`}
            style={{ ...step, left: at(share.share) }}
          />
        </>
      ) : null}
    </span>
  );
}

function Stat({
  label,
  share,
  note,
  order,
}: {
  label: string;
  share: Share;
  note: string;
  order?: number;
}) {
  return (
    <div className="flex flex-col gap-3 border border-rule bg-sheet p-4 sm:p-5">
      <p className="text-[14px] font-medium">{label}</p>
      <p className="text-[44px] leading-none font-medium tracking-[-0.035em] tabular">
        {percent(share.share)}
      </p>
      <IntervalBar share={share} compact order={order} />
      <p className="font-mono text-[13px] text-ink-soft">
        {share.count} of {share.total}
        {share.low !== null
          ? ` · 95% ${percent(share.low)}–${percent(share.high)}`
          : ""}
      </p>
      <p className="mt-auto border-t border-rule pt-3 text-[13px] text-ink-soft">
        {note}
      </p>
    </div>
  );
}

/** One share as a row: its name, the drawn interval, and the figures in words a reader can check. */
function IntervalRow({ label, share }: { label: string; share: Share }) {
  const text =
    share.share === null
      ? `${label}: no lines`
      : `${label}: ${share.count} of ${share.total} matched, ${percent(share.share)}, 95% interval ${percent(share.low)} to ${percent(share.high)}`;
  return (
    <li
      className="grid gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[15rem_minmax(0,1fr)_10rem] sm:items-center sm:px-5"
      aria-label={text}
    >
      <span className="text-[15px] font-medium">{label}</span>
      <IntervalBar share={share} />
      <span className="font-mono text-[13px] text-ink-soft tabular sm:text-right">
        {share.share === null ? (
          "no lines"
        ) : (
          <>
            <span className="text-ink">
              {share.count}/{share.total}
            </span>{" "}
            · {percent(share.low)}–{percent(share.high)}
          </>
        )}
      </span>
    </li>
  );
}

function SectionHead({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h2
        id={id}
        className="text-[28px] leading-tight font-medium tracking-[-0.025em]"
      >
        {title}
      </h2>
      {children ? (
        <p className="max-w-[70ch] text-[15px] text-ink-soft">{children}</p>
      ) : null}
    </div>
  );
}

const th = "px-4 py-2.5 font-medium";
const td = "px-4 py-2.5";

export default function Page() {
  const all = summary.answer_key.all;
  const types = Object.entries(summary.answer_key.by_rule_type);
  const outcomes = Object.entries(summary.entries.by_outcome);
  const outcomeTotal = outcomes.reduce((sum, [, count]) => sum + count, 0);
  const check = summary.reviewer_check;
  const baseline = summary.answer_key.against_always_yes;
  const causes = summary.answer_key.why_not_matched;
  const causeTotal = causes.reduce((sum, cause) => sum + cause.count, 0);
  return (
    <div className="space-y-14">
      <PageIntro
        title="How well it reads the law"
        meta={
          <>
            <span>Results of {formatDate(summary.generated_at)}</span>
            <Dot />
            <span>evals/results/summary.json</span>
          </>
        }
      >
        Measured over {summary.states}{" "}
        {summary.states === 1 ? "state" : "states"}. Every number below is read
        from the results file written by{" "}
        <span className="font-mono text-[15px]">make evals</span>. Ranges are
        95% Wilson intervals: with few lines they are wide, and they say so.
      </PageIntro>

      <section aria-labelledby="headline" className="space-y-4">
        <h2 id="headline" className="sr-only">
          Headline numbers
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            order={0}
            label="Quotes found word for word"
            share={summary.quote_check}
            note="Code looks for every quote in the stored law. A rule whose quote is not there is never used."
          />
          <Stat
            order={1}
            label="Answer key matched"
            share={all.matched}
            note="Lines where TeleCompass agrees with the policy index's own yes or no."
          />
          <Stat
            order={2}
            label="Says &ldquo;silent&rdquo;"
            share={all.silent}
            note="Answer-key lines where it holds no rule, so it says so instead of guessing."
          />
          <Stat
            order={3}
            label="Right, per a second model"
            share={summary.automated_review.right}
            note={
              check
                ? `An automated check, not a human review. It caught ${percent(check.caught.share)} of planted mistakes; see below.`
                : "An automated check of each rule against the law. Not a human review."
            }
          />
        </div>
        <p className="max-w-[90ch] text-[14px] text-ink-soft">
          Wrong against the answer key: {all.wrong.count} of {all.wrong.total}{" "}
          lines. Human labels so far: {summary.human_labels.labelled}.{" "}
          {summary.human_labels.note} Model cost for these states: $
          {summary.cost_usd.toFixed(2)}.
        </p>
      </section>

      {check ? (
        <section
          aria-labelledby="second-model"
          className="tc-reveal space-y-5 border-t border-rule pt-10"
        >
          <SectionHead
            id="second-model"
            title="Does the second model catch mistakes?"
          >
            We took rules it had judged right, planted one mistake in a copy,
            and asked it again. Two controls were asked too: the rule exactly as
            first reviewed, and an unchanged copy shown the same way as the
            planted ones. Catching means little unless the controls stay right.
          </SectionHead>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat
              label="Planted mistakes caught"
              share={check.caught}
              note="Changed copies it called wrong. Higher is better."
            />
            <Stat
              label="Unchanged copies kept"
              share={check.kept}
              note="Copies shown like the planted ones, with nothing changed, that it still called right."
            />
            <Stat
              label="Same answer when asked again"
              share={check.repeated}
              note="The very question it answered right before, asked again word for word."
            />
          </div>
          <div
            className="max-w-[52rem] overflow-x-auto border border-rule bg-sheet"
            role="region"
            aria-label="Second-model verdicts by kind of planted change"
            tabIndex={0}
          >
            <table className="w-full min-w-[34rem] text-[14px]">
              <caption className="sr-only">
                Second-model verdicts by kind of planted change
              </caption>
              <thead className="border-b border-rule text-left text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className={th}>
                    What was changed
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    Asked
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    Said right
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    Said wrong
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    Could not tell
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {check.by_plant.map((row) => (
                  <tr key={row.planted} className="hover:bg-paper/60">
                    <th scope="row" className={`${td} text-left font-normal`}>
                      {row.text}
                    </th>
                    <td className={`${td} text-right font-mono tabular`}>
                      {row.asked}
                    </td>
                    <td className={`${td} text-right font-mono tabular`}>
                      {row.right}
                    </td>
                    <td className={`${td} text-right font-mono tabular`}>
                      {row.wrong}
                    </td>
                    <td className={`${td} text-right font-mono tabular`}>
                      {row.cannot_tell}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-[90ch] text-[14px] text-ink-soft">
            Model {check.model}, run of {formatDate(check.ran_at)}, cost $
            {check.cost_usd.toFixed(2)}. No rule was changed: the copies exist
            only for this test.
          </p>
        </section>
      ) : null}

      <section
        aria-labelledby="by-type"
        className="tc-reveal space-y-5 border-t border-rule pt-10"
      >
        <SectionHead id="by-type" title="Answer-key match, by kind of rule">
          {summary.answer_key.what_it_is}
        </SectionHead>
        <div className="border border-rule bg-sheet">
          <div
            aria-hidden="true"
            className="grid gap-x-6 border-b border-rule px-4 py-2 font-mono text-[12px] text-ink-soft sm:grid-cols-[15rem_minmax(0,1fr)_10rem] sm:px-5"
          >
            <span className="hidden sm:block">Kind of rule</span>
            <span className="relative h-4">
              {[0, 0.5, 1].map((tick) => (
                <span
                  key={tick}
                  className={`absolute ${tick === 0 ? "" : tick === 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
                  style={{ left: at(tick) }}
                >
                  {tick * 100}%
                </span>
              ))}
            </span>
            <span className="hidden text-right sm:block">matched · 95%</span>
          </div>
          <ul className="divide-y divide-rule">
            {types.map(([key, value]) => (
              <IntervalRow
                key={key}
                label={value.label}
                share={value.matched}
              />
            ))}
          </ul>
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule px-4 py-2.5 text-[13px] text-ink-soft sm:px-5">
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-2.5 rotate-45 bg-ink"
              />
              Share matched
            </span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-6 border-x-2 border-ink/55 bg-ink/15"
              />
              95% interval
            </span>
          </p>
        </div>
      </section>

      <section
        aria-labelledby="baseline"
        className="tc-reveal space-y-5 border-t border-rule pt-10"
      >
        <SectionHead id="baseline" title="Against always saying yes">
          The index says yes on most lines, so agreement alone flatters an eager
          answer. On the {baseline.lines} lines it answers plainly yes or no,
          here is TeleCompass beside a system that always said yes. What matters
          more is which mistakes it makes, and when it says it does not know.
        </SectionHead>
        <div className="border border-rule bg-sheet">
          <ul className="divide-y divide-rule">
            <IntervalRow label="TeleCompass" share={baseline.telecompass} />
            <IntervalRow label="Always yes" share={baseline.always_yes} />
          </ul>
        </div>
        <table className="w-full max-w-[52rem] border border-rule bg-sheet text-[14px]">
          <caption className="sr-only">
            Every line that did not match, by what TeleCompass said
          </caption>
          <tbody className="divide-y divide-rule">
            {summary.answer_key.kinds_of_miss.map((item) => (
              <tr key={item.kind}>
                <th scope="row" className={`${td} text-left font-normal`}>
                  {item.text}
                </th>
                <td className={`${td} w-16 text-right font-mono tabular`}>
                  {item.count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="max-w-[90ch] text-[14px] text-ink-soft">
          {baseline.note}
        </p>
      </section>

      <section
        aria-labelledby="entries"
        className="tc-reveal space-y-5 border-t border-rule pt-10"
      >
        <SectionHead id="entries" title="What happened to each policy entry">
          {summary.entries.in_scope} entries fall in the five kinds of rule.
          Each ends one way:
        </SectionHead>
        <table className="w-full max-w-[52rem] border border-rule bg-sheet text-[14px]">
          <tbody className="divide-y divide-rule">
            {outcomes.map(([key, count]) => (
              <tr key={key}>
                <th
                  scope="row"
                  className={`${td} w-[45%] text-left font-normal`}
                >
                  {OUTCOME_WORDS[key] ?? key}
                </th>
                <td className={`${td} hidden sm:table-cell`} aria-hidden="true">
                  <span className="block h-2 bg-paper">
                    <span
                      className={`block h-full ${key === "rules" ? "bg-ink" : "bg-ink/35"}`}
                      style={{
                        width: `${outcomeTotal ? (count / outcomeTotal) * 100 : 0}%`,
                      }}
                    />
                  </span>
                </td>
                <td className={`${td} w-16 text-right font-mono tabular`}>
                  {count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section
        aria-labelledby="by-state"
        className="tc-reveal space-y-5 border-t border-rule pt-10"
      >
        <SectionHead id="by-state" title="By state" />
        <div
          className="max-h-[30rem] max-w-[52rem] overflow-auto border border-rule bg-sheet"
          role="region"
          aria-label="Results by state"
          tabIndex={0}
        >
          <table className="w-full min-w-[30rem] text-[14px]">
            <thead className="sticky top-0 z-10 border-b border-rule bg-sheet text-left text-[13px] text-ink-soft">
              <tr>
                <th scope="col" className={th}>
                  State
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Matched
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Wrong
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Entries with no rules
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {summary.failures.per_state.map((row) => (
                <tr key={row.jurisdiction} className="hover:bg-paper/60">
                  <th scope="row" className={`${td} text-left font-normal`}>
                    {placeName(row.jurisdiction)}
                  </th>
                  <td className={`${td} text-right font-mono tabular`}>
                    {row.matched}/{row.total}
                  </td>
                  <td className={`${td} text-right font-mono tabular`}>
                    {row.wrong}
                  </td>
                  <td className={`${td} text-right font-mono tabular`}>
                    {row.entries_without_rules}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="failed"
        className="tc-reveal space-y-5 border-t border-rule pt-10"
      >
        <SectionHead id="failed" title="What failed">
          Every answer-key line where TeleCompass disagreed (wrong) or found
          nothing while the index says yes (missed), and why. Code works out the
          cause from what happened to the index entries behind the line.
        </SectionHead>
        {causes.length > 0 ? (
          <table className="w-full max-w-[52rem] border border-rule bg-sheet text-[14px]">
            <caption className="sr-only">
              Why answer-key lines did not match
            </caption>
            <tbody className="divide-y divide-rule">
              {causes.map((cause) => (
                <tr key={cause.cause}>
                  <th
                    scope="row"
                    className={`${td} w-[45%] text-left font-normal`}
                  >
                    <span className="block font-medium">
                      {CAUSE_WORDS[cause.cause] ?? cause.cause}
                    </span>
                    <span className="block text-[13px] text-ink-soft">
                      {cause.text}
                    </span>
                  </th>
                  <td
                    className={`${td} hidden sm:table-cell`}
                    aria-hidden="true"
                  >
                    <span className="block h-2 bg-paper">
                      <span
                        className={`block h-full ${cause.cause === "rules_disagree" ? "bg-stop" : "bg-ink/35"}`}
                        style={{
                          width: `${causeTotal ? (cause.count / causeTotal) * 100 : 0}%`,
                        }}
                      />
                    </span>
                  </td>
                  <td className={`${td} w-16 text-right font-mono tabular`}>
                    {cause.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {summary.failures.answer_key.length === 0 ? (
          <p className="border border-rule bg-sheet px-4 py-3 text-[15px]">
            None.
          </p>
        ) : (
          <div
            className="max-h-[36rem] overflow-auto border border-rule bg-sheet"
            role="region"
            aria-label="Answer-key lines that failed"
            tabIndex={0}
          >
            <table className="w-full min-w-[48rem] text-[14px]">
              <thead className="sticky top-0 z-10 border-b border-rule bg-sheet text-left text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className={th}>
                    State
                  </th>
                  <th scope="col" className={th}>
                    Question
                  </th>
                  <th scope="col" className={th}>
                    Index says
                  </th>
                  <th scope="col" className={th}>
                    TeleCompass
                  </th>
                  <th scope="col" className={th}>
                    Outcome
                  </th>
                  <th scope="col" className={th}>
                    Why
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {summary.failures.answer_key.map((line, index) => (
                  <tr key={index} className="align-top hover:bg-paper/60">
                    <td className={`${td} whitespace-nowrap`}>
                      {placeName(line.jurisdiction)}
                    </td>
                    <td className={td}>
                      <span className="text-ink-soft">
                        {line.section.toLowerCase()}:
                      </span>{" "}
                      {line.question}
                    </td>
                    <td
                      className={`${td} max-w-[14rem] [overflow-wrap:anywhere]`}
                    >
                      <span className="font-mono">{answerText(line.cchp)}</span>
                      {line.untracked?.length ? (
                        <span className="mt-1 block text-[13px] text-ink-soft">
                          Not graded, not tracked: {line.untracked.join(", ")}
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={`${td} max-w-[14rem] font-mono [overflow-wrap:anywhere]`}
                    >
                      {answerText(line.ours)}
                    </td>
                    <td className={td}>
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span
                          aria-hidden="true"
                          className={`inline-block size-2 rotate-45 ${line.outcome === "wrong" ? "bg-stop" : "border border-ink-soft"}`}
                        />
                        {line.outcome === "wrong" ? "Wrong" : "Missed"}
                      </span>
                    </td>
                    <td className={`${td} text-ink-soft`}>
                      {CAUSE_WORDS[line.cause ?? "not_worked_out"] ??
                        line.cause}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <NextPage href="/findings">What the law shows across states</NextPage>
    </div>
  );
}
