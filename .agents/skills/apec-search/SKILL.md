---
name: apec-search
version: 1.0.0
description: >
  Use this skill whenever the user wants to search French executive-level
  ("cadre") job listings — engineering, management, consulting and other
  qualified roles — through the APEC, the French association for executive
  employment. Its distinguishing feature is that the SALARY is present in the
  search results themselves, so a salary floor can be applied before opening a
  single posting. Locations are given as département codes (Gironde = 33).
  Trigger phrases (EN): executive jobs in France, cadre jobs, APEC, French jobs
  with salary, filter French jobs by salary. Déclencheurs (FR) : offres cadres,
  emploi cadre, APEC, offres avec salaire, filtrer par salaire, postes cadres à
  Bordeaux.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/apec-search/cli/src/cli.ts *)
---

# APEC Search Skill

Search live executive-level ("cadre") job listings through the **APEC's own
search backend** — the JSON endpoint `apec.fr`'s search page calls. No
credentials, no API key, zero runtime dependencies.

## ⚠️ Personal use only

This uses an **undocumented internal endpoint**. The APEC does not forbid
automated access — it also does not grant it. So the regime is the same as
`linkedin-search`:

- **Keep the volume low.** The client caps a page at 100 offers and pagination
  at 200, and waits a full second between calls. Those ceilings are deliberately
  tighter than `francetravail-search`, which runs against an official API under
  a published reuse licence with credentials the user owns. **Do not raise
  them.**
- **Never redistribute posting content.** The one restriction the APEC's legal
  notice does state is on "représentation, reproduction ou diffusion" of the
  site — a republication clause. Reading offers for your own job search is
  consultation; republishing their text is not.
- **No commercial use, no bulk collection.** Run it on your own responsibility.

### What was actually checked, and when

Both checked **2026-09-03**, and worth re-checking if the APEC changes its
terms:

| Source | URL | Finding |
|---|---|---|
| `robots.txt` | <https://www.apec.fr/robots.txt> | `User-agent: *` and **zero** `Disallow` lines. Lists sitemaps only, including `sitemap_offres_search_engine.xml.gz` — the offers are meant to be crawled. |
| Legal notice | <https://corporate.apec.fr/home/informations-legales-et-conditio.html> | "Informations légales et conditions générales d'utilisation du site". **No clause** on automated access, robots, crawling, extraction, database producer rights, or strictly-personal use. The sole restriction covers reproduction and dissemination of the site — republication, not consultation. |

The reasoning is recorded in `docs/sources-emploi.md` with the same dates, so it
can be re-verified rather than taken on trust.

## Why this source exists: the salary is in the search results

This is the **only** installed source that carries a salary in the result list,
so a floor can be applied **before opening a posting**. France Travail leaves
salary empty on most offers.

The figure is the **employer's own declaration, never an estimate**. Every
result therefore carries `salaryEstimated: false` explicitly — not omitted,
because a consumer must be able to tell "not an estimate" from "flag missing".
Contrast `adzuna-search`, which serves **model-predicted** salaries in the same
fields as real ones.

`salaryMin` / `salaryMax` are parsed from the APEC's text:

| APEC text | `salaryMin` | `salaryMax` |
|---|---|---|
| `31 - 41 k€ brut annuel` | 31000 | 41000 |
| `A partir de 33 k€ brut annuel` | 33000 | **null** |
| `Jusqu'à 45 k€ brut annuel` | **null** | 45000 |
| `45 k€ brut annuel` | 45000 | 45000 |
| `A négocier` | null | null |

The nulls matter. `--min-salary` drops an offer **only** when its stated maximum
is below the floor. An offer with no stated salary, or one open-ended upwards,
is **kept**: a missing figure is not a low one, and silently discarding every
"A négocier" posting would hide a large slice of the market while looking like a
filter doing its job.

## When to use this skill

- The user wants **cadre / qualified** roles in France — the segment France
  Travail covers least well.
- The user wants to **filter by salary before reading postings**.
- Complementary to `francetravail-search`, not a replacement: run both and let
  `/scrape` deduplicate.

## Usage

```bash
bun run .agents/skills/apec-search/cli/src/cli.ts search \
  -q "développeur" -d 33 --contract cdi --format table

bun run .agents/skills/apec-search/cli/src/cli.ts search \
  -q "développeur web" -d 33 --min-salary 33000 --limit 20
```

| Flag | Meaning |
|---|---|
| `--query`, `-q` | Keywords. |
| `--departement`, `-d` | Département code, e.g. `33` for Gironde. |
| `--contract` | `cdi` \| `cdd`, comma-separated. **Strict allowlist** — see below. |
| `--min-salary` | Annual gross floor in euros, e.g. `33000`. |
| `--page` / `--limit`, `-n` | Pagination. Default 25, max 100. |
| `--sort` | `date` (default) \| `pertinence`. |
| `--format` | `json` (default) \| `table` \| `plain`. |

### `--contract` is an allowlist, and that is load-bearing

Measured 2026-09-03 on `motsCles=développeur, lieux=["33"]`:

| Filter | `totalCount` |
|---|---|
| none | 102 |
| `101888` | 100 — every result with `contractDuration: 0` ⇒ **CDI** |
| `101887` | 2 — durations of 7 and 12 months ⇒ **CDD** |
| `999999` | **102** — an unknown code is **ignored** |

That last row is why the CLI refuses an unrecognised contract name instead of
forwarding it. A junk code does not error: it returns the **unfiltered** set, so
`--contract cdi` mistyped would hand back CDDs while looking like it worked.

The CDI/CDD labels are **inferred** from `contractDuration`, not read from a
published referential — the APEC exposes none without an account. The inference
is strong (100/100 and 2/2) but it is an inference, and it is recorded as one.

## There is no `detail` command

`GET /cms/webservices/offre/<id>` answers **401**: the full posting text sits
behind an APEC account. The public offer page is an Angular shell (12 KB, no
JSON-LD, no body text), so it cannot be read either. **This repo does not work
around authentication walls**, so:

- `descriptionExcerpt` carries the excerpt the APEC itself publishes, with
  `descriptionTruncated: true` on every result.
- `url` is always the public offer page. Open it to read the full posting.
- `detail` exits `1` with `DETAIL_UNSUPPORTED` and explains why, rather than
  dressing an excerpt up as a full posting.

**Consequence for `/apply`:** an APEC posting cannot be drafted against from the
CLI alone. Open the URL and paste the text, or apply from a source that serves
the full description.

## Output contract

`search` prints one JSON object on stdout:

```json
{
  "source": "apec",
  "count": 20,
  "totalAvailable": 100,
  "filteredOutBySalary": 0,
  "results": [ … ]
}
```

`totalAvailable` is the APEC's own total **before** the client-side salary
floor, and `filteredOutBySalary` says how much the floor removed — reporting the
post-filter count as the total would hide the size of the cut.

Each result: `id`, `title`, `company`, `location`, `date`, `url` (**never
null**), `contractType`, `contractDurationMonths`, `salary`, `salaryMin`,
`salaryMax`, `salaryEstimated`, `descriptionExcerpt`, `descriptionTruncated`,
`confidential`. Missing values are `null`, never absent.

Errors go to **stderr** as `{"error": "...", "code": "..."}` with exit `1`.
Codes: `UNKNOWN_FLAG`, `BAD_ARG`, `BAD_CMD`, `DETAIL_UNSUPPORTED`,
`RANGE_TOO_FAR`, `HTTP_ERROR`, `BAD_RESPONSE`, `NETWORK_ERROR`,
`INTERNAL_ERROR`.

## Known limits

- **Keyword matching is loose.** `développeur` returns sales roles whose text
  contains "un véritable développeur dans l'âme". Filter on the title, or expect
  noise.
- **Cadre-only.** `typeClient` is pinned to `CADRE`; non-executive roles are out
  of scope by design.
- **Département granularity**, not commune: there is no radius filter, so a
  Gironde search covers the whole département.
