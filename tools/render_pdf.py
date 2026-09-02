#!/usr/bin/env python3
"""Render a self-contained HTML document to PDF with headless Chromium.

Chromium is the **only** rendering engine, deliberately. WeasyPrint was
considered as a fallback and rejected: its flexbox and grid support is partial,
so a silent fallback would produce a different layout from the one that was
designed and reviewed in a browser — a two-page CV could quietly become three,
or a one-page letter could spill, with nothing in the output saying why. If
Chromium is unavailable this script fails loudly and tells you how to install
it; it never degrades to a second engine.

Usage:
    python tools/render_pdf.py input.html [output.pdf] [--pages N] [--screenshot out.png]

Exit codes:
    0  rendered (and page count matched, when --pages was given)
    1  render failed, or the page count did not match
    2  Chromium/Playwright unavailable — install it, do not work around it
"""

import argparse
import sys
from datetime import date
from pathlib import Path

PLAYWRIGHT_MISSING = 2

INSTALL_HINT = """\
Headless Chromium is required and was not found.

    pip install playwright
    python -m playwright install chromium

This tool has no second rendering engine on purpose: a fallback renderer would
lay the page out differently from the browser the template was designed in, and
the difference would be silent. Install Chromium rather than working around it.
"""


def _load_playwright():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.stderr.write(INSTALL_HINT)
        raise SystemExit(PLAYWRIGHT_MISSING)
    return sync_playwright


# A French cover letter carries a place-and-date line ("Bordeaux, le 3 septembre
# 2026"). It is the date the document was *rendered*, which is only the date it
# was *sent* if both happen the same day - and a letter dated three days before
# it arrives reads as a recycled template. The date is therefore an explicit
# parameter with today as the default, and the renderer says out loud which date
# it stamped so the discrepancy cannot pass unnoticed.
FRENCH_MONTHS = [
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre",
]

DATE_TOKEN = "[DATE]"


def french_date(d):
    """Format a date the way a French letter does: 3 septembre 2026."""
    # "1er" rather than "1" - the only irregular day in French.
    day = "1er" if d.day == 1 else str(d.day)
    return f"{day} {FRENCH_MONTHS[d.month - 1]} {d.year}"


def render(html_path, pdf_path, screenshot=None, letter_date=None):
    """Render `html_path` to `pdf_path`. Returns the page count."""
    sync_playwright = _load_playwright()
    html_path = Path(html_path).resolve()
    if not html_path.is_file():
        sys.stderr.write(f"error: no such file: {html_path}\n")
        raise SystemExit(1)
    pdf_path = Path(pdf_path).resolve()
    pdf_path.parent.mkdir(parents=True, exist_ok=True)

    # Stamp the date into a temporary copy rather than the source, so the source
    # keeps its [DATE] token and stays re-renderable for a different date.
    render_target = html_path
    temp_path = None
    if letter_date is not None:
        source = html_path.read_text(encoding="utf-8")
        if DATE_TOKEN in source:
            temp_path = html_path.with_name(f".{html_path.stem}.dated{html_path.suffix}")
            temp_path.write_text(
                source.replace(DATE_TOKEN, french_date(letter_date)), encoding="utf-8"
            )
            render_target = temp_path

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception as exc:  # executable missing, sandbox refused, ...
            sys.stderr.write(f"error: could not launch Chromium: {exc}\n\n")
            sys.stderr.write(INSTALL_HINT)
            raise SystemExit(PLAYWRIGHT_MISSING)

        page = browser.new_page()
        # file:// so the document may reference nothing external. Templates are
        # self-contained by contract (fonts as @font-face or a system stack,
        # images as data URIs), so nothing should be fetched at all.
        page.goto(render_target.as_uri(), wait_until="networkidle", timeout=60_000)
        # Screen and print stylesheets differ; render what the PDF will show.
        page.emulate_media(media="print")
        page.wait_for_timeout(300)

        if screenshot:
            shot = Path(screenshot).resolve()
            shot.parent.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(shot), full_page=True)

        page.pdf(
            path=str(pdf_path),
            format="A4",
            print_background=True,
            # Margins live in the template's @page rule, so the renderer adds
            # none of its own — otherwise they would stack and silently shrink
            # the text block.
            margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
            prefer_css_page_size=True,
        )
        browser.close()

    if temp_path is not None:
        temp_path.unlink(missing_ok=True)

    return count_pages(pdf_path)


def count_pages(pdf_path):
    """Page count via pypdf, or None when pypdf is not installed."""
    try:
        from pypdf import PdfReader
    except ImportError:
        return None
    return len(PdfReader(str(pdf_path)).pages)


def build_parser():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("html", type=Path, help="self-contained HTML file to render")
    parser.add_argument(
        "pdf",
        type=Path,
        nargs="?",
        help="output PDF (default: the HTML path with a .pdf suffix)",
    )
    parser.add_argument(
        "--pages",
        type=int,
        help="required exact page count; a mismatch exits 1",
    )
    parser.add_argument(
        "--screenshot",
        type=Path,
        help="also write a full-page PNG, for visual inspection",
    )
    parser.add_argument(
        "--date",
        metavar="YYYY-MM-DD",
        help=(
            "date to stamp into a [DATE] token, formatted in French "
            "(default: today). Use it when the letter will be sent on a "
            "different day from the one it is rendered on."
        ),
    )
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    pdf_path = args.pdf or args.html.with_suffix(".pdf")

    if args.date:
        try:
            letter_date = date.fromisoformat(args.date)
        except ValueError:
            sys.stderr.write(
                f"error: --date must be YYYY-MM-DD, got {args.date!r}\n"
            )
            return 1
    else:
        letter_date = date.today()

    stamped = DATE_TOKEN in args.html.read_text(encoding="utf-8")
    pages = render(args.html, pdf_path, screenshot=args.screenshot, letter_date=letter_date)

    if pages is None:
        print(f"Rendered {pdf_path} (page count unknown: pypdf not installed)")
    else:
        print(f"Rendered {pdf_path} ({pages} page{'s' if pages != 1 else ''})")

    if stamped:
        # Said out loud on every render: this is the date the document *bears*,
        # which is only the send date if it goes out today. A letter dated days
        # before it lands reads as a recycled template.
        print(
            f"  Date stamped in the document: {french_date(letter_date)}\n"
            "  This is the RENDER date, not the send date. If you send this on a "
            "different day,\n"
            "  re-render with --date YYYY-MM-DD before sending."
        )

    if args.pages is not None:
        if pages is None:
            sys.stderr.write(
                "error: --pages requires pypdf to count pages (pip install pypdf)\n"
            )
            return 1
        if pages != args.pages:
            sys.stderr.write(
                f"error: expected exactly {args.pages} page(s), got {pages}. "
                "Trim content or adjust the template — do not ship the wrong length.\n"
            )
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
