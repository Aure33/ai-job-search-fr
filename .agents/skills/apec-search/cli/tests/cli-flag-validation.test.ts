import { describe, expect, test } from "bun:test"

const CLI = new URL("../src/cli.ts", import.meta.url).pathname

async function run(args: string[]): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn(["bun", "run", CLI, ...args], { stdout: "pipe", stderr: "pipe" })
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  return { code: await proc.exited, out, err }
}

const errorOf = (err: string) => JSON.parse(err.trim().split("\n").pop() as string)

describe("flags are never dropped in silence", () => {
  test("an unknown flag is a hard error", async () => {
    // A discarded filter changes the result set with no error at all - the
    // search still "works", it just answers a different question.
    const r = await run(["search", "--departement", "33", "--wat", "x"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).code).toBe("UNKNOWN_FLAG")
  })

  test("an unknown contract type is refused, not forwarded", async () => {
    // The APEC IGNORES a code it does not know and returns everything, so
    // forwarding a typo would produce a filter that filters nothing.
    const r = await run(["search", "--contract", "interim"])
    expect(r.code).toBe(1)
    const e = errorOf(r.err)
    expect(e.code).toBe("BAD_ARG")
    expect(e.error).toContain("cdi")
  })

  test("a bad département is refused", async () => {
    const r = await run(["search", "--departement", "Bordeaux"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).code).toBe("BAD_ARG")
  })

  test("a non-integer limit is refused rather than truncated", async () => {
    const r = await run(["search", "--limit", "2.5"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).code).toBe("BAD_ARG")
  })

  test("a limit above the ceiling is refused with the reason", async () => {
    const r = await run(["search", "--limit", "500"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).error).toContain("100")
  })

  test("a bad sort is refused", async () => {
    const r = await run(["search", "--sort", "salaire"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).code).toBe("BAD_ARG")
  })

  test("an unknown command is refused", async () => {
    const r = await run(["fetch"])
    expect(r.code).toBe(1)
    expect(errorOf(r.err).code).toBe("BAD_CMD")
  })
})

describe("detail is refused with the reason, never faked", () => {
  test("`detail` explains the 401 instead of pretending", async () => {
    // The full text is behind an APEC account and this repo does not work
    // around authentication walls. Saying so beats returning a truncated
    // excerpt dressed up as a full posting.
    const r = await run(["detail", "179228676W"])
    expect(r.code).toBe(1)
    const e = errorOf(r.err)
    expect(e.code).toBe("DETAIL_UNSUPPORTED")
    expect(e.error).toContain("401")
  })
})

describe("help", () => {
  test("no command prints usage and exits non-zero", async () => {
    const r = await run([])
    expect(r.code).toBe(1)
    expect(r.out).toContain("USAGE")
  })

  test("the personal-use warning is in the help text itself", async () => {
    // Not only in SKILL.md: whoever runs the CLI directly must see it too.
    const r = await run(["search", "--help"])
    expect(r.code).toBe(0)
    expect(r.out).toContain("USAGE PERSONNEL")
  })

  test("the help names the accepted contract values", async () => {
    const r = await run(["search", "--help"])
    expect(r.out).toContain("cdi")
  })
})
