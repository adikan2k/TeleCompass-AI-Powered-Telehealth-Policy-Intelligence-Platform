import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import company from "../data/results/company_harbor-lane.json";
import states from "../data/results/states.json";
import { mockApi } from "./fixtures";
import summary from "../data/results/summary.json";

// These pages read the committed results files, so the tests read them too and check the
// page shows the same numbers.

test("evals page shows the numbers from summary.json, with intervals", async ({
  page,
}) => {
  await page.goto("/evals");
  await expect(
    page.getByRole("heading", { name: "How well it reads the law", level: 1 }),
  ).toBeVisible();
  const quote = summary.quote_check;
  await expect(
    page.getByText(`${quote.count} of ${quote.total}`).first(),
  ).toBeVisible();
  const matched = summary.answer_key.all.matched;
  await expect(
    page.getByText(`${matched.count} of ${matched.total}`).first(),
  ).toBeVisible();
  await expect(page.getByText(/95% \d+%–\d+%/).first()).toBeVisible();
  await expect(page.getByText(/Human labels so far: \d+/)).toBeVisible();
  await expect(page.getByText("Not legal advice.").first()).toBeVisible();
});

test("evals page says why lines failed and how the second model did on planted mistakes", async ({
  page,
}) => {
  await page.goto("/evals");
  const why = page.getByRole("table", {
    name: "Why answer-key lines did not match",
  });
  for (const cause of summary.answer_key.why_not_matched) {
    await expect(
      why.getByRole("row").filter({ hasText: cause.text }),
    ).toContainText(String(cause.count));
  }
  const check = summary.reviewer_check;
  expect(check).not.toBeNull();
  if (!check) return;
  await expect(
    page.getByRole("heading", {
      name: "Does the second model catch mistakes?",
    }),
  ).toBeVisible();
  await expect(
    page.getByText(`${check.caught.count} of ${check.caught.total}`).first(),
  ).toBeVisible();
  await expect(
    page.getByText(`${check.kept.count} of ${check.kept.total}`).first(),
  ).toBeVisible();
  const plants = page.getByRole("table", {
    name: "Second-model verdicts by kind of planted change",
  });
  await expect(plants.getByRole("row")).toHaveCount(check.by_plant.length + 1);
});

test("findings map answers by tap or keyboard, and names each verdict in words", async ({
  page,
}) => {
  await page.goto("/findings");
  const first = states.states[0];
  const tile = page.getByRole("button", {
    name: new RegExp(`^${first.code} ${first.name}: `),
  });
  await tile.focus();
  await expect(
    page.getByRole("heading", { name: first.name, level: 3 }),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Medicaid, phone only" }).click();
  await expect(
    page.getByText("Does Medicaid pay for therapy by phone, with no video?"),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Medicaid, phone only" }),
  ).toHaveAttribute("aria-selected", "true");

  const unread = 51 - states.states.length;
  // The key names unread states only while there are some.
  await expect(page.getByText(`Not read yet (${unread} of 51)`)).toHaveCount(unread ? 1 : 0);
  await expect(
    page.getByRole("heading", { name: "Three things the law shows" }),
  ).toBeVisible();
});

test("the map has a table twin", async ({ page }) => {
  await page.goto("/findings");
  await page.getByText("See every answer as a table").click();
  await expect(
    page
      .getByRole("table")
      .getByRole("rowheader", { name: states.states[0].name }),
  ).toBeVisible();
});

test("the company demo shows each state it holds and opens the check on that visit", async ({
  page,
}) => {
  await page.goto("/company");
  await expect(
    page.getByRole("heading", { name: company.profile.name, level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("An invented company")).toBeVisible();
  const read = company.states.find((state) => state.read_in_full);
  expect(read).toBeDefined();
  if (!read) return;
  const unread = company.states.filter((state) => !state.read_in_full);
  const first = page.getByRole("table").first();
  await expect(first.getByRole("row")).toHaveCount(company.states.length + 1);
  await expect(first.getByText("Not read yet")).toHaveCount(unread.length);

  const calls = await mockApi(page);
  await first
    .getByRole("link", { name: new RegExp(`for visit A in ${read.name}$`) })
    .click();
  await expect(page.getByText("Opened from a link, not saved.")).toBeVisible();
  const visit = company.profile.visits[0];
  expect(calls.at(-1)?.store).toBe(false);
  expect(calls.at(-1)?.body).toMatchObject({
    patient_state: read.code,
    profession: (visit as { profession: string }).profession,
  });
});

for (const path of ["/evals", "/findings", "/company"]) {
  test(`${path} has no detectable accessibility problems`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .exclude("nextjs-portal")
      .analyze();
    expect(results.violations).toEqual([]);
  });
}
