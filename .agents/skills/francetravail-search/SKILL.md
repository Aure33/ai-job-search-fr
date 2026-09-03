---
name: francetravail-search
version: 1.0.0
description: >
  Use this skill whenever the user wants to search for jobs in France, find
  French job listings, or look up a specific French job posting — via France
  Travail's official "Offres d'emploi v2" API (the former Pôle emploi). Covers
  open positions, vacancies and hiring across every sector. Locations are given
  as INSEE commune codes (Bordeaux = 33063) or département codes (Gironde = 33).
  Trigger phrases (EN): find a job in France, French job search, search French
  job listings, jobs in Bordeaux, France Travail, Pole emploi, look up this
  French job posting. Déclencheurs (FR) : chercher un emploi, recherche
  d'emploi, offres d'emploi, trouver un poste, offres à Bordeaux, France
  Travail, Pôle emploi, annonces d'emploi, postes ouverts, recrutement,
  consulter cette offre.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/francetravail-search/cli/src/cli.ts *)
---

# France Travail Search Skill

Search live job listings through **France Travail's official "Offres d'emploi v2"
API** — the public, free, real-time API documented at
<https://francetravail.io/data/api/offres-emploi>.

This is an API client, not a scraper. It uses documented endpoints with
credentials the user owns, under France Travail's own reuse licence. Nothing
here parses a web page or works around an authentication wall.

## Credentials (required)

The API needs OAuth2 `client_credentials`. Create a free account on
<https://francetravail.io>, create an application, associate the **« Offres
d'emploi v2 »** API with it, then export the two variables:

```bash
export FRANCETRAVAIL_CLIENT_ID="..."
export FRANCETRAVAIL_CLIENT_SECRET="..."
```

Credentials are read **only** from the environment — never from a flag, because
flags leak into shell history and process listings. With either variable unset
the CLI exits `1` with `{"error": "...", "code": "MISSING_CREDENTIALS"}` on
stderr, naming both variables. It never falls back to an unauthenticated
request.

The access token (~25 min) is cached outside the repository, in
`$XDG_CACHE_HOME/francetravail-search/` (or `~/.cache/...`), mode `0600`, keyed
by a hash of the client id. Nothing secret is ever written inside the repo.

> **Lance la CLI depuis la racine du repo** — Bun charge `.env` depuis le cwd :
> depuis `/tmp` (ou ailleurs) les variables manquent et la CLI échoue en
> `MISSING_CREDENTIALS`, même avec un `.env` valide à la racine.

## Commands

```bash
bun run .agents/skills/francetravail-search/cli/src/cli.ts search [flags]
bun run .agents/skills/francetravail-search/cli/src/cli.ts detail <id|url> [--format json|plain]
```

### Search flags

- `--query <text>` / `-q <text>` — keywords, **comma-separated = AND**. At most
  7 terms, each 2–99 characters. Note this searches the ROME code and label,
  skill labels, training-domain labels and licence labels as well as the job
  title, so broad terms return more noise than you would expect.
- `--location <insee>` / `-l <insee>` — **INSEE commune code**, not a city name.
  Bordeaux is `33063`. A city name is rejected with an explanatory error.
- `--distance <km>` — radius around `--location`. This CLI defaults to **30**;
  the API's own default is 10, which quietly under-searches a normal commute.
  `--distance 0` means that commune only. The engine actually returns offers up
  to **+30 % beyond** the requested radius.
- `--departement <n>` / `-d <n>` — département code (Gironde = `33`), as an
  alternative to commune + distance. `--distance` is ignored without a commune,
  so the CLI does not send it.
- `--contract <codes>` — `typeContrat`, e.g. `CDI` or `CDI,CDD`.
- `--rome <codes>` — ROME codes. **Empty by default, deliberately** — see below.
- `--jobage <days>` — posted within N days. Filtered **exactly, server-side**.
- `--page <n>` — 1-indexed. Default 1.
- `--limit <n>` / `-n <n>` — results per page. Default 25, **max 150** (the API's
  own per-request ceiling).
- `--sort <0|1|2>` — 0 relevance, **1 creation date descending (default)**,
  2 distance.
- `--format json|table|plain` — default `json`.

### Why `--rome` is empty by default

Filtering on ROME codes looks like precision and behaves like a silent filter.
Small and mid-size French employers classify their postings inconsistently, so a
ROME filter drops relevant offers without ever reporting that it did. Target
with `--query` instead and let `/rank` remove the noise — a visible false
positive is cheaper than an invisible false negative.

Verified ROME 4.0 codes, if you ever do need them: `M1805` = **Développeur /
Développeuse informatique** (the label "Études et développement informatique" is
ROME 3 and no longer current), `M1811` = Data engineer, `M1806` = Consultant
fonctionnel SI, `M1803` = DSI. There is **no dedicated QA/test ROME code** in the
M18xx family.

### Output fields that are never filters

`experienceExige` (D/S/E), `experienceLibelle`, `tempsPlein` and `salaire` are
returned on every result but are **never** sent as filters. Filtering on
experience would hide postings asking for "2 years" from a candidate whose
apprenticeship covers them; filtering on salary hides every posting that omits
it. Both belong to `/rank`'s judgement, not to the query.

`natureContrat` and `inclureLimitrophes` are not exposed at all — the first
because the API combines it with `typeContrat` using **OR**, not AND (so pairing
them widens the search instead of narrowing it), the second because Bordeaux sits
far from the Gironde border.

## Output contract

`search --format json` emits:

```json
{
  "meta": { "count": 25, "page": 1, "total": 1234 },
  "results": [
    {
      "id": "196MVXR",
      "title": "Développeur web F/H",
      "company": "ACME SAS",
      "location": "33 - BORDEAUX",
      "date": "2026-08-28T09:12:00.000Z",
      "url": "https://candidat.francetravail.fr/offres/recherche/detail/196MVXR",
      "contractType": "Contrat à durée indéterminée",
      "experienceExige": "S",
      "experienceLibelle": "2 An(s)",
      "tempsPlein": true,
      "salaire": "Annuel de 38000.0 Euros à 45000.0 Euros sur 12 mois",
      "alternance": false,
      "romeCode": "M1805",
      "romeLibelle": "Développeur / Développeuse informatique"
    }
  ]
}
```

Every key is always present; a missing value is `null`, never an absent key —
**except `url`, which is never null**. `origineOffre.urlOrigine` is used when the
API supplies it, otherwise the CLI falls back to
`https://candidat.francetravail.fr/offres/recherche/detail/{id}`. `/apply` and
`/rank` both fetch this field, so a null there would break the chain downstream.

`detail` adds `description`, `dateActualisation`, `dureeTravailLibelle`,
`secteurActiviteLibelle`, `qualificationLibelle`, `nombrePostes`, `accessibleTH`,
`langues`, `competences`, `applyUrl`, `companyDescription` and `companyUrl`.
`langues` is what the job-scraper's Language Gate should read.

Errors go to **stderr only**, as `{"error": "...", "code": "..."}` with exit
code `1`. stdout stays clean so it can always be piped into a JSON parser.

## Examples

```bash
# Recent web-developer postings around Bordeaux, as a table
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur web" -l 33063 --jobage 7 --limit 10 --format table

# Permanent QA automation roles within 30 km of Bordeaux, last fortnight
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "QA automation" -l 33063 --distance 30 --contract CDI --jobage 14

# Whole Gironde département
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "data engineer" -d 33 --contract CDI --format plain

# Full detail of one offer (accepts an id or a posting URL)
bun run .agents/skills/francetravail-search/cli/src/cli.ts detail 196MVXR --format plain
```

## Test query (used by `/scrape health`)

```bash
bun run .agents/skills/francetravail-search/cli/src/cli.ts search \
  -q "développeur" -l 33063 --jobage 7 --limit 3 --format json
```

## Rate limiting

The quota observed on this repo owner's francetravail.io application is
**10 calls/second** — a per-application setting, not an API constant (the
technical sheet only says `nombreAppelMax: 100`, with no unit). Every request
goes through a single queue: calls run strictly one after another with a 250 ms
floor (4 calls/s, under half the allowance), never in parallel, on top of
exponential backoff with jitter on 429/5xx (max 6 retries, honouring
`Retry-After`). The remaining margin is deliberate — an hourly or daily quota
may exist that neither the docs nor the response headers expose. Keep `--limit`
modest and do not fan out parallel searches.

Pagination is capped at **300 results per query** even though the API allows
3150 — reading 3000 offers is a crawl, not a job search. Refine the query
instead; a page beyond that window is refused with `RANGE_TOO_LARGE`.

See `url-reference.md` for the full endpoint and parameter reference, including
the documented quirks (200 vs 206, 204, `Content-Range`).
