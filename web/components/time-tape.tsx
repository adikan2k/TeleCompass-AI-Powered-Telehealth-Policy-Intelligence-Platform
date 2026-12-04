"use client";

import { useSyncExternalStore } from "react";

import Counter from "@/components/vendor/Counter";
import { Compass } from "@/components/compass";
import { formatDate, monthName, yearOf } from "@/lib/format";

// The tape runs month by month over three years. Each month turns the compass by 10 degrees.
export const FIRST_YEAR = 2026;
export const MONTHS = 36;
const MONTH_LETTERS = "JFMAMJJASOND";
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Mark = { date: string; count: number };

export function indexOf(iso: string): number {
  const [year, month] = iso.split("-").map(Number);
  return Math.min(Math.max((year - FIRST_YEAR) * 12 + (month - 1), 0), MONTHS - 1);
}

export function dateOf(index: number): string {
  const year = FIRST_YEAR + Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

// Where month `index` sits on the scale, matching the centre of the 14px thumb.
function position(index: number): string {
  return `calc(7px + (100% - 14px) * ${index / (MONTHS - 1)})`;
}

function shortMonth(iso: string): string {
  return `${SHORT_MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

const neverChanges = () => () => {};

function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** How far the chosen date is from today, in words: "Today", "In 4 days", "3 months ago". */
export function fromToday(value: string, today: string): string {
  const days = Math.round((Date.parse(value) - Date.parse(today)) / 86_400_000);
  if (days === 0) return "Today";
  const n = Math.abs(days);
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const span =
    n < 45
      ? plural(n, "day")
      : n < 548
        ? plural(Math.round(n / 30.44), "month")
        : plural(Math.round(n / 365.25), "year");
  return days > 0 ? `In ${span}` : `${span} ago`;
}

// Change labels above the scale: one per mark, skipping any too close to the last one shown.
function labelled(marks: (Mark & { index: number })[]) {
  const shown: (Mark & { index: number })[] = [];
  for (const mark of marks) {
    const last = shown.at(-1);
    if (!last || mark.index - last.index >= 6) shown.push(mark);
  }
  return shown;
}

export function TimeTape({
  value,
  marks,
  onChange,
}: {
  value: string;
  marks: Mark[];
  onChange: (iso: string) => void;
}) {
  // Today is read in the browser only (null on the server), so the first render matches.
  const today = useSyncExternalStore(neverChanges, localToday, () => null);

  const index = indexOf(value);
  const markIndexes = marks.map((mark) => ({ ...mark, index: indexOf(mark.date) }));
  const before = markIndexes.filter((mark) => mark.date < value).at(-1);
  const after = markIndexes.find((mark) => mark.date > value);
  const todayIndex = today ? indexOf(today) : null;
  const flags = labelled(markIndexes);

  return (
    <div className="border border-rule bg-sheet">
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 px-4 pt-4 sm:grid-cols-[6rem_minmax(0,1fr)] sm:px-5">
        <Compass heading={index * 10} className="aspect-square w-full" />
        <div className="min-w-0">
          <p className="text-[13px] text-ink-soft">The law in force on</p>
          <p className="flex flex-wrap items-baseline gap-x-2 text-[34px] leading-none font-medium tracking-[-0.03em] sm:text-[40px]">
            {/* Keyed on the month, so a new month rolls in from below its line. */}
            <span key={monthName(value)} className="tc-roll">
              {monthName(value)}
            </span>
            <Counter
              value={yearOf(value)}
              format={{ useGrouping: false }}
              fontSize="1em"
              fontWeight={500}
              intro={false}
              duration={0.5}
              bounce={0}
              stagger={0.03}
            />
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <span className="font-mono text-ink">{formatDate(value)}</span>
            {today ? (
              <span className="rounded-full border border-rule-strong px-2 py-px text-ink-soft">
                {fromToday(value, today)}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="px-4 pt-4 pb-4 sm:px-5">
        <div className="tape relative">
          {/* The drawn scale. Purely visual: the range input carries the meaning, and the key
              below says in words what each mark is. */}
          {/* On a phone the labels have no room beside each other; the key below lists every date. */}
          <div className="relative hidden h-6 sm:block" aria-hidden="true">
            {flags.map((mark) => {
              const right = mark.index > MONTHS * 0.6;
              return (
                <span
                  key={mark.date}
                  className={`absolute bottom-1 whitespace-nowrap text-[12px] leading-none text-ink ${right ? "-translate-x-full pr-1.5" : "pl-1.5"}`}
                  style={{ left: position(mark.index) }}
                >
                  <span className="tc-roll">
                    <span className="font-mono">{shortMonth(mark.date)}</span>
                    <span className="text-ink-soft">
                      {" "}
                      · {mark.count} {mark.count === 1 ? "rule" : "rules"}
                    </span>
                  </span>
                </span>
              );
            })}
          </div>
          <div className="relative">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-11" aria-hidden="true">
              {todayIndex !== null && todayIndex > 0 ? (
                <div
                  className="absolute inset-y-3 bg-ink/[0.04]"
                  style={{ left: "7px", width: `calc((100% - 14px) * ${todayIndex / (MONTHS - 1)})` }}
                />
              ) : null}
              <div className="absolute inset-x-[7px] top-1/2 h-px bg-rule-strong" />
              {/* The stretch between today and the chosen month. It glides as the date moves
                  (transform only, so nothing else on the page shifts). */}
              {todayIndex !== null ? (
                <div
                  className="tc-glide absolute top-1/2 left-[7px] h-1.5 w-[calc(100%-14px)] origin-left -translate-y-1/2 bg-signal/30"
                  style={{
                    transform: `translateX(${(Math.min(todayIndex, index) / (MONTHS - 1)) * 100}%) scaleX(${Math.abs(index - todayIndex) / (MONTHS - 1)})`,
                  }}
                />
              ) : null}
              {Array.from({ length: MONTHS }, (_, i) => (
                <span
                  key={i}
                  className={`absolute top-1/2 w-px -translate-x-1/2 -translate-y-1/2 ${i % 12 === 0 ? "h-5 bg-ink" : "h-2.5 bg-rule-strong"}`}
                  style={{ left: position(i) }}
                />
              ))}
              {markIndexes.map((mark) => (
                <span
                  key={mark.date}
                  className="absolute -top-1 bottom-0 w-0.5 -translate-x-1/2 bg-signal"
                  style={{ left: position(mark.index) }}
                />
              ))}
              {/* Landing on a change point opens a ring from it, once. */}
              {markIndexes
                .filter((mark) => mark.index === index)
                .map((mark) => (
                  <span
                    key={`${mark.date}-${value}`}
                    className="tc-ping absolute top-1/2 size-5 rounded-full border-2 border-signal"
                    style={{ left: position(mark.index) }}
                  />
                ))}
              {todayIndex !== null ? (
                <span
                  className="absolute bottom-0 size-0 -translate-x-1/2 border-x-[5px] border-b-[7px] border-x-transparent border-b-ink"
                  style={{ left: position(todayIndex) }}
                />
              ) : null}
            </div>
            <input
              type="range"
              className="tape-input relative"
              min={0}
              max={MONTHS - 1}
              step={1}
              value={index}
              onChange={(event) => onChange(dateOf(Number(event.target.value)))}
              aria-label="Date of the visit"
              aria-valuetext={`${monthName(value)} ${yearOf(value)}`}
            />
          </div>
          <div
            className="relative mt-1 hidden h-4 text-[12px] leading-none text-ink-soft sm:block"
            aria-hidden="true"
          >
            {Array.from({ length: MONTHS }, (_, i) => (
              <span
                key={i}
                className={`absolute -translate-x-1/2 font-mono transition-colors duration-200 ${i === index ? "font-semibold text-ink" : ""}`}
                style={{ left: position(i) }}
              >
                {MONTH_LETTERS[i % 12]}
              </span>
            ))}
          </div>
          <div className="relative mt-1 h-5 text-[13px] text-ink" aria-hidden="true">
            {[0, 12, 24].map((i) => (
              <span
                key={i}
                className="absolute -translate-x-[7px] font-mono font-medium"
                style={{ left: position(i) }}
              >
                {FIRST_YEAR + i / 12}
              </span>
            ))}
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-ink-soft">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3.5 w-0.5 bg-signal" />
            {marks.length === 0 ? (
              "No rule in this answer carries a date."
            ) : (
              <span>
                A rule we hold starts or ends:{" "}
                {marks.map((mark, i) => (
                  <span key={mark.date}>
                    {i > 0 ? ", " : ""}
                    <span className="font-mono text-ink">{formatDate(mark.date)}</span> ({mark.count}{" "}
                    {mark.count === 1 ? "rule" : "rules"})
                  </span>
                ))}
              </span>
            )}
          </li>
          {today ? (
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-0 border-x-[5px] border-b-[7px] border-x-transparent border-b-ink"
              />
              <span>
                Today, <span className="font-mono text-ink">{formatDate(today)}</span>. Shaded months are
                past.
              </span>
            </li>
          ) : null}
        </ul>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!before}
              onClick={() => before && onChange(before.date)}
              className="press flex min-h-11 items-center gap-2 border border-rule-strong bg-sheet px-3 text-[14px] font-medium hover:border-ink disabled:opacity-45"
            >
              <span aria-hidden="true">←</span> Previous change
              {before ? (
                <span className="font-mono text-[13px] font-normal text-ink-soft">
                  {shortMonth(before.date)}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              disabled={!after}
              onClick={() => after && onChange(after.date)}
              className="press flex min-h-11 items-center gap-2 border border-rule-strong bg-sheet px-3 text-[14px] font-medium hover:border-ink disabled:opacity-45"
            >
              Next change
              {after ? (
                <span className="font-mono text-[13px] font-normal text-ink-soft">
                  {shortMonth(after.date)}
                </span>
              ) : null}
              <span aria-hidden="true">→</span>
            </button>
          </div>
          <label className="flex items-center gap-2 text-[14px]">
            <span className="text-ink-soft">Exact date</span>
            <input
              type="date"
              value={value}
              min={`${FIRST_YEAR}-01-01`}
              max={`${FIRST_YEAR + MONTHS / 12 - 1}-12-31`}
              onChange={(event) => event.target.value && onChange(event.target.value)}
              className="min-h-11 border border-rule-strong bg-sheet px-2 font-mono text-[14px] hover:border-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-signal"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
