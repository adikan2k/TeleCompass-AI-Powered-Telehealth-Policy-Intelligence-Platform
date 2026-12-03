import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { mockApi, mockChanges } from "./fixtures";
import stored from "./stored-answer.json";

// A whole-site audit, kept as a test so it can be run again after any change:
//
//   npx playwright test audit --project=desktop
//
// Every route at four widths (no sideways scroll, nothing off-screen, no clipped or overlapping
// text), axe at WCAG 2.2 AA including open states, the keyboard path, console and network
// errors, reduced motion, links, page metadata, and rough load metrics. The browser's /api calls
// are mocked as in the other tests; the server's calls go to e2e/mock-api.mjs. Set AUDIT_SHOTS to
// a folder to save a full-page screenshot of every route at every width for a person to review.

type Route = {
  name: string;
  path: string;
  status?: number;
  mock?: (page: Page) => Promise<unknown>;
  ready: (page: Page) => Promise<void>;
};

const ROUTES: Route[] = [
  {
    name: "home",
    path: "/",
    mock: mockApi,
    ready: async (page) =>
      expect(page.getByText("A worked example, not saved.")).toBeVisible(),
  },
  {
    name: "stored",
    path: `/d/${stored.id}`,
    ready: async (page) =>
      expect(
        page.getByRole("heading", {
          name: "Medicaid payment for this modality",
        }),
      ).toBeVisible(),
  },
  {
    name: "changes",
    path: "/changes",
    mock: mockChanges,
    ready: async (page) =>
      expect(page.getByRole("article", { name: "Florida" })).toBeVisible(),
  },
  {
    name: "findings",
    path: "/findings",
    ready: async (page) =>
      expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  },
  {
    name: "company",
    path: "/company",
    ready: async (page) =>
      expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  },
  {
    name: "evals",
    path: "/evals",
    ready: async (page) =>
      expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  },
  {
    name: "not-found",
    path: "/no-such-page",
    status: 404,
    ready: async (page) =>
      expect(
        page.getByRole("heading", { name: "Nothing at this address" }),
      ).toBeVisible(),
  },
];

const WIDTHS = [375, 768, 1024, 1440];
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "The audit sets its own widths, so it runs once.",
  );
});

async function open(page: Page, route: Route) {
  await route.mock?.(page);
  const response = await page.goto(route.path);
  expect(
    response?.status(),
    `${route.path}: is API_URL the mock API (e2e/mock-api.mjs)?`,
  ).toBe(route.status ?? 200);
  await route.ready(page);
  await page.waitForTimeout(700); // let the entry motion finish
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(AXE_TAGS)
    .exclude("nextjs-portal")
    .analyze();
  return results.violations.map(
    (v) =>
      `${v.id}: ${v.nodes
        .map((node) => node.target.join(" "))
        .slice(0, 4)
        .join(" | ")}`,
  );
}

/** Layout problems at the current width, found by measuring the page in the browser. */
function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    const width = root.clientWidth;
    const name = (el: Element) => {
      const text = (el.textContent ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 40);
      return `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}> "${text}"`;
    };
    const skip = (el: Element) =>
      el.closest(
        "nextjs-portal, script, style, [inert], [aria-hidden='true'], .disclose, details:not([open]) > :not(summary)",
      ) !== null;
    const scrolls = (el: Element) => {
      for (
        let p = el.parentElement;
        p && p !== document.body;
        p = p.parentElement
      ) {
        if (getComputedStyle(p).overflowX !== "visible") return true;
      }
      return false;
    };

    if (root.scrollWidth > width)
      problems.push(`page scrolls sideways: ${root.scrollWidth} > ${width}`);

    for (const el of document.body.querySelectorAll("*")) {
      if (
        skip(el) ||
        (el.closest("svg") !== null && el.tagName.toLowerCase() !== "svg")
      )
        continue;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (box.width <= 1 || box.height <= 1 || style.visibility === "hidden")
        continue;
      if (!scrolls(el) && (box.right > width + 1 || box.left < -1)) {
        problems.push(
          `off-screen ${Math.round(box.left)}..${Math.round(box.right)}: ${name(el)}`,
        );
      }
      const clips =
        style.overflowX === "hidden" ||
        style.overflowX === "clip" ||
        style.overflowY === "hidden";
      if (
        clips &&
        (el.textContent ?? "").trim() &&
        !el.matches("input, select, textarea")
      ) {
        if (
          el.scrollWidth > el.clientWidth + 1 ||
          el.scrollHeight > el.clientHeight + 1
        ) {
          problems.push(`clipped text: ${name(el)}`);
        }
      }
    }

    // Text that sits on top of other text. Lines of one text node may touch; different nodes
    // must not cover more than a sliver of each other.
    const boxes: { rect: DOMRect; node: Text }[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (
      let node = walker.nextNode() as Text | null;
      node;
      node = walker.nextNode() as Text | null
    ) {
      const parent = node.parentElement;
      if (!parent || !node.data.trim() || skip(parent)) continue;
      const owner = parent.getBoundingClientRect();
      if (
        owner.width <= 1 ||
        owner.height <= 1 ||
        getComputedStyle(parent).visibility === "hidden"
      )
        continue;
      // Only the part a person can see counts: text scrolled out of a box that scrolls or clips
      // is hidden, so it cannot sit on top of anything.
      let view = new DOMRect(-1e6, -1e6, 2e6, 2e6);
      for (
        let p: Element | null = parent;
        p && p !== document.body;
        p = p.parentElement
      ) {
        const s = getComputedStyle(p);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const r = p.getBoundingClientRect();
        const left = Math.max(view.left, r.left);
        const top = Math.max(view.top, r.top);
        view = new DOMRect(
          left,
          top,
          Math.min(view.right, r.right) - left,
          Math.min(view.bottom, r.bottom) - top,
        );
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const full of range.getClientRects()) {
        const left = Math.max(full.left, view.left);
        const top = Math.max(full.top, view.top);
        const rect = new DOMRect(
          left,
          top,
          Math.min(full.right, view.right) - left,
          Math.min(full.bottom, view.bottom) - top,
        );
        if (rect.width > 1 && rect.height > 1) boxes.push({ rect, node });
      }
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.node === b.node) continue;
        const x =
          Math.min(a.rect.right, b.rect.right) -
          Math.max(a.rect.left, b.rect.left);
        const y =
          Math.min(a.rect.bottom, b.rect.bottom) -
          Math.max(a.rect.top, b.rect.top);
        if (x > 2 && y > 0.4 * Math.min(a.rect.height, b.rect.height)) {
          problems.push(
            `text overlaps: "${a.node.data.trim().slice(0, 30)}" / "${b.node.data.trim().slice(0, 30)}"`,
          );
        }
      }
    }
    return [...new Set(problems)];
  });
}

test.describe("layout at every width", () => {
  for (const route of ROUTES) {
    test(`${route.name}: fits at ${WIDTHS.join(", ")}px`, async ({ page }) => {
      // Loads the page once per width, four in a row: on a dev server shared with every other
      // worker that can pass 30s. Speed has its own checks (load metrics, below).
      test.slow();
      const found: string[] = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, route);
        if (process.env.AUDIT_SHOTS) {
          await page.screenshot({
            path: `${process.env.AUDIT_SHOTS}/${route.name}-${width}.png`,
            fullPage: true,
          });
        }
        found.push(
          ...(await layoutProblems(page)).map(
            (problem) => `${width}px ${problem}`,
          ),
        );
      }
      expect(found).toEqual([]);
    });
  }
});

test.describe("accessibility (axe, WCAG 2.2 AA)", () => {
  for (const route of ROUTES) {
    test(`${route.name}: as it loads, phone and desktop`, async ({ page }) => {
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, route);
        expect(await axe(page), `${width}px`).toEqual([]);
      }
    });
  }

  test("home: every line open, a changed visit, and a failed check", async ({
    page,
  }) => {
    await open(page, ROUTES[0]);
    await page.getByRole("button", { name: "Show all the law" }).click();
    await page
      .getByRole("radio", { name: "Live video" })
      .check({ force: true });
    await expect(
      page.getByRole("button", { name: "Check the changed visit" }),
    ).toBeVisible();
    expect(await axe(page)).toEqual([]);

    await page.unrouteAll();
    await mockApi(page, true);
    await page.reload();
    await expect(
      page.getByRole("alert").filter({ hasText: "That did not work." }),
    ).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("stored answer: every line open", async ({ page }) => {
    await open(page, ROUTES[1]);
    await page.getByRole("button", { name: "Show all the law" }).click();
    expect(await axe(page)).toEqual([]);
  });

  test("changes: the law open, another line of care, and a failed load", async ({
    page,
  }) => {
    await open(page, ROUTES[2]);
    await page.getByText("The law", { exact: true }).first().click();
    await page.getByRole("radio", { name: "Other care" }).check();
    await page.waitForTimeout(700);
    expect(await axe(page)).toEqual([]);

    await page.route(/\/api\/changes\?/, (route) =>
      route.fulfill({
        status: 500,
        json: { error: "The changes could not be loaded." },
      }),
    );
    await page.reload();
    await expect(
      page.getByRole("alert").filter({ hasText: "That did not work." }),
    ).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("findings: another question, a state picked, and the table open", async ({
    page,
  }) => {
    await open(page, ROUTES[3]);
    await page.getByRole("tab", { name: "Medicaid, phone only" }).click();
    await page.getByRole("button", { name: /^TX / }).focus();
    await page.getByText("See every answer as a table").click();
    expect(await axe(page)).toEqual([]);
  });
});

test.describe("keyboard", () => {
  for (const route of ROUTES) {
    test(`${route.name}: the skip link works, and every control is reached with a visible focus`, async ({
      page,
    }) => {
      await open(page, route);

      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: /^Skip to/ });
      await expect(skip).toBeFocused();
      const box = await skip.boundingBox();
      expect(
        box && box.width > 20 && box.height > 20,
        "the skip link shows when focused",
      ).toBe(true);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      expect(
        await page.evaluate(
          () => document.activeElement?.closest("main") !== null,
        ),
        "after the skip link, the next stop is inside the main content",
      ).toBe(true);

      // Mark every control a keyboard user should be able to reach, then walk the page with Tab.
      await page.goto(route.path); // without the #main the skip link added
      await route.ready(page);
      await page.waitForTimeout(700);
      const expected: string[] = await page.evaluate(() => {
        const selector =
          "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex='-1'])";
        const names: string[] = [];
        const groups = new Set<string>();
        document.querySelectorAll(selector).forEach((el, index) => {
          if (
            el.closest(
              "[inert], nextjs-portal, details:not([open]) > :not(summary)",
            )
          )
            return;
          const box = (el.closest("label") ?? el).getBoundingClientRect();
          if (box.width === 0 && box.height === 0) return;
          if (el instanceof HTMLInputElement && el.type === "radio") {
            // One stop per radio group: the checked radio, or the first when none is checked.
            const group = document.querySelectorAll<HTMLInputElement>(
              `input[type="radio"][name="${el.name}"]`,
            );
            const stop = [...group].find((radio) => radio.checked) ?? group[0];
            if (el !== stop || groups.has(el.name)) return;
            groups.add(el.name);
          }
          el.setAttribute("data-audit", String(index));
          names.push(String(index));
        });
        return names;
      });
      expect(
        await page
          .locator("[tabindex]")
          .evaluateAll(
            (els) =>
              els.filter((el) => Number(el.getAttribute("tabindex")) > 0)
                .length,
          ),
        "no positive tabindex",
      ).toBe(0);

      const reached = new Set<string>();
      const unfocusable: string[] = [];
      let first: string | null = null;
      for (let i = 0; i < 400; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          if (el.tagName.toLowerCase() === "nextjs-portal")
            return { id: "dev-tools", ring: true, text: "" }; // dev only
          // The ring may be drawn on the element, its label, or the drawn scale around it.
          let ring = false;
          for (
            let node: Element | null = el, up = 0;
            node && up < 4;
            node = node.parentElement, up++
          ) {
            const style = getComputedStyle(node);
            if (
              style.outlineStyle !== "none" &&
              parseFloat(style.outlineWidth) >= 2
            )
              ring = true;
          }
          const id =
            el.closest("[data-audit]")?.getAttribute("data-audit") ??
            el.getAttribute("data-audit");
          const text = (el.getAttribute("aria-label") ?? el.textContent ?? "")
            .trim()
            .slice(0, 40);
          const type = el.getAttribute("type");
          return {
            id,
            ring,
            text: `<${el.tagName.toLowerCase()}${type ? ` type=${type}` : ""}> ${text}`,
          };
        });
        if (!stop) break;
        // A date field takes several Tabs (day, month, year), so a repeat is not the end; coming
        // back round to the first stop is.
        if (stop.id && stop.id === first) break;
        first ??= stop.id;
        if (stop.id) reached.add(stop.id);
        if (!stop.ring && !unfocusable.includes(stop.text))
          unfocusable.push(stop.text);
      }
      expect(unfocusable, "every focus stop shows a visible ring").toEqual([]);
      const missed = expected.filter((id) => !reached.has(id));
      const missedNames = await Promise.all(
        missed.map((id) =>
          page
            .locator(`[data-audit="${id}"]`)
            .first()
            .evaluate((el) => el.outerHTML.slice(0, 120)),
        ),
      );
      expect(missedNames, "every control is reached with Tab").toEqual([]);
    });
  }
});

test.describe("console and network", () => {
  // Errors, warnings (React's and the libraries'), hydration mismatches, and failed requests.
  for (const route of ROUTES) {
    test(`${route.name}: loads with no errors, failed requests or hydration warnings`, async ({
      page,
    }) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        const text = message.text();
        if (
          message.type() === "error" ||
          message.type() === "warning" ||
          /hydrat/i.test(text)
        ) {
          if (route.status === 404 && /404 \(Not Found\)/.test(text)) return; // the page's own 404
          if (/GL Driver Message/.test(text)) return; // the test browser's software GPU, not the site
          // Next's dev server notes that it skipped its caches: request mocking (page.route) makes
          // the browser send no-cache. Dev only, and about the test, not the site.
          if (/rendering with server caches disabled/.test(text)) return;
          problems.push(`console ${message.type()}: ${text.slice(0, 200)}`);
        }
      });
      page.on("pageerror", (error) =>
        problems.push(`page error: ${error.message}`),
      );
      page.on("requestfailed", (request) => {
        if (
          /webpack-hmr|_next\/static\/chunks.*\.hot-update|__nextjs/.test(
            request.url(),
          )
        )
          return;
        problems.push(
          `request failed: ${request.url()} ${request.failure()?.errorText}`,
        );
      });
      page.on("response", (response) => {
        const own = new URL(response.url()).pathname === route.path;
        if (response.status() >= 400 && !(own && route.status === 404)) {
          problems.push(`HTTP ${response.status()}: ${response.url()}`);
        }
      });
      await open(page, route);
      await page.waitForTimeout(500);
      expect(problems).toEqual([]);
    });
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  /** Anything moving now: CSS animations and transitions, and inline motion left by Anime.js. */
  const moving = (page: Page) =>
    page.evaluate(() => {
      const found: string[] = [];
      for (const animation of document.getAnimations()) {
        const timing = animation.effect?.getComputedTiming();
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (animation.playState !== "running" || !timing) continue;
        if (target?.closest("nextjs-portal")) continue;
        // Short colour and opacity fades are not movement; anything that moves or blurs is.
        const property =
          animation instanceof CSSTransition
            ? animation.transitionProperty
            : "keyframes";
        const moves =
          /^(transform|translate|rotate|scale|filter|top|left|right|bottom|grid-template-rows|keyframes)$/.test(
            property,
          );
        if (!moves && Number(timing.duration) <= 200) continue;
        found.push(
          `${property} ${Number(timing.duration)}ms on <${target?.tagName.toLowerCase()}>`,
        );
      }
      document
        .querySelectorAll<HTMLElement>(
          "[data-row], [data-row-body], [data-draw]",
        )
        .forEach((el) => {
          if (
            el.style.opacity ||
            el.style.filter ||
            el.style.transform ||
            el.style.strokeDashoffset
          ) {
            found.push(`inline motion on <${el.tagName.toLowerCase()}>`);
          }
        });
      return found;
    });

  test("home: moving the date changes the answer without movement", async ({
    page,
  }) => {
    await open(page, ROUTES[0]);
    await page.getByRole("button", { name: "Next change" }).click();
    await page.waitForTimeout(80);
    expect(await moving(page)).toEqual([]);
    await expect(page.locator('[data-changed="true"]').first()).toBeVisible();
    expect(await moving(page)).toEqual([]);
  });

  test("changes and findings: rows and tabs appear without movement", async ({
    page,
  }) => {
    await mockChanges(page);
    await page.goto("/changes");
    await expect(page.getByRole("article", { name: "Florida" })).toBeVisible();
    expect(await moving(page)).toEqual([]);
    await page.goto("/findings");
    await page.getByRole("tab", { name: "Medicaid, phone only" }).click();
    await page.waitForTimeout(40);
    expect(await moving(page)).toEqual([]);
  });
});

test.describe("links", () => {
  test("internal links resolve, and links that leave the site open safely", async ({
    page,
    request,
  }) => {
    test.slow(); // visits every page and fetches every internal link
    const internal = new Set<string>();
    const unsafe: string[] = [];
    for (const route of ROUTES) {
      await open(page, route);
      const links = await page.locator("a[href]").evaluateAll((els) =>
        els.map((el) => ({
          href: (el as HTMLAnchorElement).href,
          rel: el.getAttribute("rel") ?? "",
          target: el.getAttribute("target") ?? "",
        })),
      );
      for (const link of links) {
        const url = new URL(link.href);
        const here = new URL(page.url());
        if (
          url.origin === here.origin &&
          url.pathname === here.pathname &&
          url.hash
        ) {
          if ((await page.locator(url.hash).count()) === 0)
            unsafe.push(`${route.path}: ${url.hash} is not on the page`);
        } else if (url.origin === here.origin)
          internal.add(url.pathname + url.hash);
        else if (!(
          link.target === "_blank" && link.rel.includes("noreferrer")
        )) {
          unsafe.push(
            `${route.path}: ${link.href} (target="${link.target}" rel="${link.rel}")`,
          );
        }
      }
    }
    expect(unsafe).toEqual([]);

    const broken: string[] = [];
    for (const link of internal) {
      const [path, hash] = link.split("#");
      const response = await request.get(path);
      if (response.status() >= 400)
        broken.push(`${link}: HTTP ${response.status()}`);
      else if (hash && !(await response.text()).includes(`id="${hash}"`))
        broken.push(`${link}: no #${hash}`);
    }
    expect(broken).toEqual([]);
  });
});

test.describe("metadata and notices", () => {
  test("every page has a title, a description, a link preview, the notice and the footer", async ({
    page,
    request,
  }) => {
    test.slow(); // visits every page and fetches each link preview
    const titles = new Map<string, string>();
    const problems: string[] = [];
    for (const route of ROUTES) {
      await open(page, route);
      const title = await page.title();
      const meta = (selector: string) =>
        page
          .locator(selector)
          .first()
          .getAttribute("content", { timeout: 1000 })
          .catch(() => null);
      const description = await meta('meta[name="description"]');
      const image = await meta('meta[property="og:image"]');
      const card = await meta('meta[name="twitter:card"]');
      if (!title) problems.push(`${route.path}: no title`);
      if (route.status !== 404) {
        if (titles.has(title))
          problems.push(`${route.path}: same title as ${titles.get(title)}`);
        titles.set(title, route.path);
      }
      if (!description || description.length < 40)
        problems.push(`${route.path}: no real description`);
      if (!card) problems.push(`${route.path}: no twitter:card`);
      if (!image) problems.push(`${route.path}: no og:image`);
      else {
        const preview = await request.get(
          new URL(image).pathname + new URL(image).search,
        );
        if (
          !preview.ok() ||
          !preview.headers()["content-type"]?.startsWith("image/")
        ) {
          problems.push(
            `${route.path}: og:image does not load (${preview.status()})`,
          );
        }
      }
      if (!(await page.getByText("Not legal advice").first().isVisible()))
        problems.push(`${route.path}: no notice`);
      const footer = page.getByRole("contentinfo");
      if (!(await footer.getByText("Built by").isVisible()))
        problems.push(`${route.path}: footer has no builder`);
      if (
        !(await footer.getByRole("link", { name: "Source code" }).isVisible())
      ) {
        problems.push(`${route.path}: footer has no source link`);
      }
    }
    expect(problems).toEqual([]);
  });
});

test.describe("load metrics", () => {
  // Rough budgets: the dev server is slower than a build, so it gets more time to paint.
  const LCP_BUDGET = process.env.CI ? 2500 : 4000;

  const measure = (page: Page, waitMs: number) =>
    page.evaluate(
      (wait) =>
        new Promise<{ lcp: number; cls: number; clsAll: number }>((resolve) => {
          let lcp = 0;
          let cls = 0;
          let clsAll = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) lcp = entry.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as (PerformanceEntry & {
              value: number;
              hadRecentInput: boolean;
            })[]) {
              clsAll += entry.value;
              if (!entry.hadRecentInput) cls += entry.value;
            }
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => resolve({ lcp, cls, clsAll }), wait);
        }),
      waitMs,
    );

  for (const route of ROUTES) {
    test(`${route.name}: paints in budget and does not shift as it loads`, async ({
      page,
    }, testInfo) => {
      await route.mock?.(page);
      await page.goto(route.path); // warm the dev server's compile
      await page.goto(route.path);
      await route.ready(page);
      const { lcp, cls } = await measure(page, 1200);
      const line = `${route.name}: LCP ${Math.round(lcp)}ms, CLS ${cls.toFixed(3)}`;
      testInfo.annotations.push({ type: "metrics", description: line });
      console.log(line);
      expect(lcp).toBeLessThan(LCP_BUDGET);
      expect(cls).toBeLessThan(0.1);
    });
  }

  test("findings: changing the question or the state does not move the page", async ({
    page,
  }, testInfo) => {
    await open(page, ROUTES[3]);
    const before = await measure(page, 50);
    await page.getByRole("tab", { name: "Medicaid, phone only" }).click();
    for (const code of ["TX", "NY", "CA", "FL"])
      await page.getByRole("button", { name: new RegExp(`^${code} `) }).hover();
    const after = await measure(page, 600);
    const shift = after.clsAll - before.clsAll;
    testInfo.annotations.push({
      type: "metrics",
      description: `shift on question and state change ${shift.toFixed(3)}`,
    });
    console.log(
      `findings: shift on question and state change ${shift.toFixed(3)}`,
    );
    expect(shift).toBeLessThan(0.05);
  });
});
