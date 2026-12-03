// A visit carried in a link, so another page (the company demo) can open the preflight on it.
// Only the fixed choices travel, as plain query fields; the API checks every value again.

import type { VisitInput } from "@/lib/api";

const FIELDS = [
  "profession",
  "patient_state",
  "modality",
  "payer",
  "service_category",
  "prescription",
] as const;

/** The home page's preflight, opened on this visit. */
export function visitLink(visit: VisitInput): string {
  const query = new URLSearchParams();
  for (const field of FIELDS) query.set(field, visit[field]);
  query.set("licensed_in", visit.licensed_in.join(","));
  if (visit.registered_in_patient_state) query.set("registered", "1");
  query.set("date", visit.visit_date);
  return `/?${query.toString()}#check`;
}

/** The visit a link carries, or null when it carries none (or an incomplete one). */
export function visitFromQuery(search: string): VisitInput | null {
  const query = new URLSearchParams(search);
  const values = Object.fromEntries(
    FIELDS.map((field) => [field, query.get(field) ?? ""]),
  );
  const date = query.get("date") ?? "";
  if (
    FIELDS.some((field) => !values[field]) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  )
    return null;
  const licensed = (query.get("licensed_in") ?? "")
    .split(",")
    .filter((code) => /^[A-Z]{2}$/.test(code));
  return {
    profession: values.profession,
    licensed_in: licensed,
    registered_in_patient_state: query.get("registered") === "1",
    patient_state: values.patient_state,
    modality: values.modality,
    payer: values.payer,
    service_category: values.service_category,
    prescription: values.prescription,
    visit_date: date,
  };
}
