"""Guards for the document authoring guidance and the example documents.

Formerly `test_latex_guidance.py`. The document toolchain moved from LaTeX to
HTML + CSS rendered by headless Chromium on 2026-09-03, so the LaTeX-specific
guards below were **translated, not dropped** — every silent-failure mode the
original file protected has a direct HTML analogue, and the analogue is if
anything easier to hit:

- **F9 (LaTeX)** — `\\item [text]` was parsed as moderncv's optional label,
  rendered off the page edge, and dropped from the text layer.
  **HTML analogue:** an unescaped `<` opens a tag and swallows the rest of the
  line. Chromium repairs the broken DOM and renders happily, so the render
  succeeds and the text is gone — the same failure shape.
- **F31 (LaTeX)** — an unescaped `%` truncated a line silently.
  **HTML analogue:** the same `<`, plus `&` which can be parsed as an entity.
  Both guides must still document the escapes and still name the failure as
  *silent*, because that is the whole reason the section exists.
- **F34** — `pdftotext` without `-enc UTF-8` emits Latin-1 on Xpdf builds, so a
  correct non-ASCII CV fails the "no replacement characters" check and the agent
  is sent to fix a healthy document. **Unchanged and still live:** this concerns
  the extractor, not the renderer, and survives the toolchain change untouched.

One guard is genuinely new, and it is the reason the toolchain changed at all:

- **Single column.** The DOM order is the extraction order. The two-column CV
  this replaced extracted scrambled. A test pins that the master CV has not
  regressed to a sidebar layout.

The general shape is unchanged: each test catches something that produces a
clean render and a green CI run while the document or its ATS extraction is
wrong.
"""
import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SKILL_DIR = REPO / ".claude" / "skills" / "job-application-assistant"
CV_TEMPLATES = SKILL_DIR / "05-cv-templates.md"
COVER_TEMPLATES = SKILL_DIR / "06-cover-letter-templates.md"
APPLY = REPO / ".claude" / "commands" / "apply.md"
EXAMPLE_CV = REPO / "cv" / "main_example.html"
# The ACTIVE CV template, not the disabled plan B. These guards previously
# pointed at html-monocolonne, which /apply no longer uses - a guard aimed at a
# file nobody ships protects nothing.
CV_TEMPLATE_SRC = REPO / "templates" / "cv" / "html-aurelien" / "template.html"
AURELIEN_CV = REPO / "cv" / "CV_Aurelien_Jesson-Daniel.html"
COVER_TEMPLATE_SRC = (
    REPO / "templates" / "cover-letter" / "html-monocolonne" / "template.html"
)

# The escapes both guidance files must document. `<` is the load-bearing one:
# it truncates silently, exactly as `%` did under LaTeX.
REQUIRED_ESCAPES = ["&amp;", "&lt;", "&gt;"]

# Out-of-flow CSS that breaks the ATS reading order wherever it lands. Flex and
# a sidebar are NOT on this list: the requirement is extraction order, not
# column count, and the active template is deliberately two-column.
MULTICOLUMN_CSS = re.compile(
    r"position:\s*absolute|float:\s*(left|right)|column-count|grid-template-columns",
    re.IGNORECASE,
)

# `position: relative` on an element that carries text. This is the exact defect
# that scrambled the CV: `ul.duties li{ position:relative }` moved all eight
# experience bullets into the CSS positioned-descendants paint phase (CSS 2.1
# Appendix E), which paints - and therefore extracts - last. An ATS read
# "Employé de commerce" followed by "Automatisation des tests (Selenium, Robot
# Framework)". The page rendered perfectly the whole time.
POSITIONED_TEXT_SELECTORS = ("ul.duties li", ".job-title", ".job-meta", ".profil",
                             ".edu-title", ".edu-meta", ".contact-line", ".lang-line",
                             ".skill-group", ".name", ".role", ".role2")

# An en-dash inside a dates element. ATS parsers split ranges on ASCII hyphens
# only, so `2016–2024` imports as no range at all. Under LaTeX this happened by
# `--` ligature; in HTML it arrives by copy-paste, which is just as easy.
ENDASH_IN_DATES = re.compile(r'class="dates"[^>]*>[^<]*–')

# The four date ranges in Aurélien's CV, which must stay ASCII-hyphenated.
CV_DATE_RANGES = ("Octobre 2024 - Aujourd'hui", "Avril 2023 - Août 2024",
                  "2024 - 2026", "2021 - 2024")


STYLE_BLOCK = re.compile(r"<style>(.*?)</style>", re.S)
CSS_COMMENT = re.compile(r"/\*.*?\*/", re.S)
POSITION_DECL = re.compile(r"(?<![-\w])position\s*:\s*(absolute|relative|fixed|sticky)")


def section(text, heading):
    """Return the body of a markdown section up to the next heading."""
    pattern = re.compile(
        rf"^#+ {re.escape(heading)}[^\n]*\n(.*?)(?=^#+ |\Z)",
        re.MULTILINE | re.DOTALL,
    )
    match = pattern.search(text)
    return match.group(1) if match else None


class TestExtractionOrder(unittest.TestCase):
    """DOM order must be reading order in the PDF's text layer.

    Formerly TestSingleColumnLayout. The rename is the point: "single column"
    was written as the means and read as the end, and acting on that reading
    replaced a sound two-column CV with a new document. The layout was never
    the defect - one CSS declaration was.
    """

    def assert_no_multicolumn_css(self, path):
        offending = [
            f"{path.name}:{lineno}: {line.strip()}"
            for lineno, line in enumerate(
                path.read_text(encoding="utf-8").splitlines(), 1
            )
            if MULTICOLUMN_CSS.search(line)
        ]
        self.assertEqual(
            offending,
            [],
            "out-of-flow CSS breaks the ATS reading order:\n" + "\n".join(offending),
        )

    def assert_no_positioned_text(self, path):
        """No `position:` on a rule whose selector carries text.

        `.page` is allowed to be positioned: it is the single container of
        everything, so positioning it moves the whole document as one block and
        leaves the internal order intact. A positioned *leaf* is what reorders.
        """
        # Scan the <style> block only. The rest of the file holds a base64
        # photo tens of kilobytes long on a single line, and a brace-matching
        # regex backtracks catastrophically across it.
        block = STYLE_BLOCK.search(path.read_text(encoding="utf-8"))
        self.assertIsNotNone(block, f"{path.name}: no <style> block found")
        # Strip comments first: the fix is documented in a comment that quotes
        # the very declaration being banned, and a naive parse sweeps that text
        # into the following selector.
        css = CSS_COMMENT.sub("", block.group(1))
        offending = []
        for rule in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
            selector, body = rule.group(1).strip(), rule.group(2)
            # `background-position` is not `position` - match the property
            # itself, not any declaration ending in it.
            if not POSITION_DECL.search(body):
                continue
            if any(sel in selector for sel in POSITIONED_TEXT_SELECTORS):
                offending.append(f"{selector} {{{body.strip()}}}")
        self.assertEqual(
            offending,
            [],
            "a text-carrying element is positioned, which moves it into the CSS "
            "positioned-descendants paint phase and pushes its text to the END "
            "of the extraction, detached from its context. Paint the decoration "
            "instead (the bullets use a background-image linear-gradient):\n"
            + "\n".join(offending),
        )

    def test_active_cv_template_keeps_reading_order(self):
        self.assert_no_multicolumn_css(CV_TEMPLATE_SRC)
        self.assert_no_positioned_text(CV_TEMPLATE_SRC)

    def test_aureliens_cv_keeps_reading_order(self):
        """The source the template is derived from must not regress either."""
        self.assert_no_positioned_text(AURELIEN_CV)

    def test_master_cv_keeps_reading_order(self):
        self.assert_no_multicolumn_css(EXAMPLE_CV)

    def test_cover_letter_template_keeps_reading_order(self):
        self.assert_no_multicolumn_css(COVER_TEMPLATE_SRC)

    def test_cv_guide_states_the_rule_as_extraction_order(self):
        body = CV_TEMPLATES.read_text(encoding="utf-8")
        self.assertRegex(
            body,
            re.compile(r"extraction order", re.IGNORECASE),
            "05-cv-templates.md must state the rule as EXTRACTION ORDER. Stating "
            "it as 'single column' is what made a sound two-column CV look like "
            "the defect.",
        )
        self.assertRegex(
            body,
            re.compile(r"position:\s*(absolute|relative)", re.IGNORECASE),
            "the guide must name the actual mechanism - a positioned text "
            "element - or the rule cannot be applied to a new template",
        )

    def test_letter_spacing_stays_extractable(self):
        """Measured empirically: above 0.8px the title extracts letter by letter.

        `D É V E L O P P E U R  F U L L  S T A C K` matches no keyword search
        while rendering perfectly. Staircase in the manifest.
        """
        for path in (CV_TEMPLATE_SRC, AURELIEN_CV):
            css = STYLE_BLOCK.search(path.read_text(encoding="utf-8")).group(1)
            for rule in re.finditer(r"\.role2?\{([^}]*)\}", css):
                found = re.search(r"letter-spacing:\s*([\d.]+)px", rule.group(1))
                self.assertIsNotNone(found, f"{path.name}: .role* lost its letter-spacing")
                self.assertLessEqual(
                    float(found.group(1)), 0.8,
                    f"{path.name}: letter-spacing above 0.8px makes the header "
                    "title extract letter by letter, so an ATS matches nothing. "
                    "Never compensate with hidden text - several ATS treat "
                    "invisible text as manipulation.",
                )

    def test_the_guard_fires_on_the_original_defect(self):
        """Reintroduce the exact declaration and prove the guard rejects it.

        A guard nobody has watched fail is a guard nobody knows works. This one
        replaces a check that had been pointed at a template /apply no longer
        uses, so the property being pinned is that it fires - not merely that it
        passes on files that are already correct.
        """
        import tempfile

        defective = (
            "<style>\n"
            "  ul.duties li{ font-size:8.9pt; padding-left:4.5mm; position:relative; }\n"
            "  ul.duties li::before{ content:\"\"; position:absolute; left:0; }\n"
            "</style>"
        )
        with tempfile.NamedTemporaryFile(
            "w", suffix=".html", encoding="utf-8", delete=False
        ) as fh:
            fh.write(defective)
            path = Path(fh.name)
        try:
            with self.assertRaises(AssertionError):
                self.assert_no_positioned_text(path)
        finally:
            path.unlink()

    def test_cv_date_ranges_use_ascii_hyphens(self):
        for path in (CV_TEMPLATE_SRC, AURELIEN_CV):
            text = path.read_text(encoding="utf-8")
            for wanted in CV_DATE_RANGES:
                self.assertIn(
                    wanted, text,
                    f"{path.name}: date ranges must use an ASCII hyphen. An "
                    "en-dash imports as no range at all in some ATS.",
                )


class TestAtsDateRanges(unittest.TestCase):
    """Date ranges must use an ASCII hyphen or the ATS sees no range."""

    def assert_no_endash_in_dates(self, path):
        text = path.read_text(encoding="utf-8")
        offending = [
            f"{path.name}: {m.group(0)}" for m in ENDASH_IN_DATES.finditer(text)
        ]
        self.assertEqual(
            offending,
            [],
            "an en-dash (U+2013) in a dates element imports as no range at all "
            "on many ATS parsers; use an ASCII hyphen:\n" + "\n".join(offending),
        )

    def test_master_cv_dates_use_ascii_hyphens(self):
        self.assert_no_endash_in_dates(EXAMPLE_CV)

    def test_cv_template_dates_use_ascii_hyphens(self):
        self.assert_no_endash_in_dates(CV_TEMPLATE_SRC)


class TestSpecialCharacterGuidance(unittest.TestCase):
    """F31, translated: both guides must document the HTML escapes."""

    def test_cv_guide_documents_the_escapes(self):
        body = section(
            CV_TEMPLATES.read_text(encoding="utf-8"), "HTML special characters"
        )
        self.assertIsNotNone(
            body, "05-cv-templates.md has no 'HTML special characters' section"
        )
        missing = [esc for esc in REQUIRED_ESCAPES if esc not in body]
        self.assertEqual(
            missing,
            [],
            f"the special-characters section is missing: {missing}",
        )

    def test_cv_guide_warns_that_unescaped_lt_truncates_silently(self):
        body = section(
            CV_TEMPLATES.read_text(encoding="utf-8"), "HTML special characters"
        )
        self.assertIsNotNone(body)
        self.assertRegex(
            body,
            re.compile(r"silent|no error|disappear", re.IGNORECASE),
            "the `<` failure mode must be called out as silent - it is the "
            "reason this section exists (a clean render with the rest of the "
            "bullet gone). Chromium repairs broken markup rather than failing.",
        )


class TestNoResidualLatex(unittest.TestCase):
    """The toolchain is gone; the prompts must not still teach it."""

    LATEX_MARKERS = re.compile(
        r"lualatex|xelatex|pdflatex|moderncv|cover\.cls|\\cventry|\\lettercontent"
    )

    # CHANGELOG.md is deliberately absent from both lists below. It is a
    # historical record: entries describing the LaTeX era are true statements
    # about what the project used to do, and rewriting them would falsify the
    # log. The migration is documented there as a new entry instead.
    USER_FACING_DOCS = ("README.md", "SETUP.md", "CONTRIBUTING.md")

    def test_user_facing_docs_do_not_present_latex_as_current(self):
        offending = []
        for name in self.USER_FACING_DOCS:
            path = REPO / name
            for lineno, line in enumerate(
                path.read_text(encoding="utf-8").splitlines(), 1
            ):
                if not self.LATEX_MARKERS.search(line):
                    continue
                # A line stating the toolchain is gone is the point, not a leak.
                if re.search(
                    r"no longer|formerly|replaced|instead of|removed|no LaTeX",
                    line,
                    re.I,
                ):
                    continue
                offending.append(f"{name}:{lineno}: {line.strip()}")
        self.assertEqual(
            offending,
            [],
            "user-facing docs still present LaTeX as the current toolchain; a "
            "reader following them would install TeX Live for nothing:\n"
            + "\n".join(offending),
        )

    def test_docs_do_not_present_danish_portals_as_active(self):
        """The Danish portals ship disabled; docs must not imply otherwise."""
        readme = (REPO / "README.md").read_text(encoding="utf-8")
        for portal in ("Jobindex", "Jobnet", "Jobbank", "Jobdanmark"):
            if portal not in readme:
                continue
            # Every mention must carry an explicit disabled/reference marker on
            # its own line - the file-structure tree is one line per entry, so a
            # paragraph-level check would let a bare tree line through.
            marker = re.compile(
                r"disabled|enabled:\s*false|reference implementation|skipped", re.I
            )
            for lineno, line in enumerate(readme.splitlines(), 1):
                if portal not in line:
                    continue
                self.assertRegex(
                    line,
                    marker,
                    f"README.md:{lineno} mentions {portal} without saying it is "
                    "disabled; this fork targets the French market and a reader "
                    "would think the Danish portals are live sources",
                )

    def test_prompts_carry_no_latex_instructions(self):
        offending = []
        for path in sorted((REPO / ".claude").rglob("*.md")):
            for lineno, line in enumerate(
                path.read_text(encoding="utf-8").splitlines(), 1
            ):
                if not self.LATEX_MARKERS.search(line):
                    continue
                # A line that documents the *removal* is the point, not a leak.
                if re.search(r"no longer|formerly|replaced|instead of", line, re.I):
                    continue
                offending.append(f"{path.relative_to(REPO)}:{lineno}: {line.strip()}")
        self.assertEqual(
            offending,
            [],
            "LaTeX instructions survive in the prompts after the HTML "
            "migration; an agent following them would produce a document "
            "nothing in this repo can render:\n" + "\n".join(offending),
        )

    # Named-file references, which LATEX_MARKERS is blind to. The engine-name
    # patterns above look for *tools* (`lualatex`, `moderncv`); they matched
    # nothing in the seven prompts that still named `cv_draft.tex`,
    # `cover_letter.tex` and the `cv/main_<company>*.tex` lookup - so /outcome
    # globbed for a pattern no file could match, its own prompt said "skip with
    # a note", and /interview then had neither CV nor letter to prepare from.
    # The chain broke after submission, where nobody looks. A guard that
    # searches for engine names and not for FILE names protects nothing.
    #
    # Matches a path or filename with a removed-toolchain extension when it
    # names something concrete: a repo directory prefix, or one of the
    # framework's own document filenames. `<company>`/`*` are allowed inside
    # the stem so the glob forms in the prompts are caught too.
    LATEX_FILENAMES = re.compile(
        r"(?:cv|cover_letters?|documents|templates)/[\w<>*.\-]*\.(?:tex|cls|sty)"
        r"|\b(?:main_example|main_<company>|cv_draft|cover_letter|cover_example|cover)"
        r"[\w<>*.\-]*\.(?:tex|cls|sty)\b"
    )

    # Generic mentions of `.tex`/`.typ` as one possible extension among others
    # are legitimate: /add-template registers a template in ANY toolchain with
    # a declared compile command, and saying so is not teaching LaTeX. Only
    # files this repo would actually go looking for are a defect.
    FILENAME_EXEMPT = (".claude/commands/add-template.md",)

    def _latex_filename_offenders(self, paths):
        offending = []
        for path in paths:
            rel = str(path.relative_to(REPO))
            if rel in self.FILENAME_EXEMPT:
                continue
            for lineno, line in enumerate(
                path.read_text(encoding="utf-8").splitlines(), 1
            ):
                if not self.LATEX_FILENAMES.search(line):
                    continue
                if re.search(r"no longer|formerly|replaced|instead of|removed", line, re.I):
                    continue
                offending.append(f"{rel}:{lineno}: {line.strip()}")
        return offending

    def test_prompts_name_no_removed_toolchain_files(self):
        offending = self._latex_filename_offenders(
            sorted((REPO / ".claude").rglob("*.md"))
        )
        self.assertEqual(
            offending,
            [],
            "prompts still name files with a removed-toolchain extension. These "
            "fail SILENTLY: a glob that matches nothing reads as 'no draft was "
            "made', not as a broken path, so /outcome archives nothing and "
            "/interview later has no submitted document to work from:\n"
            + "\n".join(offending),
        )

    def test_repo_docs_name_no_removed_toolchain_files(self):
        docs = [
            REPO / "documents" / "README.md",
            REPO / "templates" / "README.md",
            REPO / "MISSION.md",
        ]
        offending = self._latex_filename_offenders([p for p in docs if p.exists()])
        self.assertEqual(
            offending,
            [],
            "repo docs still describe an archive or template layout built on the "
            "removed toolchain:\n" + "\n".join(offending),
        )

    def test_gitignore_negations_name_files_that_exist(self):
        """A negation for a path that cannot exist re-includes nothing.

        Found the hard way: while `.gitignore` still said
        `!cv/main_example.tex`, the broad `cv/main_*.*` rule silently ignored
        `cv/main_example.html` - so the master CV, one of the three sources
        /apply grounds every factual claim against, was never committed and is
        absent from a fresh clone. The audit does not announce a missing
        source; it just validates less.
        """
        gitignore = (REPO / ".gitignore").read_text(encoding="utf-8")
        missing = []
        for line in gitignore.splitlines():
            line = line.strip()
            if not line.startswith("!") or any(c in line for c in "*?["):
                continue
            if not (REPO / line[1:]).exists():
                missing.append(line)
        self.assertEqual(
            missing,
            [],
            "these .gitignore negations name paths that do not exist, so they "
            "re-include nothing and the broad rule above them still applies: "
            f"{missing}",
        )

    def test_no_latex_sources_are_tracked(self):
        stragglers = sorted(
            str(p.relative_to(REPO))
            for pattern in ("*.tex", "*.cls", "*.sty")
            for p in REPO.rglob(pattern)
            if ".git" not in p.parts and "node_modules" not in p.parts
        )
        self.assertEqual(
            stragglers, [], f"LaTeX sources remain in the repo: {stragglers}"
        )


class TestAtsExtractionEncoding(unittest.TestCase):
    """F34, unchanged: every documented extraction command pins the encoding."""

    def assert_pdftotext_commands_pin_utf8(self, path):
        offending = [
            f"{path.name}:{lineno}: {line.strip()}"
            for lineno, line in enumerate(
                path.read_text(encoding="utf-8").splitlines(), 1
            )
            if "pdftotext" in line and "-layout" in line and "-enc UTF-8" not in line
        ]
        self.assertEqual(
            offending,
            [],
            "pdftotext without -enc UTF-8 emits Latin-1 on Xpdf builds, so "
            "the ATS check reports phantom replacement characters on any "
            "non-ASCII CV; add -enc UTF-8:\n" + "\n".join(offending),
        )

    def test_apply_extraction_command_pins_utf8(self):
        self.assert_pdftotext_commands_pin_utf8(APPLY)

    def test_cv_guide_extraction_command_pins_utf8(self):
        self.assert_pdftotext_commands_pin_utf8(CV_TEMPLATES)


if __name__ == "__main__":
    unittest.main()
