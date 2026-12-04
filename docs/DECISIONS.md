# Decisions

## Summary

The decisions that mattered, newest last. Details are in the entries below.

| # | Decision | Date | Status |
|---|---|---|---|
| D1 | Flat `telecompass/` Python package at the repo root, hatchling build, uv for the environment | 2026-11-26 | Approved by Aditya |
| D2 | CCHP has no `robots.txt` (404). Fetching is not forbidden by robots rules; terms of use still to be read before M1 | 2026-11-26 | Approved by Aditya |
| D3 | CCHP's terms of use are referenced but not published where we could find them. Fetch Florida once under our own strict limits. Aditya decided not to write to CCHP | 2026-11-26 | Approved by Aditya |
| D4 | Postgres through psycopg 3 and plain SQL migration files. Local Postgres in Docker for now, Neon when the site goes live. Tests use a throwaway Postgres container | 2026-11-26 | Approved by Aditya |
| D5 | Fetcher: httpx, robots check on every run, one request at a time with a 10 second wait, refuses a second fetch of a page it already holds | 2026-11-26 | Approved by Aditya |
| D6 | Parser: BeautifulSoup, written against the stored snapshot, tested on an invented page. `show` prints short excerpts only | 2026-11-26 | Approved by Aditya |
| D7 | Fetch the law each Florida entry cites, only from sites whose robots.txt allows it. Two sites forbid it, so 11 entries get no rules and are reported as a gap | 2026-11-26 | Approved by Aditya |
| D8 | Rule schema and extraction: `gpt-6.2-sol` with structured outputs reads the law into typed rules. Code, not the model, checks every quote and sets every status | 2026-11-26 | Approved by Aditya |
| D9 | One model client: every call counted in the database, a hard cost cap per run (5 US dollars for Florida), every call traced in Langfuse, no run without Langfuse keys | 2026-11-26 | Approved by Aditya |
| D10 | Grade: plain Python turns rules into yes or no for the 10 answer-key lines that the five rule types cover, and writes `evals/results/extraction_florida.json` | 2026-11-26 | Approved by Aditya |
| D11 | Labelling screen: a local FastAPI page that shows Aditya 30 rules, one at a time, beside the source text, without the grade or the quote-check result | 2026-11-26 | Approved by Aditya |
| D12 | Automated review: a second model (`gpt-6-luna`) checks each distinct rule against the stored law. Reported apart from human labels, which stay at 0 of 30 for now | 2026-11-27 | Chosen by Aditya, logged |
| D13 | Rules engine in plain Python decides each line of a visit from quote-checked rules; federal Medicare rules come from the CMS Telehealth FAQ through the same pipeline | 2026-11-27 | Logged |
| D14 | Audience: mental-health telehealth companies expanding across states. User testing moves to right after launch | 2026-11-27 | Chosen by Aditya, logged |
| D15 | Live site: FastAPI on Cloud Run over the same engine, Next.js in `web/` on Vercel, share links, daily request caps in the database, no free text and no model on the public path | 2026-11-27 | Logged |
| D16 | Site design: a preflight checklist on a chart table; one signal colour for what changes; the date tape as the signature move; a 3D map of every state as the home hero; motion that never fades text; Anime.js, three.js, React Bits and Playwright used, other resources studied | 2026-11-27 | Asked for by Aditya, logged |
| D17 | A person approves or rejects each rule on a local review page; the live site uses approved rules only; reviews are added rows, rules never change | 2026-11-27 | Chosen by Aditya, logged |
| D18 | API on Cloud Run (us-east4) beside Neon; database address in Secret Manager; approved rules only; scales to zero for now | 2026-11-27 | Logged |
| D19 | Site on Vercel at telecompass.vercel.app, deployed from this machine; GitHub to be connected after the push | 2026-11-27 | Logged |
| D20 | Every copy of a page is a snapshot; real history from the Internet Archive; entry-by-entry diffs; monthly re-check of the cited law | 2026-11-27 | Logged |
| D21 | LangGraph change agent proposes rule additions and retirements from a diff, then waits; nothing goes live until a person approves and applies | 2026-11-27 | Logged |
| D22 | dbt models and data tests for lineage; a Dagster job runs the month on the 1st | 2026-11-27 | Logged |
| D23 | "What changed for you": page changes, approved rule changes and dates ahead, per state and line of care | 2026-11-27 | Logged |
| D24 | All 50 states and DC (asked for by Aditya); a state shows on the site once a person approves its rules | 2026-11-27 | Asked for by Aditya, logged |
| D25 | Extraction through the Batch API at half price, under a hard $20 total cap; law fetched by taking turns between sites | 2026-11-27 | Asked for by Aditya, logged |
| D26 | Evals and findings pages read only the results files; Wilson intervals; colour-blind-checked tile map | 2026-11-27 | Logged |
| D27 | Batch submit reads law only for calls that can still fit, and each statute once; it went over Neon's free 5 GB transfer | 2026-11-27 | Logged |
| D28 | No paid database: this machine's Postgres is the working record; Neon free only serves the live site, from a slim copy sent by `publish` | 2026-11-27 | Logged |
| D29 | Better evals: code names why each answer-key line failed; compacts graded only on the ones we can name; a planted-mistake test of the second model with two controls; one labelling page across states | 2026-12-03 | Asked for by Aditya, logged |
| D30 | Company demo: an invented company's profile file, decided by the engine in `make evals`, shown on /company; rows open the check through a link that carries the visit | 2026-12-03 | Logged |
| D31 | Fixes from an external review: published pages use approved rules only, with a release check against the live API; no "allowed" without a rule; schedules III to V read; compacts only for their profession; agreement set against always saying yes; wording that claims no more than the code guarantees | 2026-12-04 | Asked for by Aditya, logged |

From D12 on, decisions are logged here and not approved one by one (rule 2 in `CLAUDE.md`).

Open items:

- The fetcher re-checks `robots.txt` at the start of every run, in case one appears.
- Switch the API to one warm instance before the link is shared widely (D18).
- Connect the GitHub repository to Vercel after `main` is pushed, so pushes deploy (D19).
- Human labels: none yet. The labelling page is ready (`python -m telecompass label florida`)
  whenever a person wants to check the 30 sampled rules. Until then the results file says
  0 of 30 and nothing may present the automated review as a human one.
- The four candidate official copies were confirmed by Aditya on 2026-11-27 (D7, D21). Three cited alerts still have no official copy.
- Choose where the monthly Dagster job runs for real (D22).
- Moved home on 2026-12-03 (D28): 28,067 rows copied from the first Neon project, counts
  matched; the pre-M6 local copy is kept as `telecompass_before_m6`. The serving project was
  republished with `publish --fresh --share-links` (5 older share links restored).
- Second-model review of the 20 states (2026-12-03, gpt-6-luna): 70% right, 95% 68% to 72%
  (1,627 of 2,319); flagged rules are left out of one-step approval. Answer key: 135 of 186
  lines matched (73%, 66% to 78%). Model cost for these states: $20.61 (evals/results).
- All 50 states and D.C. are read in full (2026-12-03). Aditya approved $30 more, then $1 more
  to finish: batch extraction $27.60 (batch total $47.59) and second-model review $3.30, so
  $30.90 in all. The review went $0.31 past the first $30 because `review` had no total cap;
  it now has `--cap`, used for the last reviews. Aditya approved the new states on the review
  page: 4,566 of 6,361 state rules approved. Answer key: 350 of 473 lines matched (74%).
- The working database lives on one laptop (D28). Keep a dump somewhere else.
- Planted-mistake test of the second model (D29, 2026-12-03, gpt-6-luna, $0.11): caught 93 of
  100 planted mistakes, but kept only 11 of 25 unchanged copies shown the same way; asked the
  very same question again it kept 22 of 25. Its "wrong" leans on the rule's summary, so its
  flags guide a person and are not a grade. Answer key after the compacts fix: 136 of 186.
- Human labels across states: `python -m telecompass label all` is ready for Aditya **[ADITYA]**.
- A partly read state is not graded, not offered for approval and not shown, so an unread
  entry never looks like "the state is silent" (D25, D26). Since 2026-12-03 none is partly read.

---

## D1. Python package layout and tooling

**What.** The Python code lives in a flat `telecompass/` package at the repo root. It is built
with hatchling. uv manages the virtual environment and writes `uv.lock`. Dev tools are `pytest`
and `ruff`, listed under the `dev` extra in `pyproject.toml`. The version is written once, in
`telecompass/__init__.py`, and the build reads it from there.

**Why.** `docs/PLAN.md` names the package `telecompass/`. uv was already installed, and a lock
file makes every install the same. The package asks for Python 3.11 or newer and uv picks an
interpreter that fits (3.13 on the first run). One place for the version means the
package and its metadata cannot disagree, and the first test checks exactly that.

**Considered.**

- A `src/telecompass/` layout. It stops tests from importing the folder by accident instead of
  the installed package, but adds a directory level the plan does not ask for.
- Plain `pip` with a hand-made venv. Fewer tools, but no lock file. It still works:
  `pip install -e ".[dev]"`.

**Trade-off.** The Python package sits beside the old Next.js folders (`app/`, `components/`,
`lib/`) at the root until the site is rebuilt in M4.

## D2. CCHP robots.txt

**What was checked.** `https://www.cchpca.org/robots.txt`, requested twice about 15 seconds
apart with an unmodified `curl/8.9.0` client.

| Field | Value |
|---|---|
| Fetched at | 2026-11-27T03:48:35Z and 2026-11-27T03:48:50Z |
| Status | `404 Not Found` both times, no redirects |
| Server | `nginx/1.30.7` |
| Body | The stock nginx 404 page, 153 bytes, `text/html` |
| SHA-256 of body | `29b8ea7cf7286595bdce7f04d1ed55b2670cffc86ffe6e4917f6667f6b595cdb` |

**Finding.** The site has no `robots.txt`. Under the robots standard (RFC 9309, section 2.3.1.3)
a 4xx answer means the file is unavailable and no crawl rules are stated. So robots rules do not
forbid fetching any path on `www.cchpca.org`. There is also no stated crawl delay, so we set our
own.

**What this does not mean.**

- It is not permission to republish. CCHP's text is copyrighted and rule 15 in `CLAUDE.md`
  stands: store it for processing, show at most a short excerpt with a link back.
- It does not relax rule 14: one request at a time with a wait, an honest fetcher identity, raw
  pages stored with a hash and a fetch time.
- It says nothing about the site's terms of use. Those have not been read yet.

**Considered.** Treating a missing file as "do not fetch". The standard says otherwise, and the
real limits on this project come from copyright and the terms of use, which are handled
separately.

**Trade-off.** The check is a single point in time from one client. The file could be added
later, so the M1 fetcher must check again on every run and stop if it finds a rule against the
path it is about to fetch.

## D3. CCHP terms of use

**What was checked.** On 2026-11-27 between 03:56 and 03:58 UTC, four requests with an
unmodified `curl/8.9.0` client: `robots.txt` (still 404), the home page, the privacy policy page
and one try at `/terms-of-use/`.

**Finding.**

- The privacy policy says that using the site means agreeing to "our terms of use".
- No terms of use page is linked from the home page, the footer or the privacy policy. The
  conventional address `/terms-of-use/` returns 404. So the terms could not be read.
- The footer carries a copyright notice: Public Health Institute / Center for Connected Health
  Policy, 2010 to 2026.
- The home page's robots meta tag is `index, follow`. Nothing found forbids automated reading.

**Decision.** Go ahead with one fetch of the Florida page, under limits stricter than anything
the site states: one page, one request, an honest fetcher name, the raw page kept in our own
database and never in the public repository, and nothing shown beyond a short excerpt with a
link back (rule 15).

**Considered.**

- Holding all fetching until CCHP answers an email. Safest, but it blocks M1 for an unknown
  time over a single page that any visitor can open.
- Guessing more addresses for the terms page. Not done: probing a site for unlinked pages is
  poor manners and proves little.

**Trade-off.** We act without having read terms the site says exist. If CCHP later publishes or
sends terms that forbid this use, we stop fetching and delete the stored snapshots.

**Follow-up, 2026-11-26.** Aditya decided not to write to CCHP. The limits above stay as the
whole of our conduct towards the site.

## D4. Database and how it is tested

**What.** Postgres, reached with psycopg 3 and plain SQL. The schema lives in numbered files
under `telecompass/migrations/` and a small runner applies the ones not yet applied. M1 adds
three tables:

- `snapshot`: jurisdiction, url, fetched_at, sha256, http status, raw page.
- `entry`: snapshot id, jurisdiction, category, topic, text, source name, source url, accessed,
  last_updated.
- `glance_answer`: snapshot id, jurisdiction, question, answer. This is the answer key. It is
  not in the plan's table list and is added here.

Rows are only ever added. A new snapshot gets new entry rows that point at it.

Two small tables were added while building, after approval, and are flagged to Aditya:

- `fetch_log`: site, url, time and status of every request made. The wait between requests is
  worked out from this table, because rule 21 says rate counters live in the database.
- `parse_run`: snapshot id, parser version, time and counts. `entry` and `glance_answer` rows
  point at the parse run that made them, so a fixed parser adds a new run and never rewrites
  old rows. `show` reads the newest run.

Reading the real page also showed three things the first schema missed, added in migration
`002`: a topic can have sub-headings (`entry.subtopic`), one SOURCE line can link to several
documents (`entry.source_links`, with `source_url` holding the first), and the "At a Glance"
panel is split into named groups (`glance_answer.section`).

The local database has no password. It listens on `127.0.0.1` only, so there is no secret to
keep or to leak.

For now the database is Postgres in Docker on Aditya's machine, started from a
`docker-compose.yml` in the repo (the pgvector image, so M2 needs no change). `DATABASE_URL`
comes from the environment. The code loads the project's `.env` into the environment at start
with python-dotenv and never prints it. Neon replaces the local database before M4.

Tests that need a database start a throwaway Postgres container with testcontainers and remove
it afterwards. If Docker is not running those tests fail with a clear message. They are not
skipped.

**Why.** Plain SQL is the easiest thing to read and to explain, and dbt will work over the same
tables in M5. A real Postgres in tests means the tests exercise the same database engine as
production. Docker is already installed and running; `DATABASE_URL` is not set and there is no
Neon project yet, and creating that account is Aditya's step.

**Considered.**

- SQLAlchemy or SQLModel. More to learn and explain for three tables.
- SQLite for tests. Fast, but it is a different database, and pgvector and full-text search
  cannot be tested on it later.
- Neon from day one. Matches the plan's end state, but M1 would wait on an account and every
  test run would need the network.

**Trade-off.** Docker must be running for the database tests and for local use. The move to
Neon is a later step that must not be forgotten; it is listed under open items.

## D5. Fetcher

**What.** One module, `telecompass/fetch.py`, using httpx.

- Before any page it requests the site's `robots.txt`. 404 means no rules. A rule against the
  path, or a server error, means stop and tell Aditya.
- One request at a time per site, with at least 10 seconds between requests to the same site.
- It sends this User-Agent: `TeleCompass/0.1 (+<repository URL>)`. No email address.
- It stores the raw page, its SHA-256, the status and the fetch time in `snapshot` before
  anything is parsed.
- If a snapshot of that page already exists it refuses to fetch again unless `--force` is
  given. This is what keeps "fetch Florida once" true.
- The fetched page is treated as untrusted data (rule 16). Nothing in it is run or followed.

Command: `python -m telecompass fetch florida`, which requests `https://www.cchpca.org/florida/`.

**Why.** Rule 14, written as code that can be tested instead of as a habit.

**Considered.** `requests` (httpx gives the same API with timeouts that are harder to forget,
and async later if wanted). A scraping framework such as Scrapy (far more than one page needs).

**Trade-off.** The User-Agent names the project and its public repository, which is what makes
it honest and also what makes it traceable to Aditya. He approves the exact string.

**Not known yet.** Whether the one Florida page holds every entry, or only summaries with the
full entries on per-topic pages. If it is the second, work stops after the first fetch and comes
back to Aditya before any further page is requested.

## D6. Parser and the show command

**What.**

- `telecompass/parse_cchp.py` turns the stored page into typed pydantic models with
  BeautifulSoup: the "At a Glance" answers, and the entries with category, topic, text, SOURCE
  line (name, link, month accessed) and last-updated date. It reads from the `snapshot` table
  and never from the network.
- An entry marked "No Reference Found" is kept as its own row and flagged, not dropped.
- Anything the parser cannot place is counted and reported. It does not guess.
- `python -m telecompass show florida` prints the answer key and the entries: category, topic,
  the first 200 characters of the text, the SOURCE line and dates, and the link back to CCHP.
  It ends with "Not legal advice" and the fetch date (rule 18).
- The command line uses argparse from the standard library.

**Why.** The parser is written against the real stored page, so it is built on what the site
actually sends. Short excerpts keep `show` inside rule 15 even in a terminal.

**Considered.**

- Committing the real Florida page as the test fixture. Not done: that would republish CCHP's
  text in a public repository. The test fixture is an invented page with the same structure.
- selectolax (faster, less widely known) and typer or click for the command line (nicer help
  text, one more dependency).

**Trade-off.** An invented fixture can drift from the real page. To cover that, one extra test
runs the parser over the stored snapshot when a database is present and checks the counts.

**No model calls in M1.** So there is nothing to trace in Langfuse and no cost cap to set yet
(rule 20).

## D7. Fetching the cited law

**Scope.** The five rule types map to these Florida topics, and nothing else is fetched in M2:

| Rule type | CCHP topics | Entries | With a SOURCE line |
|---|---|---|---|
| Cross-state licensure and registration | Professional Requirements: Cross State Licensing, Licensure Compacts | 10 | 9 |
| Medicaid coverage by modality | Medicaid: Live Video, Store and Forward, Remote Patient Monitoring, Email Phone & Fax | 26 | 19 |
| Consent | Consent Requirements under Medicaid and under Professional Requirements | 2 | 0 |
| Online prescribing | Professional Requirements: Online Prescribing | 5 | 5 |
| Private payer parity | Private Payer: Parity, Requirements | 4 | 4 |

That is 47 entries, 37 with a SOURCE line, citing 25 distinct links on 12 sites.

**What robots.txt says.** Each site was asked once on 2026-11-27 (UTC), through our own fetcher,
and the requests are in `fetch_log`.

| Site | What it is | robots.txt | Links |
|---|---|---|---|
| `www.leg.state.fl.us` | Florida Statutes | allows | 9 |
| `www.flrules.org` | Florida Administrative Code | allows | 1 |
| `ahca.myflorida.com` | Medicaid coverage policies (PDF) | allows | 2 |
| `flboardofmedicine.gov` | Board of Medicine | allows, asks for 3 seconds between requests | 1 |
| `imlcc.com`, `ptcompact.org`, `aslpcompact.com`, `counselingcompact.org` | Licensure compacts | allow (Counseling Compact asks for 10 seconds) | 4 |
| `www.nursecompact.com` | Nurse Licensure Compact | no robots.txt (404) | 1 |
| `psypact.org` | PSYPACT | could not connect | 1 |
| `www.icontact-archive.com` | Archive of Florida Medicaid alert emails | **forbids** | 4 |
| `track.govhawk.com` | Bill tracker (the budget bill) | **forbids** | 2 |

**Decision.**

- Fetch only from sites that allow it, with the M1 fetcher: robots check each run, one request
  at a time per site, our 10 second wait or the site's own if longer.
- Never fetch from the two sites that forbid it. The 11 entries whose only source is there get
  no rules. They are counted and listed in the results as "source not fetchable". This includes
  the only source for Medicaid store-and-forward, so that answer-key line cannot be backed.
- A site that cannot be reached is tried once and reported, not retried in a loop.
- Each document goes into `source_text`: url, fetch time, SHA-256, status, content type, the
  raw body, and the plain text taken from it. HTML is read with BeautifulSoup and PDF with
  pypdf. Any other type is stored and reported as unread.
- If a link opens a doorway page that only points to the document (the Administrative Code
  site may work this way), the fetcher may follow one link on the same site to the document.
  Each such step is written in code for that one site. A model never chooses a link.
- The same document cited by several entries is fetched once.

**Considered.**

- Finding the Medicaid alerts and the budget bill on official sites that allow fetching
  (the agency's own site, the Florida Senate). This would close most of the gap, but a person
  has to confirm each replacement is the same document. Left as a later step for Aditya to
  approve link by link.
- Asking a model to browse for the law. Rejected: rule 16, and it could not be repeated.

**Trade-off.** Florida's Medicaid numbers will be weaker than they could be, and the results
say why. That is preferred over fetching where a site says not to.

**Follow-up, 2026-11-26: official copies.** Aditya asked for official copies of the blocked
documents to be looked for. A web search found candidates for four of the seven, listed in
`telecompass/data/source_overrides.toml`. A candidate is ignored by the code until a person
has compared the two documents and written their name against it.

| Cited document | Official copy found |
|---|---|
| Budget bill SB 2500 (2025), p. 498 | Yes: the enrolled bill on the Florida Senate site |
| HB 1299 (2025) with statute s. 486.112 | Yes: the statute on the Florida Statutes site |
| Medicaid alert of May 21, 2026 | Likely: the agency's press release with the same headline, dated two days earlier. The texts were not compared |
| PSYPACT map | The page moved to `psypact.gov`. Seen in search results only |
| Medicaid alert of May 4, 2023 | No |
| Medicaid alert of May 12, 2023 | No |
| Medicaid alert of November 14, 2024 | No |

The agency's own archive links those three alerts to the email-archive site that forbids
fetching, so there may be no official copy of them at all.

**Follow-up, 2026-11-27: what the first fetch returned.** Of the 25 cited links, 17 were read,
6 are on the two sites that forbid fetching, and 2 failed (one Medicaid policy PDF now answers
404, and `psypact.org` has an expired certificate). That leaves 24 entries to send to the model,
11 with no fetchable source, 2 whose source failed, 9 marked "No Reference Found" and 1 with
no SOURCE line.

Two things changed from the decision as first written, and are flagged to Aditya:

- **A Word reader was added.** The Administrative Code site serves Florida Medicaid's
  telemedicine rule (59G-1.057) only as an old Word `.doc` file. D7 said any type other than
  HTML and PDF would be reported as unread. That rule backs most of the Medicaid entries, so a
  small reader for that format was added to `sources.py`, with the `olefile` library and tests.
- **A failed or forbidden link is not asked for again on a later run** unless `--retry` is
  given. A stored document that could not be read is read again from the stored copy.

The doorway step was needed exactly once, for that same rule.

## D8. Rules and extraction

**What.** A `rule` table as in the plan, plus the lineage that makes a rule traceable:

- What it is: jurisdiction, rule type, effect (`allow`, `deny`, `require`, `silent`), who and
  what it applies to (profession, payer, modality, service), conditions, a one-sentence summary.
- Evidence: the quote, the `source_text` row it came from, and that row's fetch date.
- Dates: `effective_from` and `effective_to`. They are filled only when the law states them.
  Empty means "in force when fetched, start not stated", never a guessed date.
- Status: `draft`, `unverified` or `approved`, and who approved it.
- Lineage: the entry it came from and the extraction run that made it.

How rules are made:

- For each in-scope entry with a fetched source, one call to `gpt-6.2-sol` through
  `client.responses.parse` with a pydantic schema (structured outputs). The model gets the
  text of the law and the CCHP entry as a pointer to the part that matters. It returns rules
  whose quote must be copied from the law, or says the law is silent on the point.
- Code then checks each quote: it must appear word for word in the stored source text, with
  only runs of whitespace treated as equal. Pass gives `draft`. Fail gives `unverified`, kept
  and shown as such (rule 10). The model never sets a status.
- An entry marked "No Reference Found" becomes a `silent` rule written by code with no model
  call (rule 11). The model is told to return nothing when the law does not address the point.
- If a law is too long to send whole, code picks the passages that share the most words with
  the entry, and the run records that the source was cut.
- Nothing becomes `approved` in M2. Rules wait as `draft` for a person (rule 13).
- Calls are made one at a time, not in batch mode, so the first run's failures are easy to see.
  Batch mode is for the monthly re-reads in M5.

**Why.** It keeps the model to the one job rule 9 allows: reading text into rules. Everything
that decides trust (the quote check, the status, the silent case) is plain code with tests.

**Considered.**

- Letting the model read the CCHP entry alone. Rejected: the evidence must be the law (rule 15).
- Sending only the law, without the CCHP entry. Purer, but on a long statute the model would
  return every rule in it, most of them not about telehealth.
- Embedding search to pick passages from long laws. Word overlap is simpler to explain and
  repeat; embeddings arrive when search is needed.

**Trade-off.** CCHP's entry text is sent to OpenAI as part of the prompt. It is used for
processing only and is never shown or stored anywhere new.

## D9. Model client, cost cap and tracing

**Checked against OpenAI's documentation on 2026-11-26.** Both model IDs exist as written.
Per million tokens: `gpt-6.2-sol` 2.00 US dollars in, 0.10 cached, 10.00 out; `gpt-6-luna`
0.10 in, 0.01 cached, 0.50 out. Structured outputs use `client.responses.parse(...,
text_format=Model)` and `response.output_parsed`. `gpt-6.2-sol` rejects reasoning effort `none`.

**What.** One module, `telecompass/llm.py`, is the only place that calls a model.

- Every call writes a row to `model_call`: run, model, tokens in, cached and out, cost in US
  dollars worked out from the price table in code, time, and whether it failed (rule 21).
- Each run has a hard cap. Before a call, code adds up the run's spend in the database and
  refuses the call if the cap could be passed. Florida's cap is 5.00 US dollars. The estimate
  for the 25 or so calls is 2 to 3 dollars.
- Every call is traced in Langfuse (rule 20), as a generation with the run and entry ids.
- A refusal, a cut-off answer or an API error is recorded and the entry is reported as failed.
  It is never retried silently and never replaced with a guess.
- If the Langfuse keys are missing the run does not start. Tests use a fake model client and
  make no network call.

**Environment.** `OPENAI_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and the
Langfuse address. Langfuse's current documentation names that last one `LANGFUSE_BASE_URL`;
the plan says `LANGFUSE_HOST`. The code reads `LANGFUSE_BASE_URL` first, then `LANGFUSE_HOST`.

**Considered.** Langfuse's drop-in OpenAI import. Its documentation does not confirm support
for the Responses API, so calls are traced explicitly instead. LiteLLM or LangChain as a
wrapper: more layers than one provider needs.

**Trade-off.** No extraction can run until Aditya has created a Langfuse project and set the
keys. That is a deliberate stop, not a soft warning. A trace holds the whole prompt, so the
CCHP entry text and the law text are also sent to Langfuse, as they are to OpenAI. Requests to
OpenAI are made with `store=False`.

## D10. The grade

**What.** `python -m telecompass grade florida` compares the rules with CCHP's "At a Glance"
answers and writes `evals/results/extraction_florida.json`.

Ten answer-key lines fall inside the five rule types:

- Medicaid reimbursement (4): Live Video, Store-and-Forward, Remote Patient Monitoring, Audio Only.
- Private payer law (2): Law Exists, Payment Parity.
- Professional requirements (4): Licensure Compacts (a list of compacts), Limited Licensure
  Exceptions, Telehealth Specific License/Registration Process, Consent Requirements.

For each line, plain Python derives our answer from the rules that passed the quote check, for
example "Medicaid, audio only: is there an `allow` rule for that modality?". The mapping is a
small table in code with tests. Our answer is `yes`, `no` or `silent`, and `silent` against a
CCHP "Yes" counts as a miss, shown separately from a wrong answer.

The file also holds: the quote-check pass rate, counts of rules by status and type, entries
with no fetchable source, failed calls, the model, the cost, and the run id and time. Online
prescribing has no answer-key line, so it is covered by Aditya's labels only.

**Why.** Rule 19: every number shown later must come from a file under `evals/results/`.

**Considered.** Asking a model to judge whether our rules agree with the answer key. Rejected:
a grade should be repeatable, and a judging model would need its own grade.

**Trade-off.** Ten lines is a very small test. The file says so, gives no interval for one
state, and M6 widens it to six states.

## D11. The labelling screen

**What.** `python -m telecompass label florida` starts a small FastAPI app on `127.0.0.1` only.

- It draws 30 rules with a fixed random seed, spread across the five rule types, from both
  `draft` and `unverified` rules. The sample is stored, so the same 30 come back each time.
- One rule per page: the rule in plain words, its quote, and the surrounding text of the law
  with a link to the source. Buttons: Right, Wrong, Cannot tell, and an optional note.
- Blind means the page does not show the quote-check result, the status, the grade or the
  CCHP entry, so the judgement rests on the law alone.
- Labels go to a `label` table with the time. `python -m telecompass grade florida` then adds
  them to the results file. Until Aditya has labelled, the file says 0 of 30 labelled. Nothing
  writes a label except his click (rule 6).

**Why.** FastAPI is already the plan's choice for the API in M4, so this adds no new kind of
tool. A page shows a long passage of law far better than a terminal.

**Considered.** A terminal prompt (hard to read long text). A page in the Next.js site (the
site is not rebuilt until M4, and labels would then pass through a public app).

**Trade-off.** A second small web surface exists before the real API. It listens locally only
and has no login.

**Follow-up, 2026-11-27: the first run.** One extraction run over Florida: 24 model calls, none
failed, 0.56 US dollars. It produced 107 rules: 94 with a quote, all 94 found word for word in
the stored law, and 13 silent. The answer key matched on 8 of 10 lines with no wrong answer.
The two misses are Medicaid store-and-forward (its only source is on a site that forbids
fetching) and the list of licensure compacts (the compact sites' map pages hold little text).
Several entries cite the same law, so the same rule appears more than once; the label sample
now takes each distinct rule only once. Removing the repeats from the rule set itself is left
for the rules engine in M3.

## D12. Automated second-model review

**What.** `python -m telecompass review florida` has a second model check each distinct rule
that carries a quote. It answers two questions per rule: is the quote in the source word for
word, and does the rule say what the source says. The verdict is right, wrong or cannot tell,
with a one-sentence reason.

- The reviewing model is `gpt-6-luna`. The rules were written by `gpt-6.2-sol`, so this is a
  second opinion from a different model, not the author marking its own work.
- It sees what a person sees on the labelling page: the rule, its quote and the nearest text of
  the law. It does not see the quote-check result, the status or the CCHP entry.
- Reviews go to their own table, `auto_review`, and their own section of the results file,
  marked as automated. They are never written to `label`, which holds human judgements only.
- Every call goes through the same gate as extraction: counted in the database, under the
  run's cost cap, traced in Langfuse.
- A rule judged wrong keeps its status. Changing a rule still needs a person (rule 13).

**Why.** Aditya chose this over hand-labelling the 30 rules, because he is new to the domain.
It gives a second check on every distinct rule today, and it will scale to six states in M6,
where labelling everything by hand was never possible.

**Considered.**

- Entering labels on Aditya's behalf. Refused: a label is only worth something if a person
  made it (rule 6), and a made-up human check is the one thing that could discredit the project.
- The same model as the extraction. Cheaper to reason about, but it tends to agree with itself.
- DeepEval's ready-made judges. They can be added in CI later; this check needed the stored
  law and the same blind view as the labelling page.

**Trade-off.** A model review is weaker evidence than a person reading the law, and a smaller
model can be wrong in both directions. The plan's M2 asked for 30 human labels. That part is
not met: the results file says 0 of 30, and the labelling page stays ready.

**Follow-up, 2026-11-27: the first review.** 69 distinct rules reviewed for 0.04 US dollars:
50 judged right and 19 judged wrong. In all 19 the quote was found in the source; the reviewer
objected that the rule left out a condition stated beside the quote, or was worded more broadly
than the source. Several of the 19 are rules about veterinary telehealth, which CCHP lists
under online prescribing but which do not concern a human visit. Both points are inputs for
the next extraction pass and for the rules engine in M3.

**Follow-up, 2026-11-27: one improvement pass.** The extraction instructions were tightened
(version v2): each rule must carry the conditions the source attaches to it, never be broader
than the source, cover human care only, and take its modality from the source and not from the
CCHP topic. Both runs are kept and listed side by side in the results file.

| | Run 1 (v1) | Run 2 (v2) |
|---|---|---|
| Rules | 107 | 75 |
| Distinct rules with a quote | 69 | 39 |
| Quotes found word for word | 94 of 94 | 62 of 62 |
| Automated review: judged right | 50 of 69 (72%) | 30 of 39 (77%) |
| Automated review: flagged | 19 | 9 |
| Answer key matched | 8 of 10, none wrong | 8 of 10, none wrong |
| Cost in US dollars | 0.60 | 0.53 |

The veterinary rules are gone and fewer rules drop a condition. The nine still flagged are
mostly cases where the law states two requirements in one sentence and the rule covers one of
them. No further pass was made: tuning the instructions until the reviewing model stops
objecting would be fitting to the reviewer, not improving the rules.

## D13. The rules engine and the federal Medicare rules

**What.** `python -m telecompass preflight` takes a visit and a date and answers line by line:
cross-state licensure, Medicaid payment for the modality, consent, prescribing, private plan
duties, and four federal Medicare lines. Each line is one of: allowed, allowed with conditions,
not allowed, silent, or does not apply. Each shows the rules behind it with the exact words of
the law, the source link, the fetch date, and what would make a refused visit allowed.

How it decides:

- It is plain typed Python in `engine.py`. No model is called. The same visit and the same
  rules always give the same answer, and a test checks that.
- It uses only rules whose quote was found word for word in the stored law. Unverified rules
  and "silent" markers are never used. Where no rule speaks, the line says silent.
- A rule that names another profession or another service than the visit's is left out.
- For prescribing, the engine reads what a rule is about (Schedule II, other controlled drugs,
  abortion medication, medical marijuana) from the rule's own words by pattern matching. A ban
  with stated exceptions gives "allowed with conditions" and lists the exceptions. The engine
  does not judge whether an exception fits the patient; that is a clinical fact.
- A rule applies on a date if the date falls between its start and end. A rule with no stated
  start is treated as in force on any date, and the printout says so. This is why only the
  dated rules, mostly federal, change when the date changes.
- Every decision is stored in a `decision` table with the visit, the answer and the ids of the
  rules it rests on. A visit has no field for a name or a date of birth (rule 17).

The federal Medicare rules:

- CCHP's state pages do not map federal Medicare, so the map is a short hand-written file,
  `telecompass/data/federal_pointers.toml`. Each pointer says what to look for, in our own
  words, and names the official page. It states no law itself.
- The page is the CMS Telehealth FAQ (updated October 2026). It is fetched, read into rules,
  quote-checked and reviewed by the same pipeline as a state entry.
- Result: 17 dated rules, every quote found word for word, 13 of 14 distinct rules judged
  right by the automated review. Cost 0.10 US dollars.
- On the plan's example visit, moving the date from December 2026 to March 2028 changes two
  Medicare lines: the in-person visit requirement for mental health comes into force, and the
  wider list of eligible practitioners ends.

**Why.** Rule 9: a model may read text into rules, but only code may decide a visit. Keeping
the federal source in the same pipeline means its rules carry quotes, dates and a review like
every other rule, with no special path.

**Considered.**

- Using `telehealth.hhs.gov` as the federal source. Its pages state the dates most plainly, but
  the site refuses requests from anything that is not a browser. It was left alone.
- Having the model tag each prescribing rule with the drug class. Pattern matching on the
  rule's own words needs no new model run and can be tested; it may need the model's help when
  more states are added in M6.
- An overall "go or no go" verdict for the visit. Left out: the lines answer different
  questions, and one word would hide which of them failed.

**Trade-offs and limits.**

- The rules are all still `draft`: no person has approved them (rule 13). The printout marks
  every rule as "draft, not yet approved by a person". This must be settled before the site
  goes live in M4.
- State rules rarely state a start date, so the engine cannot say what state law was on a past
  date. It says what the law as fetched says.
- CMS puts the update date in the FAQ's file name, so the pointer must be updated when CMS
  next revises the FAQ.
- The CMS FAQ's PDF text had a font fault: "effective" came out as "ePective". A repair for
  that was added to the PDF reader. It runs only when a document has no "ff" at all, so it
  cannot alter a healthy document, and it is tested.

## D14. Who this is for

**What.** TeleCompass is aimed at one audience: mental-health telehealth companies that are
expanding across states. Their recurring questions are the ones the engine already answers:
may this clinician treat a patient in that state, may the visit be by phone, will the payer pay,
and may a controlled drug such as a stimulant be prescribed.

**Why.** One sharp audience makes every later choice easier: which states to add in M6, which
example visits to show, and who to ask to try it. Chosen by Aditya on 2026-11-27.

**What follows from it.**

- The five states added in M6 are picked for where tele-mental-health companies operate and for
  contrast in their rules, not alphabetically.
- "Five people from healthcare try a visit" moves from the end of M7 to right after the site
  is live, so their reactions can still change the product. It stays an **[ADITYA]** task.
- "What changed" (M5) is treated as the feature that brings a user back, not as an extra.

**Trade-off.** Other users (primary care, physical therapy, pharmacy) are served only where
the same rules happen to cover them.

## D15. The live site and its API

**What.**

- **API.** A FastAPI app, `telecompass/api.py`, for Cloud Run. It runs the same engine as the
  command line. Endpoints: the form's options, run a preflight, fetch a stored decision by its
  share id, and a health check. Every response carries "Not legal advice" and the date the
  sources were last fetched (rule 18).
- **Share links.** Each decision gets a random public id. The link shows the stored answer
  exactly as it was given, with the rules and quotes it rested on, even if rules change later.
- **No free text and no model on the live site.** The visit is entered through a short form of
  fixed choices. The plan allowed "a short form or one sentence in"; the sentence box was left
  out on purpose. A text box on a health site invites people to paste patient details, which
  rule 17 forbids, and it would send that text to a model and to tracing. A form of fixed
  choices cannot hold a name, costs nothing per request and cannot be abused to run up a bill.
- **Limits.** Requests are counted per day in a `rate_counter` table (rule 21): a cap per
  visitor and a cap for the whole site. A visitor is counted by a one-way hash of their address
  and the date; the address itself is not stored.
- **Site.** A new Next.js app in `web/` with Tailwind and shadcn, for Vercel. Two pages: the
  preflight form with its answer and a date slider, and the shared decision. The site's server
  calls the API, so the browser talks to one address only.
- **The old app is removed.** The Ollama, Pinecone, Prisma, PDF upload and chat code at the
  repository root goes, as the plan says. It stays in git history. The README is rewritten to
  describe only what works today (rule 19), with credit to the original team.
- **Look.** Its own design, not Evidentia's. Verdicts are words and shapes, never colour alone.

**Why.** The engine is already deterministic and stores each decision; the site is a thin
layer over it. Keeping the model off the public path removes the two biggest risks of a public
demo at once: patient data and cost.

**Considered.**

- A sentence box parsed by a model into the form. Friendlier, but see above. It can return
  later behind a clear warning and a daily cost cap if users ask for it.
- Calling the API straight from the browser. Needs cross-site settings and exposes a second
  address for no gain.
- Keeping the old Next.js app and editing it. Almost none of it survives the change.

**Trade-offs and what a person must still do.**

- The rules shown are still `draft`. Rule 13 says a person approves rules before they go live.
  The site states plainly how each rule was checked. Aditya decides before launch whether to
  approve the rules himself or to launch with them marked as machine-checked drafts.
- Accounts and keys are Aditya's: Neon for the database, Google Cloud for the API, Vercel for
  the site.

## D16. The site's design

**Direction.** A preflight checklist read off a chart table. Cool chart-paper ground (`#eef2f0`),
near-black green ink, white sheets drawn with hairlines instead of shadows, and one signal colour,
international orange, spent only on the heading being checked: the date pointer, the compass
needle, the change points on the date tape, a changed line, and the focus ring. Verdict colours
are a separate job, and each verdict also has its own glyph shape and word.

**The one signature move.** The date tape. It is drawn as an instrument scale, month by month
from January 2026 to December 2028, with orange marks at the real dates where a rule in the
answer starts or ends (taken from the rules, never invented). Moving it turns a small three.js
compass and re-runs the check; only the lines whose verdict changed move, and each says what it
read before.

**Rules adopted, and where they came from.**

- One grotesque for every sentence (Schibsted Grotesk) and one mono only for dates, links and
  codes (Fragment Mono). Not Inter or Geist, both named as overused. No tracked capitals, no
  kicker labels above headings. [impeccable, taste-skill, genjutsu]
- Verdict lines carry a leading glyph, a word and a tint; never a coloured stripe down one side.
  Five glyph shapes that differ without colour: ring with tick, dashed ring with tick, octagon
  with cross, dotted ring, dash. [impeccable, elayadesign, component.gallery badge guidance]
- A ruled checklist in a framed sheet, with a dotted leader between each item and its verdict,
  as on a printed preflight checklist. Small radii (2 to 4px) and one owned shape, a cut corner,
  on verdict tags and the main button. [galleries: Spek, Factory, Rig; impeccable on cards]
- Quoted law is reading text: 16px, line height 1.65, at most 68 characters a line, in a real
  `figure`/`blockquote` with its source, fetch date and check trail in a definition list. The
  law's own punctuation is kept exactly, em dashes included. [impeccable read mode, taste-skill,
  component.gallery quote guidance, Jaytel]
- Motion only where something changes: glyphs draw in on a first answer (240ms, first six lines,
  eased stagger), changed lines settle from a 2px blur (200ms), disclosures open by measured
  height (200ms open, 150ms close), presses scale to 0.97 (160ms). No scroll reveals, no loops,
  no hover lifts. Reduced motion keeps opacity and colour and drops movement.
  [emilkowalski/skills, impeccable operate mode, genjutsu]
- The first screen is a worked answer for an invented visit, with one line already open to the
  law, rather than a slogan. It is shown but not stored. [genjutsu "first screen", galleries]
- The mandatory "not legal advice" and fetch date sit in a persistent ink strip at the top, like
  an instrument panel. [galleries: Zirka]
- Forms: visible labels, segmented choices where there are four or fewer, removable state tokens
  with named remove buttons, a button that names its action ("Check this visit"). [taste-skill,
  impeccable, component.gallery select guidance]

**Resources used in code.**

- Anime.js 4: the glyph drawing, the changed-line settle, and the compass needle, all inside a
  scope that is reverted on unmount and checks reduced motion.
- three.js: the compass, drawn in lines, loaded after the page in its own chunk, rendering only
  when its heading changes, with a flat SVG drawing as the fallback.
- React Bits: `Counter` (the year on the date readout) and `ClickSpark` (the copy-link button),
  copied unchanged into `web/components/vendor/` with their licence notice.
- Playwright: 11 end-to-end tests on a desktop and a phone browser, with the API mocked, an axe
  accessibility scan with every quote open, reduced motion and forced colours.

**Studied and not used, with the reason.**

- Magic UI: its fitting pieces (number ticker, blur fade, text animate) need the `motion`
  library (about 43 kB) and lack reduced-motion handling; its grid and dot patterns are named
  as tells. React Bits and Anime.js cover the same needs.
- OriginKit: a paid, account-gated catalogue of mostly WebGL showpieces; nothing it offers fits
  better than what was used.
- MotionSites: a paid library of prompts for AI site builders, not code. A prompt-made page
  would contradict "its own look, tied to the subject".
- ui-ux-pro-max: its defaults (Inter, mid-radius shadowed cards, a lavender mental-health
  palette) reproduce the generic look; only its accessibility and form rows were applied.

**Trade-offs.**

- A light theme only. The usage scene is an office screen in daytime; a dark theme can follow.
- The three.js compass costs an extra script chunk, loaded after the page and never on the
  critical path; without WebGL the flat drawing stays.
- The tape covers 2026 to 2028, the span of the dated rules held now. The exact-date field still
  reaches any date the API accepts.
- The worked example on the home page is not stored; every check a visitor runs is.

**Polish pass (later, same direction).** Once the evals, findings and changes pages existed, the
five pages were brought onto one system: one page intro (headline, paragraph, and a mono line of
record naming the date and the results file, replacing the kicker labels D16 rules out), one
header nav that marks the current page with an ink rule and `aria-current` and keeps all four
links on a phone, framed white sheets for every chart and table, the diamond as the one point
mark (the evals intervals now use it, with capped whiskers), sticky table heads for 51 states,
the changes page's dates grouped by day, and alert and loading states matching the home page.
Considered: a phone menu behind a button (rejected: four short links fit on one row, and a
hidden menu costs a tap). Trade-off: the nav is now a small client component, to know the page.

**Site audit.** `web/e2e/audit.spec.ts` audits every route at 375, 768, 1024 and 1440px (sideways
scroll, off-screen, clipped or overlapping text), runs axe at WCAG 2.2 AA in open and error
states, walks each page with Tab, and checks console and network errors, reduced motion, links,
metadata and load metrics. Server-rendered pages read an invented stand-in API
(`e2e/mock-api.mjs`) that the Playwright config starts. Considered: Next.js's experimental test
proxy for mocking server fetches (rejected: an experimental flag on every run). Trade-off: a
dev server that is already running is reused as it is, so it must point `API_URL` at the stand-in
for the stored-answer checks.

**Motion pass and the map hero (2026-12-03).** Aditya asked for more motion and a first
impression with more impact. This revises the "no scroll reveals, no loops, no hover lifts" rule
above; the rest of D16 stands.

- *Home hero.* A dark chart-table panel: the headline on the left, and on the right a three.js
  map of the 50 states and DC, each extruded from its real outline. Height and colour both come
  from that state's answer in `evals/results/states.json` (allowed tallest, with conditions half,
  not allowed almost flat, silent an outline, not read yet a faint plate), so the map never
  relies on colour alone, and a legend says it in words. The map re-forms in a west-to-east wave
  as it cycles the four findings questions (paused when hovered, when a question is picked, when
  off screen, and never with reduced motion); hovering a state names it and its answer. It
  carries no figures. Outlines: `us-atlas` 3 (ISC, US Census Bureau boundaries, Albers USA with
  Alaska and Hawaii inset), simplified once by `web/scripts/build-us-shapes.mjs` into
  `web/lib/us-shapes.json` (48 kB); `us-atlas` and `topojson-client` are dev dependencies only.
  A flat SVG map of the same answers is drawn by the server and stands in until the 3D map is
  ready. The 3D map starts only once the page is idle, renders only while something moves, and
  is skipped on a software renderer (no graphics card), where it loaded the processor for no
  gain. Considered: square tiles in 3D (built first; Aditya asked for the map shape), and a
  compass rose with rhumb lines (built first; too quiet for a first impression).
- *One motion language: instruments settle, verdicts flip.* Headlines rise word by word from
  behind their own line; the paragraph after them prints in. Answer lines print in one after
  another on a first answer. When the date changes a verdict, an orange wash passes under the
  line and the verdict turns over like a split-flap board; the findings map's tiles turn over in a
  west-to-east wave between questions. On the date panel the month rolls in, a band glides
  between today and the chosen month, and landing on a change point opens a ring from it. The
  "How an answer is made" rail fills with ink as it is read; evals interval bands grow as they
  come into view (scroll-linked, CSS scroll timelines where supported, still elsewhere). Small
  hover touches: the logo needle swings, arrows nudge, map tiles lift.
- *Rules kept.* Text is never faded in: it is revealed with clip-path and transform, so its
  contrast is the same on every frame and axe passes mid-animation. Nothing animates layout, so
  nothing shifts (CLS stays near 0). Every keyframe sits inside `prefers-reduced-motion:
  no-preference`; with reduced motion the page is drawn in its final state and the audit's
  reduced-motion checks still find nothing moving. Scroll-linked pieces use `fill: none`, so
  anything off screen or already in view sits in its final place.
- *Trade-offs.* The hero pushes the form below the fold on a laptop screen; "Check a visit" jumps
  to it, and the answer panel is the next thing on the page. The 3D map is a second three.js
  scene on the home page (its own chunk, after idle). The site audit now ignores Next's dev-only
  "rendering with server caches disabled" notice, which request mocking in the tests triggers
  (it failed the same way on the commit before this work). The four-width layout check is marked
  slow: it loads a page four times in a row, and on a dev server shared with every test worker
  the home page could pass 30s (alone it takes about 6s against 5s before). Speed keeps its own
  budgeted checks. Whether a graphics card is present is probed before the 3D code is fetched,
  so test browsers (software rendering) and machines without a GPU get the flat map.

## D17. A person approves each rule before it goes live

**What.** `python -m telecompass approve` opens a local page that walks through every distinct
rule with a quote, Florida's and the federal ones (53 today). Each page shows the rule in plain
words and its details, the exact words of the law, those words highlighted in their place in
the stored source with a link to it, and what the second model said. The person clicks Approve
or Reject (keys A and R) and may add a note.

- A review is its own added row in `rule_review`, with the reviewer's name and the time. The
  rule itself is never changed (rule 12). A second review of the same rule replaces the first
  in effect, and both stay on record.
- A rejected rule is never used, anywhere.
- With `TELECOMPASS_REQUIRE_APPROVAL=1`, set on the live API, only approved rules are used
  (rule 13). Locally the setting is off, so development still works before review.
- Approved rules show "Approved by a person" on the site; the results file gains a
  `human_approval` count.
- `copy-db --to-env NEON_DATABASE_URL` copies the local database to Neon by naming the setting
  that holds Neon's address, so the address never appears on screen. It runs after the review,
  so the approvals travel with the rules.

**Why.** Aditya chose to approve the rules himself rather than launch drafts (2026-11-27). The
check is careful reading, not legal expertise: does the sentence say what the quoted words say.

**Considered.** Launching the rules as labelled drafts, which would have meant changing rule 13.
Approving inside the public site, which would need logins for one reviewer.

**Trade-off.** A rule extracted in a later run needs its own review before the live site uses
it. That is the point of rule 13; M5's review queue builds on this table.

## D18. How the API is hosted

**What.** The API runs on Google Cloud Run as the service `telecompass-api` in project
`telecompass`, region `us-east4` (Virginia), next to the Neon database in AWS US East.

- Built from the repository's `Dockerfile`; `.gcloudignore` keeps `.env`, the site, tests and
  docs out of the upload.
- The database address lives in Secret Manager as `neon-database-url` and reaches the service
  as `DATABASE_URL`. It was piped there straight from `.env`, never shown, and checked by
  comparing fingerprints. Only the service's runtime account may read that one secret.
- `TELECOMPASS_REQUIRE_APPROVAL=1`: the live API uses approved rules only (D17).
- Scales to zero, at most 2 instances, 512 MB, 30 second timeout. Chosen by Aditya: start free;
  the first visit after a quiet spell waits a few seconds. Switch to one warm instance (a few
  dollars a month) before the link is shared widely.
- Every command names the project explicitly; the machine's default Google Cloud project was
  left as it was.
- New projects no longer let the default build account build. Per Google's documented fix, the
  default compute account was given `roles/run.builder`.
- Live at `https://telecompass-api-396394870423.us-east4.run.app`. Checked on 2026-11-27: health,
  options and a preflight answered from Neon, every rule used was approved, unknown ids give 404.

**Considered.** Keeping one instance warm from the start (the plan's wording); deferred to save
cost until there are visitors. A region nearer Aditya; Virginia was chosen to sit beside Neon,
since every answer makes several database reads.

**Trade-off.** Public and without a login, as the site needs. The daily caps in the database
(D15) and the instance cap bound both abuse and cost.

## D19. How the site is hosted

**What.** The site runs on Vercel as the project `telecompass`, live at
`https://telecompass.vercel.app`. Its one setting, `API_URL`, points at the Cloud Run API
(D18). The browser only ever talks to the site; the site's server calls the API.

- Deployed from this machine with the Vercel command line (`vercel deploy --prod` in `web/`),
  after Aditya signed in to his own Vercel account in the browser.
- Vercel tried to connect the GitHub repository and could not, because its GitHub app has no
  access to the repository yet. Connecting it later makes every push to `main` deploy itself.
- Vercel's login protection applies to preview addresses only; the production address is public.
- Checked on 2026-11-27 as a stranger would: the home page, the link-preview image and both
  routes through to the API answer; a saved check produced a share link that opens publicly and
  shows every rule as approved by a person.

**Considered.** Importing the repository on Vercel's website. That deploys from `main`, which
would have needed the work pushed before the site was proven; deploying from the machine came
first, and the GitHub connection follows the push.

**Trade-off.** Until GitHub is connected, a change reaches the site only when someone runs the
deploy command.


## D20. Change over time: snapshots, history, diffs and the monthly re-check

**What.** Every copy of a state's policy page is kept as its own snapshot with where it came
from (`live` or `wayback`) and the moment it represents. Two parsed snapshots are compared entry
by entry (matched on category, topic and subtopic) and each difference is stored as an added,
removed or changed entry. Wording-only edits (punctuation, case, "the") are stored as
`reworded` and do not start a review. Once a month the law each live rule quotes is asked for
again; a new row is stored only when the document's bytes changed, and the change is logged in
`source_change`.

- Real history comes from the Internet Archive: `wayback florida --at 20260521160700` stores
  the 21 May 2026 capture of the CCHP Florida page, read through the Archive's raw-capture
  address after its robots rules were checked.
- `diff florida` compared that copy with today's: 6 real changes in scope (Live Video eligible
  services changed, four new Medicaid remote-monitoring entries, Licensure Compacts changed).

**Considered.** Waiting a month for a second live copy (too slow to prove anything); hashing the
whole page (says "something changed" but not what); a text diff of the page (noisy, and it would
show CCHP's words, against rule 15).

**Trade-off.** Matching on category, topic and subtopic means a renamed topic shows as one entry
removed and one added. That is visible and safe, just noisier than a perfect match.

## D21. The change agent and the review queue

**What.** A LangGraph graph with three steps: propose, wait for a person, apply. For each real
change in a diff it fetches the law the entry cites, reads it into rules with the same extractor
and quote check as M2, and proposes `add` (a new rule), `retire` (a live rule whose entry was
removed), `already_live`, `unreadable` or `no_rules`. It then stops (`interrupt`) with its state
saved in Postgres, so the pause survives restarts. A person approves or rejects each proposal on
the local review page (`/changes`) and presses Apply; only then do approved rules join the live
set and retired ones leave it, from the date of the snapshot that showed the change.

- Rules are never edited: an addition is a new rule row with a review, a retirement is a row in
  `rule_retirement` (rule 12). Rejected proposals change nothing.
- The agent's model calls go through the same cost-capped, Langfuse-traced client: 2 US dollars
  per diff.
- Where a cited page forbids fetching, the agent says so (`unreadable`) and does not guess
  (rule 11). The local `/sources` page lets a person confirm an official copy for such a link.

**Considered.** A plain script with a status column (works, but the pause and resume would be
hand-written); letting the model decide what to retire (it would be deciding, against rule 9; the
retire proposals come from code matching removed entries to live rules).

**Trade-off.** LangGraph is one more library and its checkpoint tables live in the same
database. In return the "stop and wait for a person" step is explicit and tested.

## D22. dbt for lineage and data tests; Dagster for the monthly schedule

**What.** A dbt project in `dbt/` builds views and tables in an `analytics` schema: rule lineage
(rule, quote, source document, snapshot), decision lineage (decision, rules, quotes, snapshots),
entry changes with their review outcome, and upcoming dates. Five data tests guard the promises:
approved rules have verified quotes, live rules trace to the law and a snapshot, decisions use
known rules, change-run rules come from their diff, retired rules are not live.
`python -m telecompass dbt build` runs it (34 checks pass). dbt runs as its own pinned tool
through `uvx`, outside the app's libraries.

A Dagster job (`telecompass/orchestration.py`) runs the month in order: snapshot and parse each
state, diff, re-check the law, start the change agent, rebuild dbt. It is scheduled for 06:00 on
the 1st of each month (New York time). Each step calls the same command a person would run, and
a failed step stops the steps after it.

**Considered.** Plain SQL views (no tests or docs); cron alone (no run history or retry view);
installing dbt into the project (its resolver forced an old dbt version).

**Trade-off.** Two more tools to explain. Dagster is an optional extra (`pipeline`) so the API
image does not carry it. Where the schedule runs for real (a small always-on machine or a cloud
job) is not set up yet; today it runs locally with `dagster dev`.

## D23. What changed for you

**What.** `GET /changes?states=FL&care=behavioral_health` and the site page `/changes`. Pick the
states you serve and a line of care; for each state (and always for federal Medicare) it lists:
what changed on the policy page between the last two copies and where each change stands in
review; rules added or retired after a person approved it, each with its exact quote and link;
and live rules that start or end from 90 days ago to two years ahead. Only topics are shown from
CCHP, never its text (rule 15). No model is called.

**Considered.** An email digest (needs accounts and addresses: personal data we do not want); a
one-year window (it hid the main Medicare deadline, 31 December 2027, 13 months away).

**Trade-off.** One state is held today, so the state picker is short. It grows as states are
read, with no change to the page.

## D24. All 50 states and DC, not six

**What.** M6 planned five more states. Aditya asked for all of them, then asked for it cheaper
(D25). Every state's CCHP page is fetched and parsed; the law each one cites is fetched; the
law is read into rules; each state is graded against its own answer key. A state counts as
"held" on the site only once it has rules a person approved, so the site grows as approval
happens, with no code change. The state list lives in code once (`fetch.STATE_NAMES`).

- CCHP: 51 pages, one request every 10 seconds, about 9 minutes. One page timed out and was
  fetched again.
- The parser written against Florida read every other state's page; most give all 19
  answer-key lines.

**Considered.** Five states for contrast, as planned (cheaper to explain, but the findings
would be about a sample, not the country).

**Trade-off.** About 2,000 rules to approve instead of about 250. The review page leaves rules
the second model flagged out of the one-step approval, so those get a person's eyes (D26).

## D25. Half-price extraction through the Batch API, under a hard total cap

**What.** Extraction for the new states goes through OpenAI's Batch API at 50% of the normal
price, same model, same prompt, same schema, same quote check. The extractor was split into
"prepare a call" and "store an answer", so batch and direct runs share every line that matters.

- `extract-batch submit` prepares every pending entry, reserves each call at its worst-case
  cost, and sends only what fits under both caps: the state's $5 run cap and a $20 total cap
  over all batch spend. The rest waits for the next submit, once real costs are known.
- `extract-batch collect` records each answer's real cost in `model_call` (rule 21), stores the
  rules, and traces one call in ten in Langfuse (rule 20). Requests that were never answered
  (a failed or expired batch) cost nothing and are sent again.
- A state is sent only once all its cited law has been tried, so nothing is marked "not
  fetched" just because its turn had not come.
- The law is fetched in one process that takes turns between sites: each site still gets one
  request at a time with a 10-second wait, but a slow site no longer holds up the rest.

Measured: Alabama's 23 calls cost $0.046; a one-request test came back in about 2 minutes.

**Considered.** The cheaper model for extraction (against rule 7); direct calls at full price
(about twice the cost); several fetch processes (two could reach the same site at once).

**Trade-off.** Answers arrive within hours rather than seconds, and there is more code: two
tables (`model_batch`, `batch_request`) and a driver that collects and submits every few minutes.

## D26. The evals and findings pages

**What.** `make evals` (or `python -m telecompass evals` where make is missing) grades each
finished state, writes `summary.json` and `states.json` under `evals/results/`, and copies them
into `web/data/results/`; a test fails if the two folders differ. The site reads only those
files (rule 19).

- Evals page: quote-check pass rate, answer-key match, how often it says "silent", the second
  model's verdicts, human labels (0, said plainly), cost, per rule type with 95% Wilson
  intervals drawn as a dot on its range, per state, and every failed line.
- Findings page: the same three invented visits decided in every state by the engine, shown on
  an equal-tile map (every state the same size) with four questions, a table twin, and three
  findings whose numbers are filled in from `states.json`.
- Map colours: checked with the dataviz validator for colour-blind separation across all pairs;
  green, amber and red differ in lightness as well as hue, "silent" is an outline rather than a
  colour, and every tile carries its code and a verdict shape.

**Considered.** A drawn map (small states vanish); a chart library (heavier, and the dot-and-
range rows are a few lines of markup); typed findings (would go stale; these recompute).

**Trade-off.** Findings sentences are templates: they stay true as the numbers change, but
they read a little mechanically.

## D27. Database transfer during batch extraction

**What happened.** The batch driver ran `submit` every 3 minutes for all 51 states. Each submit
prepared every pending entry, which reads the full text of each statute the entry cites. Many
entries cite the same statute, and after the $20 cap was reached nothing could be sent, yet
every submit still read about 2,300 entries' worth of law. Over about 110 submits that pulled
23.86 GB from Neon; the free plan allows 5 GB a month, so Neon refused connections and the live
API answered 503.

**What.**
- `submit` counts an entry as waiting, without reading its law, when no call could fit: the
  budget or the state's room is below the cheapest possible call, or the `--limit` is reached.
- `LawTexts` reads each cited statute once per submit, across all states.
- Each submit prints how much law text it read, so a repeat would show at once.
- Tests: nothing is read once the cap is spent; no statute is read twice in a submit.

**Considered.** Running the batch work against a local Postgres copy and pushing only results
(more moving parts; worth it if transfer is tight again); caching law text on disk (a second
copy to keep in step); a longer wait between submits (cuts transfer but does not fix the cause).

**Trade-off.** An entry whose law never arrived is now settled only on a submit that has money
to spend, so the "waiting" count includes a few entries that will need no model.

## D28. No paid database: the working copy lives here, Neon only serves

**Why.** Neon's free plan allows 5 GB of transfer out a month, and Aditya will not pay for a
plan. The pipeline (fetching, extraction, second-model review, grading, the approval page) reads
the full law text again and again; the live site reads only small rows.

**What.**
- The Postgres in Docker on this machine (`docker-compose.yml`, `DATABASE_URL`) is the working
  record: raw pages, law text, model calls, batches, reviews and approvals. Every pipeline
  command runs against it, with no `--db`.
- Neon (free) holds the serving copy the live API reads. `python -m telecompass publish` sends
  every table the site needs, matched by id, in one transaction:
  - the raw CCHP pages and the law text and bytes are blanked (they are 99% of the size and the
    site never reads them; quotes are checked here, before publishing);
  - share links (`decision`) and rate counters, written only by the live site, are never touched;
  - data only flows in, which Neon does not count against the allowance; the command prints
    how much it sent.
- Approval still comes first (rule 13): a person approves on the local review page, then
  `publish` makes it live.
- `publish --fresh` empties the published tables first, for when the serving copy came from
  another working database (ids mean other rows); `--share-links` adds saved answers the
  target lacks, by public id.
- The move home, once Neon's allowance resets: rename the old local database aside, create an
  empty one, and `copy-db --from-env NEON_DATABASE_URL --to-env DATABASE_URL` (about 1 GB out,
  once). Paused LangGraph change reviews are not copied (as in D15); rerun any that are pending.

**Considered.** Another free Postgres host (Supabase's free plan caps the database at 500 MB and
pauses idle projects; it also means a new account for Aditya); a new Neon project to get a new
allowance (works around the quota rather than living within it); SQLite files shipped with the
API (the API writes share links and counters, which need a shared database, rule 21); waiting
each month (the next pipeline run would trip the limit again).

- The serving database is a new free Neon project, named by `SERVING_DATABASE_URL` (Aditya
  creates it; the allowance is per project). The first project, `NEON_DATABASE_URL`, is read
  once for the move home and then retired. Until that move, the serving copy is published from
  the local database as it was before M6 (Florida and federal, 53 approved rules).

**Trade-off.** One more step (`publish`) before changes go live, and the working record is on
one laptop until a backup habit is in place. In return the project costs nothing to run and the
live site is protected from whatever the pipeline does.

## D29. Better evals: why lines fail, and does the second model catch mistakes

**Why.** Aditya asked for better evals. The page said how often TeleCompass matched the answer
key, but not why a line failed, and its "right, per a second model" figure had never been tested:
nobody knew whether the second model's "wrong" means wrong.

**What.**
- **Why a line failed.** For each answer-key line that is wrong or missed, plain code follows the
  line to the index entries on its topics (`LINE_TOPICS` in `grade.py`) and names one cause, in
  a fixed order: no entry, rules that do not answer, law that says nothing, law not fetched, a
  site that forbids fetching, an entry not read, or the index itself saying "No Reference
  Found". A wrong line is always "a rule says the opposite". The summary counts the causes;
  the evals page shows them and a cause beside every failed line.
- **Compacts graded fairly.** The extraction can name eight compacts. The index names
  more (fourteen for Alabama). The compacts line now compares only the eight; the rest are listed as "not tracked"
  beside the line, and a state whose index names only untracked compacts is not graded on it.
  "No" in the index means no compacts. Before, every state with an untracked compact counted
  as a miss.
- **Planted-mistake test of the second model** (`python -m telecompass reviewer-check`,
  migration 013, table `reviewer_check`). From rules the second model judged right, plain code
  picks up to 25 for each kind of change (fixed seed, no rule used twice) and plants one change
  in a copy: allowed made forbidden, the wrong modality, the wrong profession, dates three years
  later. The copy goes through the normal review prompt. Two controls: the rule exactly as first
  reviewed ("repeat"), and an unchanged copy shown the same way as the planted ones ("none").
  A planted copy's summary is replaced by a neutral sentence, or the summary would give the
  change away; every copy is shown the same law passages its original was (the passages are
  picked by the summary, so without this the neutral summary also changed the law shown).
  Results: caught, kept and repeated, with Wilson intervals, in `summary.json`. Copies exist
  only in memory and in the check's own table; no rule changes. Hard $1 cap, calls counted
  and traced like any run.
- **One labelling page across states** (`python -m telecompass label all`): a fixed-seed
  sample of three rules from each state read in full, shuffled together, for Aditya to label
  by hand (rule 6). Nothing is labelled for him.

**Considered.** Asking a third model to judge the second (it only moves the question); planting
mistakes in summaries (the summary is free text, so whether it changed the meaning is itself a
judgement); grading compacts on every one the index names (penalises the extraction for compacts its schema
cannot hold, which says nothing about how well it reads); per-line causes written by a model
(rule 9: code decides).

**Trade-off.** The causes are a fixed ladder, so a line with two problems shows only the first.
The planted test covers four kinds of change, not every way a rule can be wrong, and 25 copies
per kind give wide intervals. The first attempt was stopped after 24 calls ($0.016) when it
showed the passage problem above; it stays in the table and is not reported.

## D30. Company profile and the company demo (M7)

**Why.** The plan asks for "a company profile file, so a demo can open on one company's states and
services". The audience (D14) thinks in terms of their own footprint, not one visit at a time.

**What.**
- `profiles/<slug>.json`: an invented company (`"invented": true` is required), its home state,
  the states it serves and the visits it offers. Each visit uses only the preflight's fixed
  choices, plus whether the clinician is licensed in the patient's state or only at home. Code
  (`telecompass/profile.py`, pydantic) refuses unknown states, repeated states or keys, any
  extra field (so nothing about a patient can be added) and a file not named by its slug.
- `make evals` decides every offered visit in each of the company's states with the same rules
  and engine as the live check (rule 9), on the run date, and writes
  `evals/results/company_<slug>.json`. A state not read in full gets no answers and is shown as
  "not read yet" (rule 11).
- `/company` reads that file: what the company offers, a count per visit of states where a line
  is blocked or silent, and per visit a table of the state lines. Federal Medicare lines are the
  same everywhere, so they are left to the full check. Each row links to the home page's check
  with the visit carried in the query string; the API validates it again and nothing is saved.
- The demo company is Harbor Lane Mental Health, invented, based in New York.

**Considered.** Running the company's visits live from the page (one API call per state and
visit counts against the daily caps and needs the API awake); a profile picker on the home page
(more UI for one demo); storing profiles in the database (a file is easier to read, review and
change, and it is versioned with the code).

**Trade-off.** The company page is as fresh as the last `make evals`, not live; the link to the
check shows the live answer, which can differ after rules change until evals run again.

## D31. Fixes from an external review

**Why.** An outside reviewer tested the live site against its API and the engine with invented
cases, and found real faults. Each was checked against the code and the results files before
fixing; all held.

**What was wrong, and what changed.**
- **Company and findings pages disagreed with the live check** (4 of 24 company visits). `make
  evals` decided with every quote-checked rule; the API uses approved rules only. Both reports
  now pass `only_approved=True` to `preflight.rules_for`, and record it. New command
  `release-check` sends every published company visit to the live API (unsaved) and fails on any
  line that differs. Run it after each publish and deploy.
- **A Schedule III ban came back "allowed", with no evidence.** `prescribing_topic` knew only
  "Schedule II" and "controlled substance"; a Schedule III rule was filed as general, and general
  bans never reached the denial branch. Worse, the line said "allowed" whenever no ban matched.
  Now: schedules II to V are read from the rule's words, with ranges and lists ("Schedules II
  through V"); a rule naming schedules applies only to those; general bans count as limits;
  "allowed" needs a rule that allows it, else the line is conditional (limits only) or silent. A
  test checks every combination of a set of rules: no allowed or conditional prescribing line
  without the rules it rests on. The same guard went into the Medicare in-person line.
- **A psychiatrist was offered the Physical Therapy and physician-assistant compacts.** Compact
  rules often name no profession, so the profession check let them through. `fits_compact` maps
  each compact to the profession it covers (by its code, or for "other" by its own words, checked
  before profession words because "Physician Assistant" contains "physician"). The Nurse
  Licensure Compact is offered to none of the form's professions: it does not cover a nurse
  practitioner's advanced practice.
- **The company tally hid problems** by putting each state in one bucket. Each problem is now
  counted on its own, and "clear every state line" became "allowed outright on every state line".
- **Agreement was reported without a baseline.** On the 422 plain yes/no lines, always saying yes
  scores 351 (83%); TeleCompass 347 (82%). The summary and the evals page now show both, and
  every miss by kind: 6 wrong permissions, 3 wrong refusals, 66 abstentions ("silent"), 42
  partial and 6 empty compact lists. The README had called 114 misses "silent"; 66 are.
- **Wording claimed more than the code guarantees.** "Read in full" became "every index entry
  processed"; "never invents a rule" became what is checked (the words are real) and what is not
  (that a rule was applied to the right visit). "Approved by a person" became "approved for use
  by the project's author (not an independent review)": every approval so far was the author's,
  in bulk.

**Not fixed here.** A rule written for one setting (an outpatient hospital) can be applied to a
visit in another, because the form does not ask for the setting (the reviewer's Connecticut
case). That needs a design change and is listed under the README's limits. An independent
benchmark of whole visits, labelled by a qualified person, is still to do **[ADITYA]**.

**Considered.** Showing both rule sets on the published pages (more to explain, and the page
would still differ from the check); dropping the compact routes (they are useful when they fit);
treating any matched prescribing rule as permission (that was the fault).

**Trade-off.** Some prescribing lines that said "allowed" now say "silent" or "with conditions",
and some states offer fewer routes. The answers are less often yes, and more often defensible.

