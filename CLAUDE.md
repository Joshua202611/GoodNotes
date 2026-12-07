# Good Notes

A private notes web app. Pure static site (HTML/CSS/JS) with no build step, no dependencies and no backend.
Notes live in the browser's `localStorage`. Published with GitHub Pages from `main` (root folder):
https://joshua202611.github.io/GoodNotes/

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure. UI text is filled in by `app.js` through `data-i18n*` attributes. |
| `app.js` | All app logic (one IIFE): storage, list/search/tags, rich-text editor, trash, import/export, i18n. |
| `docx.js` | Dependency-free `.docx` writer. Exposes `window.makeDocx(items)`; builds OOXML and a ZIP by hand. |
| `style.css` | Styles, light/dark theme (CSS variables), mobile layout, print styles (used for PDF export). |
| `sw.js` | Service worker: network-first with offline fallback. |
| `manifest.json`, `icon*.{svg,png}` | PWA install. |

## Run and test

- Run: serve the folder with any static server, e.g. `python3 -m http.server 8000`, and open it. A service worker needs http(s), so opening `index.html` as a file works but skips PWA features.
- There is no test suite. Check changes in a real browser (Playwright/Chromium works well): create notes, reload, switch language, export, and watch the console for errors.
- `node --check app.js` and `node --check docx.js` catch syntax errors quickly.
- To check `.docx` output, open it with `python-docx`, and convert with LibreOffice (`soffice --headless --convert-to pdf`) to view the rendering.

## Data model

Notes are stored under the key `good-notes-v2` as an array of:

```
{ id, title, body /* sanitized HTML */, tags: [], pinned, trashed /* timestamp or null */, created, updated }
```

- `body` is HTML produced by the contenteditable editor. To-do items are `<li data-todo data-done="0|1">`.
- Trashed notes are purged after 30 days (`PURGE_MS`).
- `good-notes-v1` (old Markdown format) is migrated to v2 on first load; imports of old backups are converted too.
- Other keys: `good-notes-theme`, `good-notes-lang`.
- If the stored format changes, bump the key (v3), keep a migration from the previous key, and keep import working for old backups.

## Rules to keep

1. **Sanitize all HTML.** Anything that enters the editor from outside (paste, import, migration) goes through `sanitize()`, an allowlist. It keeps only a few tags, `http(s)` links, and the `data-todo`/`data-done` attributes. Never assign untrusted strings to `innerHTML` without it, and never widen the allowlist casually.
2. **Every visible string needs three translations (zh, en, de).** Add the key to all three objects in `I18N` in `app.js`. Static text uses `data-i18n`, `data-i18n-title`, `data-i18n-ph` or `data-i18n-dph` in `index.html`; dynamic text uses `tr('key')`. Do not name a variable `tr`; many callbacks use `t` as a loop variable, which is why the function is not called `t`.
3. **Bump the cache version in `sw.js`** (`CACHE = 'good-notes-vN'`) whenever you add or rename a cached file, and add new files to `ASSETS`.
4. **Keep it dependency-free.** No npm packages, CDN scripts or build tools unless the user asks for them.
5. **Relative paths only** (`sw.js`, `manifest.json`, `./`), because the site is served from the `/GoodNotes/` sub-path.
6. **Toolbar buttons** use `mousedown` `preventDefault` so the editor keeps its selection. Active-state highlighting is in `updateFmt()`.

## Known limits

- Word export is a real `.docx`, but only covers the formats the editor can produce (headings, inline styles, lists, to-dos, quote, code, rule, links). Images and tables are not supported.
- PDF export uses the browser's print dialog.
- Notes exist only in one browser. There is no sync; backup and restore is manual JSON export/import. Cloud sync (Supabase) has been discussed but not started.
- `document.execCommand` is deprecated but still works in all major browsers; it drives the editor toolbar.

## Workflow

- `main` is published. Work on a feature branch, test, then merge into `main`; GitHub Pages redeploys in a few minutes.
- Commit messages are short, in English, imperative mood.
