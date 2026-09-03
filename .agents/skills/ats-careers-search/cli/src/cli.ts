#!/usr/bin/env bun
// Self-contained CLI for the public job-board APIs of ATS platforms — the
// endpoints a company's own careers page calls to render itself.
//
// No key, no scraping, no authentication bypass: these are documented board
// endpoints serving already-public listings, used within what each platform's
// robots.txt permits (Lever's Crawl-delay: 1 is honoured; Ashby is deliberately
// unsupported because its robots.txt disallows /api/).
//
// The company list lives in boards.json and ships EMPTY. Choosing target
// employers is the user's call.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"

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

const HELP = `ats-careers-cli — offres publiées sur les pages carrières d'entreprises (Greenhouse, Lever)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <plateforme:board:id | url> [--format json|plain]
  bun run src/cli.ts boards

FLAGS DE RECHERCHE
  --query, -q <texte>     Mots-clés, virgule = ET. Filtrage côté client :
                          aucune de ces plateformes n'offre de recherche serveur.
  --location, -l <texte>  Filtre sur le lieu, virgule = OU. Ex. "Bordeaux,Remote".
  --jobage <jours>        Publiée depuis N jours. Une offre sans date est exclue.
  --page <n>              Page, 1-indexée. Défaut 1.
  --limit, -n <n>         Résultats par page. Défaut 25.
  --format <fmt>          json (défaut) | table | plain.
  --boards <chemin>       Fichier de configuration alternatif (tests).

CONFIGURATION
  La liste d'entreprises vit dans cli/boards.json et est VIDE par défaut :
  c'est à vous de choisir vos entreprises cibles.

    [ { "platform": "greenhouse", "board": "doctolib", "name": "Doctolib" },
      { "platform": "lever",      "board": "swile",    "name": "Swile"    } ]

  Le « board » est l'identifiant visible dans l'URL de la page carrières.
  Aucune clé n'est nécessaire.
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "location", "jobage", "page", "limit", "format", "boards", "help", "h"]),
  detail: new Set(["format", "boards", "help", "h"]),
  boards: new Set(["boards", "help", "h"]),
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

  const boardsPath = typeof flags.boards === "string" ? flags.boards : undefined

  if (cmd === "boards") {
    const { loadBoards, BOARDS_PATH } = await import("./boards.js")
    try {
      const list = loadBoards(boardsPath)
      process.stdout.write(JSON.stringify({ path: boardsPath ?? BOARDS_PATH, count: list.length, boards: list }, null, 2) + "\n")
      return 0
    } catch (e) {
      process.stderr.write(JSON.stringify({
        error: e instanceof Error ? e.message : String(e),
        code: (e as { code?: string })?.code ?? "BAD_BOARDS_CONFIG",
      }) + "\n")
      return 1
    }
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
    if (flags.limit !== undefined) { const v = parseIntFlag("limit", flags.limit); if (v === null) return 1; limit = v }
    const fmt = (flags.format as string) || "json"
    const opts: SearchOpts = {
      query: typeof flags.query === "string" ? flags.query : undefined,
      location: typeof flags.location === "string" ? flags.location : undefined,
      jobage, page, limit, boardsPath,
      format: (["json", "table", "plain"].includes(fmt) ? fmt : "json") as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) {
      process.stderr.write(JSON.stringify({ error: "detail attend un <plateforme:board:id | url>", code: "NO_ID" }) + "\n")
      return 1
    }
    const fmt = (flags.format as string) || "json"
    const opts: DetailOpts = { id, boardsPath, format: (fmt === "plain" ? "plain" : "json") as DetailOpts["format"] }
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
