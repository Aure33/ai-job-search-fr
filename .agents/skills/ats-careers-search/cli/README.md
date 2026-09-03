# ats-careers-cli

Zero-runtime-dependency CLI for the public job-board APIs of ATS platforms
(Greenhouse, Lever). Requires only `bun`. **No API key.**

## Setup

```bash
bun install                 # dev dependencies only
```

Then create `boards.json` with your target companies — it ships absent, and the
CLI searches nothing until it exists. See `../SKILL.md`.

## Usage

```bash
bun run src/cli.ts boards                                  # what is configured
bun run src/cli.ts search -q "développeur" -l Bordeaux --jobage 14 --format table
bun run src/cli.ts detail greenhouse:doctolib:7583949003 --format plain
bun run src/cli.ts --help
```

## Scripts

```bash
bun run typecheck   # tsc --noEmit
bun test            # offline: no network, no credentials
```

Both test files run without network access: parsing and normalisation are pure
functions, and the CLI-contract tests all fail before any request is made.
