// The company demo (M7, D30): an invented company's states and visits, decided by the same
// engine as the preflight and written by `make evals` to company_<slug>.json (rule 19).

import harborLane from "@/data/results/company_harbor-lane.json";

import type { Verdict, VisitInput } from "@/lib/api";

export type CompanyLine = {
  key: string;
  title: string;
  verdict: Verdict;
  reason: string;
  rule_ids: number[];
};

export type CompanyReport = {
  generated_at: string;
  visit_date: string;
  uses_only_approved_rules: boolean;
  profile: {
    slug: string;
    name: string;
    invented: true;
    about: string;
    home_state: string;
    states: string[];
    visits: { key: string; label: string }[];
  };
  states: {
    code: string;
    name: string;
    read_in_full: boolean;
    answers?: Record<string, { visit: VisitInput; lines: CompanyLine[] }>;
  }[];
};

export const company = harborLane as unknown as CompanyReport;

// The lines that differ by state. Federal Medicare lines are the same in every state, so the
// company view leaves them to the full check, one click away.
export const STATE_LINES = [
  "cross_state_licensure",
  "medicaid_modality",
  "consent",
  "online_prescribing",
  "private_payer_parity",
];
