# apec-cli

CLI for the APEC job search (French executive / "cadre" market).
Zero runtime dependencies — `bun` is all that is needed.

⚠️ **Personal use, low volume, no redistribution of posting content.** The APEC
does not forbid automated access; it does not grant it either. See
`../SKILL.md` for the `robots.txt` and legal-notice findings, with the dates
they were checked.

```bash
bun install                 # dev deps only (typescript, @types/bun)
bun test                    # 64 tests
bun run typecheck

bun run src/cli.ts search -q "développeur" -d 33 --contract cdi --format table
bun run src/cli.ts search -q "développeur web" -d 33 --min-salary 33000
bun run src/cli.ts search --help
```

No credentials. `search` only — there is no `detail`, because the APEC returns
**401** for a posting's full text without an account and this repo does not work
around authentication walls.

## Layout

```
src/
  cli.ts              flag parsing, validation, help
  helpers.ts          rate limiting, backoff, salary parsing, normalisation
  commands/search.ts  request body, salary floor, output
tests/
  parsing.test.ts             salary parsing and field normalisation
  search.test.ts              request body and the salary floor
  cli-flag-validation.test.ts flags are refused, never dropped
  backoff.test.ts             retries, Retry-After, serialisation
```

## Two behaviours worth knowing before editing

**An unknown contract code is ignored by the APEC**, which then returns the
unfiltered result set. So `--contract` is a strict allowlist: a value the client
does not recognise is refused rather than forwarded, because a filter that
silently filters nothing is worse than an error.

**A missing salary is not a low salary.** `--min-salary` drops an offer only
when its stated *maximum* is below the floor. "A négocier" and "A partir de
30 k€" are both kept.
