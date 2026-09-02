import { describe, expect, test } from "bun:test"
import {
  htmlToText, listUrl, matchesLocation, matchesQuery, normalizeGreenhouse,
  normalizeLever, parseRetryAfter, stripDetail, withinJobage,
} from "../src/helpers.js"
import { parseBoards, validateBoard, BoardsConfigError } from "../src/boards.js"
import { parseRef } from "../src/commands/detail.js"

const GH_CFG = { platform: "greenhouse" as const, board: "doctolib", name: "Doctolib" }
const LV_CFG = { platform: "lever" as const, board: "swile", name: "Swile" }

const GH_RAW = {
  id: 7583949003, title: "Senior Data Ops engineer (x/f/m)",
  absolute_url: "https://job-boards.greenhouse.io/doctolib/jobs/7583949003",
  first_published: "2026-08-25T10:00:00Z", updated_at: "2026-09-02T08:00:00Z",
  location: { name: "Paris, Paris, France" },
  content: "&lt;p&gt;Vous rejoignez l'équipe &amp;amp; data.&lt;/p&gt;",
  metadata: [{ name: "Employment Type", value: "Unlimited Contract" }],
  departments: [{ name: "Engineering" }],
}
const LV_RAW = {
  id: "a1b2c3d4-0000-1111-2222-333344445555", text: "Staff Security Engineer",
  hostedUrl: "https://jobs.lever.co/swile/a1b2c3d4-0000-1111-2222-333344445555",
  applyUrl: "https://jobs.lever.co/swile/a1b2c3d4/apply",
  createdAt: 1788300000000, descriptionPlain: "Sécuriser la plateforme.",
  categories: { location: "Toulouse, France", team: "Security", commitment: "Full-time" },
}

describe("endpoints", () => {
  test("greenhouse asks for the description in the list call", () => {
    // content=true saves one request per posting in `detail`.
    expect(listUrl(GH_CFG)).toContain("content=true")
    expect(listUrl(GH_CFG)).toContain("/boards/doctolib/jobs")
  })
  test("lever uses the json mode", () => {
    expect(listUrl(LV_CFG)).toBe("https://api.lever.co/v0/postings/swile?mode=json")
  })
  test("board ids are URL-encoded", () => {
    expect(listUrl({ platform: "greenhouse", board: "a b" })).toContain("a%20b")
  })
})

describe("normalisation — the portal contract", () => {
  test("greenhouse maps every contract field", () => {
    const j = normalizeGreenhouse(GH_RAW, GH_CFG)
    expect(j.id).toBe("7583949003")
    expect(j.title).toBe("Senior Data Ops engineer (x/f/m)")
    expect(j.company).toBe("Doctolib")
    expect(j.location).toBe("Paris, Paris, France")
    expect(j.url).toStartWith("https://job-boards.greenhouse.io/")
    expect(j.contractType).toBe("Unlimited Contract")
    expect(j.team).toBe("Engineering")
  })

  // updated_at moves on every edit; using it would make an old posting look new.
  test("greenhouse prefers first_published over updated_at", () => {
    expect(normalizeGreenhouse(GH_RAW, GH_CFG).date).toBe("2026-08-25T10:00:00Z")
    const noFirst = { ...GH_RAW, first_published: undefined }
    expect(normalizeGreenhouse(noFirst, GH_CFG).date).toBe("2026-09-02T08:00:00Z")
  })

  test("lever maps every contract field", () => {
    const j = normalizeLever(LV_RAW, LV_CFG)
    expect(j.title).toBe("Staff Security Engineer")
    expect(j.company).toBe("Swile")
    expect(j.location).toBe("Toulouse, France")
    expect(j.contractType).toBe("Full-time")
    expect(j.date).toBe(new Date(1788300000000).toISOString())
  })

  test("url is never empty, even on a bare payload", () => {
    expect(normalizeGreenhouse({ id: 1 }, GH_CFG).url).toContain("/doctolib/jobs/1")
    expect(normalizeLever({ id: "x" }, LV_CFG).url).toContain("/swile/x")
  })

  test("every contract key is present when the payload is empty", () => {
    const j = stripDetail(normalizeGreenhouse({}, GH_CFG))
    for (const k of ["id", "title", "company", "location", "date", "url"]) {
      expect(Object.keys(j)).toContain(k)
    }
    expect(j.title).toBeNull()
  })

  test("stripDetail removes the heavy fields from search output", () => {
    const j = stripDetail(normalizeGreenhouse(GH_RAW, GH_CFG))
    expect(Object.keys(j)).not.toContain("description")
    expect(Object.keys(j)).not.toContain("applyUrl")
  })

  test("the board id is the company fallback when no name is set", () => {
    expect(normalizeLever(LV_RAW, { platform: "lever", board: "swile" }).company).toBe("swile")
  })
})

describe("htmlToText", () => {
  test("decodes escaped HTML and strips tags", () => {
    expect(normalizeGreenhouse(GH_RAW, GH_CFG).description).toBe("Vous rejoignez l'équipe & data.")
  })
  test("turns block ends into newlines", () => {
    expect(htmlToText("<p>un</p><p>deux</p>")).toBe("un\ndeux")
  })
  test("empty and null degrade to null", () => {
    expect(htmlToText(null)).toBeNull()
    expect(htmlToText("<p> </p>")).toBeNull()
  })
})

describe("client-side filtering", () => {
  const j = stripDetail(normalizeGreenhouse(GH_RAW, GH_CFG))
  test("comma-separated query terms are ANDed", () => {
    expect(matchesQuery(j, "data,engineer")).toBe(true)
    expect(matchesQuery(j, "data,rust")).toBe(false)
  })
  test("an absent query matches everything", () => {
    expect(matchesQuery(j, undefined)).toBe(true)
  })
  test("query matches the team as well as the title", () => {
    expect(matchesQuery(j, "engineering")).toBe(true)
  })
  test("comma-separated locations are ORed", () => {
    expect(matchesLocation(j, "bordeaux,paris")).toBe(true)
    expect(matchesLocation(j, "bordeaux,lyon")).toBe(false)
  })
  test("jobage keeps a recent posting and drops an old one", () => {
    const now = new Date("2026-09-03T00:00:00Z")
    expect(withinJobage(j, 30, now)).toBe(true)
    expect(withinJobage(j, 3, now)).toBe(false)
  })
  // An undated posting cannot be proven recent, so a freshness filter excludes
  // it rather than assuming it qualifies.
  test("an undated posting is excluded by any jobage filter", () => {
    const undated = stripDetail(normalizeGreenhouse({ id: 1 }, GH_CFG))
    expect(withinJobage(undated, 30)).toBe(false)
    expect(withinJobage(undated, undefined)).toBe(true)
  })
})

describe("boards configuration", () => {
  test("accepts a plain array and a wrapped object", () => {
    const a = parseBoards('[{"platform":"lever","board":"swile"}]')
    const b = parseBoards('{"boards":[{"platform":"lever","board":"swile"}]}')
    expect(a).toEqual(b)
  })
  test("rejects an unknown platform, naming the valid ones", () => {
    expect(() => parseBoards('[{"platform":"ashby","board":"x"}]')).toThrow(/greenhouse/)
  })
  test("rejects a missing board id", () => {
    expect(() => parseBoards('[{"platform":"lever"}]')).toThrow(/board/)
  })
  // The board id goes straight into a URL path.
  test("rejects a board id with path characters", () => {
    expect(() => parseBoards('[{"platform":"lever","board":"a/../b"}]')).toThrow()
    expect(validateBoard({ platform: "lever", board: "ok-name_1.2" }, 0)).toBeNull()
  })
  test("invalid JSON produces a typed error, not a crash", () => {
    expect(() => parseBoards("{ not json")).toThrow(BoardsConfigError)
  })
  test("a non-array payload is rejected", () => {
    expect(() => parseBoards('{"companies":[]}')).toThrow(/array/)
  })
})

describe("detail references", () => {
  test("parses platform:board:id", () => {
    expect(parseRef("greenhouse:doctolib:7583949003")).toEqual({
      platform: "greenhouse", board: "doctolib", id: "7583949003",
    })
  })
  test("parses a greenhouse posting URL", () => {
    expect(parseRef("https://job-boards.greenhouse.io/doctolib/jobs/7583949003")?.board).toBe("doctolib")
  })
  test("parses a lever posting URL", () => {
    const r = parseRef("https://jobs.lever.co/swile/a1b2c3d4-0000-1111-2222-333344445555")
    expect(r?.platform).toBe("lever")
    expect(r?.board).toBe("swile")
  })
  test("round-trips a url this CLI itself emits", () => {
    const url = normalizeLever(LV_RAW, LV_CFG).url
    expect(parseRef(url)?.id).toBe(LV_RAW.id)
  })
  test("rejects an unparseable reference", () => {
    expect(parseRef("https://example.com/jobs/1")).toBeNull()
    expect(parseRef("")).toBeNull()
  })
  test("rejects an unsupported platform prefix", () => {
    expect(parseRef("ashby:acme:123")).toBeNull()
  })
})

describe("parseRetryAfter", () => {
  test("delta-seconds", () => { expect(parseRetryAfter("30")).toBe(30_000) })
  test("junk degrades to null", () => { expect(parseRetryAfter("soon")).toBeNull() })
})
