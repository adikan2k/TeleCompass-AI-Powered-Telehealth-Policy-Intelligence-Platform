import type { Metadata } from "next";
import Link from "next/link";

import { Dot, NextPage, PageIntro } from "@/components/page-intro";
import { VERDICTS, VerdictGlyph } from "@/components/verdict";
import { type CompanyLine, company, STATE_LINES } from "@/lib/company";
import { formatDate } from "@/lib/format";
import { pageMetadata } from "@/lib/meta";
import { visitLink } from "@/lib/visit-link";

const { profile } = company;

const description = `${profile.name}, an invented telehealth company: its visits checked in each of its states, from the law itself.`;

export const metadata: Metadata = pageMetadata(
  `Company demo: ${profile.name}`,
  "TeleCompass company demo",
  description,
);

const LETTERS = "ABCDEFGH";

function Cell({ line }: { line: CompanyLine | undefined }) {
  if (!line || line.verdict === "not_applicable")
    return <span className="text-ink-soft">–</span>;
  const look = VERDICTS[line.verdict];
  return (
    <span
      className={`inline-flex items-center gap-1 ${look.text}`}
      title={line.reason}
    >
      <VerdictGlyph verdict={line.verdict} size={14} />
      {look.short}
    </span>
  );
}

/**
 * How the company's read states answer one offered visit, each problem counted on its own: a
 * state with one line not allowed and another silent counts in both. "Allowed outright" means
 * every state line that applies is allowed, with no conditions and nothing silent.
 */
function tally(key: string) {
  const read = company.states.filter((state) => state.read_in_full);
  const count = {
    read: read.length,
    blocked: 0,
    silent: 0,
    conditions: 0,
    outright: 0,
  };
  for (const state of read) {
    const lines = (state.answers?.[key]?.lines ?? []).filter(
      (line) =>
        STATE_LINES.includes(line.key) && line.verdict !== "not_applicable",
    );
    const has = (verdict: string) =>
      lines.some((line) => line.verdict === verdict);
    if (has("not_allowed")) count.blocked += 1;
    if (has("silent")) count.silent += 1;
    if (has("allowed_with_conditions")) count.conditions += 1;
    if (lines.length && lines.every((line) => line.verdict === "allowed"))
      count.outright += 1;
  }
  return count;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export default function Page() {
  const unread = company.states.filter((state) => !state.read_in_full);
  return (
    <div className="space-y-14">
      <PageIntro
        title={profile.name}
        meta={
          <>
            <span>An invented company</span>
            <Dot />
            <span>Answers for {formatDate(company.visit_date)}</span>
            <Dot />
            <span>profiles/{profile.slug}.json</span>
          </>
        }
      >
        {profile.about} Each visit it offers is checked in each of its states by
        the same rules and the same plain code as the check on the first page.
        Open any row to see the law behind every line.
      </PageIntro>

      <section aria-labelledby="offers" className="space-y-4">
        <h2
          id="offers"
          className="text-[28px] leading-tight font-medium tracking-[-0.025em]"
        >
          What it offers
        </h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {profile.visits.map((visit, index) => {
            const count = tally(visit.key);
            return (
              <li
                key={visit.key}
                className="flex flex-col gap-3 border border-rule bg-sheet p-4 sm:p-5"
              >
                <p className="flex items-baseline gap-2">
                  <span className="font-mono text-[13px] text-ink-soft">
                    {LETTERS[index]}
                  </span>
                  <span className="text-[15px] font-medium">{visit.label}</span>
                </p>
                <div className="mt-auto space-y-1.5 border-t border-rule pt-3 text-[14px]">
                  <p className="text-ink-soft">
                    In the {plural(count.read, "state")} read:
                  </p>
                  <ul className="space-y-1">
                    {[
                      ["not_allowed", count.blocked, "with a line not allowed"],
                      [
                        "silent",
                        count.silent,
                        "with a line the law we hold is silent on",
                      ],
                      [
                        "allowed_with_conditions",
                        count.conditions,
                        "with a line allowed only with conditions",
                      ],
                      [
                        "allowed",
                        count.outright,
                        "allowed outright on every state line",
                      ],
                    ].map(([verdict, n, words]) => (
                      <li
                        key={verdict as string}
                        className="flex items-baseline gap-2"
                      >
                        <span className="w-6 shrink-0 text-right font-mono tabular">
                          {n}
                        </span>
                        <span className="text-ink-soft">{words as string}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[13px] text-ink-soft">
                    A state can count in more than one row.
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
        {unread.length ? (
          <p className="max-w-[80ch] text-[14px] text-ink-soft">
            Not read yet, so not answered:{" "}
            {unread.map((state) => state.name).join(", ")}. An unread state is
            never shown as silent.
          </p>
        ) : null}
      </section>

      {profile.visits.map((visit, index) => (
        <section
          key={visit.key}
          aria-labelledby={`visit-${visit.key}`}
          className="tc-reveal space-y-5 border-t border-rule pt-10"
        >
          <h2
            id={`visit-${visit.key}`}
            className="text-[22px] leading-tight font-medium tracking-[-0.02em]"
          >
            <span className="font-mono text-[15px] text-ink-soft">
              {LETTERS[index]}
            </span>{" "}
            {visit.label}
          </h2>
          <div
            className="relative overflow-x-auto border border-rule bg-sheet"
            role="region"
            aria-label={`Answers for visit ${LETTERS[index]}, by state`}
            tabIndex={0}
          >
            <table className="w-full min-w-[52rem] text-left text-[14px]">
              <caption className="sr-only">
                Visit {LETTERS[index]}: {visit.label}. Each state line, by
                state.
              </caption>
              <thead className="border-b border-rule text-[13px] text-ink-soft">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    State
                  </th>
                  {STATE_LINES.map((key) => (
                    <th key={key} scope="col" className="px-3 py-2 font-medium">
                      {titleOf(key)}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 font-medium">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {company.states.map((state) => {
                  const answer = state.answers?.[visit.key];
                  const byKey = new Map(
                    answer?.lines.map((line) => [line.key, line]),
                  );
                  return (
                    <tr key={state.code} className="hover:bg-paper/60">
                      <th
                        scope="row"
                        className="px-3 py-2 font-medium whitespace-nowrap"
                      >
                        {state.name}
                      </th>
                      {answer ? (
                        STATE_LINES.map((key) => (
                          <td key={key} className="px-3 py-2">
                            <Cell line={byKey.get(key)} />
                          </td>
                        ))
                      ) : (
                        <td
                          colSpan={STATE_LINES.length}
                          className="px-3 py-2 text-ink-soft"
                        >
                          Not read yet
                        </td>
                      )}
                      <td className="px-3 py-2 text-right">
                        {answer ? (
                          <Link
                            href={visitLink(answer.visit)}
                            className="inline-flex min-h-11 items-center font-medium whitespace-nowrap underline decoration-rule-strong underline-offset-4 hover:decoration-ink"
                          >
                            Open the check
                            <span className="sr-only">
                              {" "}
                              for visit {LETTERS[index]} in {state.name}
                            </span>
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <p className="max-w-[90ch] border-t border-rule pt-6 text-[14px] text-ink-soft">
        &ldquo;–&rdquo; means the line does not apply to that visit. Federal
        Medicare lines are the same in every state; they show in the full check.
        Answers use{" "}
        {company.uses_only_approved_rules
          ? "only rules a person approved"
          : "every quote-checked rule"}
        , as of {formatDate(company.generated_at)}.
      </p>

      <NextPage href="/findings">The same visit in every state</NextPage>
    </div>
  );
}

function titleOf(key: string): string {
  for (const state of company.states) {
    for (const answer of Object.values(state.answers ?? {})) {
      const line = answer.lines.find((item) => item.key === key);
      if (line) return line.title;
    }
  }
  return key;
}
