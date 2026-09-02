"""Cross-source deduplication.

With five sources running, the same opening arrives several times with a
different URL every time. URL-only matching shows it three times; the user reads
it three times and `/rank` scores it three times.

The tests below pin two opposite risks, and the second is the dangerous one:

- **Under-merging** costs a duplicate row — a glance.
- **Over-merging** swallows a genuinely different opening at the same company,
  and the failure is *invisible*: the missing job simply never appears.

So the rule errs toward under-merging, and the tests that matter most are the
ones asserting that two different jobs stay separate.
"""
import sys
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tools"))

from dedup import (  # noqa: E402
    canonical_url,
    deduplicate,
    normalize_company,
    normalize_title,
    posting_key,
    same_posting,
)


class TestCanonicalUrl(unittest.TestCase):
    def test_strips_tracking_parameters(self):
        self.assertEqual(
            canonical_url("https://jobs.example.com/1?utm_source=freehire&utm_medium=x"),
            canonical_url("https://jobs.example.com/1"),
        )

    def test_keeps_meaningful_parameters(self):
        self.assertIn("id=42", canonical_url("https://x.com/job?id=42&utm_source=a"))

    def test_parameter_order_does_not_matter(self):
        self.assertEqual(
            canonical_url("https://x.com/j?a=1&b=2"),
            canonical_url("https://x.com/j?b=2&a=1"),
        )

    def test_scheme_www_case_and_trailing_slash_are_ignored(self):
        self.assertEqual(
            canonical_url("HTTPS://WWW.Example.com/Job/1/"),
            canonical_url("http://example.com/job/1"),
        )

    def test_fragment_is_dropped(self):
        self.assertEqual(canonical_url("https://x.com/j#apply"), canonical_url("https://x.com/j"))

    def test_empty_url_is_empty(self):
        self.assertEqual(canonical_url(None), "")
        self.assertEqual(canonical_url(""), "")

    # Different paths are different jobs, whatever the query string says.
    def test_different_paths_stay_different(self):
        self.assertNotEqual(canonical_url("https://x.com/j/1"), canonical_url("https://x.com/j/2"))


class TestNormalisation(unittest.TestCase):
    def test_gender_markers_are_removed(self):
        for variant in [
            "Développeur Full Stack (H/F)",
            "Développeur Full Stack F/H",
            "Développeur Full Stack H/F",
            "Développeur Full Stack (x/f/m)",
        ]:
            self.assertEqual(normalize_title(variant), "developpeur full stack", variant)

    def test_accents_punctuation_and_spacing_are_normalised(self):
        self.assertEqual(
            normalize_title("Développeur  full-stack"),
            normalize_title("DEVELOPPEUR FULL STACK"),
        )

    # Seniority is kept: merging these would hide the one that matters.
    def test_seniority_is_not_stripped(self):
        self.assertNotEqual(normalize_title("Développeur"), normalize_title("Lead Développeur"))

    def test_legal_forms_are_dropped_from_company_names(self):
        for variant in ["ACME", "ACME SAS", "Acme S.A.S.", "ACME France", "Acme Group"]:
            self.assertEqual(normalize_company(variant), "acme", variant)

    def test_different_companies_stay_different(self):
        self.assertNotEqual(normalize_company("Capgemini"), normalize_company("Sopra Steria"))


class TestSamePosting(unittest.TestCase):
    def job(self, **kw):
        base = {
            "title": "Développeur Full Stack (H/F)",
            "company": "ACME",
            "url": "https://a.example/1",
            "date": "2026-09-01",
        }
        base.update(kw)
        return base

    def test_same_url_with_different_tracking_matches(self):
        self.assertTrue(
            same_posting(
                self.job(url="https://a.example/1?utm_source=x"),
                self.job(url="https://a.example/1"),
            )
        )

    def test_same_job_from_two_sources_matches_on_content(self):
        self.assertTrue(
            same_posting(
                self.job(url="https://francetravail.fr/1", title="Développeur Full Stack (H/F)"),
                self.job(url="https://adzuna.fr/9", title="Developpeur full-stack F/H", company="ACME SAS"),
            )
        )

    def test_dates_a_few_days_apart_still_match(self):
        self.assertTrue(
            same_posting(
                self.job(url="https://a/1", date="2026-09-01"),
                self.job(url="https://b/2", date="2026-09-03"),
            )
        )

    def test_dates_far_apart_do_not_match(self):
        # A role reposted a month later is a new opening, not a duplicate.
        self.assertFalse(
            same_posting(
                self.job(url="https://a/1", date="2026-07-01"),
                self.job(url="https://b/2", date="2026-09-01"),
            )
        )

    def test_a_missing_date_does_not_block_a_match(self):
        self.assertTrue(
            same_posting(self.job(url="https://a/1", date=None), self.job(url="https://b/2"))
        )

    # ---- the dangerous direction: these MUST stay separate ----
    def test_two_different_roles_at_the_same_company_stay_separate(self):
        self.assertFalse(
            same_posting(
                self.job(url="https://a/1", title="Développeur Back-End (H/F)"),
                self.job(url="https://b/2", title="Développeur Front-End (H/F)"),
            )
        )

    def test_same_title_at_different_companies_stays_separate(self):
        self.assertFalse(
            same_posting(
                self.job(url="https://a/1", company="ACME"),
                self.job(url="https://b/2", company="Globex"),
            )
        )

    # Two anonymous postings are not evidence of anything.
    def test_missing_company_never_establishes_identity(self):
        self.assertFalse(
            same_posting(
                self.job(url="https://a/1", company=None),
                self.job(url="https://b/2", company=None),
            )
        )

    def test_missing_title_never_establishes_identity(self):
        self.assertFalse(
            same_posting(
                self.job(url="https://a/1", title=None),
                self.job(url="https://b/2", title=None),
            )
        )


class TestDeduplicate(unittest.TestCase):
    def test_empty_input(self):
        self.assertEqual(deduplicate([]), [])

    def test_non_dict_entries_are_skipped(self):
        self.assertEqual(deduplicate(["garbage", None]), [])

    def test_three_sources_of_one_job_collapse_to_one(self):
        postings = [
            {"title": "Développeur Full Stack (H/F)", "company": "ACME",
             "url": "https://ft.fr/1", "date": "2026-09-01", "portal": "francetravail-search"},
            {"title": "Developpeur full-stack F/H", "company": "ACME SAS",
             "url": "https://adzuna.fr/9", "date": "2026-09-02", "portal": "adzuna-search"},
            {"title": "Développeur Full Stack H/F", "company": "Acme",
             "url": "https://freehire.me/7", "date": "2026-09-01", "portal": "freehire-search"},
        ]
        out = deduplicate(postings)
        self.assertEqual(len(out), 1)
        self.assertEqual(
            out[0]["duplicate_sources"],
            ["adzuna-search", "francetravail-search", "freehire-search"],
        )

    def test_the_richest_copy_wins(self):
        poor = {"title": "Dev (H/F)", "company": "ACME", "url": "https://a/1", "date": "2026-09-01"}
        rich = {"title": "Dev F/H", "company": "ACME", "url": "https://b/2", "date": "2026-09-01",
                "description": "Un poste.", "salaire": "40 000 €", "location": "Bordeaux"}
        out = deduplicate([poor, rich])
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["salaire"], "40 000 €")
        self.assertEqual(out[0]["location"], "Bordeaux")

    # A field only the poorer copy has must survive the merge.
    def test_fields_unique_to_the_poorer_copy_are_kept(self):
        a = {"title": "Dev", "company": "ACME", "url": "https://a/1", "deadline": "2026-10-01"}
        b = {"title": "Dev", "company": "ACME", "url": "https://b/2",
             "description": "x", "salaire": "y", "location": "z"}
        out = deduplicate([a, b])
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["deadline"], "2026-10-01")

    def test_distinct_jobs_are_all_preserved(self):
        postings = [
            {"title": "Back-End (H/F)", "company": "ACME", "url": "https://a/1"},
            {"title": "Front-End (H/F)", "company": "ACME", "url": "https://a/2"},
            {"title": "Back-End (H/F)", "company": "Globex", "url": "https://b/1"},
        ]
        self.assertEqual(len(deduplicate(postings)), 3)

    def test_deduplication_is_idempotent(self):
        postings = [
            {"title": "Dev (H/F)", "company": "ACME", "url": "https://a/1", "date": "2026-09-01"},
            {"title": "Dev F/H", "company": "ACME SAS", "url": "https://b/2", "date": "2026-09-01"},
        ]
        once = deduplicate(postings)
        self.assertEqual(deduplicate(once), once)

    def test_input_is_not_mutated(self):
        postings = [
            {"title": "Dev", "company": "ACME", "url": "https://a/1"},
            {"title": "Dev", "company": "ACME", "url": "https://b/2"},
        ]
        deduplicate(postings)
        self.assertNotIn("duplicate_sources", postings[0])


class TestPostingKey(unittest.TestCase):
    def test_url_is_preferred_and_labelled(self):
        kind, key = posting_key({"url": "https://x.com/1", "company": "A", "title": "B"})
        self.assertEqual(kind, "url")
        self.assertEqual(key, "x.com/1")

    def test_falls_back_to_content_when_there_is_no_url(self):
        kind, _ = posting_key({"company": "ACME", "title": "Dev (H/F)"})
        self.assertEqual(kind, "content")


if __name__ == "__main__":
    unittest.main()
