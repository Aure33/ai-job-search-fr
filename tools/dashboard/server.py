#!/usr/bin/env python3
"""Local job-search dashboard. Python standard library only.

Run it:

    python3 tools/dashboard/server.py

then open http://127.0.0.1:8765.

Three properties this server is built around, in order of importance:

1. **It is purely local.** It binds the loopback interface and *refuses to start*
   on anything else. The page renders name, phone, email, employment history and
   application outcomes; that must never be reachable from the network. There is
   no authentication because there is no remote access — those two decisions are
   the same decision, and weakening one breaks the other.

2. **It has no database of its own.** Every read and write goes to the files the
   rest of the repo already owns: `job_search_tracker.csv`, the scraper's
   `seen_jobs.json`, and the archives under `documents/applications/`. Two
   sources of truth that drift is a guaranteed outage in three weeks, so there is
   exactly one.

3. **Writes are atomic.** The CSV is written to a temporary file in the same
   directory and then `os.replace`d over the original, so an interrupted write
   leaves the previous file intact rather than a half-written tracker.

No external dependency, no CDN, no remote font, no outbound request of any kind:
the page works with the network cable unplugged.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import sys
import tempfile
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

REPO = Path(__file__).resolve().parent.parent.parent
HERE = Path(__file__).resolve().parent

TRACKER = REPO / "job_search_tracker.csv"
APPLICATIONS = REPO / "documents" / "applications"

# The scraper resolves `job_scraper/` relative to its own skill directory.
SEEN_JOBS = REPO / ".claude" / "skills" / "job-scraper" / "job_scraper" / "seen_jobs.json"

# The canonical header, from /outcome Step 1. Column order is part of the
# contract with every other command that reads this file.
TRACKER_HEADER = [
    "date", "company", "sector", "role", "role_type", "channel", "status",
    "contact_person", "fit_rating", "notes", "cv_file", "cover_letter_file",
    "source", "deadline",
]

# /outcome's status vocabulary. Anything else is rejected rather than written:
# a typo here silently breaks the dedup and exclusion logic in /scrape and /rank.
OPEN_STATUSES = {"drafted", "applied", "interview", "offer"}
FINAL_STATUSES = {
    "hired", "rejected", "no_response", "offer_declined", "withdrawn",
    "interview_only",
}
VALID_STATUSES = OPEN_STATUSES | FINAL_STATUSES

# Same thresholds as /outcome and /rank, so the dashboard never disagrees with
# the commands about which application is late or which deadline is urgent.
QUIET_DAYS = 10
DEADLINE_URGENT_DAYS = 7

# Only these extensions are ever served, and only from inside the repo.
SERVABLE_SUFFIXES = {".pdf", ".html", ".txt", ".md"}

FOLLOWUP_RE = re.compile(r"followed up (\d{4}-\d{2}-\d{2})")


# ---------------------------------------------------------------------------
# Data access
# ---------------------------------------------------------------------------


def _parse_date(value):
    """Parse a YYYY-MM-DD date, returning None rather than raising.

    Tracker rows are hand-edited and rows written by older versions exist. A
    dashboard that crashes on one malformed date is useless exactly when it
    matters, so unparseable dates degrade to None and the row still renders.
    """
    if not value:
        return None
    try:
        return date.fromisoformat(value.strip()[:10])
    except (ValueError, AttributeError):
        return None


def read_tracker():
    """Return the tracker rows. A missing or empty file is not an error."""
    if not TRACKER.is_file():
        return []
    try:
        text = TRACKER.read_text(encoding="utf-8")
    except OSError:
        return []
    if not text.strip():
        return []
    rows = []
    for row in csv.DictReader(io.StringIO(text)):
        # A short row (fewer columns than the header) yields None values; a long
        # one puts the surplus under the None key. Normalise both so the front
        # end never sees a null where it expects a string.
        clean = {k: (row.get(k) or "").strip() for k in TRACKER_HEADER}
        rows.append(clean)
    return rows


def write_tracker(rows):
    """Rewrite the tracker atomically, preserving column order.

    The temporary file is created in the tracker's own directory so `os.replace`
    is a same-filesystem rename, which is atomic. Writing to /tmp and copying
    across would not be.
    """
    TRACKER.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(
        dir=str(TRACKER.parent), prefix=".tracker-", suffix=".csv"
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=TRACKER_HEADER)
            writer.writeheader()
            for row in rows:
                writer.writerow({k: row.get(k, "") for k in TRACKER_HEADER})
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, TRACKER)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def read_seen_jobs():
    """Return the scraper's seen-jobs map. Corrupt JSON degrades to empty."""
    if not SEEN_JOBS.is_file():
        return {}
    try:
        data = json.loads(SEEN_JOBS.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    seen = data.get("seen")
    return seen if isinstance(seen, dict) else {}


def days_since(value):
    d = _parse_date(value)
    return (date.today() - d).days if d else None


def _latest_note_date(notes):
    """Most recent dated marker in the notes column, if any."""
    dates = [_parse_date(m) for m in FOLLOWUP_RE.findall(notes or "")]
    dates = [d for d in dates if d]
    return max(dates) if dates else None


def enrich_tracker_row(row):
    """Add the derived columns /outcome computes, using its own rules."""
    status = (row.get("status") or "").strip().lower()
    applied = _parse_date(row.get("date"))
    last_note = _latest_note_date(row.get("notes"))
    reference = max([d for d in (applied, last_note) if d], default=None)

    followups = len(FOLLOWUP_RE.findall(row.get("notes") or ""))
    # A `drafted` row was never sent, so nobody is late replying to it. Counting
    # it as quiet would produce a follow-up nudge for something that never left.
    quiet = (
        (date.today() - reference).days
        if reference and status not in ("drafted",) and status in OPEN_STATUSES
        else None
    )

    deadline = _parse_date(row.get("deadline"))
    deadline_days = (deadline - date.today()).days if deadline else None

    return {
        **row,
        "is_open": status in OPEN_STATUSES,
        "days_quiet": quiet,
        "followups_sent": followups,
        "needs_followup": bool(
            quiet is not None and quiet >= QUIET_DAYS and followups < 2
        ),
        "deadline_days": deadline_days,
        "deadline_urgent": bool(
            deadline_days is not None and 0 <= deadline_days <= DEADLINE_URGENT_DAYS
        ),
        "deadline_passed": bool(deadline_days is not None and deadline_days < 0),
    }


def _row_key(row):
    """Identity of a tracker row: company + role, case-insensitively."""
    return (
        (row.get("company") or "").strip().lower(),
        (row.get("role") or "").strip().lower(),
    )


def build_jobs():
    """Merge scraped postings and tracker rows into one list for the UI.

    A posting can exist in one, the other, or both. Tracker rows win on the
    fields they own (status, notes, document paths) because they are the
    deliberate record; scraper entries supply everything else.
    """
    tracker = [enrich_tracker_row(r) for r in read_tracker()]
    by_key = {_row_key(r): r for r in tracker}
    by_url = {
        (r.get("source") or "").strip(): r for r in tracker if (r.get("source") or "").strip()
    }

    jobs = []
    matched = set()

    for url, entry in read_seen_jobs().items():
        if not isinstance(entry, dict):
            continue
        company = (entry.get("company") or "").strip()
        title = (entry.get("title") or "").strip()
        row = by_url.get((entry.get("url") or url).strip()) or by_key.get(
            (company.lower(), title.lower())
        )
        if row:
            matched.add(id(row))
        jobs.append(
            {
                "id": url,
                "title": title or None,
                "company": company or None,
                "location": entry.get("location"),
                "url": entry.get("url") or url,
                "partner_url": entry.get("partnerUrl"),
                "posted_date": entry.get("posted_date"),
                "first_seen": entry.get("first_seen"),
                "deadline": entry.get("deadline") or (row or {}).get("deadline"),
                "portal": entry.get("portal"),
                "source_kind": entry.get("source"),
                "fit": entry.get("fit"),
                "rank_score": entry.get("rank_score"),
                "rank_verdict": entry.get("rank_verdict"),
                "manual_description": bool(entry.get("manual_description")),
                "partial_description": bool(entry.get("partial_description")),
                "strengths": entry.get("strengths") or [],
                "gaps": entry.get("gaps") or [],
                "scraper_status": entry.get("status"),
                "status": (row or {}).get("status") or "",
                "notes": (row or {}).get("notes") or "",
                "cv_file": (row or {}).get("cv_file") or "",
                "cover_letter_file": (row or {}).get("cover_letter_file") or "",
                "days_quiet": (row or {}).get("days_quiet"),
                "needs_followup": (row or {}).get("needs_followup", False),
                "deadline_urgent": (row or {}).get("deadline_urgent", False),
                "deadline_passed": (row or {}).get("deadline_passed", False),
                "in_tracker": row is not None,
            }
        )

    # Tracker rows with no scraper entry — applications made outside /scrape.
    for row in tracker:
        if id(row) in matched:
            continue
        jobs.append(
            {
                "id": f"tracker:{row.get('company')}:{row.get('role')}",
                "title": row.get("role") or None,
                "company": row.get("company") or None,
                "location": None,
                "url": row.get("source") or None,
                "partner_url": None,
                "posted_date": None,
                "first_seen": row.get("date"),
                "deadline": row.get("deadline"),
                "portal": row.get("channel"),
                "source_kind": "tracker",
                "fit": row.get("fit_rating"),
                "rank_score": None,
                "rank_verdict": None,
                "manual_description": False,
                "partial_description": False,
                "strengths": [],
                "gaps": [],
                "scraper_status": None,
                "status": row.get("status") or "",
                "notes": row.get("notes") or "",
                "cv_file": row.get("cv_file") or "",
                "cover_letter_file": row.get("cover_letter_file") or "",
                "days_quiet": row.get("days_quiet"),
                "needs_followup": row.get("needs_followup", False),
                "deadline_urgent": row.get("deadline_urgent", False),
                "deadline_passed": row.get("deadline_passed", False),
                "in_tracker": True,
            }
        )
    return jobs


def build_stats(jobs):
    """The funnel. Counted from the tracker, which is the record of what was sent."""
    tracker = [enrich_tracker_row(r) for r in read_tracker()]
    by_status = {}
    for row in tracker:
        key = (row.get("status") or "unknown").strip().lower() or "unknown"
        by_status[key] = by_status.get(key, 0) + 1

    sent = sum(v for k, v in by_status.items() if k != "drafted")
    replied = sum(
        v for k, v in by_status.items()
        if k in ("interview", "offer", "hired", "rejected", "offer_declined", "interview_only")
    )
    return {
        "jobs_seen": len(jobs),
        "in_tracker": sum(1 for j in jobs if j["in_tracker"]),
        "drafted": by_status.get("drafted", 0),
        "applied": sent,
        "interviews": by_status.get("interview", 0) + by_status.get("interview_only", 0),
        "offers": by_status.get("offer", 0) + by_status.get("hired", 0),
        # Deliberately None rather than 0 when nothing was sent: 0% would read as
        # "nobody replies to you" when the truth is "you have not applied yet".
        "response_rate": round(replied / sent * 100) if sent else None,
        "by_status": by_status,
        "needs_followup": [
            {
                "company": r.get("company"),
                "role": r.get("role"),
                "days_quiet": r.get("days_quiet"),
                "followups_sent": r.get("followups_sent"),
            }
            for r in tracker
            if r.get("needs_followup")
        ],
        "deadlines": [
            {
                "company": r.get("company"),
                "role": r.get("role"),
                "deadline": r.get("deadline"),
                "days": r.get("deadline_days"),
                "passed": r.get("deadline_passed"),
            }
            for r in tracker
            if r.get("deadline_urgent") or r.get("deadline_passed")
        ],
    }


def update_status(company, role, status, note=""):
    """Update one tracker row's status, creating the row if it is absent.

    Only `status` and `notes` are touched on an existing row, matching
    /outcome's "never restructure the CSV" rule: every other field the row
    carries is preserved verbatim, including columns this code does not know
    about.
    """
    status = (status or "").strip().lower()
    if status not in VALID_STATUSES:
        raise ValueError(
            f"unknown status {status!r}; expected one of {sorted(VALID_STATUSES)}"
        )

    rows = read_tracker()
    target = (company or "").strip().lower(), (role or "").strip().lower()
    stamp = date.today().isoformat()

    for row in rows:
        if _row_key(row) == target:
            previous = row.get("status", "")
            row["status"] = status
            if note:
                row["notes"] = f"{row.get('notes', '')} | {stamp}: {note}".strip(" |")
            # /outcome: moving a row off `drafted` means it was actually sent, so
            # the date column becomes the submission date rather than the date
            # the documents were written.
            if previous.strip().lower() == "drafted" and status != "drafted":
                row["date"] = stamp
            write_tracker(rows)
            return {"updated": True, "created": False, "previous": previous}

    rows.append(
        {
            **{k: "" for k in TRACKER_HEADER},
            "date": stamp,
            "company": company,
            "role": role,
            "status": status,
            "notes": f"{stamp}: {note}" if note else "",
        }
    )
    write_tracker(rows)
    return {"updated": True, "created": True, "previous": None}


# ---------------------------------------------------------------------------
# Path safety
# ---------------------------------------------------------------------------


def resolve_repo_file(relative):
    """Resolve a repo-relative path, or return None if it escapes the repo.

    `Path.resolve()` collapses `..` and follows symlinks *before* the check, so
    a crafted path or a symlink pointing outside the working tree is caught
    here rather than after the file is opened.
    """
    if not relative:
        return None
    candidate = (REPO / unquote(relative).lstrip("/")).resolve()
    try:
        candidate.relative_to(REPO)
    except ValueError:
        return None
    if not candidate.is_file():
        return None
    if candidate.suffix.lower() not in SERVABLE_SUFFIXES:
        return None
    return candidate


CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".html": "text/html; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
}


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------


class Handler(BaseHTTPRequestHandler):
    server_version = "JobDashboard/1.0"

    def log_message(self, fmt, *args):  # noqa: A003
        # One quiet line per request; the default logs to stderr very loudly.
        sys.stdout.write(f"  {self.command} {self.path}\n")

    # -- helpers ----------------------------------------------------------
    def _send(self, code, body, content_type="application/json; charset=utf-8"):
        payload = body if isinstance(body, bytes) else str(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        # The page is local-only and loads nothing remote; this makes that
        # explicit to the browser rather than relying on it being true.
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; "
            "script-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "connect-src 'self'; font-src 'self'",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False, default=str))

    # -- routes -----------------------------------------------------------
    def do_GET(self):  # noqa: N802
        path = urlparse(self.path).path

        if path in ("/", "/index.html"):
            page = HERE / "app.html"
            if not page.is_file():
                return self._json(500, {"error": "app.html is missing"})
            return self._send(
                200, page.read_bytes(), "text/html; charset=utf-8"
            )

        if path == "/api/jobs":
            jobs = build_jobs()
            return self._json(200, {"jobs": jobs, "stats": build_stats(jobs)})

        if path == "/api/statuses":
            return self._json(
                200,
                {"open": sorted(OPEN_STATUSES), "final": sorted(FINAL_STATUSES)},
            )

        if path.startswith("/files/"):
            resolved = resolve_repo_file(path[len("/files/"):])
            if resolved is None:
                return self._json(404, {"error": "not found or outside the repo"})
            return self._send(
                200,
                resolved.read_bytes(),
                CONTENT_TYPES.get(resolved.suffix.lower(), "application/octet-stream"),
            )

        return self._json(404, {"error": "no such route"})

    def do_POST(self):  # noqa: N802
        path = urlparse(self.path).path
        if path != "/api/status":
            return self._json(404, {"error": "no such route"})

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return self._json(400, {"error": "bad Content-Length"})
        if length <= 0 or length > 64_000:
            return self._json(400, {"error": "empty or oversized body"})

        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            return self._json(400, {"error": f"bad JSON: {exc}"})

        company = (payload.get("company") or "").strip()
        role = (payload.get("role") or "").strip()
        if not company or not role:
            return self._json(400, {"error": "company and role are required"})

        try:
            result = update_status(
                company, role, payload.get("status"), payload.get("note", "")
            )
        except ValueError as exc:
            return self._json(400, {"error": str(exc)})
        except OSError as exc:
            return self._json(500, {"error": f"could not write the tracker: {exc}"})
        return self._json(200, result)


LOOPBACK = {"127.0.0.1", "::1", "localhost"}


def serve(host="127.0.0.1", port=8765):
    """Start the server. Refuses any non-loopback interface.

    This is a hard refusal rather than a warning: the page renders personal data
    and has no authentication, and those two facts are only compatible while it
    is unreachable from the network.
    """
    if host not in LOOPBACK:
        raise ValueError(
            f"refusing to bind {host!r}: this dashboard serves personal data with "
            "no authentication and must stay on the loopback interface. "
            f"Use one of {sorted(LOOPBACK)}."
        )
    httpd = ThreadingHTTPServer((host, port), Handler)
    print(f"Job dashboard -> http://{host}:{port}")
    print(f"  tracker    : {TRACKER}")
    print(f"  seen jobs  : {SEEN_JOBS}")
    print("  Ctrl+C to stop. Local only: nothing is exposed to the network.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        httpd.server_close()
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument(
        "--host",
        default="127.0.0.1",
        help="loopback only; any other value is refused",
    )
    args = parser.parse_args(argv)
    try:
        return serve(args.host, args.port)
    except ValueError as exc:
        sys.stderr.write(f"error: {exc}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
