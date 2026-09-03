# Custom Templates

This folder holds user-registered templates, managed by the `/add-template` command. **This fork's active templates live here**: the CV and cover-letter skeletons are HTML + embedded CSS, rendered to PDF by headless Chromium (`tools/render_pdf.py`). The LaTeX toolchain the upstream framework shipped with (moderncv, `cover.cls`) has been removed; `/add-template` still accepts any toolchain with a declared compile command.

## Layout

```
templates/
├── cv/
│   └── <template-name>/
│       ├── template.<ext>  # Profile-agnostic skeleton ([PLACEHOLDER] tokens), e.g. template.html
│       ├── TEMPLATE.md      # Manifest: source extension, compile command, fonts, page limit, style rules, pitfalls
│       ├── <companions>     # Any files the toolchain needs (none for the HTML templates: single self-contained file)
│       └── fonts/           # Bundled font files (if not using system fonts)
└── cover_letters/
    └── <template-name>/
        └── (same layout)
```

## How it works

- `/add-template` interviews you for the template's instructions (source extension, compile command, fonts, style rules, page limit), stores the files here, and runs a mandatory test compile before registering anything.
- Activating a template adds a managed block to `05-cv-templates.md` or `06-cover-letter-templates.md`, which is what `/apply` reads when drafting and compiling — no other wiring needed.
- `/add-template --list` shows registered templates; `/add-template --use <name>` switches; `/add-template --use default` reverts to the stock templates.

Templates are stored with `[PLACEHOLDER]` tokens instead of personal data, so they are safe to commit and share.
