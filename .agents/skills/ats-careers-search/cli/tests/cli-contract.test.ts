import { describe, expect, test } from "bun:test"
import { runCLI } from "./helpers.js"
import { writeFileSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const dir = mkdtempSync(join(tmpdir(), "ats-test-"))
const EMPTY = join(dir, "empty.json")
const BAD = join(dir, "bad.json")
writeFileSync(EMPTY, "[]")
writeFileSync(BAD, '[{"platform":"ashby","board":"x"}]')

describe("flags are never silently ignored", () => {
  test("a bogus flag exits 1 with a JSON error on stderr", async () => {
    const r = await runCLI(["search", "--bogus", "x"])
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toBe("")
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })
  test("a typo'd real flag is caught", async () => {
    expect(JSON.parse((await runCLI(["search", "--jobag", "7"])).stderr).code).toBe("UNKNOWN_FLAG")
  })
})

describe("numeric flags", () => {
  test("--jobage rejects a fractional value rather than truncating", async () => {
    expect(JSON.parse((await runCLI(["search", "--jobage", "0.5", "--boards", EMPTY])).stderr).code).toBe("BAD_ARG")
  })
  test("--page rejects 0", async () => {
    expect(JSON.parse((await runCLI(["search", "--page", "0", "--boards", EMPTY])).stderr).code).toBe("BAD_ARG")
  })
  test("--limit rejects text", async () => {
    expect(JSON.parse((await runCLI(["search", "--limit", "beaucoup", "--boards", EMPTY])).stderr).code).toBe("BAD_ARG")
  })
})

describe("an empty board list is a configuration state, not a failure", () => {
  // Reporting "0 results" would be a lie: no search happened.
  test("search exits 0 and says nothing is configured", async () => {
    const r = await runCLI(["search", "--boards", EMPTY, "--format", "json"])
    expect(r.exitCode).toBe(0)
    const out = JSON.parse(r.stdout)
    expect(out.meta.configured).toBe(false)
    expect(out.meta.count).toBe(0)
    expect(out.results).toEqual([])
  })
  test("the human-readable form points at the config file", async () => {
    const r = await runCLI(["search", "--boards", EMPTY, "--format", "table"])
    expect(r.exitCode).toBe(0)
    expect(r.stdout).toContain("boards.json")
  })
  test("a missing config file behaves like an empty one", async () => {
    const r = await runCLI(["search", "--boards", join(dir, "absent.json"), "--format", "json"])
    expect(r.exitCode).toBe(0)
    expect(JSON.parse(r.stdout).meta.configured).toBe(false)
  })
})

describe("a malformed config fails loudly", () => {
  test("search exits 1 naming the offending entry", async () => {
    const r = await runCLI(["search", "--boards", BAD])
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toBe("")
    const err = JSON.parse(r.stderr)
    expect(err.code).toBe("BAD_BOARDS_CONFIG")
    expect(err.error).toContain("greenhouse")
  })
  test("the boards command reports the same error", async () => {
    expect((await runCLI(["boards", "--boards", BAD])).exitCode).toBe(1)
  })
})

describe("commands and help", () => {
  test("no arguments prints help and exits 1", async () => {
    const r = await runCLI([])
    expect(r.exitCode).toBe(1)
    expect(r.stdout).toContain("USAGE")
  })
  test("--help exits 0 with usage on stdout and nothing on stderr", async () => {
    const r = await runCLI(["search", "--help"])
    expect(r.exitCode).toBe(0)
    expect(r.stderr).toBe("")
  })
  test("help states that no key is required", async () => {
    expect((await runCLI(["search", "--help"])).stdout).toContain("Aucune clé")
  })
  test("an unknown command exits 1", async () => {
    expect(JSON.parse((await runCLI(["frobnicate"])).stderr).code).toBe("BAD_CMD")
  })
  test("detail without an id exits 1", async () => {
    expect(JSON.parse((await runCLI(["detail"])).stderr).code).toBe("NO_ID")
  })
  test("detail rejects an unparseable reference before any network call", async () => {
    const r = await runCLI(["detail", "https://example.com/x"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ID")
  })
  test("boards lists the configured entries", async () => {
    const r = await runCLI(["boards", "--boards", EMPTY])
    expect(r.exitCode).toBe(0)
    expect(JSON.parse(r.stdout).count).toBe(0)
  })
})
