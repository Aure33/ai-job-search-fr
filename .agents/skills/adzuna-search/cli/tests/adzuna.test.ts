import { describe, expect, test } from "bun:test"
import { NO_CREDENTIALS, runCLI } from "./helpers.js"
import {
  ENV_APP_ID, ENV_APP_KEY, formatSalary, isPredicted, MAX_RESULTS_PER_PAGE,
  MissingCredentialsError, normalizeJob, readCredentials, redact, stripDetail,
} from "../src/helpers.js"
import { buildSearchUrl } from "../src/commands/search.js"
import { extractId } from "../src/commands/detail.js"

const CREDS = { appId: "the-id", appKey: "the-secret-key" }
const opts = (o = {}) => ({ page: 1, limit: 25, country: "fr", format: "json" as const, ...o })

describe("credentials", () => {
  test("returns both values when configured", () => {
    const c = readCredentials({ [ENV_APP_ID]: "a", [ENV_APP_KEY]: "b" } as NodeJS.ProcessEnv)
    expect(c.appId).toBe("a")
  })
  test("throws naming both variables", () => {
    try {
      readCredentials({} as NodeJS.ProcessEnv)
      throw new Error("expected a throw")
    } catch (e) {
      expect(e).toBeInstanceOf(MissingCredentialsError)
      expect((e as Error).message).toContain(ENV_APP_ID)
      expect((e as Error).message).toContain(ENV_APP_KEY)
    }
  })
  test("the error points at the signup page", () => {
    try { readCredentials({} as NodeJS.ProcessEnv) }
    catch (e) { expect((e as Error).message).toContain("developer.adzuna.com/signup") }
  })
  test("whitespace counts as absent", () => {
    expect(() => readCredentials({ [ENV_APP_ID]: "  ", [ENV_APP_KEY]: "b" } as NodeJS.ProcessEnv))
      .toThrow(MissingCredentialsError)
  })
})

// Adzuna puts the key in the query string, so the request URL is itself a
// secret. Any error that echoes a URL must redact it first.
describe("redaction — the URL is a secret here", () => {
  test("removes both credentials", () => {
    const url = buildSearchUrl(opts({ query: "dev" }), CREDS)
    expect(url).toContain("the-secret-key")
    const safe = redact(url)
    expect(safe).not.toContain("the-secret-key")
    expect(safe).not.toContain("the-id")
    expect(safe).toContain("app_key=<redacted>")
  })
  test("leaves the rest of the URL readable", () => {
    expect(redact(buildSearchUrl(opts({ query: "dev" }), CREDS))).toContain("what=dev")
  })
  test("handles a bare message with no credentials", () => {
    expect(redact("network timeout")).toBe("network timeout")
  })
})

describe("buildSearchUrl", () => {
  test("maps the flags to Adzuna's parameter names", () => {
    const u = new URL(buildSearchUrl(opts({ query: "développeur", location: "Bordeaux", distance: 30 }), CREDS))
    expect(u.searchParams.get("what")).toBe("développeur")
    expect(u.searchParams.get("where")).toBe("Bordeaux")
    expect(u.searchParams.get("distance")).toBe("30")
  })
  test("sorts by date", () => {
    expect(new URL(buildSearchUrl(opts(), CREDS)).searchParams.get("sort_by")).toBe("date")
  })
  // Adzuna models contract type as two boolean flags, not a value.
  test("cdi becomes permanent=1", () => {
    const u = new URL(buildSearchUrl(opts({ contract: "cdi" }), CREDS))
    expect(u.searchParams.get("permanent")).toBe("1")
    expect(u.searchParams.get("contract")).toBeNull()
  })
  test("cdd becomes contract=1", () => {
    expect(new URL(buildSearchUrl(opts({ contract: "cdd" }), CREDS)).searchParams.get("contract")).toBe("1")
  })
  test("jobage becomes max_days_old", () => {
    expect(new URL(buildSearchUrl(opts({ jobage: 7 }), CREDS)).searchParams.get("max_days_old")).toBe("7")
  })
  test("distance is only sent alongside a location", () => {
    expect(new URL(buildSearchUrl(opts({ distance: 30 }), CREDS)).searchParams.get("distance")).toBeNull()
  })
  test("limit is capped at the API maximum", () => {
    expect(new URL(buildSearchUrl(opts({ limit: 500 }), CREDS)).searchParams.get("results_per_page"))
      .toBe(String(MAX_RESULTS_PER_PAGE))
  })
  test("the page number is in the path, not the query", () => {
    expect(buildSearchUrl(opts({ page: 3 }), CREDS)).toContain("/search/3?")
  })
  test("absent flags produce no parameter", () => {
    const u = new URL(buildSearchUrl(opts(), CREDS))
    expect(u.searchParams.get("what")).toBeNull()
    expect(u.searchParams.get("where")).toBeNull()
  })
})

describe("normalisation", () => {
  const RAW = {
    id: "4812345678", title: "Développeur Full Stack",
    company: { display_name: "ACME" }, location: { display_name: "Bordeaux, Gironde" },
    created: "2026-09-01T08:00:00Z", redirect_url: "https://www.adzuna.fr/details/4812345678",
    contract_type: "permanent", contract_time: "full_time",
    salary_min: 38000, salary_max: 45000, category: { label: "IT Jobs" },
    description: "Poste de développeur.",
  }
  test("maps the contract fields", () => {
    const j = normalizeJob(RAW)
    expect(j.id).toBe("4812345678")
    expect(j.company).toBe("ACME")
    expect(j.location).toBe("Bordeaux, Gironde")
    expect(j.url).toContain("adzuna.fr/details")
  })
  test("url is never null even on a bare payload", () => {
    expect(normalizeJob({ id: "1" }).url).toContain("/details/1")
  })
  test("every contract key survives an empty payload", () => {
    const j = stripDetail(normalizeJob({}))
    for (const k of ["id", "title", "company", "location", "date", "url"]) {
      expect(Object.keys(j)).toContain(k)
    }
  })
  test("stripDetail drops the description from search output", () => {
    expect(Object.keys(stripDetail(normalizeJob(RAW)))).not.toContain("description")
  })
})

// The single most dangerous field in this API: Adzuna invents a salary when the
// posting has none. Treating an estimate as a stated range would filter real
// postings against the 33k floor using a number no employer ever wrote.
describe("predicted salary must never pass as a real one", () => {
  // toLocaleString("fr-FR") separates thousands with a narrow no-break space
  // (U+202F), not an ordinary space. Normalising here keeps the test honest
  // about the value without pinning an implementation detail of the ICU data.
  const norm = (s: string | null) => (s ?? "").replace(/[\u00a0\u202f]/g, " ")

  test("a stated range is shown plainly", () => {
    expect(norm(formatSalary({ salary_min: 38000, salary_max: 45000 }))).toBe("38 000 - 45 000 €")
  })
  test("a predicted range is labelled", () => {
    const s = formatSalary({ salary_min: 38000, salary_max: 45000, salary_is_predicted: "1" })
    expect(s).toContain("estimation Adzuna")
  })
  test("the flag is exposed as a boolean on the result", () => {
    expect(normalizeJob({ id: "1", salary_min: 1, salary_is_predicted: "1" }).salaryPredicted).toBe(true)
    expect(normalizeJob({ id: "1", salary_min: 1 }).salaryPredicted).toBe(false)
  })
  test("every shape Adzuna uses for the flag is recognised", () => {
    for (const v of ["1", 1, true]) expect(isPredicted({ salary_is_predicted: v as never })).toBe(true)
    for (const v of ["0", 0, false, undefined]) expect(isPredicted({ salary_is_predicted: v as never })).toBe(false)
  })
  test("no salary at all is null, not zero", () => {
    expect(formatSalary({})).toBeNull()
  })
  test("a single bound is rendered without a range", () => {
    expect(norm(formatSalary({ salary_min: 40000 }))).toBe("40 000 €")
  })
})

describe("extractId", () => {
  test("accepts a bare numeric id", () => { expect(extractId("4812345678")).toBe("4812345678") })
  test("accepts an Adzuna URL", () => {
    expect(extractId("https://www.adzuna.fr/details/4812345678")).toBe("4812345678")
  })
  test("rejects something else", () => {
    expect(extractId("https://example.com/x")).toBeNull()
    expect(extractId("")).toBeNull()
  })
})

describe("CLI without credentials", () => {
  test("search exits 1 with MISSING_CREDENTIALS on stderr", async () => {
    const r = await runCLI(["search", "-q", "dev"], NO_CREDENTIALS)
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toBe("")
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })
  test("detail behaves the same way", async () => {
    const r = await runCLI(["detail", "4812345678"], NO_CREDENTIALS)
    expect(JSON.parse(r.stderr).code).toBe("MISSING_CREDENTIALS")
  })
  test("no request is attempted — the failure is immediate", async () => {
    const t = Date.now()
    await runCLI(["search", "-q", "dev"], NO_CREDENTIALS)
    expect(Date.now() - t).toBeLessThan(10_000)
  })
})

describe("flag contract", () => {
  test("a bogus flag exits 1", async () => {
    expect(JSON.parse((await runCLI(["search", "--bogus", "x"], NO_CREDENTIALS)).stderr).code)
      .toBe("UNKNOWN_FLAG")
  })
  test("--jobage rejects a fractional value", async () => {
    expect(JSON.parse((await runCLI(["search", "--jobage", "0.5"], NO_CREDENTIALS)).stderr).code).toBe("BAD_ARG")
  })
  test("--limit above the API maximum is refused", async () => {
    const err = JSON.parse((await runCLI(["search", "--limit", "200"], NO_CREDENTIALS)).stderr)
    expect(err.code).toBe("BAD_ARG")
    expect(err.error).toContain("50")
  })
  test("--contract rejects an unknown value", async () => {
    expect(JSON.parse((await runCLI(["search", "--contract", "stage"], NO_CREDENTIALS)).stderr).code).toBe("BAD_ARG")
  })
  test("--country rejects a non-code", async () => {
    expect(JSON.parse((await runCLI(["search", "--country", "France"], NO_CREDENTIALS)).stderr).code).toBe("BAD_ARG")
  })
  test("help warns about the predicted salary", async () => {
    expect((await runCLI(["search", "--help"], NO_CREDENTIALS)).stdout).toContain("ESTIME")
  })
})
