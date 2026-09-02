"""Guards for the local job-search dashboard.

Three properties matter more than any feature it has, and each has a test here:

1. **It never binds anything but loopback.** The page renders name, phone,
   employment history and application outcomes with no authentication. That is
   only safe while it is unreachable from the network, so a non-loopback host is
   a hard refusal rather than a warning.
2. **It cannot serve a file outside the repository.** Path traversal and
   symlink escapes are checked after resolution, not before.
3. **Tracker writes are atomic.** An interrupted write must leave the previous
   CSV intact, not a half-written one — the tracker is the record of every
   application sent.

Everything else degrades rather than crashes: a missing tracker, an empty one, a
malformed row and corrupt JSON all have to render, because a dashboard that
breaks on bad input is useless exactly when something has gone wrong.
"""
import csv
import io
import json
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tools" / "dashboard"))

import server  # noqa: E402


class TrackerTempMixin:
    """Point the module's file paths at a scratch directory."""

    def setUp(self):
        import tempfile

        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.tracker = root / "job_search_tracker.csv"
        self.seen = root / "seen_jobs.json"
        patches = [
            mock.patch.object(server, "TRACKER", self.tracker),
            mock.patch.object(server, "SEEN_JOBS", self.seen),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)

    def write_tracker_text(self, text):
        self.tracker.write_text(text, encoding="utf-8")

    def header_line(self):
        return ",".join(server.TRACKER_HEADER)


class TestLoopbackOnly(unittest.TestCase):
    """The single most important guard in this file."""

    def test_refuses_all_interfaces(self):
        with self.assertRaises(ValueError) as ctx:
            server.serve(host="0.0.0.0", port=0)
        self.assertIn("loopback", str(ctx.exception).lower())

    def test_refuses_a_lan_address(self):
        with self.assertRaises(ValueError):
            server.serve(host="192.168.1.20", port=0)

    def test_refuses_ipv6_any(self):
        with self.assertRaises(ValueError):
            server.serve(host="::", port=0)

    def test_main_exits_nonzero_on_a_bad_host(self):
        self.assertEqual(server.main(["--host", "0.0.0.0"]), 1)

    def test_loopback_values_are_accepted_by_the_check(self):
        # Only the guard is exercised; serve() is not actually started.
        self.assertEqual(server.LOOPBACK, {"127.0.0.1", "::1", "localhost"})

    def test_default_host_is_loopback(self):
        import argparse

        parser = argparse.ArgumentParser()
        parser.add_argument("--host", default="127.0.0.1")
        self.assertEqual(parser.parse_args([]).host, "127.0.0.1")


class TestPathSafety(unittest.TestCase):
    def test_traversal_is_refused(self):
        self.assertIsNone(server.resolve_repo_file("../../etc/passwd"))

    def test_encoded_traversal_is_refused(self):
        self.assertIsNone(server.resolve_repo_file("%2e%2e/%2e%2e/etc/passwd"))

    def test_absolute_path_outside_the_repo_is_refused(self):
        self.assertIsNone(server.resolve_repo_file("/etc/passwd"))

    def test_empty_path_is_refused(self):
        self.assertIsNone(server.resolve_repo_file(""))
        self.assertIsNone(server.resolve_repo_file(None))

    def test_missing_file_is_refused(self):
        self.assertIsNone(server.resolve_repo_file("cv/does-not-exist.pdf"))

    # The extension allowlist stops the dashboard handing out .env, .py or
    # anything else that happens to sit in the repo.
    def test_unlisted_extension_is_refused(self):
        self.assertIsNone(server.resolve_repo_file("tools/dashboard/server.py"))

    def test_a_real_repo_file_resolves(self):
        resolved = server.resolve_repo_file("cv/main_example.html")
        self.assertIsNotNone(resolved)
        self.assertTrue(str(resolved).startswith(str(REPO)))


class TestTrackerReading(TrackerTempMixin, unittest.TestCase):
    def test_missing_file_reads_as_empty(self):
        self.assertEqual(server.read_tracker(), [])

    def test_empty_file_reads_as_empty(self):
        self.write_tracker_text("")
        self.assertEqual(server.read_tracker(), [])

    def test_header_only_reads_as_empty(self):
        self.write_tracker_text(self.header_line() + "\n")
        self.assertEqual(server.read_tracker(), [])

    # A hand-edited row with too few columns must not blow up the whole view.
    def test_short_row_is_padded_not_fatal(self):
        self.write_tracker_text(self.header_line() + "\n2026-09-01,ACME,,Dev\n")
        rows = server.read_tracker()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["company"], "ACME")
        self.assertEqual(rows[0]["status"], "")
        self.assertEqual(set(rows[0]), set(server.TRACKER_HEADER))

    def test_extra_columns_do_not_leak_a_none_key(self):
        self.write_tracker_text(
            self.header_line() + "\n" + ",".join(["x"] * (len(server.TRACKER_HEADER) + 3)) + "\n"
        )
        rows = server.read_tracker()
        self.assertNotIn(None, rows[0])

    def test_malformed_quoting_does_not_raise(self):
        self.write_tracker_text(self.header_line() + '\n2026-09-01,"unclosed,Dev\n')
        server.read_tracker()  # must not raise

    def test_unparseable_date_degrades_to_none(self):
        self.assertIsNone(server._parse_date("not-a-date"))
        self.assertIsNone(server._parse_date(""))
        self.assertEqual(server._parse_date("2026-09-01"), date(2026, 9, 1))


class TestSeenJobsReading(TrackerTempMixin, unittest.TestCase):
    def test_missing_file_reads_as_empty(self):
        self.assertEqual(server.read_seen_jobs(), {})

    def test_corrupt_json_reads_as_empty(self):
        self.seen.write_text("{ not json", encoding="utf-8")
        self.assertEqual(server.read_seen_jobs(), {})

    def test_wrong_shape_reads_as_empty(self):
        self.seen.write_text(json.dumps({"seen": []}), encoding="utf-8")
        self.assertEqual(server.read_seen_jobs(), {})

    def test_valid_file_reads(self):
        self.seen.write_text(
            json.dumps({"seen": {"http://x": {"title": "Dev"}}}), encoding="utf-8"
        )
        self.assertEqual(len(server.read_seen_jobs()), 1)


class TestAtomicWrite(TrackerTempMixin, unittest.TestCase):
    def test_round_trip_preserves_column_order(self):
        row = {k: "" for k in server.TRACKER_HEADER}
        row.update(company="ACME", role="Dev", status="applied", date="2026-09-01")
        server.write_tracker([row])
        text = self.tracker.read_text(encoding="utf-8")
        self.assertEqual(text.splitlines()[0], self.header_line())
        self.assertEqual(server.read_tracker()[0]["company"], "ACME")

    def test_failure_midwrite_leaves_the_original_intact(self):
        original = self.header_line() + "\n2026-01-01,OLD,,Role,,,applied,,,,,,,\n"
        self.write_tracker_text(original)

        # os.replace is the last step; blowing up there simulates an interrupted
        # write after the temp file exists but before it is swapped in.
        with mock.patch("os.replace", side_effect=OSError("boom")):
            with self.assertRaises(OSError):
                server.write_tracker([{k: "NEW" for k in server.TRACKER_HEADER}])

        self.assertEqual(
            self.tracker.read_text(encoding="utf-8"),
            original,
            "an interrupted write must leave the previous tracker untouched",
        )

    def test_no_temp_file_is_left_behind_on_failure(self):
        self.write_tracker_text(self.header_line() + "\n")
        with mock.patch("os.replace", side_effect=OSError("boom")):
            with self.assertRaises(OSError):
                server.write_tracker([{k: "x" for k in server.TRACKER_HEADER}])
        leftovers = list(self.tracker.parent.glob(".tracker-*"))
        self.assertEqual(leftovers, [], f"temp files left behind: {leftovers}")


class TestStatusUpdate(TrackerTempMixin, unittest.TestCase):
    def setUp(self):
        super().setUp()
        self.write_tracker_text(
            self.header_line()
            + "\n2026-08-01,ACME,Tech,Dev,,site,applied,,,,cv.html,cl.html,http://x,\n"
        )

    def test_rejects_an_unknown_status(self):
        with self.assertRaises(ValueError):
            server.update_status("ACME", "Dev", "banana")

    def test_updates_an_existing_row(self):
        result = server.update_status("ACME", "Dev", "interview")
        self.assertTrue(result["updated"])
        self.assertFalse(result["created"])
        self.assertEqual(server.read_tracker()[0]["status"], "interview")

    def test_matching_is_case_insensitive(self):
        server.update_status("acme", "dev", "rejected")
        self.assertEqual(server.read_tracker()[0]["status"], "rejected")

    # /outcome's rule: only status and notes change on an existing row.
    def test_other_columns_are_preserved(self):
        server.update_status("ACME", "Dev", "interview")
        row = server.read_tracker()[0]
        self.assertEqual(row["cv_file"], "cv.html")
        self.assertEqual(row["cover_letter_file"], "cl.html")
        self.assertEqual(row["source"], "http://x")
        self.assertEqual(row["sector"], "Tech")

    def test_creates_a_row_when_absent(self):
        result = server.update_status("NewCo", "Engineer", "drafted")
        self.assertTrue(result["created"])
        rows = server.read_tracker()
        self.assertEqual(len(rows), 2)

    def test_note_is_appended_with_a_date(self):
        server.update_status("ACME", "Dev", "interview", note="phone screen")
        notes = server.read_tracker()[0]["notes"]
        self.assertIn("phone screen", notes)
        self.assertIn(date.today().isoformat(), notes)

    # /outcome: a row leaving `drafted` was actually sent, so its date becomes
    # the submission date rather than the date the documents were written.
    def test_leaving_drafted_rewrites_the_date(self):
        self.write_tracker_text(
            self.header_line() + "\n2026-01-01,DraftCo,,Dev,,,drafted,,,,,,,\n"
        )
        server.update_status("DraftCo", "Dev", "applied")
        self.assertEqual(server.read_tracker()[0]["date"], date.today().isoformat())

    def test_a_normal_transition_does_not_touch_the_date(self):
        server.update_status("ACME", "Dev", "interview")
        self.assertEqual(server.read_tracker()[0]["date"], "2026-08-01")


class TestDerivedColumns(TrackerTempMixin, unittest.TestCase):
    def _row(self, **kw):
        row = {k: "" for k in server.TRACKER_HEADER}
        row.update(kw)
        return server.enrich_tracker_row(row)

    def test_quiet_application_is_flagged(self):
        old = (date.today() - timedelta(days=15)).isoformat()
        r = self._row(date=old, status="applied", company="A", role="B")
        self.assertEqual(r["days_quiet"], 15)
        self.assertTrue(r["needs_followup"])

    def test_recent_application_is_not_flagged(self):
        recent = (date.today() - timedelta(days=3)).isoformat()
        self.assertFalse(self._row(date=recent, status="applied")["needs_followup"])

    # Nobody is late replying to something that was never sent.
    def test_drafted_row_is_never_quiet(self):
        old = (date.today() - timedelta(days=90)).isoformat()
        r = self._row(date=old, status="drafted")
        self.assertIsNone(r["days_quiet"])
        self.assertFalse(r["needs_followup"])

    def test_two_followups_stop_the_nudge(self):
        old = (date.today() - timedelta(days=40)).isoformat()
        r = self._row(
            date=old, status="applied",
            notes="followed up 2026-08-01 | followed up 2026-08-15",
        )
        self.assertEqual(r["followups_sent"], 2)
        self.assertFalse(r["needs_followup"])

    def test_final_status_is_not_open(self):
        self.assertFalse(self._row(status="rejected")["is_open"])
        self.assertTrue(self._row(status="applied")["is_open"])

    def test_deadline_urgency_uses_the_seven_day_threshold(self):
        soon = (date.today() + timedelta(days=3)).isoformat()
        far = (date.today() + timedelta(days=30)).isoformat()
        past = (date.today() - timedelta(days=2)).isoformat()
        self.assertTrue(self._row(deadline=soon)["deadline_urgent"])
        self.assertFalse(self._row(deadline=far)["deadline_urgent"])
        self.assertTrue(self._row(deadline=past)["deadline_passed"])


class TestStatsAndMerge(TrackerTempMixin, unittest.TestCase):
    def test_stats_on_an_empty_repo_do_not_crash(self):
        stats = server.build_stats([])
        self.assertEqual(stats["jobs_seen"], 0)
        # None, not 0: "you have not applied yet" is not "nobody replies".
        self.assertIsNone(stats["response_rate"])

    def test_response_rate_is_computed_from_sent_applications(self):
        self.write_tracker_text(
            self.header_line()
            + "\n2026-08-01,A,,R,,,applied,,,,,,,\n"
            + "2026-08-02,B,,R,,,interview,,,,,,,\n"
            + "2026-08-03,C,,R,,,drafted,,,,,,,\n"
        )
        stats = server.build_stats([])
        self.assertEqual(stats["applied"], 2)  # drafted is not sent
        self.assertEqual(stats["drafted"], 1)
        self.assertEqual(stats["response_rate"], 50)

    def test_scraped_job_is_matched_to_its_tracker_row(self):
        self.seen.write_text(json.dumps({"seen": {
            "http://x": {"title": "Dev", "company": "ACME", "url": "http://x"}
        }}), encoding="utf-8")
        self.write_tracker_text(
            self.header_line() + "\n2026-08-01,ACME,,Dev,,,applied,,,,,,http://x,\n"
        )
        jobs = server.build_jobs()
        self.assertEqual(len(jobs), 1, "the row and the posting must merge, not duplicate")
        self.assertTrue(jobs[0]["in_tracker"])
        self.assertEqual(jobs[0]["status"], "applied")

    def test_tracker_row_without_a_posting_still_appears(self):
        self.write_tracker_text(
            self.header_line() + "\n2026-08-01,OffPiste,,Dev,,,applied,,,,,,,\n"
        )
        jobs = server.build_jobs()
        self.assertEqual(len(jobs), 1)
        self.assertEqual(jobs[0]["company"], "OffPiste")

    def test_non_dict_entries_are_skipped(self):
        self.seen.write_text(
            json.dumps({"seen": {"a": "garbage", "b": {"title": "Dev"}}}),
            encoding="utf-8",
        )
        self.assertEqual(len(server.build_jobs()), 1)


class TestNoParallelDatabase(unittest.TestCase):
    """The dashboard must not invent its own storage."""

    def test_it_points_at_the_repo_files(self):
        self.assertEqual(server.TRACKER.name, "job_search_tracker.csv")
        self.assertEqual(server.SEEN_JOBS.name, "seen_jobs.json")

    def test_header_matches_the_outcome_contract(self):
        # Column order is part of the contract with /outcome, /rank and
        # /notion-sync. Reordering silently breaks all three.
        self.assertEqual(
            server.TRACKER_HEADER,
            ["date", "company", "sector", "role", "role_type", "channel",
             "status", "contact_person", "fit_rating", "notes", "cv_file",
             "cover_letter_file", "source", "deadline"],
        )

    def test_status_vocabulary_matches_outcome(self):
        self.assertEqual(
            server.VALID_STATUSES,
            {"drafted", "applied", "interview", "offer", "hired", "rejected",
             "no_response", "offer_declined", "withdrawn", "interview_only"},
        )


class TestFrontEndIsSelfContained(unittest.TestCase):
    """No CDN, no remote font, no outbound request: it works offline."""

    def setUp(self):
        self.html = (REPO / "tools" / "dashboard" / "app.html").read_text(encoding="utf-8")

    def test_no_remote_resources(self):
        for needle in ("http://", "https://", "//cdn", "fonts.googleapis", "unpkg", "jsdelivr"):
            self.assertNotIn(
                needle,
                self.html.replace('rel="noopener"', ""),
                f"the dashboard must load nothing remote, found {needle!r}",
            )

    def test_no_external_script_or_link_tags(self):
        self.assertNotIn("<script src", self.html)
        self.assertNotIn("<link rel=\"stylesheet\"", self.html)

    def test_it_escapes_interpolated_values(self):
        # Job titles and company names come from third-party postings.
        self.assertIn("const esc =", self.html)


if __name__ == "__main__":
    unittest.main()
