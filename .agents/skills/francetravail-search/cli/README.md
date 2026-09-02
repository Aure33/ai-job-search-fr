# francetravail-cli

Zero-runtime-dependency CLI for France Travail's official **"Offres d'emploi v2"**
API. Requires only `bun`.

## Setup

Create a free account on <https://francetravail.io>, create an application,
associate the **« Offres d'emploi v2 »** API with it, then export:

```bash
export FRANCETRAVAIL_CLIENT_ID="..."
export FRANCETRAVAIL_CLIENT_SECRET="..."
```

Credentials are read from the environment only — never passed as flags, which
would leak them into shell history and process listings. Without them the CLI
exits `1` with `MISSING_CREDENTIALS` on stderr and makes no request.

```bash
bun install   # dev dependencies only (typescript, @types/bun)
```

## Usage

```bash
bun run src/cli.ts search -q "développeur web" -l 33063 --jobage 7 --limit 10 --format table
bun run src/cli.ts search -q "QA automation" -l 33063 --distance 30 --contract CDI --jobage 14
bun run src/cli.ts search -q "data engineer" -d 33 --contract CDI --format plain
bun run src/cli.ts detail 196MVXR --format plain
bun run src/cli.ts --help
```

`--location` takes an **INSEE commune code**, not a city name (Bordeaux =
`33063`). Full flag reference in `../SKILL.md`; endpoint and parameter reference
in `../url-reference.md`.

## Scripts

```bash
bun run typecheck   # tsc --noEmit
bun test            # offline: no credentials or network required
```

The suite covers argument validation, the CLI contract, the retry/backoff and
rate-limiting behaviour, field normalisation, and the credential-handling paths.
Every test runs without network access and without credentials — the CLI is
driven through a stub `fetch` and an environment with the credential variables
removed.

## Layout

```
src/
  cli.ts             argument parsing, validation, help, dispatch
  auth.ts            OAuth2 client_credentials + on-disk token cache
  helpers.ts         request queue, backoff, pagination, normalisation, formatting
  commands/
    search.ts        GET /offres/search
    detail.ts        GET /offres/{id}
tests/
  helpers.ts               runCLI / parseJSON, plus the no-credentials environment
  parsing.test.ts          normalisation, the url fallback, dates, pagination maths
  cli-flag-validation.test.ts   flag contract and the querystring actually sent
  credentials.test.ts      MISSING_CREDENTIALS paths, token-cache location
  backoff.test.ts          retries, Retry-After, sequential request queue
```
