# adzuna-cli

Zero-runtime-dependency CLI for Adzuna's official job-search API. Requires `bun`
and a free API key.

## Setup

Sign up (instant, free): <https://developer.adzuna.com/signup>, then:

```bash
export ADZUNA_APP_ID="..."
export ADZUNA_APP_KEY="..."
bun install          # dev dependencies only
```

Credentials are read from the environment only. Adzuna passes them as **query
parameters**, so the request URL is itself sensitive — every error path redacts
it before printing.

## Usage

```bash
bun run src/cli.ts search -q "développeur" -l "Bordeaux" --jobage 7 --format table
bun run src/cli.ts detail 4812345678 --format plain
bun run src/cli.ts --help
```

## Scripts

```bash
bun run typecheck
bun test            # offline: no network, no credentials
```

## Note

This skill ships `enabled: false` because **it has never been called against the
live API**. See `../SKILL.md` for the activation steps.
