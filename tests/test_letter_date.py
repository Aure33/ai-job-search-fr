"""The cover-letter date is the RENDER date, not the send date.

A French letter carries "Bordeaux, le 3 septembre 2026". Hard-coding it at
drafting time means a letter written on Tuesday and sent on Friday arrives dated
Tuesday, which reads as a recycled template — the one impression a tailored
letter exists to avoid. So the date is a `[DATE]` token, filled at render time,
defaulting to today, overridable with `--date`, and the renderer prints which
date it stamped so the gap cannot pass unnoticed.
"""
import sys
import unittest
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
COVER_TEMPLATE = (
    REPO / "templates" / "cover-letter" / "html-monocolonne" / "template.html"
)

sys.path.insert(0, str(REPO / "tools"))
from render_pdf import DATE_TOKEN, build_parser, french_date  # noqa: E402


class TestFrenchDateFormat(unittest.TestCase):
    def test_ordinary_day(self):
        self.assertEqual(french_date(date(2026, 9, 3)), "3 septembre 2026")

    # "1er" is the only irregular day in French; "1 septembre" is wrong.
    def test_first_of_month_uses_1er(self):
        self.assertEqual(french_date(date(2026, 9, 1)), "1er septembre 2026")

    def test_every_month_name_is_french_and_lowercase(self):
        expected = [
            "janvier", "février", "mars", "avril", "mai", "juin",
            "juillet", "août", "septembre", "octobre", "novembre", "décembre",
        ]
        for month, name in enumerate(expected, start=1):
            self.assertEqual(french_date(date(2026, month, 15)), f"15 {name} 2026")

    def test_no_leading_zero_on_the_day(self):
        self.assertEqual(french_date(date(2026, 3, 5)), "5 mars 2026")

    def test_accented_months_are_not_mangled(self):
        self.assertIn("février", french_date(date(2026, 2, 10)))
        self.assertIn("août", french_date(date(2026, 8, 10)))
        self.assertIn("décembre", french_date(date(2026, 12, 10)))


class TestTemplateCarriesTheToken(unittest.TestCase):
    def test_cover_letter_template_uses_a_date_token(self):
        html = COVER_TEMPLATE.read_text(encoding="utf-8")
        self.assertIn(
            DATE_TOKEN,
            html,
            "the letter template must keep a [DATE] token so the date is stamped "
            "at render time rather than frozen at drafting time",
        )

    def test_the_token_sits_in_the_place_date_line(self):
        # Match the markup, not the CSS rule of the same name - `.place-date {`
        # appears first in the file and would otherwise be what this picks up.
        html = COVER_TEMPLATE.read_text(encoding="utf-8")
        line = next(
            l for l in html.splitlines() if '<p class="place-date"' in l
        )
        self.assertIn(DATE_TOKEN, line)


class TestCliContract(unittest.TestCase):
    def test_date_flag_exists(self):
        self.assertIn("--date", build_parser().format_help())

    def test_date_flag_is_optional(self):
        # Defaulting to today is what makes the common case correct with no
        # thought; the flag exists for the send-on-another-day case.
        args = build_parser().parse_args(["x.html"])
        self.assertIsNone(args.date)

    def test_iso_date_is_accepted_verbatim(self):
        args = build_parser().parse_args(["x.html", "--date", "2026-09-01"])
        self.assertEqual(args.date, "2026-09-01")


if __name__ == "__main__":
    unittest.main()
