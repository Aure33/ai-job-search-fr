# France Travail — "Offres d'emploi v2" API reference

Endpoint, parameter and quirk reference for `francetravail-search`.

**This file contains no secrets and must never contain any.** Credentials live
only in the environment (`FRANCETRAVAIL_CLIENT_ID`,
`FRANCETRAVAIL_CLIENT_SECRET`); the cached token lives outside the repository.

**Source and date.** Verified 2026-09-02 against the official technical sheet
**v24.0, last modified 2026-03-20**. The documentation portal
(<https://francetravail.io/data/api/offres-emploi>) is an Angular SPA that a
plain fetch cannot render; the underlying content is served by the portal's CMS
API at `https://francetravail.io/api-peio/v2/pages/page?slug=data/api/offres-emploi`,
which is what was read. Endpoints below were additionally probed live.

---

## Authentication

OAuth2 `client_credentials` against the partner authentication server.

```http
POST https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=<id>
&client_secret=<secret>
&scope=api_offresdemploiv2 o2dsoffre
```

- **`realm` is validated server-side and is not optional in practice.** A wrong
  value answers `{"code":400,"reason":"Bad Request","message":"Invalid realm"}`.
  Verified live. The encoded form `%2Fpartenaire` and the literal `/partenaire`
  both work; the encoded form is what the official example uses.
- **Both scopes are required**, space-separated, exactly
  `api_offresdemploiv2 o2dsoffre`.
- Response: `{"scope": "...", "expires_in": 1499, "token_type": "Bearer",
  "access_token": "..."}` — so the token lives **1499 s ≈ 25 min**.
- Bad credentials answer `400` with
  `{"error":"invalid_client","error_description":"Client authentication failed"}`.

**Token caching.** `auth.ts` caches the token in
`$FRANCETRAVAIL_TOKEN_CACHE_DIR` → `$XDG_CACHE_HOME` → `~/.cache`, under
`francetravail-search/token-<sha256(client_id)[0:16]>.json`, written mode `0600`.
Always outside the repo. Refreshed 60 s before expiry, and invalidated on a 401
so the next call re-authenticates exactly once.

---

## Endpoints

All require `Authorization: Bearer <token>`.

| Purpose | Method and URL |
|---|---|
| Search | `GET https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search` |
| Detail | `GET https://api.francetravail.io/partenaire/offresdemploi/v2/offres/{offerId}` |
| Reference data | `GET https://api.francetravail.io/partenaire/offresdemploi/v2/referentiel/{codeReferentiel}` |

Without a token, both search and detail answer `401` with `WWW-Authenticate: Bearer`.

The **referentiel** resource is the authoritative source for ROME codes, contract
types, sectors and so on. Prefer it over hard-coded lists when a mapping needs to
be built. It is not currently wired into the CLI.

---

## Status codes — the quirks that matter

| Code | Meaning |
|---|---|
| `200` | Success, **and the whole result set fitted in one response** |
| `206` | Success, partial content — the total exceeds what one request returns, or exceeds 150 |
| `204` | No content. Documented for **detail** (id matches no offer); treated as zero results for search too |
| `400` | Bad request. With `Accept-Range: 150` when the requested `range` was too wide |
| `401` | Missing/expired token |

**`206` is not "the pagination code".** A small result set returns `200`. A
client that only accepts `206` breaks on every narrow query — this is the single
easiest thing to get wrong here.

**`Content-Range: offres p-d/t`** carries the real total: `p` first index, `d`
last index, `t` total matches. Absent on a `200` that held everything, in which
case the total is simply the number of results returned.

`Accept-Range: n` reports the maximum offers one request can return (currently
`150`).

---

## Search parameters

The API exposes 40 parameters. Those the CLI uses:

| Parameter | Cardinality | Notes |
|---|---|---|
| `motsCles` | 0..7 | Comma-separated, **AND** between terms. Each term 2–99 characters. Matches the job title **and** the ROME code, ROME label, skill labels, training-domain labels and licence labels — broader than it looks |
| `commune` | 0..5 | INSEE commune code. Bordeaux = `33063` |
| `distance` | 0..1 | Radius in km. **API default is 10**; the CLI sends 30. `0` = that commune only. The engine returns matches up to **+30 % beyond** the requested radius |
| `departement` | 0..5 | INSEE département code. Gironde = `33` |
| `typeContrat` | 0..10 | e.g. `CDI`, `CDI,CDD` |
| `minCreationDate` / `maxCreationDate` | 0..1 | ISO-8601 `YYYY-MM-DDTHH:MM:SSZ`, **required as a pair**. Note `toISOString()` emits milliseconds, which the API rejects — strip them |
| `codeROME` | 0..20 | Exposed but empty by default (see SKILL.md) |
| `range` | 0..1 | `debut-fin`. Max **150** per call; `debut` ≤ 3000 and `fin` ≤ 3149 |
| `sort` | 0..1 | `0` relevance, `1` creation date descending (CLI default), `2` distance |

### Deliberately unused parameters

- **`publieeDepuis`** (`1`, `3`, `7`, `14`, `31` days). A known alternative to the
  date pair above, documented here for completeness and **intentionally not
  implemented**. Its discrete steps would force rounding `--jobage` up to the
  next allowed value and then re-filtering client-side on `dateCreation`, i.e. a
  second freshness code path with a second set of bugs for no accuracy gain.
  `minCreationDate`/`maxCreationDate` filters exactly, server-side.
- **`natureContrat`** — the API combines it with `typeContrat` using **OR**, not
  AND. Documented explicitly: `typeContrat=CDI,CDD` with `natureContrat=E1`
  returns everything matching either. Pairing them widens the search.
- **`inclureLimitrophes`** — Bordeaux is far from the Gironde border.
- **`experience`** (`1`/`2`/`3`), **`experienceExigence`** (`D`/`S`/`E`),
  **`tempsPlein`**, **`salaireMin`** — available as filters, used only as
  **output**. Filtering on experience would hide postings whose stated
  requirement an apprenticeship already covers; filtering on salary hides every
  posting that omits it.

### Other parameters available but unused

`domaine`, `theme`, `appellation`, `secteurActivite`, `origineOffre`,
`qualification`, `region`, `paysContinent`, `niveauFormation`, `permis`,
`periodeSalaire`, `accesTravailleurHandicape`, `offresMRS`, `grandDomaine`,
`partenaires`, `modeSelectionPartenaires`, `dureeHebdo`, `dureeHebdoMin`,
`dureeHebdoMax`, `dureeContratMin`, `dureeContratMax`, `offresManqueCandidats`,
`entreprisesAdaptees`.

---

## Response fields (the `Offre` structure)

Search and detail return the same structure; search omits some heavy fields.

**Careful: the output field is `experienceExige`, the input filter is
`experienceExigence`.** Reading the input name off a response silently yields
`null` on every result.

| API field | Normalised to | Notes |
|---|---|---|
| `id` | `id` | 7 characters, e.g. `196MVXR` |
| `intitule` | `title` | |
| `entreprise.nom` | `company` | Frequently absent on anonymous postings |
| `lieuTravail.libelle` | `location` | e.g. `33 - BORDEAUX` |
| `dateCreation` | `date` | ISO-8601 |
| `origineOffre.urlOrigine` | `url` | **With a fallback — see below** |
| `typeContratLibelle` ?? `typeContrat` | `contractType` | |
| `experienceExige` | `experienceExige` | `D` accepted / `S` desired / `E` required |
| `experienceLibelle` | `experienceLibelle` | e.g. `2 An(s)` |
| `dureeTravailLibelleConverti` | `tempsPlein` | A **label** ("Temps plein"/"Temps partiel"), not a boolean |
| `salaire.libelle` | `salaire` | |
| `alternance` | `alternance` | Useful: an apprenticeship posting is not a permanent role |
| `romeCode` / `romeLibelle` | `romeCode` / `romeLibelle` | |
| `description` | `description` | Detail only, up to 5000 chars |
| `langues[]` | `langues` | What the job-scraper Language Gate should read |
| `competences[]` | `competences` | |
| `contact.urlPostulation` ?? `contact.urlRecruteur` | `applyUrl` | Detail only |

### The `url` fallback

`origineOffre.urlOrigine` is the canonical link, but it is **not always
present**. Since `/apply` and `/rank` both fetch this field, `url` is never
allowed to be null. When `urlOrigine` is missing the CLI emits:

```
https://candidat.francetravail.fr/offres/recherche/detail/{id}
```

**Domain note:** the official docs still describe this permalink with the retired
`candidat.pole-emploi.fr` host. That host answers `308` and redirects to
`candidat.francetravail.fr`; the CLI emits the post-redirect host directly. This
fallback is covered by tests in `cli/tests/parsing.test.ts`.

---

## Rate limiting

**Observed quota: 10 calls/second**, as configured on this repository owner's
francetravail.io application (confirmed by the account holder, 2026-09-02).

Treat that as a per-application setting, **not an API constant**: the technical
sheet only advertises `nombreAppelMax: 100` with no unit, and another
application may well be provisioned differently. Re-check it against your own
francetravail.io application before relying on it.

The client stays deliberately below that ceiling — a 250 ms floor is 4 calls/s,
under half the allowance. The margin is not slack to be reclaimed: France Travail
may also enforce an hourly or daily quota that is nowhere visible in the docs or
in the response headers, and a per-second budget spent at full rate is exactly
how an invisible longer-window quota gets hit.

Concretely:

- every request passes through one queue — **strictly sequential, never
  parallel**, with a 250 ms floor between calls;
- exponential backoff with jitter on `429` and `5xx`, capped at 6 retries;
- `Retry-After` is honoured when present (delta-seconds or HTTP-date), taking
  precedence over the computed backoff;
- `401` is never retried — it triggers exactly one token refresh;
- pagination is capped at **300 results per query**, well below the API's 3150.

For context, the portal reports ~40 million calls/month across all consumers in
2023, so the service is not fragile — the caution is about being a good citizen
on a free public API, not about capacity.

---

## Legal

The API is in **accès libre** (open access): free to use under France Travail's
reuse licence for its job-offer database, with an account on francetravail.io.
No scraping, no authentication bypass, no terms-of-service grey area.
