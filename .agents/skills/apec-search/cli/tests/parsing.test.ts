import { describe, expect, test } from "bun:test"
import {
  parseSalary, normalizeOffer, offerUrl, contractLabel, parseRetryAfter,
  formatTable, formatPlain, CONTRACT_CODES, MAX_RANGE_SIZE, MAX_WINDOW,
  MIN_INTERVAL_MS, type RawOffer,
} from "../src/helpers.js"

describe("parseSalary — the field this whole source exists for", () => {
  test("parses a range", () => {
    expect(parseSalary("31 - 41 k€ brut annuel")).toEqual({ min: 31000, max: 41000 })
  })

  test("orders the bounds regardless of the order written", () => {
    expect(parseSalary("70 - 42 k€ brut annuel")).toEqual({ min: 42000, max: 70000 })
  })

  test("an open-ended lower bound leaves max null", () => {
    // The bug this pins: reading "A partir de 33 k€" as max = 33000 makes a
    // 33 000 € floor reject an offer that is open-ended upwards - the filter
    // discards exactly what it exists to find.
    expect(parseSalary("A partir de 33 k€ brut annuel")).toEqual({ min: 33000, max: null })
    expect(parseSalary("À partir de 50 k€ brut annuel")).toEqual({ min: 50000, max: null })
  })

  test("an open-ended upper bound leaves min null", () => {
    expect(parseSalary("Jusqu'à 45 k€ brut annuel")).toEqual({ min: null, max: 45000 })
  })

  test("a bare single figure is a point", () => {
    expect(parseSalary("45 k€ brut annuel")).toEqual({ min: 45000, max: 45000 })
  })

  test("«A négocier» yields no figures rather than a zero", () => {
    expect(parseSalary("A négocier")).toEqual({ min: null, max: null })
  })

  test("thin and non-breaking spaces inside numbers do not break the parse", () => {
    expect(parseSalary("42 - 70 k € brut annuel")).toEqual({ min: 42000, max: 70000 })
  })

  test("decimals are honoured", () => {
    expect(parseSalary("32,5 - 41 k€ brut annuel")).toEqual({ min: 32500, max: 41000 })
  })

  test("null and undefined are safe", () => {
    expect(parseSalary(null)).toEqual({ min: null, max: null })
    expect(parseSalary(undefined)).toEqual({ min: null, max: null })
  })

  test("a figure with no k€ unit is ignored, not read as euros", () => {
    // "Poste 35 heures" must never become a 35 000 € salary.
    expect(parseSalary("Poste 35 heures hebdomadaires")).toEqual({ min: null, max: null })
  })
})

describe("normalizeOffer", () => {
  const raw: RawOffer = {
    id: 179228676,
    numeroOffre: "179228676W",
    intitule: "Développeur Java F/H",
    nomCommercial: "KAPA IT",
    lieuTexte: "Bordeaux - 33",
    salaireTexte: "38 - 48 k€ brut annuel",
    texteOffre: "Description tronquée…",
    datePublication: "2026-09-03T15:27:01.000+0000",
    typeContrat: CONTRACT_CODES.cdi,
    contractDuration: 0,
    offreConfidentielle: false,
  }

  test("maps every contract field", () => {
    const r = normalizeOffer(raw)
    expect(r.id).toBe("179228676W")
    expect(r.title).toBe("Développeur Java F/H")
    expect(r.company).toBe("KAPA IT")
    expect(r.location).toBe("Bordeaux - 33")
    expect(r.contractType).toBe("CDI")
    expect(r.salaryMin).toBe(38000)
    expect(r.salaryMax).toBe(48000)
  })

  test("salaryEstimated is present and false, never merely absent", () => {
    // A consumer must be able to tell "not an estimate" from "flag missing".
    // Adzuna serves MODEL-PREDICTED salaries in the same field as real ones;
    // the APEC never does, and says so explicitly.
    const r = normalizeOffer(raw)
    expect(r).toHaveProperty("salaryEstimated")
    expect(r.salaryEstimated).toBe(false)
  })

  test("descriptionTruncated is always true", () => {
    // The APEC truncates texteOffre itself and there is no way to get the rest
    // without an account, so a consumer must never treat it as a full posting.
    expect(normalizeOffer(raw).descriptionTruncated).toBe(true)
  })

  test("a zero contract duration is null, not zero months", () => {
    expect(normalizeOffer(raw).contractDurationMonths).toBeNull()
  })

  test("a real duration is kept", () => {
    expect(normalizeOffer({ ...raw, contractDuration: 7 }).contractDurationMonths).toBe(7)
  })

  test("missing fields become null, never undefined", () => {
    const r = normalizeOffer({ numeroOffre: "X1" })
    expect(r.title).toBeNull()
    expect(r.company).toBeNull()
    expect(r.salary).toBeNull()
    expect(r.confidential).toBeNull()
  })

  test("blank strings are null, not empty strings", () => {
    expect(normalizeOffer({ numeroOffre: "X1", intitule: "   " }).title).toBeNull()
  })
})

describe("offerUrl — never null", () => {
  test("built from numeroOffre", () => {
    expect(offerUrl({ numeroOffre: "179228676W" })).toBe(
      "https://www.apec.fr/candidat/recherche-emploi.html/emploi/detail-offre/179228676W",
    )
  })

  test("falls back to the numeric id", () => {
    // /apply and /rank both read this field; a single null breaks the chain
    // downstream, so there is no code path that yields one.
    expect(offerUrl({ id: 179228676 })).toContain("179228676")
  })

  test("still a string when the offer carries no identifier at all", () => {
    expect(typeof offerUrl({})).toBe("string")
  })
})

describe("contractLabel", () => {
  test("known codes map to labels", () => {
    expect(contractLabel(CONTRACT_CODES.cdi)).toBe("CDI")
    expect(contractLabel(CONTRACT_CODES.cdd)).toBe("CDD")
  })

  test("an unknown code is null, never guessed", () => {
    expect(contractLabel(999999)).toBeNull()
    expect(contractLabel(null)).toBeNull()
    expect(contractLabel(undefined)).toBeNull()
  })
})

describe("parseRetryAfter", () => {
  test("delta-seconds", () => {
    expect(parseRetryAfter("120")).toBe(120000)
  })

  test("HTTP-date", () => {
    const now = Date.now()
    const at = new Date(now + 60000).toUTCString()
    const got = parseRetryAfter(at, now)
    expect(got).not.toBeNull()
    expect(Math.abs((got as number) - 60000)).toBeLessThan(1500)
  })

  test("a past date clamps to zero rather than going negative", () => {
    const now = Date.now()
    expect(parseRetryAfter(new Date(now - 60000).toUTCString(), now)).toBe(0)
  })

  test("garbage degrades to plain backoff instead of throwing", () => {
    expect(parseRetryAfter("bientôt")).toBeNull()
    expect(parseRetryAfter(null)).toBeNull()
  })
})

describe("volume ceilings are deliberately tighter than francetravail-search", () => {
  test("page size and window are capped low", () => {
    // France Travail is an official API used under a published reuse licence.
    // This is an undocumented endpoint on a site that merely does not forbid
    // us. Inferred permission gets a smaller footprint.
    expect(MAX_RANGE_SIZE).toBeLessThanOrEqual(100)
    expect(MAX_WINDOW).toBeLessThanOrEqual(200)
  })

  test("at least one second between calls", () => {
    expect(MIN_INTERVAL_MS).toBeGreaterThanOrEqual(1000)
  })
})

describe("formatting", () => {
  const rows = [normalizeOffer({ numeroOffre: "1W", intitule: "Dev", nomCommercial: "ACME" })]

  test("empty results say so in both formats", () => {
    expect(formatTable([])).toContain("Aucune offre")
    expect(formatPlain([])).toContain("Aucune offre")
  })

  test("table columns never run into each other", () => {
    const long = normalizeOffer({
      numeroOffre: "2W",
      intitule: "X".repeat(120),
      nomCommercial: "Y".repeat(120),
      salaireTexte: "Z".repeat(120),
    })
    for (const line of formatTable([long]).trimEnd().split("\n").slice(2)) {
      expect(line).not.toMatch(/[XYZ]\d{4}-/)
    }
  })

  test("plain output carries the URL", () => {
    expect(formatPlain(rows)).toContain("https://www.apec.fr/")
  })
})
