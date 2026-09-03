import { describe, expect, test } from "bun:test"
import { buildBody, applySalaryFloor, type SearchOpts } from "../src/commands/search.js"
import { CONTRACT_CODES, normalizeOffer } from "../src/helpers.js"

const base: SearchOpts = { page: 1, limit: 25, sort: "date", format: "json" }

describe("buildBody", () => {
  test("maps the query and the département", () => {
    const b = buildBody({ ...base, query: "développeur", departement: "33" })
    expect(b.motsCles).toBe("développeur")
    expect(b.lieux).toEqual(["33"])
  })

  test("no département means no location filter, not an empty string", () => {
    expect(buildBody(base).lieux).toEqual([])
  })

  test("contract names resolve to the verified numeric codes", () => {
    expect(buildBody({ ...base, contract: "cdi" }).typesContrat).toEqual([CONTRACT_CODES.cdi])
    expect(buildBody({ ...base, contract: "cdi,cdd" }).typesContrat).toEqual([
      CONTRACT_CODES.cdi,
      CONTRACT_CODES.cdd,
    ])
  })

  test("an unknown contract name never reaches the wire", () => {
    // Measured 2026-09-03: typesContrat [999999] returns the UNFILTERED total
    // (102 of 102). An unknown code is ignored silently, so a junk value would
    // look like a working filter while filtering nothing. The CLI rejects it
    // before this point; this pins that the builder cannot leak one either.
    expect(buildBody({ ...base, contract: "interim" }).typesContrat).toEqual([])
  })

  test("case and spacing in contract names are tolerated", () => {
    expect(buildBody({ ...base, contract: " CDI " }).typesContrat).toEqual([CONTRACT_CODES.cdi])
  })

  test("pagination is derived from the 1-indexed page", () => {
    expect(buildBody({ ...base, page: 1, limit: 20 }).pagination).toEqual({ range: 20, startIndex: 0 })
    expect(buildBody({ ...base, page: 3, limit: 20 }).pagination).toEqual({ range: 20, startIndex: 40 })
  })

  test("limit is clamped to the client's ceiling", () => {
    const p = buildBody({ ...base, limit: 9999 }).pagination as { range: number }
    expect(p.range).toBeLessThanOrEqual(100)
  })

  test("sort selects the documented shapes", () => {
    expect(buildBody({ ...base, sort: "date" }).sorts).toEqual([
      { type: "DATE", direction: "DESCENDING" },
    ])
    expect(buildBody({ ...base, sort: "pertinence" }).sorts).toEqual([
      { type: "SCORE", direction: "DESCENDING" },
    ])
  })
})

describe("applySalaryFloor", () => {
  const offer = (salaireTexte?: string) =>
    normalizeOffer({ numeroOffre: "X", salaireTexte })

  test("no floor means no filtering", () => {
    const rows = [offer("20 - 25 k€ brut annuel")]
    expect(applySalaryFloor(rows, undefined)).toHaveLength(1)
  })

  test("an offer whose stated maximum is below the floor is dropped", () => {
    expect(applySalaryFloor([offer("20 - 25 k€ brut annuel")], 33000)).toHaveLength(0)
  })

  test("an offer straddling the floor is kept", () => {
    expect(applySalaryFloor([offer("30 - 40 k€ brut annuel")], 33000)).toHaveLength(1)
  })

  test("an offer with NO stated salary is KEPT", () => {
    // A missing figure is not a low one. Dropping every "A négocier" posting
    // would hide a large slice of the market while looking like a filter doing
    // its job - the failure mode is invisible precisely because the result set
    // still looks plausible.
    expect(applySalaryFloor([offer("A négocier")], 33000)).toHaveLength(1)
    expect(applySalaryFloor([offer(undefined)], 33000)).toHaveLength(1)
  })

  test("an open-ended «A partir de» below the floor is kept", () => {
    // max is null, so the offer may well pay above the floor.
    expect(applySalaryFloor([offer("A partir de 30 k€ brut annuel")], 33000)).toHaveLength(1)
  })

  test("the floor is inclusive", () => {
    expect(applySalaryFloor([offer("30 - 33 k€ brut annuel")], 33000)).toHaveLength(1)
  })
})
