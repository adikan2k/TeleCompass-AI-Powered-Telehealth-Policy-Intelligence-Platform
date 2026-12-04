# TeleCompass

**A preflight check for telehealth visits.** Describe a visit, pick a date, and TeleCompass says
line by line whether it is allowed and payable, with the exact words of the law behind each
answer.

**Live:** https://telecompass.vercel.app

It is built for mental-health telehealth companies that are expanding across states. Their
recurring questions are: may this clinician treat a patient in that state, may the visit be by
phone, will the payer pay, and may a controlled medicine be prescribed.

> **Not legal advice.** TeleCompass is a research tool. It shows what the law it has read says,
> and it says so when it holds no rule. Every answer carries the date its sources were fetched.

## What it does today

- **Reads the law, not a summary.** For each state it follows the Center for Connected Health
  Policy's index to the statutes, rules and manuals themselves, and reads those.
- **Every rule it uses rests on the law's own words.** A model reads law into rules. Code then
  checks that each rule's quote appears word for word in the stored law; a rule whose quote is
  not found is not used. That guarantees the words are real, not that a rule was applied to the
  right visit: see the limits below.
- **Says "silent" when the law is silent.** Where it holds no rule, it says so and does not
  guess.
- **Decides with plain code.** A rules engine in ordinary Python applies the rules to a visit.
  No model takes part in a decision, so the same visit always gets the same answer.
- **Knows about dates.** Federal Medicare telehealth rules carry their start and end dates, so
  the answer for a visit in 2026 differs from the same visit in 2028.
- **Double-checks itself.** A second model reviews every rule against the law. Its verdicts are
  reported as an automated check, never as a human one.
- **Tracks change.** Each copy of a policy page is kept. Two copies are compared entry by entry;
  an agent reads the law behind each real change and proposes rules to add or retire, then waits.
  Nothing reaches the answers until a person approves it. The "What changed" page lists, for the
  states you serve, what moved, what was approved, and which rules start or end soon.

## An example

A psychiatrist licensed in New York, a patient in Florida, a phone call, Medicaid, a renewal of
a stimulant:

```
uv run python -m telecompass preflight --demo --date 2026-12-01
```

- **Cross-state licensure: not allowed.** No Florida licence or registration. The answer shows
  the routes Florida law offers, such as its out-of-state telehealth registration.
- **Medicaid payment: not allowed.** Florida Medicaid does not pay for telephone calls. Live
  video would be paid.
- **Consent: silent.** No Florida rule requiring it was found.
- **Prescribing: allowed with conditions.** Schedule II medicines are barred by telehealth
  unless an exception applies; treating a psychiatric disorder is one of the listed exceptions.
- **Medicare, for reference.** No in-person visit is required in 2026. Run the same visit for
  March 2028 and one is.

## A company demo

[`profiles/harbor-lane.json`](profiles/harbor-lane.json) describes an invented practice: its home
state, the states it serves and the three kinds of visit it offers. `make evals` checks each of
those visits in each of its states, with the same rules and the same plain code as a single
check, and writes [`company_harbor-lane.json`](evals/results/company_harbor-lane.json). The
[company page](https://telecompass.vercel.app/company) shows it state by state; each row opens
the full check on that visit. A state whose index is not fully processed shows as "not read yet", never as silent.
To demo another company, add a profile file and run `make evals`.

## Coverage and results so far

All numbers below come from the files in [`evals/results/`](evals/results/)
([`summary.json`](evals/results/summary.json), [`states.json`](evals/results/states.json)).

**Every index entry processed for all 50 states and the District of Columbia**, plus federal
Medicare. Processed is not the same as read: where the cited law could not be fetched, the
entry has no rules and the answer is "silent" (see the limits).
Five kinds of rule in each: cross-state licensure, Medicaid payment by modality, consent,
online prescribing and private-plan duties.

| | 50 states and D.C. | Federal Medicare |
|---|---|---|
| Quotes found word for word in the law | 7,930 of 7,954 (99.7%) | 17 of 17 |
| Agreement with CCHP's own answers | 350 of 473 lines, 74% (95%: 70% to 78%) | not applicable |
| On the 422 plain yes/no lines: TeleCompass, and always saying yes | 347 (82%), and 351 (83%) | not applicable |
| Wrong permissions (said yes, index says no) | 6 of 473 | not applicable |
| Rules judged right by a second model | 4,292 of 6,360, 67% (95%: 66% to 69%) | 13 of 14 |
| Planted mistakes the second model caught (first 20 states) | 93 of 100 (95%: 86% to 97%) | |
| Unchanged copies it still called right (first 20 states) | 11 of 25 (95%: 27% to 63%) | |
| Rules approved for use by the project's author (a publication step, not an independent review) | 4,566 of 6,361 | 14 of 14 |
| Model cost | $53.31 | |

**Agreement flatters.** The index says yes on 351 of the 422 plain yes/no lines, so always
saying yes would match slightly more often than TeleCompass does. The useful numbers are the
kinds of miss. Of the 123 lines that did not match: 6 said yes where the index says no (a wrong
permission), 3 said no where it says yes, 66 said "silent" (no rule held: an abstention), and 48
are licensure-compact lists, 42 naming some of the index's compacts and 6 none. Code names a
cause for each miss: most often (61) the law was read and gave rules, but none answers that
question; next (40) the law read says nothing on the point. The compacts line compares only the
eight compacts the extraction can name. There is no independent measure yet of whole-visit
answers, where payer, profession, service and date combine; human labels so far: 0.

The second model is tested too: copies of rules it judged right, each with one planted mistake,
go back through the same review. It called 93 of 100 wrong, but it also called 13 of 25
unchanged copies wrong when they were shown the same way (with a neutral summary in place of
the rule's own), while asked the very same question again it kept 22 of 25. So its "wrong"
leans on the summary, and its verdicts are a pointer for a person, not a grade. The [findings page](https://telecompass.vercel.app/findings) runs the same three
invented visits in every state; the [evals page](https://telecompass.vercel.app/evals) shows
every number above with its range and every line that failed.

**Change over time** ([`evals/results/changes_florida.json`](evals/results/changes_florida.json)).
The Florida policy page as captured on 21 May 2026 (Internet Archive) was compared with the copy
fetched on 27 Nov 2026: 6 real changes in scope. The agent read the law behind them: 1 new rule
(Medicaid remote monitoring for high-risk pregnancies, proposed from 2 entries citing the same
press release), approved by the project's author and now live; 3 changes cite alerts on a site that forbids
fetching and are shown as unreadable; 1 holds no rule. Cost: under 3 US cents.

## Limits you should know

- **Approval is the author's, in bulk.** The project's author approved rules on the review page
  one page at a time, leaving out rules the second model flagged as wrong. It is a publication
  step, recorded with a name and a time, not an independent check of accuracy. A rule extracted
  later must be approved before the site uses it.
- **A real quote can still be applied to the wrong visit.** The engine matches a rule to a visit
  by payer, profession, modality, service and drug schedule. The visit form does not ask about
  the setting (an outpatient hospital, a clinic), so a rule written for one setting can be
  applied to a visit in another. An independent review found such a case in Connecticut.
- **Some law could not be read.** Sites that forbid automated fetching are not fetched, and
  some cited links are dead or unreachable. Across all states, 191 entries cite only law on a
  site that forbids fetching and 713 cite law that could not be fetched.
- **State rules rarely state a start date.** TeleCompass can say what the law as fetched says.
  A change is dated by the copy of the page that first showed it, so it is only as precise as
  the gap between two copies.
- **The monthly schedule runs on this machine for now.** It is written and tested, but not yet
  running on a server.

## How it is built

```
CCHP state page ──> entries with their cited sources
                         │
        fetch the cited law (robots.txt obeyed, one request at a time)
                         │
        model reads law into rules ──> code checks every quote ──> second model reviews
                         │
        rules engine (plain Python) + a visit + a date ──> answer with quotes

monthly: new copy ──> diff ──> agent proposes ──> a person approves ──> live rules ──> dbt checks
```

- **Python 3.11+**, FastAPI, PostgreSQL. The package is in [`telecompass/`](telecompass/).
- **Two databases, no paid plan.** The full working copy (pages, law text, model calls) lives in
  a local PostgreSQL. `publish` sends the live site a slim copy without the raw pages and law
  text, so the hosted free database stays small.
- **Batch extraction.** Law is read through OpenAI's Batch API at half price, under per-state
  caps and a total cap enforced in code.
- **LangGraph** runs the change agent and its pause for a person; **dbt** builds the lineage
  tables and data tests; **Dagster** schedules the month.
- **OpenAI models** read law into rules and review them. Every model call is counted in the
  database, capped per run, and traced in Langfuse.
- **Site**: Next.js, Tailwind, Anime.js and a small three.js compass in [`web/`](web/), tested
  end to end with Playwright.
- **Decisions** that shaped the project, with what was considered and why, are in
  [`docs/DECISIONS.md`](docs/DECISIONS.md). The plan is in [`docs/PLAN.md`](docs/PLAN.md).

## Run it yourself

You need Python 3.11+, [uv](https://docs.astral.sh/uv/), Docker and Node 20+.

```
docker compose up -d --wait        # a local PostgreSQL, no password, this machine only
cp .env.example .env               # then fill in the keys you have
uv run --extra dev pytest          # the tests need Docker running
```

The pipeline for a state, step by step:

```
uv run python -m telecompass fetch florida      # the CCHP page, once
uv run python -m telecompass parse florida
uv run python -m telecompass sources florida    # the law it cites, where sites allow
uv run python -m telecompass extract florida    # needs OpenAI and Langfuse keys
uv run python -m telecompass review florida
uv run python -m telecompass grade florida      # writes evals/results/
uv run python -m telecompass preflight --demo
```

Many states at once, at half price through the Batch API, then the numbers and the live copy:

```
uv run python -m telecompass sources all --workers 8           # every state's cited law
uv run python -m telecompass extract-batch submit all --total-cap 20
uv run python -m telecompass extract-batch collect             # again until all are back
uv run python -m telecompass review all
make evals                                     # or: uv run python -m telecompass evals
uv run python -m telecompass approve           # a person approves, at http://127.0.0.1:8766
uv run python -m telecompass publish           # send the slim copy to the live database
```

Change over time (run monthly by a Dagster schedule, or by hand):

```
uv run python -m telecompass wayback florida --at 20260521160700   # an older copy, from the Internet Archive
uv run python -m telecompass diff florida       # what changed between the last two copies
uv run python -m telecompass sources florida --refresh   # has the cited law itself changed?
uv run python -m telecompass changes florida    # the agent proposes rule changes, then waits
uv run python -m telecompass approve            # review page: approve proposals at /changes
uv run python -m telecompass dbt build          # lineage tables and data tests
uv run --extra pipeline dagster dev -m telecompass.orchestration   # the monthly schedule
```

The API and the site, locally:

```
uv run uvicorn telecompass.api:production_app --factory --port 8000
cd web && npm install && npm run dev            # http://localhost:3000
```

The site's end-to-end tests (desktop and phone, with an accessibility scan):

```
cd web && npx playwright install chromium && npm run e2e
```

## Credit

TeleCompass began as a telehealth policy search and question-answering app built by
Sanjana K M and Aditya Kanbargi. This repository is a rebuild of that project by
Aditya Kanbargi around a different idea: deciding one visit, with the law quoted. The original
app is in the git history.

Policy index: the [Center for Connected Health Policy](https://www.cchpca.org/). TeleCompass
uses CCHP's pages as a map to the law and does not republish them.
