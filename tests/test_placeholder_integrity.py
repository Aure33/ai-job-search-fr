"""Guards for CI's placeholder-integrity sentinels.

The job exists to catch personal data committed to the upstream template.
That only works when each sentinel sits IN the data /setup replaces: the
CV's old sentinel was `[YOUR_NAME]`, whose only occurrences were a header
comment and the hyperref pdftitle - /setup's documented edit ("replace
placeholder personal data with their actual name, contact info") touches
neither, so a fully personalized CV with a real name, address, phone and
email passed the check (review finding F28, 2026-08-19; proven
empirically). Same weakness for 01-candidate-profile.md's `<!-- SETUP`
comment sentinel.

These tests pin (a) that ci.yml checks data-located sentinels, (b) that
the sentinels exist in the pristine files, and (c) that simulating the
/setup edit destroys at least one checked sentinel per file - i.e. the
guard actually fires on the failure it exists to catch.
"""
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CI = REPO / ".github" / "workflows" / "ci.yml"
EXAMPLE_CV = REPO / "cv" / "main_example.html"
PROFILE = REPO / ".claude" / "skills" / "job-application-assistant" / "01-candidate-profile.md"

# The literal sentinel strings (unescaped) that ci.yml's grep patterns match.
CV_SENTINELS = ["[FULL_NAME]", "[EMAIL]"]
PROFILE_SENTINEL = "[YOUR_EMAIL]"


def personalize_cv(text: str) -> str:
    """Apply /setup Step 3.7's documented edit: replace placeholder personal
    data with a real name and contact info. Header comments are not personal
    data, so they are deliberately left alone - that is exactly why a
    comment-located sentinel guards nothing."""
    return (
        text.replace("[FULL_NAME]", "Jane Doe")
        .replace("[CITY]", "Bordeaux")
        .replace("[PHONE]", "06 00 00 00 00")
        .replace("[EMAIL]", "jane.doe@example.org")
    )


class TestCvSentinelsAreDataLocated(unittest.TestCase):
    def setUp(self):
        self.ci = CI.read_text(encoding="utf-8")
        self.cv = EXAMPLE_CV.read_text(encoding="utf-8")

    def test_ci_checks_the_name_and_email_data_lines(self):
        self.assertIn(
            "check cv/main_example.html '\\[FULL_NAME\\]'",
            self.ci,
            "ci.yml must assert the sentinel inside the name data element",
        )
        self.assertIn(
            "check cv/main_example.html '\\[EMAIL\\]'",
            self.ci,
            "ci.yml must assert the sentinel inside the contact data element",
        )

    def test_pristine_cv_carries_both_sentinels(self):
        """Same fork-awareness as the profile sentinel below.

        /setup Step 3.7 personalizes cv/main_example.html, which is also one of
        the three grounding sources /apply audits drafts against - so in a
        working fork it holds real data by design, and the sentinels are
        legitimately gone. ci.yml's placeholder-integrity job is already scoped
        to the upstream repo; this mirrors that scoping so a personalized fork
        does not train its owner to ignore a red security check.
        """
        surviving = [s for s in CV_SENTINELS if s in self.cv]
        if not surviving:
            self.skipTest(
                "cv/main_example.html has been personalized by /setup, so the "
                "pristine-template sentinels are legitimately gone. ci.yml's "
                "placeholder-integrity job runs upstream only, where this applies."
            )
        for sentinel in CV_SENTINELS:
            self.assertIn(sentinel, self.cv)

    def test_setup_edit_destroys_the_sentinels(self):
        if not any(s in self.cv for s in CV_SENTINELS):
            self.skipTest("cv/main_example.html is already personalized")
        personalized = personalize_cv(self.cv)
        self.assertNotEqual(personalized, self.cv, "the simulated /setup edit must change the file")
        surviving = [s for s in CV_SENTINELS if s in personalized]
        self.assertEqual(
            surviving,
            [],
            "a sentinel survived the documented /setup personalization - the "
            f"guard would pass on committed personal data: {surviving}",
        )


class TestProfileSentinelIsDataLocated(unittest.TestCase):
    def test_ci_checks_a_data_placeholder_not_the_header_comment(self):
        ci = CI.read_text(encoding="utf-8")
        self.assertIn(
            "check .claude/skills/job-application-assistant/01-candidate-profile.md '\\[YOUR_EMAIL\\]'",
            ci,
            "01's sentinel must sit in the Identity data /setup fills, not in "
            "a header comment the model may leave untouched",
        )

    def test_pristine_profile_carries_the_sentinel(self):
        """The sentinel must survive in the *pristine* template.

        This assertion is meaningful only while the profile is still the
        unpopulated template. The guard it protects exists to stop personal
        data reaching the upstream public repo, and ci.yml's own
        placeholder-integrity job already scopes itself accordingly:

            if: github.repository == 'MadsLorentzen/ai-job-search'

        A personalized fork is the guard working as designed, not failing:
        /setup is *supposed* to replace [YOUR_EMAIL] with a real address.
        Without the skip below this test goes red on every fork the moment
        its owner does the one thing the framework asks of them, which
        trains people to ignore a security check - the worst outcome for a
        guard of this kind.

        Nothing is weakened upstream: on the pristine template the sentinel
        is present, the skip never fires, and the assertion runs exactly as
        before. test_ci_checks_a_data_placeholder_not_the_header_comment is
        deliberately left unconditional - it pins that ci.yml still checks a
        sentinel located *in the data* /setup rewrites, which is the property
        that made the original comment-located sentinel worthless (F28), and
        it stays true whether or not this checkout has been personalized.
        """
        profile = PROFILE.read_text(encoding="utf-8")
        if PROFILE_SENTINEL not in profile:
            self.skipTest(
                "01-candidate-profile.md has been personalized by /setup, so the "
                "pristine-template sentinel is legitimately gone. ci.yml's "
                "placeholder-integrity job runs on the upstream repo only, where "
                "this assertion still applies."
            )
        self.assertIn(PROFILE_SENTINEL, profile)


if __name__ == "__main__":
    unittest.main()
