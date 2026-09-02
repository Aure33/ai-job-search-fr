#!/usr/bin/env bun
// Self-contained CLI for Adzuna's official public job-search API.
//
// Credentials come from the environment only — never a flag. Adzuna passes them
// as QUERY PARAMETERS, so the request URL itself is a secret: every error path
// that could echo a URL runs it through redact() first.
//
//   export ADZUNA_APP_ID="..."
//   export ADZUNA_APP_KEY="..."
//
// Free instant signup: https://developer.adzuna.com/signup

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"
import { DEFAULT_COUNTRY, MAX_RESULTS_PER_PAGE } from "./helpers.js"

interface Flags { _: string[]; [k: string]: string | boolean | string[] }

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "location", n: "limit" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "")
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) flags[key] = true
      else { flags[key] = next; i++ }
    } else (flags._ as string[]).push(a)
  }
  return flags
}

const HELP = `adzuna-cli — recherche d'offres via l'API officielle Adzuna

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]

FLAGS DE RECHERCHE
  --query, -q <texte>     Mots-clés (paramètre "what").
  --location, -l <texte>  Lieu en TEXTE LIBRE, ex. "Bordeaux" (paramètre "where").
                          Contrairement à France Travail, ce n'est PAS un code INSEE.
  --distance <km>         Rayon autour de --location. Ignoré sans --location.
  --contract <type>       cdi|permanent ou cdd|contract.
  --jobage <jours>        Publiée depuis N jours (max_days_old).
  --page <n>              Page, 1-indexée. Défaut 1.
  --limit, -n <n>         Résultats par page. Défaut 25, max ${MAX_RESULTS_PER_PAGE}.
  --country <code>        Code pays. Défaut ${DEFAULT_COUNTRY}.
  --format <fmt>          json (défaut) | table | plain.

IDENTIFIANTS (obligatoires, jamais en flag)
  export ADZUNA_APP_ID="..."
  export ADZUNA_APP_KEY="..."
  Inscription gratuite et instantanée : https://developer.adzuna.com/signup
  L'app_id et l'app_key s'affichent dans le tableau de bord juste après.

ATTENTION AU SALAIRE
  Adzuna ESTIME un salaire quand l'annonce n'en donne pas. Une valeur estimée est
  suffixée « (estimation Adzuna) » et le champ salaryPredicted vaut true. Ne
  jamais traiter une estimation comme un salaire annoncé par l'employeur.
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "location", "distance", "contract", "jobage", "page", "limit", "country", "format", "help", "h"]),
  detail: new Set(["country", "format", "help", "h"]),
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]
  if (!cmd || flags.help || flags.h) { process.stdout.write(HELP); return cmd ? 0 : 1 }

  const known = KNOWN_FLAGS[cmd]
  if (known) {
    for (const key of Object.keys(flags)) {
      if (key === "_" || known.has(key)) continue
      process.stderr.write(JSON.stringify({
        error: `flag inconnu --${key} pour « ${cmd} » ; les flags ne sont jamais ignorés en silence. Voir --help.`,
        code: "UNKNOWN_FLAG",
      }) + "\n")
      return 1
    }
  }

  const country = typeof flags.country === "string" ? flags.country.trim().toLowerCase() : DEFAULT_COUNTRY
  if (!/^[a-z]{2}$/.test(country)) {
    process.stderr.write(JSON.stringify({
      error: `--country attend un code pays à deux lettres, reçu « ${country} »`, code: "BAD_ARG",
    }) + "\n")
    return 1
  }

  const parseIntFlag = (name: string, raw: unknown, min = 1): number | null => {
    // Number(), not parseInt(): parseInt truncates, so "--jobage 0.5" would
    // silently become 0 and drop the freshness window.
    const v = typeof raw === "string" ? Number(raw.trim()) : NaN
    if (!Number.isInteger(v) || v < min) {
      process.stderr.write(JSON.stringify({
        error: `--${name} doit être un entier ≥ ${min}, reçu « ${String(raw)} »`, code: "BAD_ARG",
      }) + "\n")
      return null
    }
    return v
  }

  if (cmd === "search") {
    let jobage: number | undefined
    if (flags.jobage !== undefined) { const v = parseIntFlag("jobage", flags.jobage); if (v === null) return 1; jobage = v }
    let page = 1
    if (flags.page !== undefined) { const v = parseIntFlag("page", flags.page); if (v === null) return 1; page = v }
    let limit = 25
    if (flags.limit !== undefined) {
      const v = parseIntFlag("limit", flags.limit); if (v === null) return 1
      if (v > MAX_RESULTS_PER_PAGE) {
        process.stderr.write(JSON.stringify({
          error: `--limit ne peut pas dépasser ${MAX_RESULTS_PER_PAGE} : c'est le maximum par page de l'API Adzuna`,
          code: "BAD_ARG",
        }) + "\n")
        return 1
      }
      limit = v
    }
    let distance: number | undefined
    if (flags.distance !== undefined) { const v = parseIntFlag("distance", flags.distance, 0); if (v === null) return 1; distance = v }

    const contract = typeof flags.contract === "string" ? flags.contract.trim().toLowerCase() : undefined
    if (contract && !["cdi", "permanent", "cdd", "contract"].includes(contract)) {
      process.stderr.write(JSON.stringify({
        error: `--contract accepte cdi|permanent ou cdd|contract, reçu « ${contract} »`, code: "BAD_ARG",
      }) + "\n")
      return 1
    }

    const fmt = (flags.format as string) || "json"
    const opts: SearchOpts = {
      query: typeof flags.query === "string" ? flags.query : undefined,
      location: typeof flags.location === "string" ? flags.location : undefined,
      distance, contract, jobage, page, limit, country,
      format: (["json", "table", "plain"].includes(fmt) ? fmt : "json") as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) {
      process.stderr.write(JSON.stringify({ error: "detail attend un <id|url>", code: "NO_ID" }) + "\n")
      return 1
    }
    const fmt = (flags.format as string) || "json"
    const opts: DetailOpts = { id, country, format: (fmt === "plain" ? "plain" : "json") as DetailOpts["format"] }
    return runDetail(opts)
  }

  process.stderr.write(JSON.stringify({ error: `commande inconnue « ${cmd} »`, code: "BAD_CMD" }) + "\n")
  return 1
}

main().then((c) => process.exit(c)).catch((e) => {
  process.stderr.write(JSON.stringify({
    error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR",
  }) + "\n")
  process.exit(1)
})
