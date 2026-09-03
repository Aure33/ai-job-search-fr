---
name: ats-careers-search
version: 1.0.0
description: >
  Use this skill to search job openings published directly on companies' own
  careers pages, through the public job-board APIs of the ATS platforms that
  power them (Greenhouse, Lever). This is the least crowded channel: postings
  appear here before they reach any aggregator. The company list is
  user-configured. Trigger phrases (EN): company careers page, jobs at
  <company>, careers page openings, Greenhouse board, Lever board, direct
  employer jobs. Déclencheurs (FR) : page carrières, offres chez <entreprise>,
  recrutement direct entreprise, offres non publiées sur les agrégateurs.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/ats-careers-search/cli/src/cli.ts *)
---

# ATS Careers Search Skill

Searches the **public job-board APIs** that companies' own careers pages call to
render themselves. No key, no scraping, no authentication bypass: these are
documented board endpoints serving already-public listings.

**Why this source matters.** A posting appears on the employer's careers page
before it reaches France Travail, LinkedIn or any aggregator, and far fewer
candidates look there. It is the least crowded channel in this toolchain.

## ⚠️ Ships with an EMPTY company list

**This skill searches nothing until you configure it**, and that is deliberate:
the mechanism is trivial, the curation is not. Which employers to watch is your
call, not the tool's.

`search` on an empty list exits **0** and says so, rather than reporting "0
results" as if a search had happened.

### Configuring it

Create `cli/boards.json` (gitignored — a personal target list must never reach a
public repo):

```json
[
  { "platform": "greenhouse", "board": "doctolib", "name": "Doctolib" },
  { "platform": "lever",      "board": "swile",    "name": "Swile"    }
]
```

- `platform` — `greenhouse` or `lever`. Anything else is rejected.
- `board` — the identifier in the careers-page URL. For
  `https://job-boards.greenhouse.io/doctolib/jobs/123` it is `doctolib`; for
  `https://jobs.lever.co/swile/abc` it is `swile`.
- `name` — optional display name; falls back to the board id.

**How to find a company's board:** open its careers page and look at the URL of
a posting. `job-boards.greenhouse.io/<board>` or `jobs.lever.co/<board>` tells
you both the platform and the id. If the URL is on the company's own domain,
view the page source and look for those hostnames in the embed.

> **The examples above are technical examples, not recommendations.** Doctolib
> and Swile are Paris companies used to verify the endpoints; at the time of
> writing **neither had a Bordeaux opening**. Reconnaissance found no Bordeaux
> tech company on a board it could verify — identifying your targets is the
> first real step, and it is the step that determines whether this source is
> worth anything to you.

## Commands

```bash
bun run .agents/skills/ats-careers-search/cli/src/cli.ts search [flags]
bun run .agents/skills/ats-careers-search/cli/src/cli.ts detail <plateforme:board:id | url>
bun run .agents/skills/ats-careers-search/cli/src/cli.ts boards
```

### Search flags

- `--query <text>` / `-q` — keywords, **comma-separated = AND**.
- `--location <text>` / `-l` — location filter, **comma-separated = OR**
  (`"Bordeaux,Remote"`).
- `--jobage <days>` — posted within N days. **A posting with no date is
  excluded**, not assumed recent.
- `--page <n>` — 1-indexed. Default 1.
- `--limit <n>` / `-n` — results per page. Default 25.
- `--format json|table|plain` — default `json`.
- `--boards <path>` — alternative config file.

**All filtering is client-side**, because neither platform offers server-side
search: a board API returns that company's whole list. This is fine at board
scale (tens of postings), and it is why `--query` matches the title, team and
location rather than a full-text index.

## Output contract

Identical in shape to the other portal skills:

```json
{
  "meta": { "count": 6, "page": 1, "total": 18, "boards": 2, "configured": true },
  "results": [
    {
      "id": "7583949003",
      "title": "Senior Data Ops engineer (x/f/m)",
      "company": "Doctolib",
      "location": "Paris, Paris, France",
      "date": "2026-08-25T10:00:00Z",
      "url": "https://job-boards.greenhouse.io/doctolib/jobs/7583949003",
      "contractType": "Unlimited Contract",
      "team": "Engineering",
      "platform": "greenhouse",
      "board": "doctolib"
    }
  ]
}
```

`url` is never null. `detail` adds `description` and `applyUrl`.

**A board that fails does not kill the run.** Its error goes to stderr with code
`BOARD_UNAVAILABLE` and the other boards still return — but it *is* reported,
because a silently skipped board looks exactly like a company with no openings.

## Rate limiting

**Lever's `robots.txt` publishes `Crawl-delay: 1`.** That is honoured literally:
at most one Lever request per second. Greenhouse publishes no crawl-delay and
gets a self-imposed 300 ms floor. The limiter is **per platform**, and boards are
fetched sequentially so a ten-company list cannot burst.

Exponential backoff with jitter on 429/5xx, honouring `Retry-After`.

## Why Ashby is not supported

Ashby's board API works and returns clean data — I verified it. It is excluded
anyway: `jobs.ashbyhq.com/robots.txt` contains `Disallow: /api/`, and the
endpoint lives under `/api/`. Teamtailor, Recruitee and Workable could not be
verified without a real board id; their endpoint shapes are documented in
`url-reference.md` for later.

## Test query (used by `/scrape health`)

```bash
bun run .agents/skills/ats-careers-search/cli/src/cli.ts boards
```

With an empty list this returns `{"count": 0, "boards": []}` and exit 0 — a
healthy, unconfigured skill. Once configured, use:

```bash
bun run .agents/skills/ats-careers-search/cli/src/cli.ts search --limit 3 --format json
```
