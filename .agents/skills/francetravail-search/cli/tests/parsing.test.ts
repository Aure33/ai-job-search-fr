import { describe, expect, test } from "bun:test"
import {
  buildRange,
  CANDIDATE_DETAIL_BASE,
  extractOfferId,
  isoStamp,
  jobageWindow,
  MAX_RANGE_SIZE,
  MAX_WINDOW,
  normalizeDetail,
  normalizeOffer,
  offerUrl,
  partnerName,
  partnerUrl,
  parseContentRange,
  parseRetryAfter,
  tempsPlein,
  type RawOffer,
} from "../src/helpers.js"

/** A realistic offer, shaped after the documented `Offre` structure. */
const OFFER: RawOffer = {
  id: "196MVXR",
  intitule: "Développeur web F/H",
  dateCreation: "2026-08-28T09:12:00.000Z",
  dateActualisation: "2026-08-29T11:00:00.000Z",
  lieuTravail: { libelle: "33 - BORDEAUX", commune: "33063" },
  entreprise: { nom: "ACME SAS", description: "ESN bordelaise", url: "https://acme.example" },
  typeContrat: "CDI",
  typeContratLibelle: "Contrat à durée indéterminée",
  origineOffre: {
    origine: "2",
    urlOrigine: "https://candidat.francetravail.fr/offres/recherche/detail/196MVXR",
    partenaires: [
      { nom: "METEOJOB", url: "https://www.meteojob.com/jobs/56372369", logo: "https://x/logo.png" },
    ],
  },
  experienceExige: "S",
  experienceLibelle: "2 An(s)",
  salaire: { libelle: "Annuel de 38000.0 Euros à 45000.0 Euros sur 12 mois" },
  dureeTravailLibelle: "35H Travail en journée",
  dureeTravailLibelleConverti: "Temps plein",
  alternance: false,
  romeCode: "M1805",
  romeLibelle: "Développeur / Développeuse informatique",
  description: "Vous rejoignez une équipe produit.",
  langues: [{ libelle: "Anglais", exigence: "S" }],
  competences: [{ libelle: "Python", exigence: "E" }],
  contact: { urlPostulation: "https://acme.example/apply" },
  nombrePostes: 2,
  accessibleTH: true,
  secteurActiviteLibelle: "Programmation informatique",
  qualificationLibelle: "Cadre",
}

describe("offerUrl — the url field is never null", () => {
  test("prefers origineOffre.urlOrigine when present", () => {
    expect(offerUrl(OFFER)).toBe(
      "https://candidat.francetravail.fr/offres/recherche/detail/196MVXR",
    )
  })

  // /apply and /rank both fetch this field. A null would break the whole
  // downstream chain, so the fallback is mandatory, not cosmetic.
  test("falls back to the candidate permalink when urlOrigine is missing", () => {
    const url = offerUrl({ id: "ABC1234" })
    expect(url).toBe(`${CANDIDATE_DETAIL_BASE}/ABC1234`)
  })

  test("falls back when origineOffre exists but urlOrigine is empty or blank", () => {
    expect(offerUrl({ id: "ABC1234", origineOffre: { urlOrigine: "" } })).toBe(
      `${CANDIDATE_DETAIL_BASE}/ABC1234`,
    )
    expect(offerUrl({ id: "ABC1234", origineOffre: { urlOrigine: "   " } })).toBe(
      `${CANDIDATE_DETAIL_BASE}/ABC1234`,
    )
  })

  test("falls back when origineOffre is null", () => {
    expect(offerUrl({ id: "ABC1234", origineOffre: null })).toBe(
      `${CANDIDATE_DETAIL_BASE}/ABC1234`,
    )
  })

  test("normalizeOffer never emits a null url, even on a near-empty offer", () => {
    const r = normalizeOffer({ id: "XYZ9876" })
    expect(r.url).toBe(`${CANDIDATE_DETAIL_BASE}/XYZ9876`)
    expect(r.url).not.toBeNull()
  })
})

describe("partnerUrl — the employer's own posting, when a partner relays it", () => {
  // Measured on live data: urlOrigine is always the France Travail permalink,
  // so the partner link is the only route to the employer's own posting — which
  // is what /apply prefers over an aggregator listing.
  test("reads the first partner url", () => {
    expect(partnerUrl(OFFER)).toBe("https://www.meteojob.com/jobs/56372369")
    expect(partnerName(OFFER)).toBe("METEOJOB")
  })

  test("is null for a native France Travail offer, which is normal", () => {
    const native: RawOffer = {
      id: "1",
      origineOffre: { origine: "1", urlOrigine: "https://candidat.francetravail.fr/offres/recherche/detail/1" },
    }
    expect(partnerUrl(native)).toBeNull()
    expect(partnerName(native)).toBeNull()
  })

  test("is null when the partners array is empty or missing a url", () => {
    expect(partnerUrl({ id: "1", origineOffre: { partenaires: [] } })).toBeNull()
    expect(partnerUrl({ id: "1", origineOffre: { partenaires: [{ nom: "X" }] } })).toBeNull()
  })

  test("normalizeOffer always carries both keys, null when absent", () => {
    const r = normalizeOffer({ id: "1" })
    expect(Object.keys(r)).toContain("partnerUrl")
    expect(Object.keys(r)).toContain("partnerName")
    expect(r.partnerUrl).toBeNull()
  })

  test("the partner link never replaces url — both are emitted", () => {
    const r = normalizeOffer(OFFER)
    expect(r.url).toBe("https://candidat.francetravail.fr/offres/recherche/detail/196MVXR")
    expect(r.partnerUrl).toBe("https://www.meteojob.com/jobs/56372369")
  })
})

describe("normalizeOffer — contract fields", () => {
  const r = normalizeOffer(OFFER)

  test("maps the documented fields", () => {
    expect(r.id).toBe("196MVXR")
    expect(r.title).toBe("Développeur web F/H")
    expect(r.company).toBe("ACME SAS")
    expect(r.location).toBe("33 - BORDEAUX")
    expect(r.date).toBe("2026-08-28T09:12:00.000Z")
    expect(r.contractType).toBe("Contrat à durée indéterminée")
  })

  test("every contract key is present even when the offer is empty", () => {
    const empty = normalizeOffer({ id: "0000000" })
    for (const key of ["id", "title", "company", "location", "date", "url"]) {
      expect(Object.keys(empty)).toContain(key)
    }
    expect(empty.title).toBeNull()
    expect(empty.company).toBeNull()
    expect(empty.location).toBeNull()
    expect(empty.date).toBeNull()
  })

  test("blank strings normalise to null rather than empty strings", () => {
    const r2 = normalizeOffer({ id: "1", intitule: "   ", entreprise: { nom: "" } })
    expect(r2.title).toBeNull()
    expect(r2.company).toBeNull()
  })

  // experienceExige is the OUTPUT field name; experienceExigence is the input
  // filter. Mixing them up silently yields null on every result.
  test("reads experienceExige, not the input filter name", () => {
    expect(r.experienceExige).toBe("S")
    expect(r.experienceLibelle).toBe("2 An(s)")
  })
})

describe("tempsPlein — a label, not a boolean, in the API", () => {
  test("maps the two known labels", () => {
    expect(tempsPlein({ dureeTravailLibelleConverti: "Temps plein" })).toBe(true)
    expect(tempsPlein({ dureeTravailLibelleConverti: "Temps partiel" })).toBe(false)
  })
  test("returns null when absent or unrecognised", () => {
    expect(tempsPlein({})).toBeNull()
    expect(tempsPlein({ dureeTravailLibelleConverti: "Autre" })).toBeNull()
  })
})

describe("normalizeDetail", () => {
  const d = normalizeDetail(OFFER)

  test("carries the detail-only fields required by the portal contract", () => {
    expect(d.description).toBe("Vous rejoignez une équipe produit.")
    expect(d.salaire).toBe("Annuel de 38000.0 Euros à 45000.0 Euros sur 12 mois")
    expect(d.contractType).toBe("Contrat à durée indéterminée")
    expect(d.experienceLibelle).toBe("2 An(s)")
  })

  test("exposes languages so the Language Gate has something to read", () => {
    expect(d.langues).toEqual([{ libelle: "Anglais", exigence: "S" }])
  })

  test("empty lists normalise to null, not []", () => {
    const d2 = normalizeDetail({ id: "1", langues: [], competences: null })
    expect(d2.langues).toBeNull()
    expect(d2.competences).toBeNull()
  })
})

describe("isoStamp / jobageWindow", () => {
  // toISOString() emits milliseconds; the API rejects that format.
  test("strips milliseconds", () => {
    expect(isoStamp(new Date("2026-09-02T10:00:00.123Z"))).toBe("2026-09-02T10:00:00Z")
    expect(isoStamp(new Date("2026-09-02T10:00:00.000Z"))).toBe("2026-09-02T10:00:00Z")
  })

  test("builds the min/max pair the API requires together", () => {
    const now = new Date("2026-09-02T12:00:00.000Z")
    const w = jobageWindow(7, now)
    expect(w.max).toBe("2026-09-02T12:00:00Z")
    expect(w.min).toBe("2026-08-26T12:00:00Z")
  })

  test("no millisecond fragment survives in either bound", () => {
    const w = jobageWindow(3, new Date("2026-09-02T12:00:00.777Z"))
    expect(w.min).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    expect(w.max).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  })
})

describe("buildRange — pagination stays inside the scrape window", () => {
  test("first page starts at 0", () => {
    expect(buildRange(1, 25)?.header).toBe("0-24")
  })

  test("second page continues where the first stopped", () => {
    expect(buildRange(2, 25)?.header).toBe("25-49")
  })

  test("caps the page size at the API maximum", () => {
    expect(buildRange(1, 500)?.header).toBe(`0-${MAX_RANGE_SIZE - 1}`)
  })

  test("clamps the last page to the window instead of overrunning it", () => {
    // Page 2 at the maximum size would reach index 299, exactly the window edge.
    expect(buildRange(2, 150)?.header).toBe(`150-${MAX_WINDOW - 1}`)
    // Page 3 would start at 300, i.e. past the window → refused outright.
    expect(buildRange(3, 150)).toBeNull()
  })

  test("refuses a page that starts past the window", () => {
    expect(buildRange(100, 25)).toBeNull()
  })
})

describe("parseContentRange", () => {
  test("reads the documented header shape", () => {
    expect(parseContentRange("offres 0-49/1234")).toEqual({ first: 0, last: 49, total: 1234 })
  })
  test("tolerates spacing variants", () => {
    expect(parseContentRange("offres 0 - 49 / 7")).toEqual({ first: 0, last: 49, total: 7 })
  })
  test("returns null when absent or unparseable", () => {
    expect(parseContentRange(null)).toBeNull()
    expect(parseContentRange("offres")).toBeNull()
  })
})

describe("parseRetryAfter", () => {
  test("reads delta-seconds", () => {
    expect(parseRetryAfter("30")).toBe(30_000)
  })
  test("reads an HTTP-date", () => {
    const now = Date.parse("2026-09-02T12:00:00Z")
    expect(parseRetryAfter("Wed, 02 Sep 2026 12:00:10 GMT", now)).toBe(10_000)
  })
  test("never returns a negative wait for a past date", () => {
    const now = Date.parse("2026-09-02T12:00:00Z")
    expect(parseRetryAfter("Wed, 02 Sep 2026 11:59:00 GMT", now)).toBe(0)
  })
  test("degrades to null on junk so plain backoff takes over", () => {
    expect(parseRetryAfter(null)).toBeNull()
    expect(parseRetryAfter("soon")).toBeNull()
  })
})

describe("extractOfferId", () => {
  test("accepts a bare id", () => {
    expect(extractOfferId("196MVXR")).toBe("196MVXR")
  })
  test("accepts a candidate permalink", () => {
    expect(
      extractOfferId("https://candidat.francetravail.fr/offres/recherche/detail/196MVXR"),
    ).toBe("196MVXR")
  })
  test("round-trips the url a search result emits", () => {
    const url = normalizeOffer({ id: "ABC1234" }).url
    expect(extractOfferId(url)).toBe("ABC1234")
  })
  test("rejects something that is not an id", () => {
    expect(extractOfferId("https://example.com/jobs")).toBeNull()
    expect(extractOfferId("")).toBeNull()
  })
})
