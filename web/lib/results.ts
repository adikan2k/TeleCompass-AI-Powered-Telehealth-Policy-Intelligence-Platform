// The results files written by `make evals` (python -m telecompass evals) and copied into
// web/data/results. Every number on the evals and findings pages is read from here (rule 19);
// a Python test checks this folder matches evals/results exactly.

import statesFile from "@/data/results/states.json";
import summaryFile from "@/data/results/summary.json";

import type { Verdict } from "@/lib/api";

export type Share = {
  count: number;
  total: number;
  share: number | null;
  low: number | null;
  high: number | null;
};

export type Accuracy = {
  matched: Share;
  wrong: Share;
  silent: Share;
  outcomes: Record<string, number>;
};

export type Summary = {
  generated_at: string;
  states: number;
  state_list: string[];
  answer_key: {
    all: Accuracy;
    by_rule_type: Record<string, Accuracy & { label: string }>;
    what_it_is: string;
    why_not_matched: { cause: string; count: number; text: string }[];
    against_always_yes: {
      lines: number;
      telecompass: Share;
      always_yes: Share;
      note: string;
    };
    kinds_of_miss: { kind: string; count: number; text: string }[];
  };
  quote_check: Share;
  automated_review: { right: Share; wrong: Share; note: string };
  reviewer_check: ReviewerCheck | null;
  human_labels: {
    labelled: number;
    right: number;
    wrong: number;
    note: string;
  };
  entries: { in_scope: number; by_outcome: Record<string, number> };
  cost_usd: number;
  failures: {
    answer_key: {
      jurisdiction: string;
      section: string;
      question: string;
      cchp: KeyAnswer;
      ours: KeyAnswer;
      outcome: string;
      cause?: string;
      /** Compacts the index names that the extraction cannot name, so they are not graded. */
      untracked?: string[];
    }[];
    per_state: {
      jurisdiction: string;
      matched: number;
      total: number;
      wrong: number;
      entries_without_rules: number;
    }[];
  };
};

/** The planted-mistake test of the second model (D29). */
export type ReviewerCheck = {
  run_id: number;
  model: string;
  ran_at: string;
  caught: Share;
  kept: Share;
  repeated: Share;
  by_plant: {
    planted: string;
    text: string;
    asked: number;
    right: number;
    wrong: number;
    cannot_tell: number;
  }[];
  cost_usd: number;
  note: string;
};

export type Answer = {
  verdict: Verdict;
  reason: string;
  rule_ids: number[];
  routes: { rule_id: number; summary: string }[];
};

export type StateRow = {
  code: string;
  name: string;
  rules: number;
  approved_by_a_person: number;
  answers: Record<string, Record<string, Answer>>;
};

export type Comparison = {
  generated_at: string;
  visit_date: string;
  uses_only_approved_rules: boolean;
  visits: Record<string, { label: string; lines: string[] }>;
  states: StateRow[];
};

export const summary = summaryFile as unknown as Summary;
export const comparison = statesFile as unknown as Comparison;

/** "80%" from 0.8; a dash when there is nothing to report. */
export function percent(value: number | null, digits = 0): string {
  if (value === null) return "–";
  // Never round a share that is not exact to 0% or 100%: 2885 of 2889 reads 99.9%, not 100%.
  let shown = digits;
  const rounded = () => Number((value * 100).toFixed(shown));
  while (
    shown < 2 &&
    value > 0 &&
    value < 1 &&
    (rounded() === 0 || rounded() === 100)
  )
    shown += 1;
  return `${(value * 100).toFixed(shown)}%`;
}

/** An answer-key value: yes, no, silent, or a list of compacts. */
export type KeyAnswer = string | string[];

/** An answer as words: a list of compacts is joined with commas; an empty list says "none". */
export function answerText(value: KeyAnswer): string {
  if (!Array.isArray(value)) return value;
  return value.length ? value.join(", ") : "none";
}

/** A jurisdiction key as a name: "new-york" becomes "New York". */
export function placeName(key: string): string {
  return key
    .split("-")
    .map((part) =>
      part === "of" ? part : part[0].toUpperCase() + part.slice(1),
    )
    .join(" ");
}

/** The questions the map and findings ask, each one line of one invented visit. */
export const QUESTIONS = [
  {
    id: "licensure",
    visit: "out_of_state_video",
    line: "cross_state_licensure",
    short: "Out-of-state clinician",
    ask: "Can a psychiatrist licensed in another state see a patient here by video?",
  },
  {
    id: "video",
    visit: "out_of_state_video",
    line: "medicaid_modality",
    short: "Medicaid, live video",
    ask: "Does Medicaid pay for a mental-health visit by live video?",
  },
  {
    id: "audio",
    visit: "audio_only_therapy",
    line: "medicaid_modality",
    short: "Medicaid, phone only",
    ask: "Does Medicaid pay for therapy by phone, with no video?",
  },
  {
    id: "stimulant",
    visit: "stimulant_renewal",
    line: "online_prescribing",
    short: "Schedule II by video",
    ask: "May a psychiatrist renew a Schedule II stimulant by video?",
  },
] as const;

export type Question = (typeof QUESTIONS)[number];

export function answerFor(
  state: StateRow,
  question: Question,
): Answer | undefined {
  return state.answers[question.visit]?.[question.line];
}

/** How many states gave each verdict to one question. */
export function tally(question: Question): Record<Verdict, number> {
  const counts: Record<Verdict, number> = {
    allowed: 0,
    allowed_with_conditions: 0,
    not_allowed: 0,
    silent: 0,
    not_applicable: 0,
  };
  for (const state of comparison.states) {
    const answer = answerFor(state, question);
    if (answer) counts[answer.verdict] += 1;
  }
  return counts;
}
