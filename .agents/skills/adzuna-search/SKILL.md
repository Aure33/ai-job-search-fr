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
enabled: true  # tested 2026-09-04: 173 offres réelles sur "développeur" à Bordeaux, salaryPredicted vérifié sur données FR (jamais déclenché, marché fr) et GB (déclenché, logique correcte), 54/78 entreprises absentes des 3 autres sources actives.
allowed-tools: Bash(bun run .agents/skills/adzuna-search/cli/src/cli.ts *)
---

# Adzuna Search Skill

Official public API, documented at <https://developer.adzuna.com/>. Aggregates a
large number of French job sites, which makes it a useful second opinion on top
of France Travail.

## ✅ Tested live 2026-09-04 — enabled

Ships enabled. It was written against Adzuna's documented API and shipped
disabled until a key existed to actually call it with; that call has now
happened, on real Bordeaux data, and both open questions from before enabling
it are answered below.

### What was verified

**Query:** `développeur`, Bordeaux, 173 offers (`meta.total`), 9 pages fetched.

**1. Does `salaryPredicted` ever reach the salary floor as if it were real?**
There is no salary-floor filter in this CLI at all — `adzuna-search` has no
`--min-salary` flag (unlike `apec-search`), so the concern does not arise
inside this client; the label exists for whoever consumes the output (a
human, or `/rank`) to make that call themselves. Separately: **0 of ~350
sampled French offers** (this query plus `vendeur`, `comptable`, `infirmier`,
`chauffeur`) ever carried `salary_is_predicted: 1` — Adzuna's salary
prediction does not appear to fire on the French market through this
endpoint, verified market. The field and the parsing logic are real and
correct: a UK sanity check (`developer`, London) returned **19 of 50**
predicted, correctly labelled `(estimation Adzuna)` with `salaryPredicted:
true`. So the logic is proven against live data; it simply has nothing to
prove itself against yet in France, and if Adzuna ever turns prediction on
for `fr`, the code already handles it.

**2. Does it actually add anything over France Travail, freehire and APEC?**
Yes, substantially — see the measurement below.

### Adzuna's unique contribution, measured against the three other active sources

Same query (`développeur`, Bordeaux) run simultaneously against
`francetravail-search` (40 offers), `apec-search` (100 sampled) and
`freehire-search` (89 offers), companies normalised with `tools/dedup.py`:

| | France Travail | Adzuna | APEC | freehire |
|---|---|---|---|---|
| Companies (this query) | 19 | 78 | 43 | 33 |

- **Exact-posting duplicates** (`tools/dedup.py`'s `same_posting`, i.e. the same
  republished listing) against the other three combined: **19 of 173** (11%) —
  mostly the same agencies (Audensiel, NextGen RH, Nexton) posting through
  multiple boards Adzuna also indexes.
- **Companies present nowhere else:** **54 of 78** (69%).
- **Net:** 154 of 173 offers (89%) are not an exact duplicate of anything
  France Travail, APEC or freehire returned on the same query. This is a much
  larger unique contribution than freehire's (1 shared company out of 25,
  measured 2026-09-02) — Adzuna earns its slot on volume alone, aggregator
  overlap notwithstanding.

### Activating it again on a different fork

1. Create a free account: **<https://developer.adzuna.com/signup>**. Registration
   is instant and nothing special needs ticking; the `app_id` and `app_key`
   appear in the dashboard immediately afterwards.
2. Add them to the repo's `.env` (gitignored — Bun loads it when the CLI is run
   from the repo root):

   ```bash
   export ADZUNA_APP_ID="..."
   export ADZUNA_APP_KEY="..."
   ```

3. Run the test query below and check that real postings come back for your market.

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
