#!/usr/bin/env bun
// Self-contained CLI for the APEC job search (French "cadre" market).
// No CLI framework, no runtime dependencies, and no credentials: the search
// endpoint is open. See src/helpers.ts for the robots.txt / legal-notice
// findings this client relies on, with the dates they were checked.
//
// ⚠️ Personal use, low volume, no redistribution of posting content.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { MAX_RANGE_SIZE, DETAIL_IS_UNAVAILABLE, CONTRACT_CODES, writeError } from "./helpers.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", d: "departement", n: "limit" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("--") || a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "")
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) {
        flags[key] = true
      } else {
        flags[key] = next
        i++
      }
    } else {
      ;(flags._ as string[]).push(a)
    }
  }
  return flags
}

const HELP = `apec-cli — recherche d'offres cadres sur l'APEC

⚠️  USAGE PERSONNEL UNIQUEMENT. Volume bas, aucune rediffusion du contenu des
    annonces. Voir SKILL.md.

USAGE
  bun run src/cli.ts search [flags]

FLAGS DE RECHERCHE
  --query, -q <texte>      Mots-clés.
  --departement, -d <n>    Code département, ex. 33 (Gironde).
  --contract <types>       ${Object.keys(CONTRACT_CODES).join(" | ")} (ou "cdi,cdd").
                           Liste blanche stricte : l'APEC IGNORE un code inconnu
                           et renvoie alors tout, sans erreur.
  --min-salary <euros>     Plancher annuel brut, ex. 33000. Une offre SANS
                           salaire annoncé est conservée : une absence n'est pas
                           un salaire bas.
  --page <n>               Page, 1-indexée. Défaut 1.
  --limit, -n <n>          Résultats par page. Défaut 25, max ${MAX_RANGE_SIZE}.
  --sort <date|pertinence> Défaut date.
  --format <fmt>           json (défaut) | table | plain.

EXEMPLES
  bun run src/cli.ts search -q "développeur" -d 33 --contract cdi --format table
  bun run src/cli.ts search -q "développeur web" -d 33 --min-salary 33000 --limit 20

PAS DE COMMANDE « detail »
  ${DETAIL_IS_UNAVAILABLE}
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set([
    "query", "departement", "contract", "min-salary", "page", "limit",
    "sort", "format", "help", "h",
  ]),
}

const DEPARTEMENT_RE = /^(?:[0-9]{2}|2[AB]|[0-9]{3})$/i

async function main(): Promise<number> {
  const argv = process.argv.slice(2)
  const flags = parseFlags(argv)
  const cmd = (flags._ as string[])[0]

  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }

  if (cmd === "detail") {
    writeError(DETAIL_IS_UNAVAILABLE, "DETAIL_UNSUPPORTED")
    return 1
  }

  if (cmd !== "search") {
    writeError(`commande inconnue « ${cmd} »`, "BAD_CMD")
    return 1
  }

  // Unknown flags are rejected, never dropped: a discarded filter changes the
  // result set with no error at all.
  for (const key of Object.keys(flags)) {
    if (key === "_" || KNOWN_FLAGS.search.has(key)) continue
    writeError(
      `flag inconnu --${key} ; les flags ne sont jamais ignorés en silence. Voir --help.`,
      "UNKNOWN_FLAG",
    )
    return 1
  }

  const parseIntFlag = (name: string, raw: string | boolean | string[], min = 1): number | null => {
    const val = typeof raw === "string" ? Number(raw.trim()) : NaN
    if (!Number.isInteger(val) || val < min) {
      writeError(`--${name} doit être un entier ≥ ${min}, reçu « ${String(raw)} »`, "BAD_ARG")
      return null
    }
    return val
  }

  let page = 1
  if (flags.page !== undefined) {
    const v = parseIntFlag("page", flags.page)
    if (v === null) return 1
    page = v
  }

  let limit = 25
  if (flags.limit !== undefined) {
    const v = parseIntFlag("limit", flags.limit)
    if (v === null) return 1
    if (v > MAX_RANGE_SIZE) {
      writeError(
        `--limit ne peut pas dépasser ${MAX_RANGE_SIZE} : ce client est volontairement ` +
          `plafonné plus bas que francetravail-search, car l'APEC ne nous autorise rien ` +
          `explicitement — elle ne nous interdit rien.`,
        "BAD_ARG",
      )
      return 1
    }
    limit = v
  }

  let minSalary: number | undefined
  if (flags["min-salary"] !== undefined) {
    const v = parseIntFlag("min-salary", flags["min-salary"], 0)
    if (v === null) return 1
    minSalary = v
  }

  const departement =
    typeof flags.departement === "string" ? flags.departement.trim() : undefined
  if (departement && !DEPARTEMENT_RE.test(departement)) {
    writeError(
      `--departement attend un code département (ex. 33), reçu « ${departement} »`,
      "BAD_ARG",
    )
    return 1
  }

  const contract = typeof flags.contract === "string" ? flags.contract.trim() : undefined
  if (contract) {
    const unknown = contract
      .split(",")
      .map((c) => c.trim().toLowerCase())
      .filter((c) => c.length > 0 && CONTRACT_CODES[c] === undefined)
    if (unknown.length > 0) {
      writeError(
        `type de contrat inconnu : ${unknown.join(", ")}. Valeurs acceptées : ` +
          `${Object.keys(CONTRACT_CODES).join(", ")}. Refusé plutôt que transmis, car ` +
          `l'APEC ignore un code qu'elle ne connaît pas et renvoie alors la totalité ` +
          `des offres — un filtre qui ne filtre rien, sans le dire.`,
        "BAD_ARG",
      )
      return 1
    }
  }

  const sortRaw = typeof flags.sort === "string" ? flags.sort.trim().toLowerCase() : "date"
  if (sortRaw !== "date" && sortRaw !== "pertinence") {
    writeError("--sort accepte « date » ou « pertinence »", "BAD_ARG")
    return 1
  }

  const fmt = (flags.format as string) || "json"
  const opts: SearchOpts = {
    query: typeof flags.query === "string" ? flags.query.trim() : undefined,
    departement,
    contract,
    minSalary,
    page,
    limit,
    sort: sortRaw as SearchOpts["sort"],
    format: (["json", "table", "plain"].includes(fmt) ? fmt : "json") as SearchOpts["format"],
  }
  return runSearch(opts)
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    writeError(e instanceof Error ? e.message : String(e), "INTERNAL_ERROR")
    process.exit(1)
  })
