#!/usr/bin/env bun
// Self-contained CLI for France Travail's official "Offres d'emploi v2" API.
// No CLI framework, no runtime dependencies: it runs anywhere `bun` is
// available with nothing installed beyond the repo clone.
//
// This is a public, free, documented API used with credentials the user owns.
// Nothing here scrapes a page or works around an authentication wall.
//
// Credentials come from the environment only — never a flag, because flags leak
// into shell history and process listings:
//   export FRANCETRAVAIL_CLIENT_ID="..."
//   export FRANCETRAVAIL_CLIENT_SECRET="..."

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"
import { MAX_RANGE_SIZE } from "./helpers.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "location", n: "limit", d: "departement" }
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

const HELP = `francetravail-cli — recherche d'offres via l'API officielle France Travail (Offres d'emploi v2)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]

FLAGS DE RECHERCHE
  --query, -q <texte>     Mots-clés, séparés par des virgules (virgule = ET).
                          Max 7 mots-clés, 2 à 99 caractères chacun.
  --location, -l <insee>  Code INSEE de la commune, ex. 33063 (Bordeaux).
  --distance <km>         Rayon autour de --location. Défaut 30 (l'API, elle, défaut 10).
  --departement, -d <n>   Code département, ex. 33. Alternative à --location.
  --contract <codes>      Type de contrat, ex. CDI (ou CDI,CDD).
  --rome <codes>          Codes ROME. VIDE PAR DÉFAUT, et c'est délibéré : les PME
                          classent mal leurs offres, un filtre ROME écarte des offres
                          pertinentes sans le dire. Ciblez par --query.
  --jobage <jours>        Publiée depuis N jours (filtrage exact côté serveur).
  --page <n>              Page, 1-indexée. Défaut 1.
  --limit, -n <n>         Résultats par page. Défaut 25, max ${MAX_RANGE_SIZE}.
  --sort <0|1|2>          0 pertinence, 1 date décroissante (défaut), 2 distance.
  --format <fmt>          json (défaut) | table | plain.

EXEMPLES
  bun run src/cli.ts search -q "développeur web" -l 33063 --jobage 7 --limit 10 --format table
  bun run src/cli.ts search -q "QA automation" -l 33063 --distance 30 --contract CDI --jobage 14
  bun run src/cli.ts search -q "data engineer" -d 33 --contract CDI --format plain
  bun run src/cli.ts detail 196MVXR --format plain

IDENTIFIANTS (obligatoires, jamais en flag)
  export FRANCETRAVAIL_CLIENT_ID="..."
  export FRANCETRAVAIL_CLIENT_SECRET="..."
  Créez-les sur https://francetravail.io en associant l'API « Offres d'emploi v2 »
  à une application.
`

// Long-form flag names each command accepts (parseFlags resolves q/l/n/d to
// these first). "help"/"h" pass so `search --help` still prints usage.
const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set([
    "query", "location", "distance", "departement", "contract", "rome",
    "jobage", "page", "limit", "sort", "format", "help", "h",
  ]),
  detail: new Set(["format", "help", "h"]),
}

/** INSEE commune code: 5 chars, with 2A/2B for Corsica. */
const COMMUNE_RE = /^(?:[0-9]{2}|2[AB])[0-9]{3}$/i
const DEPARTEMENT_RE = /^(?:[0-9]{2}|2[AB]|[0-9]{3})$/i

async function main(): Promise<number> {
  const argv = process.argv.slice(2)
  const flags = parseFlags(argv)
  const cmd = (flags._ as string[])[0]

  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }

  // Reject unknown flags rather than silently discarding them: a dropped filter
  // changes what the search returns with no error at all, which is how a typo
  // turns into "the portal returned everything" and nobody notices.
  const knownFlags = KNOWN_FLAGS[cmd]
  if (knownFlags) {
    for (const key of Object.keys(flags)) {
      if (key === "_" || knownFlags.has(key)) continue
      process.stderr.write(
        JSON.stringify({
          error: `flag inconnu --${key} pour « ${cmd} » ; les flags ne sont jamais ignorés en silence (un filtre écarté change les résultats sans erreur). Voir --help.`,
          code: "UNKNOWN_FLAG",
        }) + "\n",
      )
      return 1
    }
  }

  if (cmd === "search") {
    const fmt = (flags.format as string) || "json"

    // Number(), not parseInt(): parseInt truncates, so "--jobage 0.5" would
    // silently become 0 and drop the freshness window entirely.
    const parseIntFlag = (name: string, raw: string | boolean | string[], min = 1): number | null => {
      const val = typeof raw === "string" ? Number(raw.trim()) : NaN
      if (!Number.isInteger(val) || val < min) {
        process.stderr.write(
          JSON.stringify({
            error: `--${name} doit être un entier ≥ ${min}, reçu « ${String(raw)} »`,
            code: "BAD_ARG",
          }) + "\n",
        )
        return null
      }
      return val
    }

    let jobage: number | undefined
    if (flags.jobage !== undefined) {
      const v = parseIntFlag("jobage", flags.jobage)
      if (v === null) return 1
      jobage = v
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
        process.stderr.write(
          JSON.stringify({
            error: `--limit ne peut pas dépasser ${MAX_RANGE_SIZE} : l'API renvoie au maximum ${MAX_RANGE_SIZE} offres par appel (header Accept-Range)`,
            code: "BAD_ARG",
          }) + "\n",
        )
        return 1
      }
      limit = v
    }

    // distance=0 is meaningful ("this commune only"), so the floor is 0 here.
    let distance: number | undefined
    if (flags.distance !== undefined) {
      const v = parseIntFlag("distance", flags.distance, 0)
      if (v === null) return 1
      distance = v
    }

    let sort = 1
    if (flags.sort !== undefined) {
      const v = parseIntFlag("sort", flags.sort, 0)
      if (v === null) return 1
      if (v > 2) {
        process.stderr.write(
          JSON.stringify({ error: "--sort accepte 0, 1 ou 2", code: "BAD_ARG" }) + "\n",
        )
        return 1
      }
      sort = v
    }

    const location = typeof flags.location === "string" ? flags.location.trim() : undefined
    if (location && !COMMUNE_RE.test(location)) {
      process.stderr.write(
        JSON.stringify({
          error: `--location attend un code INSEE de commune à 5 caractères (ex. 33063 pour Bordeaux), reçu « ${location} ». Ce n'est pas un nom de ville.`,
          code: "BAD_ARG",
        }) + "\n",
      )
      return 1
    }

    const departement = typeof flags.departement === "string" ? flags.departement.trim() : undefined
    if (departement && !DEPARTEMENT_RE.test(departement)) {
      process.stderr.write(
        JSON.stringify({
          error: `--departement attend un code département (ex. 33), reçu « ${departement} »`,
          code: "BAD_ARG",
        }) + "\n",
      )
      return 1
    }

    const query = typeof flags.query === "string" ? flags.query.trim() : undefined
    if (query) {
      const terms = query.split(",").map((t) => t.trim()).filter(Boolean)
      if (terms.length > 7) {
        process.stderr.write(
          JSON.stringify({
            error: `--query accepte au maximum 7 mots-clés séparés par des virgules, reçu ${terms.length}`,
            code: "BAD_ARG",
          }) + "\n",
        )
        return 1
      }
      const tooShort = terms.find((t) => t.length < 2 || t.length > 99)
      if (tooShort !== undefined) {
        process.stderr.write(
          JSON.stringify({
            error: `chaque mot-clé de --query doit faire 2 à 99 caractères, reçu « ${tooShort} »`,
            code: "BAD_ARG",
          }) + "\n",
        )
        return 1
      }
    }

    const opts: SearchOpts = {
      query,
      location,
      departement,
      // Only default the radius when a commune is actually in play; the API's
      // own default is 10 km, which quietly under-searches a 30 km commute.
      distance: location ? (distance ?? 30) : distance,
      contract: typeof flags.contract === "string" ? flags.contract.trim() : undefined,
      rome: typeof flags.rome === "string" ? flags.rome.trim() : undefined,
      jobage,
      page,
      limit,
      sort,
      format: (["json", "table", "plain"].includes(fmt) ? fmt : "json") as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) {
      process.stderr.write(
        JSON.stringify({ error: "detail attend un <id|url>", code: "NO_ID" }) + "\n",
      )
      return 1
    }
    const fmt = (flags.format as string) || "json"
    const opts: DetailOpts = {
      id,
      format: (fmt === "plain" ? "plain" : "json") as DetailOpts["format"],
    }
    return runDetail(opts)
  }

  process.stderr.write(
    JSON.stringify({ error: `commande inconnue « ${cmd} »`, code: "BAD_CMD" }) + "\n",
  )
  return 1
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    process.stderr.write(
      JSON.stringify({
        error: e instanceof Error ? e.message : String(e),
        code: "INTERNAL_ERROR",
      }) + "\n",
    )
    process.exit(1)
  })
