#!/usr/bin/env python3
"""Cross-source deduplication for scraped job postings.

The problem this exists for: with France Travail, LinkedIn, freehire, Adzuna and
company careers pages all running, **the same opening arrives several times with
a different URL every time**. Aggregators rewrite links, add tracking parameters,
and normalise titles differently:

    France Travail : "Développeur Full Stack (H/F)"      ACME
    Adzuna         : "Développeur Full Stack F/H"        ACME
    freehire       : "Developpeur full-stack  (H/F)"     ACME SAS

URL-only matching sees three distinct jobs. The user then reads the same posting
three times, and `/rank` scores it three times.

The rule implemented here, in order:

1. **Canonical URL.** Same URL once tracking parameters and case are stripped.
2. **Normalised company + title + date.** Same employer, same role, published
   within a few days.

Deliberately *not* implemented: fuzzy string distance. A near-miss threshold
silently merges two genuinely different openings at the same company — a
back-end and a front-end role on the same team — and the failure is invisible,
because the merged one simply never appears. Exact match after aggressive
normalisation is the conservative choice: it under-merges rather than
over-merges, and an extra row costs a glance while a swallowed row costs an
application.

Usage as a library:

    from dedup import posting_key, deduplicate

Usage as a command (reads a JSON array of postings on stdin):

    cat postings.json | python3 tools/dedup.py
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from datetime import date, datetime

# Tracking and session parameters that change per source without changing the
# destination. Stripping them is what makes two aggregator links comparable.
TRACKING_PARAMS = {
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "adref", "ref", "source", "src", "trk", "trackingid", "originalsubdomain",
    "refid", "position", "pagenum", "recommended", "eburl", "sessionid",
    "gclid", "fbclid", "mc_cid", "mc_eid", "cid",
}

# Gender markers French postings append to almost every title. They carry no
# information about which job this is, and every source formats them
# differently.
GENDER_MARKERS = re.compile(
    r"\(\s*[hf]\s*[/x-]\s*[fh]\s*\)|\b[hf]\s*[/x-]\s*[fh]\b|\(\s*[fh]\s*\)|\bm/f/d\b|\(x/f/m\)",
    re.IGNORECASE,
)

# Legal forms and generic corporate words. "ACME", "ACME SAS" and "ACME France"
# are the same employer.
#
# Applied AFTER punctuation removal, which is why each acronym also has a
# spaced form: "S.A.S." has become "s a s" by that point, and a pattern
# matching only "sas" would miss it. That ordering bug is what the test for
# "Acme S.A.S." catches.
COMPANY_SUFFIXES = re.compile(
    r"\b("
    r"sasu|sas|s a s u|s a s|"
    r"sarl|s a r l|"
    r"eurl|e u r l|"
    r"sca|snc|gie|sa|s a|"
    r"group|groupe|technologies|technology|consulting|france|"
    r"inc|ltd|llc|gmbh|bv"
    r")\b",
    re.IGNORECASE,
)

# Two sources rarely agree on the publication date to the minute, and an
# aggregator often re-dates a posting when it re-indexes it. Three days is wide
# enough to absorb that and narrow enough not to merge a role genuinely
# reposted weeks later.
DATE_TOLERANCE_DAYS = 3


def strip_accents(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", text)
        if unicodedata.category(c) != "Mn"
    )


def normalize_text(text: str | None) -> str:
    """Lowercase, unaccent, drop punctuation, collapse whitespace."""
    if not text:
        return ""
    out = strip_accents(str(text)).lower()
    out = re.sub(r"[^a-z0-9]+", " ", out)
    return re.sub(r"\s+", " ", out).strip()


def normalize_title(title: str | None) -> str:
    """Normalise a job title for comparison across sources."""
    if not title:
        return ""
    out = strip_accents(str(title)).lower()
    out = GENDER_MARKERS.sub(" ", out)
    out = re.sub(r"[^a-z0-9]+", " ", out)
    # Seniority words are kept: "développeur" and "lead développeur" are
    # different jobs, and merging them would hide the one that matters.
    return re.sub(r"\s+", " ", out).strip()


def normalize_company(company: str | None) -> str:
    """Normalise an employer name: unaccent, drop legal forms and punctuation."""
    if not company:
        return ""
    out = strip_accents(str(company)).lower()
    out = re.sub(r"[^a-z0-9]+", " ", out)
    out = COMPANY_SUFFIXES.sub(" ", out)
    return re.sub(r"\s+", " ", out).strip()


def canonical_url(url: str | None) -> str:
    """Strip tracking parameters, fragment, trailing slash and case from a URL."""
    if not url:
        return ""
    raw = str(url).strip()
    raw = raw.split("#", 1)[0]
    if "?" in raw:
        base, query = raw.split("?", 1)
        kept = []
        for part in query.split("&"):
            if not part:
                continue
            name = part.split("=", 1)[0].lower()
            if name in TRACKING_PARAMS:
                continue
            kept.append(part)
        raw = base + ("?" + "&".join(sorted(kept)) if kept else "")
    raw = re.sub(r"^https?://", "", raw, flags=re.IGNORECASE)
    raw = re.sub(r"^www\.", "", raw, flags=re.IGNORECASE)
    return raw.rstrip("/").lower()


def _parse_day(value) -> date | None:
    if not value:
        return None
    text = str(value).strip()
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
    except ValueError:
        pass
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def posting_key(posting: dict) -> tuple[str, str]:
    """Return (kind, key) identifying this posting for deduplication.

    `kind` is "url" or "content", which lets a caller see *why* two postings
    matched rather than only that they did.
    """
    url = canonical_url(posting.get("url"))
    if url:
        return ("url", url)
    return (
        "content",
        f"{normalize_company(posting.get('company'))}|{normalize_title(posting.get('title'))}",
    )


def same_posting(a: dict, b: dict, tolerance_days: int = DATE_TOLERANCE_DAYS) -> bool:
    """True when two postings are the same opening from different sources."""
    ua, ub = canonical_url(a.get("url")), canonical_url(b.get("url"))
    if ua and ub and ua == ub:
        return True

    ca, cb = normalize_company(a.get("company")), normalize_company(b.get("company"))
    ta, tb = normalize_title(a.get("title")), normalize_title(b.get("title"))
    # An empty company or title cannot establish identity: two anonymous
    # postings are not evidence of anything.
    if not ca or not cb or not ta or not tb:
        return False
    if ca != cb or ta != tb:
        return False

    da, db = _parse_day(a.get("date") or a.get("posted_date")), _parse_day(
        b.get("date") or b.get("posted_date")
    )
    # No date on either side: company+title agreement is enough. A missing date
    # is common and should not block a match that is otherwise exact.
    if da is None or db is None:
        return True
    return abs((da - db).days) <= tolerance_days


def deduplicate(postings: list[dict], tolerance_days: int = DATE_TOLERANCE_DAYS) -> list[dict]:
    """Collapse duplicates, keeping the richest copy of each posting.

    "Richest" means the one with the most non-empty fields — an aggregator entry
    with a description and a salary beats a bare listing of the same job. The
    sources that contributed are recorded in `duplicate_sources`, so a merged
    row still shows it was seen more than once.
    """
    kept: list[dict] = []
    for posting in postings:
        if not isinstance(posting, dict):
            continue
        for i, existing in enumerate(kept):
            if not same_posting(existing, posting, tolerance_days):
                continue
            richer, poorer = (
                (posting, existing)
                if _richness(posting) > _richness(existing)
                else (existing, posting)
            )
            merged = dict(richer)
            sources = set(existing.get("duplicate_sources") or [])
            sources.update(posting.get("duplicate_sources") or [])
            for p in (existing, posting):
                label = p.get("portal") or p.get("source")
                if label:
                    sources.add(str(label))
            # Never drop a field one copy has and the other does not.
            for key, value in poorer.items():
                if key != "duplicate_sources" and not merged.get(key):
                    merged[key] = value
            if sources:
                merged["duplicate_sources"] = sorted(sources)
            kept[i] = merged
            break
        else:
            kept.append(dict(posting))
    return kept


def _richness(posting: dict) -> int:
    return sum(1 for v in posting.values() if v not in (None, "", [], {}))


def main(argv=None):
    try:
        postings = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        sys.stderr.write(f"error: stdin is not valid JSON: {exc}\n")
        return 1
    if not isinstance(postings, list):
        sys.stderr.write("error: expected a JSON array of postings\n")
        return 1
    result = deduplicate(postings)
    json.dump(result, sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")
    sys.stderr.write(f"{len(postings)} in, {len(result)} out\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
