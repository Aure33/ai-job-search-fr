"""The hyphenation guard in tools/verify_pdf.py must block, not warn.

A renderer that hyphenates across a line break emits U+2010, U+00AD or U+2011
into the PDF text layer. Nothing about the rendered page looks wrong, but an ATS
searching for "développement" no longer matches "déve<U+2010>loppement" — the CV
silently loses a keyword it genuinely contains. That is the same silent-failure
shape as the LaTeX `%` truncation these guards were originally written for, so
it fails the verification outright rather than printing a warning somebody
scrolls past.

The templates set `hyphens: none`, so a hit means either the CSS regressed or a
stray character was pasted into the source. Both need fixing before shipping.
"""
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
COVER_TEMPLATE = (
    REPO / "templates" / "cover-letter" / "html-monocolonne" / "template.html"
)
# The ACTIVE template. This pointed at html-monocolonne, which /apply no
# longer uses - the guard was watching a file nobody ships.
CV_TEMPLATE = REPO / "templates" / "cv" / "html-aurelien" / "template.html"

import sys

sys.path.insert(0, str(REPO / "tools"))
from verify_pdf import (  # noqa: E402
    HYPHENATION_ARTEFACTS,
    find_hyphenation_artefacts,
)


class TestArtefactDetection(unittest.TestCase):
    def test_soft_hyphen_is_detected(self):
        found = find_hyphenation_artefacts("déve­loppement applicatif")
        self.assertEqual(len(found), 1)
        self.assertIn("U+00AD", found[0][0])

    def test_hyphen_u2010_is_detected(self):
        found = find_hyphenation_artefacts("indus‐trialisation")
        self.assertEqual(len(found), 1)
        self.assertIn("U+2010", found[0][0])

    def test_non_breaking_hyphen_is_detected(self):
        found = find_hyphenation_artefacts("Vue‑js")
        self.assertEqual(len(found), 1)
        self.assertIn("U+2011", found[0][0])

    def test_all_three_codepoints_are_covered(self):
        self.assertEqual(
            set(HYPHENATION_ARTEFACTS),
            {"­", "‐", "‑"},
            "the guard must cover exactly the three hyphenation artefacts",
        )

    def test_counts_and_context_are_reported(self):
        found = find_hyphenation_artefacts("a‐b and c‐d")
        self.assertEqual(found[0][1], 2, "both occurrences must be counted")
        self.assertIn("a", found[0][2], "a context snippet must be reported")

    # The ASCII hyphen is legitimate everywhere: dates, phone numbers, compound
    # words. Flagging it would make the guard unusable.
    def test_ascii_hyphen_is_not_flagged(self):
        self.assertEqual(find_hyphenation_artefacts("2021-2024, 06-41-56"), [])

    def test_clean_french_text_passes(self):
        text = (
            "Développeur full stack formé en alternance. "
            "Robot Framework · Selenium · Playwright. "
            "Mastère 2 — Expert en Développement, 2024 - 2026."
        )
        self.assertEqual(find_hyphenation_artefacts(text), [])

    # An em dash and an en dash are punctuation, not hyphenation artefacts.
    def test_dashes_that_are_not_hyphens_are_not_flagged(self):
        self.assertEqual(find_hyphenation_artefacts("Mastère 2 — Expert"), [])


class TestTemplatesDisableHyphenation(unittest.TestCase):
    """The fix has to live in the templates, or the guard just blocks forever."""

    def test_cover_letter_template_sets_hyphens_none(self):
        css = COVER_TEMPLATE.read_text(encoding="utf-8")
        self.assertIn(
            "hyphens: none",
            css,
            "the cover-letter template must disable hyphenation - justified text "
            "with hyphens:auto is exactly what puts U+2010 in the text layer",
        )
        self.assertNotIn(
            "hyphens: auto",
            css,
            "hyphens:auto reintroduces the artefact the guard blocks on",
        )

    def test_cv_template_does_not_enable_hyphenation(self):
        self.assertNotIn("hyphens: auto", CV_TEMPLATE.read_text(encoding="utf-8"))


class TestGuardIsBlocking(unittest.TestCase):
    """verify_pdf must raise, not warn, and the escape hatch must be explicit."""

    def test_verify_pdf_accepts_the_allow_flag(self):
        import inspect

        import verify_pdf as vp

        params = inspect.signature(vp.verify_pdf).parameters
        self.assertIn(
            "allow_hyphenation",
            params,
            "an explicit opt-out must exist for inspecting third-party PDFs",
        )
        self.assertIs(
            params["allow_hyphenation"].default,
            False,
            "the guard must be on by default - an opt-out that defaults to on "
            "is not a guard",
        )

    def test_cli_exposes_the_flag(self):
        import verify_pdf as vp

        help_text = vp.build_parser().format_help()
        self.assertIn("--allow-hyphenation", help_text)


if __name__ == "__main__":
    unittest.main()
