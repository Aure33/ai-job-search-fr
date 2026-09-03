import { describe, expect, test } from "bun:test"
import { NO_CREDENTIALS, runCLI } from "./helpers.js"
import { buildSearchParams, type SearchOpts } from "../src/commands/search.js"

/**
 * Every case here must fail *before* any network call, so the suite runs
 * offline and without credentials. Argument validation happens in cli.ts ahead
 * of the credential check, except where noted.
 */
const base = ["search", "-l", "33063"]

describe("unknown flags are rejected, never ignored", () => {
  test("a bogus flag exits 1 with a JSON error on stderr", async () => {
    const r = await runCLI([...base, "--bogus", "x"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toBe("")
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("UNKNOWN_FLAG")
  })

  test("a typo'd real flag is caught too", async () => {
    const r = await runCLI([...base, "--jobag", "7"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })

  test("detail rejects search-only flags", async () => {
    const r = await runCLI(["detail", "196MVXR", "--jobage", "7"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })
})

describe("numeric flags", () => {
  test("--jobage rejects a fractional value instead of truncating it", async () => {
    const r = await runCLI([...base, "--jobage", "0.5"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })

  test("--jobage rejects non-numeric input", async () => {
    const r = await runCLI([...base, "--jobage", "seven"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })

  test("--page rejects 0", async () => {
    const r = await runCLI([...base, "--page", "0"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })

  test("--limit above the API maximum is refused with an explanation", async () => {
    const r = await runCLI([...base, "--limit", "200"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("BAD_ARG")
    expect(err.error).toContain("150")
  })

  test("--distance accepts 0 (this commune only)", async () => {
    // 0 is meaningful here, so it must reach the credential check, not BAD_ARG.
    const r = await runCLI([...base, "--distance", "0"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })

  test("--sort rejects a value outside 0..2", async () => {
    const r = await runCLI([...base, "--sort", "5"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
})

describe("location validation", () => {
  test("a city name is rejected with a message saying an INSEE code is expected", async () => {
    const r = await runCLI(["search", "-l", "Bordeaux"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("BAD_ARG")
    expect(err.error).toContain("INSEE")
  })

  test("a valid INSEE code passes validation", async () => {
    const r = await runCLI(["search", "-l", "33063"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })

  test("Corsican codes (2A/2B) are accepted", async () => {
    const r = await runCLI(["search", "-l", "2A004"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })

  test("--departement rejects a non-code", async () => {
    const r = await runCLI(["search", "-d", "Gironde"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
})

describe("query validation mirrors the API's own limits", () => {
  test("more than 7 comma-separated keywords is refused", async () => {
    const r = await runCLI([...base, "-q", "a1,b2,c3,d4,e5,f6,g7,h8"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })

  test("a one-character keyword is refused", async () => {
    const r = await runCLI([...base, "-q", "développeur,x"], NO_CREDENTIALS)
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("BAD_ARG")
    expect(err.error).toContain("2 à 99")
  })

  test("exactly 7 keywords is allowed", async () => {
    const r = await runCLI([...base, "-q", "a1,b2,c3,d4,e5,f6,g7"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })
})

describe("commands and help", () => {
  test("no arguments prints help and exits 1", async () => {
    const r = await runCLI([], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toContain("USAGE")
  })

  test("--help exits 0 with usage on stdout", async () => {
    const r = await runCLI(["search", "--help"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(0)
    expect(r.stdout).toContain("FLAGS DE RECHERCHE")
    expect(r.stderr).toBe("")
  })

  test("help documents both credential variables", async () => {
    const r = await runCLI(["search", "--help"], NO_CREDENTIALS)
    expect(r.stdout).toContain("FRANCETRAVAIL_CLIENT_ID")
    expect(r.stdout).toContain("FRANCETRAVAIL_CLIENT_SECRET")
  })

  test("an unknown command exits 1", async () => {
    const r = await runCLI(["frobnicate"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_CMD")
  })

  test("detail without an id exits 1", async () => {
    const r = await runCLI(["detail"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_ID")
  })

  test("detail rejects an unparseable id before touching the network", async () => {
    const r = await runCLI(["detail", "https://example.com/not-an-offer"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ID")
  })
})

describe("pagination guard", () => {
  test("a page beyond the scrape window is refused with RANGE_TOO_LARGE", async () => {
    const r = await runCLI([...base, "--page", "50", "--limit", "25"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("RANGE_TOO_LARGE")
    expect(err.error).toContain("300")
  })
})

describe("buildSearchParams — what actually goes on the wire", () => {
  const opts = (over: Partial<SearchOpts> = {}): SearchOpts => ({
    page: 1,
    limit: 25,
    sort: 1,
    format: "json",
    ...over,
  })

  test("maps the flags to the documented parameter names", () => {
    const p = buildSearchParams(
      opts({ query: "développeur web", location: "33063", distance: 30, contract: "CDI" }),
    )
    expect(p.get("motsCles")).toBe("développeur web")
    expect(p.get("commune")).toBe("33063")
    expect(p.get("distance")).toBe("30")
    expect(p.get("typeContrat")).toBe("CDI")
    expect(p.get("range")).toBe("0-24")
  })

  test("sorts by creation date descending by default", () => {
    expect(buildSearchParams(opts()).get("sort")).toBe("1")
  })

  test("--jobage becomes the min/max pair, never publieeDepuis", () => {
    const now = new Date("2026-09-02T12:00:00.000Z")
    const p = buildSearchParams(opts({ jobage: 7 }), now)
    expect(p.get("minCreationDate")).toBe("2026-08-26T12:00:00Z")
    expect(p.get("maxCreationDate")).toBe("2026-09-02T12:00:00Z")
    // The discrete parameter is documented but deliberately never sent:
    // one freshness code path, not two.
    expect(p.get("publieeDepuis")).toBeNull()
  })

  test("the date pair is sent whole or not at all", () => {
    const p = buildSearchParams(opts())
    expect(p.get("minCreationDate")).toBeNull()
    expect(p.get("maxCreationDate")).toBeNull()
  })

  test("codeROME is absent unless explicitly asked for", () => {
    expect(buildSearchParams(opts()).get("codeROME")).toBeNull()
    expect(buildSearchParams(opts({ rome: "M1805" })).get("codeROME")).toBe("M1805")
  })

  // Decision: these are output fields, never filters — an alternance counts as
  // experience, and filtering on it would silently hide viable postings.
  test("never sends experience, tempsPlein or salaireMin as filters", () => {
    const p = buildSearchParams(
      opts({ query: "dev", location: "33063", distance: 30, contract: "CDI", jobage: 14 }),
    )
    for (const forbidden of [
      "experience",
      "experienceExigence",
      "tempsPlein",
      "salaireMin",
      "natureContrat",
      "inclureLimitrophes",
      "publieeDepuis",
    ]) {
      expect(p.get(forbidden)).toBeNull()
    }
  })

  test("distance is only sent alongside a commune", () => {
    const p = buildSearchParams(opts({ departement: "33", distance: 30 }))
    expect(p.get("departement")).toBe("33")
    expect(p.get("distance")).toBeNull()
  })

  test("absent flags produce no parameter at all", () => {
    const p = buildSearchParams(opts())
    expect(p.get("motsCles")).toBeNull()
    expect(p.get("commune")).toBeNull()
    expect(p.get("typeContrat")).toBeNull()
  })
})
