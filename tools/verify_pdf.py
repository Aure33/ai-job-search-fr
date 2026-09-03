#!/usr/bin/env python3
"""Verify that a generated PDF has the expected pages and extractable text.

Text-layer extraction tries pypdf (BSD, optional `pip install pypdf`) first,
then Poppler `pdftotext` if pypdf is missing, raises, or returns zero
extractable characters. Poppler remains the fallback.
"""

import argparse
import re
import subprocess
import sys
from pathlib import Path


class VerificationError(Exception):
    """Raised when a generated PDF does not satisfy its checks."""


def run_tool(command):
    try:
        return subprocess.run(
            command,
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        ).stdout
    except FileNotFoundError as exc:
        raise VerificationError(
            f"required command '{command[0]}' was not found. "
            "Install pypdf (`pip install pypdf`) or poppler-utils "
            "(macOS: brew install poppler, Debian/Ubuntu: apt install poppler-utils, "
            "Windows: choco install poppler)"
        ) from exc
    except subprocess.CalledProcessError as exc:
        detail = (exc.stderr or "").strip() or (exc.stdout or "").strip()
        detail = detail or "command failed"
        raise VerificationError(f"{command[0]} could not read the PDF: {detail}") from exc


def parse_page_count(pdfinfo_output):
    match = re.search(r"^Pages:\s+(\d+)\s*$", pdfinfo_output, re.MULTILINE)
    if not match:
        raise VerificationError("pdfinfo output did not contain a page count")
    return int(match.group(1))


def normalize_text(text):
    return " ".join(text.split())


def _extract_pypdf(pdf_path):
    """Return (text, pages) or None if pypdf is unavailable, raises, or yields no text."""
    try:
        from pypdf import PdfReader
    except ImportError:
        return None
    try:
        reader = PdfReader(str(pdf_path))
        pages = len(reader.pages)
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
    except Exception:
        return None
    # Harden: treat empty/degraded extraction as failure so we fall back
    if len(normalize_text(text)) == 0:
        return None
    return text, pages


def _extract_pdftotext(pdf_path):
    text = run_tool(["pdftotext", "-layout", "-enc", "UTF-8", str(pdf_path), "-"])
    # Always call pdfinfo here so the fallback path returns a page count
    # even when the caller did not request --pages (same Poppler package).
    pages = parse_page_count(run_tool(["pdfinfo", str(pdf_path)]))
    return text, pages


def extract_text_layer(pdf_path):
    """Extract ATS-readable text. Returns (text, pages, extractor_name)."""
    pypdf_result = _extract_pypdf(pdf_path)
    if pypdf_result is not None:
        text, pages = pypdf_result
        return text, pages, "pypdf"
    text, pages = _extract_pdftotext(pdf_path)
    return text, pages, "pdftotext"


# Hyphenation artefacts that reach the PDF text layer and break keyword
# matching. A renderer that hyphenates "développement" across a line emits one
# of these at the break, so an ATS searching for the whole word finds nothing —
# the CV silently loses a keyword it actually contains.
#
#   U+00AD SOFT HYPHEN      - invisible, inserted by the hyphenation engine
#   U+2010 HYPHEN           - the real typographic hyphen character
#   U+2011 NON-BREAKING HYPHEN
#
# ASCII "-" (U+002D) is deliberately NOT here: it is legitimate in dates,
# compound words and phone numbers.
HYPHENATION_ARTEFACTS = {
    "\u00ad": "U+00AD SOFT HYPHEN",
    "\u2010": "U+2010 HYPHEN",
    "\u2011": "U+2011 NON-BREAKING HYPHEN",
}


def find_hyphenation_artefacts(text):
    """Return [(codepoint label, count, sample context), ...] found in `text`."""
    found = []
    for char, label in HYPHENATION_ARTEFACTS.items():
        count = text.count(char)
        if not count:
            continue
        i = text.index(char)
        context = text[max(0, i - 30):i + 30].replace("\n", " ")
        found.append((label, count, context))
    return found


def _count_images_pypdf(pdf_path):
    """Count /Image XObjects with pypdf. Returns int, or None if unusable."""
    try:
        from pypdf import PdfReader
    except ImportError:
        return None
    try:
        reader = PdfReader(str(pdf_path))
    except Exception:
        return None
    seen = set()
    count = 0

    def walk(xobjects):
        nonlocal count
        for obj in xobjects.values():
            try:
                resolved = obj.get_object()
            except Exception:
                continue
            if id(resolved) in seen:
                continue
            seen.add(id(resolved))
            try:
                subtype = resolved.get("/Subtype")
            except Exception:
                continue
            if subtype == "/Image":
                count += 1
            elif subtype == "/Form":
                try:
                    nested = resolved.get("/Resources", {}).get("/XObject", {})
                except Exception:
                    continue
                if nested:
                    walk(nested)

    for page in reader.pages:
        try:
            resources = page.get("/Resources") or {}
            xobjects = resources.get("/XObject") or {}
        except Exception:
            continue
        if xobjects:
            walk(xobjects)
    return count


def _count_images_pdfimages(pdf_path):
    """Count images with Poppler `pdfimages -list`. Returns int or None."""
    try:
        output = subprocess.run(
            ["pdfimages", "-list", str(pdf_path)],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        ).stdout
    except FileNotFoundError:
        return None
    except subprocess.CalledProcessError:
        return None
    # Two header lines, then one row per image starting with a page number.
    rows = [
        line
        for line in output.splitlines()[2:]
        if line.strip() and re.match(r"^\s*\d+\s", line)
    ]
    return len(rows)


def count_embedded_images(pdf_path):
    """Return (image_count, backend_name) for raster images in the PDF.

    pypdf first, Poppler `pdfimages -list` as fallback. Fail-closed: if
    neither backend is available the count cannot be established, so raise
    instead of silently passing — the photo ban must never pass unchecked.
    """
    count = _count_images_pypdf(pdf_path)
    if count is not None:
        return count, "pypdf"
    count = _count_images_pdfimages(pdf_path)
    if count is not None:
        return count, "pdfimages"
    raise VerificationError(
        "cannot check for embedded images: neither pypdf (`pip install pypdf`) "
        "nor Poppler `pdfimages` (same poppler-utils package as pdftotext) is "
        "available"
    )


def verify_pdf(
    pdf_path,
    expected_pages=None,
    min_chars=1,
    required_text=(),
    dump_text=None,
    allow_hyphenation=False,
):
    pdf_path = Path(pdf_path)
    if not pdf_path.is_file():
        raise VerificationError(f"PDF does not exist: {pdf_path}")

    extracted_text, actual_pages, extractor = extract_text_layer(pdf_path)

    # Write dump *before* the checks so a failed verification still leaves a .txt
    if dump_text is not None:
        dump_path = Path(dump_text)
        try:
            dump_path.parent.mkdir(parents=True, exist_ok=True)
            dump_path.write_text(
                extracted_text if extracted_text.endswith("\n") else extracted_text + "\n",
                encoding="utf-8",
            )
        except OSError as exc:
            raise VerificationError(
                f"could not write --dump-text to {dump_path}: {exc}"
            ) from exc

    if expected_pages is not None and actual_pages != expected_pages:
        raise VerificationError(
            f"expected {expected_pages} page(s), found {actual_pages} (extractor: {extractor})"
        )

    # Blocking, not a warning: a hyphenation artefact is a silent keyword loss,
    # and the whole point of this check is that nothing about the rendered page
    # looks wrong. Templates set `hyphens: none`, so a hit here means the CSS
    # regressed or a stray character was pasted into the source.
    if not allow_hyphenation:
        artefacts = find_hyphenation_artefacts(extracted_text)
        if artefacts:
            details = "; ".join(
                f"{label} x{count} near {context!r}" for label, count, context in artefacts
            )
            raise VerificationError(
                "hyphenation artefacts in the text layer break ATS keyword matching: "
                f"{details}. Set `hyphens: none` in the template CSS (and check for "
                "pasted U+2010/U+00AD characters in the source). Pass "
                "--allow-hyphenation only to inspect a document you are not shipping."
            )

    # Blocking, not a warning: drafts must carry no photograph (profile ban),
    # and a CV/cover letter has no other legitimate raster content — the
    # templates embed fonts as base64 and paint bullets with CSS gradients, so
    # any /Image XObject is a photo (or a regression smuggling one in).
    # Existing photo-free PDFs embed zero images, so the threshold is strict
    # zero with no allowlist: if a template ever needs a legitimate bitmap,
    # document it here with a threshold instead of weakening this silently.
    image_count, image_backend = count_embedded_images(pdf_path)
    if image_count:
        raise VerificationError(
            f"PDF embeds {image_count} raster image(s) (backend: {image_backend}): "
            "CVs and cover letters must contain no photograph and no other "
            "bitmap — remove the <img> from the template source and re-render"
        )

    normalized = normalize_text(extracted_text)
    if len(normalized) < min_chars:
        raise VerificationError(
            f"text layer has {len(normalized)} character(s); expected at least {min_chars} "
            f"(extractor: {extractor})"
        )

    for required in required_text:
        if normalize_text(required) not in normalized:
            raise VerificationError(
                f"text layer is missing required text: {required!r} (extractor: {extractor})"
            )
    return extractor, extracted_text, actual_pages


def build_parser():
    parser = argparse.ArgumentParser(
        description="Verify a PDF's page count and ATS-readable text layer."
    )
    parser.add_argument("pdf", type=Path, help="PDF file to verify")
    parser.add_argument(
        "--allow-hyphenation",
        action="store_true",
        help=(
            "do not fail on U+00AD/U+2010/U+2011 in the text layer. For "
            "inspecting a third-party PDF only - never for a document you ship."
        ),
    )
    parser.add_argument("--pages", type=int, help="required exact page count")
    parser.add_argument(
        "--min-chars",
        type=int,
        default=1,
        help="minimum non-whitespace text-layer characters (default: 1)",
    )
    parser.add_argument(
        "--contains",
        action="append",
        default=[],
        help="text that must appear after whitespace normalization; repeatable",
    )
    parser.add_argument(
        "--dump-text",
        type=Path,
        help="write the extracted text layer to this path (UTF-8)",
    )
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        extractor, text, pages = verify_pdf(
            args.pdf,
            args.pages,
            args.min_chars,
            args.contains,
            dump_text=args.dump_text,
            allow_hyphenation=args.allow_hyphenation,
        )
    except VerificationError as exc:
        print(f"Error: {args.pdf}: {exc}", file=sys.stderr)
        return 1
    print(f"Verified {args.pdf} (extractor: {extractor}, pages: {pages})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
