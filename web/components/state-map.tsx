"use client";

import { useEffect, useRef, useState } from "react";

import { VERDICTS, VerdictGlyph, VerdictTag } from "@/components/verdict";
import type { Verdict } from "@/lib/api";
import { type Answer, answerFor, comparison, QUESTIONS, type Question } from "@/lib/results";
import { STATE_NAMES } from "@/lib/states";

// Every state as an equal tile on a 12 x 8 grid, roughly where it sits on a map. Equal tiles
// keep Rhode Island as readable as Texas, which a drawn map would not.
const TILES: Record<string, [number, number]> = {
  AK: [0, 0], ME: [11, 0],
  WI: [6, 1], VT: [10, 1], NH: [11, 1],
  WA: [1, 2], ID: [2, 2], MT: [3, 2], ND: [4, 2], MN: [5, 2], IL: [6, 2], MI: [7, 2],
  NY: [9, 2], MA: [10, 2],
  OR: [1, 3], NV: [2, 3], WY: [3, 3], SD: [4, 3], IA: [5, 3], IN: [6, 3], OH: [7, 3],
  PA: [8, 3], NJ: [9, 3], CT: [10, 3], RI: [11, 3],
  CA: [1, 4], UT: [2, 4], CO: [3, 4], NE: [4, 4], MO: [5, 4], KY: [6, 4], WV: [7, 4],
  VA: [8, 4], MD: [9, 4], DE: [10, 4],
  AZ: [2, 5], NM: [3, 5], KS: [4, 5], AR: [5, 5], TN: [6, 5], NC: [7, 5], SC: [8, 5],
  DC: [9, 5],
  OK: [4, 6], LA: [5, 6], MS: [6, 6], AL: [7, 6], GA: [8, 6],
  HI: [0, 7], TX: [4, 7], FL: [9, 7],
}; // prettier-ignore

// Fills checked with the dataviz validator for colour-blind separation (all pairs pass).
// "Silent" has no fill at all: an outlined tile with a dotted ring, like its glyph.
const FILL: Partial<Record<Verdict, { tile: string; ink: string }>> = {
  allowed: { tile: "bg-map-ok", ink: "text-ink" },
  allowed_with_conditions: { tile: "bg-map-warn", ink: "text-ink" },
  not_allowed: { tile: "bg-map-stop", ink: "text-white" },
};

const ORDER: Verdict[] = ["allowed", "allowed_with_conditions", "not_allowed", "silent"];

function Tile({
  code,
  answer,
  active,
  onPick,
}: {
  code: string;
  answer: Answer | undefined;
  active: boolean;
  onPick: () => void;
}) {
  const [x, y] = TILES[code];
  const fill = answer ? FILL[answer.verdict] : undefined;
  const look = answer
    ? (fill?.tile ?? "border-2 border-dotted border-quiet bg-sheet")
    : "border border-rule bg-paper";
  const ink = answer ? (fill?.ink ?? "text-quiet") : "text-ink-soft";
  const label = answer ? VERDICTS[answer.verdict].word : "Not read yet";
  return (
    <button
      type="button"
      onClick={onPick}
      onMouseEnter={onPick}
      onFocus={onPick}
      aria-label={`${code} ${STATE_NAMES[code]}: ${label}`}
      aria-pressed={active}
      data-tile={`${x},${y}`}
      style={{ gridColumn: x + 1, gridRow: y + 1 }}
      className={`press tc-lift-hover relative flex aspect-square min-w-0 flex-col items-center justify-center gap-0.5 font-mono text-[12px] leading-none font-semibold sm:text-[13px] ${look} ${ink} ${active ? "z-10 outline-2 outline-offset-2 outline-ink" : "hover:z-10 hover:outline-2 hover:outline-offset-1 hover:outline-rule-strong"}`}
    >
      {code}
      {answer ? (
        <span className="hidden sm:block">
          <VerdictGlyph verdict={answer.verdict} size={14} />
        </span>
      ) : null}
    </button>
  );
}

export function StateMap() {
  const [question, setQuestion] = useState<Question>(QUESTIONS[0]);
  const [picked, setPicked] = useState<string>(comparison.states[0]?.code ?? "FL");
  const byCode = new Map(comparison.states.map((state) => [state.code, state]));
  const pickedState = byCode.get(picked);
  const pickedAnswer = pickedState ? answerFor(pickedState, question) : undefined;
  const read = comparison.states.length;
  const places = Object.keys(TILES).length;
  const board = useRef<HTMLDivElement>(null);

  // When the question changes (and once on load), the tiles turn over like a split-flap board,
  // in a wave from west to east. Only the tile's vertical scale moves: its colour and its words
  // are already the new answer, so every frame reads correctly. Web Animations, on the `scale`
  // property, so it never fights the press feedback on `transform`. Still with reduced motion.
  useEffect(() => {
    const root = board.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const running = [...root.querySelectorAll<HTMLElement>("[data-tile]")].map((tile) => {
      const [x, y] = (tile.dataset.tile ?? "0,0").split(",").map(Number);
      return tile.animate(
        [
          { scale: "1 0.06", offset: 0 },
          { scale: "1 1.08", offset: 0.7 },
          { scale: "1 1", offset: 1 },
        ],
        { duration: 380, delay: (x + y * 0.5) * 24, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" },
      );
    });
    return () => running.forEach((animation) => animation.cancel());
  }, [question.id]);

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Question shown on the map"
        className="grid grid-cols-2 gap-px border border-rule-strong bg-rule-strong sm:inline-grid sm:grid-flow-col sm:grid-cols-none"
      >
        {QUESTIONS.map((item) => {
          const selected = item.id === question.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setQuestion(item)}
              className={`press relative flex min-h-11 items-center gap-2 px-3 text-left text-[14px] leading-tight font-medium focus-visible:z-10 ${selected ? "bg-ink text-white" : "bg-sheet text-ink hover:bg-paper"}`}
            >
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rotate-45 border ${selected ? "border-signal bg-signal" : "border-rule-strong"}`}
              />
              {item.short}
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,46rem)_minmax(18rem,1fr)] lg:gap-6">
        <div role="tabpanel" aria-label={question.ask} className="border border-rule bg-sheet p-3 sm:p-5">
          <p className="mb-4 text-[17px] leading-snug font-medium sm:text-[19px]">{question.ask}</p>
          <div ref={board} className="grid grid-cols-12 gap-[2px] sm:gap-[3px]">
            {Object.keys(TILES).map((code) => {
              const state = byCode.get(code);
              return (
                <Tile
                  key={code}
                  code={code}
                  answer={state ? answerFor(state, question) : undefined}
                  active={code === picked}
                  onPick={() => setPicked(code)}
                />
              );
            })}
          </div>
          <ul
            className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-rule pt-4 text-[13px]"
            aria-label="Legend"
          >
            {ORDER.map((verdict) => (
              <li key={verdict} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`grid size-5 place-items-center ${FILL[verdict]?.tile ?? "border-2 border-dotted border-quiet bg-sheet"} ${FILL[verdict]?.ink ?? "text-quiet"}`}
                >
                  <VerdictGlyph verdict={verdict} size={13} />
                </span>
                {VERDICTS[verdict].word}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-5 border border-rule bg-paper" />
              Not read yet ({places - read} of {places})
            </li>
          </ul>
        </div>

        <aside aria-live="polite" className="border border-rule bg-sheet lg:sticky lg:top-4">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule px-4 py-3 sm:px-5">
            <h3 className="text-[20px] font-semibold tracking-[-0.01em]">
              <span key={picked} className="tc-roll">
                {STATE_NAMES[picked]}
              </span>
            </h3>
            <span className="font-mono text-[13px] text-ink-soft">{picked}</span>
          </div>
          <div key={`${picked}-${question.id}`} className="tc-swap space-y-4 px-4 py-4 sm:px-5">
            {pickedAnswer ? (
              <>
                <VerdictTag verdict={pickedAnswer.verdict} />
                <p className="text-[15px] text-ink-soft">{pickedAnswer.reason}</p>
                {pickedAnswer.routes.length ? (
                  <div className="space-y-2 text-[14px]">
                    <p className="font-semibold">What the law offers instead</p>
                    <ul className="space-y-2 text-ink-soft">
                      {pickedAnswer.routes.slice(0, 3).map((route) => (
                        <li key={route.rule_id} className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-2">
                          <span aria-hidden="true" className="mt-[0.5em] size-1.5 rotate-45 bg-ink-soft" />
                          {route.summary}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="border-t border-rule pt-3 font-mono text-[13px] text-ink-soft">
                  {pickedState!.approved_by_a_person} of {pickedState!.rules} rules approved by a person
                </p>
              </>
            ) : (
              <p className="text-[15px] text-ink-soft">This state&rsquo;s law has not been read yet.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The same answers as a table: the map's text twin, for screen readers and print. */
export function StateTable() {
  return (
    <div
      className="max-h-[36rem] overflow-auto border border-rule bg-sheet"
      role="region"
      aria-label="Every answer, by state"
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] text-left text-[14px]">
        <caption className="sr-only">The four questions, answered in each state read so far</caption>
        <thead className="sticky top-0 z-10 border-b border-rule bg-sheet text-[13px] text-ink-soft">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              State
            </th>
            {QUESTIONS.map((item) => (
              <th key={item.id} scope="col" className="px-3 py-2 font-medium">
                {item.short}
              </th>
            ))}
            <th scope="col" className="px-3 py-2 font-medium">
              Approved
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {comparison.states.map((state) => (
            <tr key={state.code} className="hover:bg-paper/60">
              <th scope="row" className="px-3 py-2 font-medium">
                {state.name}
              </th>
              {QUESTIONS.map((item) => {
                const answer = answerFor(state, item);
                return (
                  <td key={item.id} className="px-3 py-2">
                    {answer ? (
                      <span className={`inline-flex items-center gap-1 ${VERDICTS[answer.verdict].text}`}>
                        <VerdictGlyph verdict={answer.verdict} size={14} />
                        {VERDICTS[answer.verdict].short}
                      </span>
                    ) : (
                      "–"
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2 font-mono tabular text-[13px]">
                {state.approved_by_a_person}/{state.rules}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
