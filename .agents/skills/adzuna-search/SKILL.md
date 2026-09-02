---
name: adzuna-search
version: 1.0.0
description: >
  Use this skill to search job openings through Adzuna's official public API,
  which aggregates a large number of French job sites. Covers France and ~20
  other markets. Requires a free API key. Trigger phrases (EN): Adzuna, search
  aggregated job listings, jobs across job boards. Déclencheurs (FR) : Adzuna,
  offres agrégées, recherche multi-sites, offres d'emploi France.
context: fork
enabled: false  # NOT YET TESTED - see "Activating it" below. Set to true after the first real call.
allowed-tools: Bash(bun run .agents/skills/adzuna-search/cli/src/cli.ts *)
---

# Adzuna Search Skill

Official public API, documented at <https://developer.adzuna.com/>. Aggregates a
large number of French job sites, which makes it a useful second opinion on top
of France Travail.

## ⚠️ Ships DISABLED — it has never been called

`enabled: false` in the frontmatter above, so `/scrape` skips it.

**This is not a defect, it is honesty.** The skill was written against Adzuna's
documented API but **no request has ever been made**, because there was no key
when it was built. Its parsing, its flag contract and its credential handling are
tested; its behaviour against the real service is not.

Claiming a source works when it has not been called is the failure mode this
label exists to prevent.

### Activating it

1. Create a free account: **<https://developer.adzuna.com/signup>**. Registration
   is instant and nothing special needs ticking; the `app_id` and `app_key`
   appear in the dashboard immediately afterwards.
2. Add them to the repo's `.env` (gitignored — Bun loads it when the CLI is run
   from the repo root):

   ```bash
   export ADZUNA_APP_ID="..."
   export ADZUNA_APP_KEY="..."
   ```

3. Run the test query below and check that real Bordeaux postings come back.
4. **Only then** set `enabled: true` in this file's frontmatter.

**Also worth doing at step 3:** measure how much Adzuna actually adds. It is an
aggregator, so it is the source most likely to return postings France Travail
already has. Compare the companies it returns against a France Travail search on
the same query — that measurement is what says whether it earns its slot, and
volume alone does not.

## Commands

```bash
bun run .agents/skills/adzuna-search/cli/src/cli.ts search [flags]
bun run .agents/skills/adzuna-search/cli/src/cli.ts detail <id|url> [--format json|plain]
```

### Search flags

- `--query <text>` / `-q` — keywords (`what`).
- `--location <text>` / `-l` — **free-text place**, e.g. `"Bordeaux"`. Unlike
  `francetravail-search`, this is **not** an INSEE code.
- `--distance <km>` — radius around `--location`. Ignored without one, so the CLI
  does not send it.
- `--contract <type>` — `cdi`/`permanent` or `cdd`/`contract`.
- `--jobage <days>` — `max_days_old`.
- `--page <n>` — 1-indexed. Adzuna puts the page in the URL path.
- `--limit <n>` / `-n` — default 25, **max 50** (Adzuna's per-page ceiling).
- `--country <code>` — two-letter code, default `fr`.
- `--format json|table|plain` — default `json`.

## ⚠️ Adzuna invents salaries

**When a posting states no salary, Adzuna predicts one** and flags it with
`salary_is_predicted`. This CLI surfaces that:

- `salaire` is suffixed **`(estimation Adzuna)`** when the figure is predicted;
- `salaryPredicted` is a boolean on every result.

**Never feed a predicted salary into the 33 000 € floor as if the employer had
stated it.** It is a model output. Filtering a real posting out on an invented
number is exactly the kind of silent, confident error this repo's checks exist to
catch — and it is the single most dangerous field in this API.

## Output contract

```json
{
  "meta": { "count": 25, "page": 1, "total": 431 },
  "results": [
    {
      "id": "4812345678",
      "title": "Développeur Full Stack",
      "company": "ACME",
      "location": "Bordeaux, Gironde",
      "date": "2026-09-01T08:00:00Z",
      "url": "https://www.adzuna.fr/details/4812345678",
      "contractType": "permanent",
      "contractTime": "full_time",
      "salaire": "38 000 - 45 000 €",
      "salaryPredicted": false,
      "category": "IT Jobs"
    }
  ]
}
```

`url` is never null. `detail` adds `description`.

## The request URL is itself a secret

Adzuna passes credentials as **query parameters**, so the full request URL
contains the key. Every error path that could echo a URL runs it through
`redact()` first, replacing both values with `<redacted>`. Do not add a log line,
an error message or a debug print that emits a raw URL.

## Rate limiting

Free tier: documented only as "hundreds of calls per day", with no published
per-second rate. Unknown quota, so the same treatment as France Travail: one
queue, strictly sequential calls, 400 ms floor, exponential backoff with jitter
on 429/5xx honouring `Retry-After`.

## `detail` is a search, not a lookup

**Adzuna exposes no lookup-by-id endpoint** — the API is search-only. `detail`
therefore searches for the id and returns the matching result, which works
because search responses already carry the full description. A posting that has
expired since it was seen returns `NOT_FOUND` with that explanation.

## Test query (used by `/scrape health`, once enabled)

```bash
bun run .agents/skills/adzuna-search/cli/src/cli.ts search \
  -q "développeur" -l "Bordeaux" --jobage 7 --limit 5 --format table
```

Without credentials this exits `1` with `MISSING_CREDENTIALS` on stderr, naming
both variables and linking the signup page — which is the correct behaviour for a
skill in its shipped state.
