// Takes the project screenshots in /screenshots, from the live site by default (SITE_URL to
// change it). It saves nothing: the saved-answer shot opens an existing link (SHARE_ID). The
// review page is shot only if `python -m telecompass approve` is running locally.
// Run from web/: node scripts/screenshots.mjs
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium, devices } from "@playwright/test";

const SITE = process.env.SITE_URL ?? "https://telecompass.vercel.app";
const SHARE_ID = process.env.SHARE_ID;
const REVIEW = process.env.REVIEW_URL ?? "http://127.0.0.1:8766";
const OUT = fileURLToPath(new URL("../../screenshots/", import.meta.url));

const settle = async (page) => {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200); // the compass and the number roll finish
};

async function desktop(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const shot = (name, options = {}) =>
    page.screenshot({ path: `${OUT}${name}.png`, ...options });

  await page.goto(SITE);
  await settle(page);
  await shot("01-home");

  const panel = page
    .getByText("The law in force on")
    .locator("xpath=ancestor::div[contains(@class,'border')][1]");
  await panel.scrollIntoViewIfNeeded();
  await settle(page);
  await panel.screenshot({ path: `${OUT}02-date-panel.png` });

  await page.getByRole("button", { name: "Show all the law" }).click();
  await page
    .getByText("Florida law", { exact: true })
    .first()
    .scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -120);
  await settle(page);
  await shot("03-answer-with-the-law");

  await page.getByRole("button", { name: "Next change" }).click();
  await page
    .getByText("Changed. For December 2026")
    .first()
    .scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -200);
  await settle(page);
  await shot("04-what-changes-on-a-later-date");

  if (SHARE_ID) {
    await page.goto(`${SITE}/d/${SHARE_ID}`);
    await settle(page);
    await shot("05-saved-answer-link");
  }

  for (const [name, path] of [
    ["06-what-changed", "/changes"],
    ["07-findings-map", "/findings"],
    ["08-evals", "/evals"],
    ["09-company-demo", "/company"],
  ]) {
    await page.goto(`${SITE}${path}`);
    await settle(page);
    await shot(name, { fullPage: true });
  }

  await page.goto(`${SITE}/#how`);
  await settle(page);
  await shot("10-how-it-works");

  try {
    await page.goto(REVIEW);
    await settle(page);
    await shot("12-review-page");
  } catch {
    console.log("The review page is not running locally; skipped.");
  }
  await context.close();
}

async function phone(browser) {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await page.goto(SITE);
  await settle(page);
  await page.getByText("The law in force on").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -60);
  await settle(page);
  await page.screenshot({ path: `${OUT}11-phone.png` });
  await context.close();
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  await desktop(browser);
  await phone(browser);
} finally {
  await browser.close();
}
console.log(`Screenshots written to ${OUT}`);
