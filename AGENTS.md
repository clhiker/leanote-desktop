# AGENTS.md

This file provides guidance to the AI agent when working with code in this repository.

Electron desktop client for Leanote (note-taking service). Vanilla JS — no bundler, no JS build step. Node 25+ (v26 verified) + Electron 45 (devDependency). Deeper architecture notes live in @CLAUDE.md.

## Commands

```sh
npm i                           # app + build deps (Electron 45, electron-builder)
npm start                       # run app (electron . --no-sandbox --disable-gpu --in-process-gpu)
npm run start:dev               # same, plus --devtools
node scripts/release.mjs --dry-run all   # host/dependency report
node scripts/release.mjs linux|win|mac|android|ios|all
npm run mobile:init             # generate Capacitor Android/iOS projects
```

- CSS in `public/themes/` and `public/css/` is source (native CSS Nesting + custom properties) — there is no LESS/build step; edit it directly.
- In containers/VMs the `--no-sandbox --disable-gpu --in-process-gpu` flags are required. If `require('electron')` returns a string instead of the API, relaunch with `env -i` as shown in README.
- Electron 42+ downloads its binary on first launch (not at install); set `ELECTRON_MIRROR` if GitHub is slow.
- Tests are ad-hoc scripts run individually: `tests/contract_*.js`, `tests/release_*.mjs`. There is no lint/typecheck.
- CI is `.github/workflows/release.yml`: tag `v*` builds **Windows only** and publishes a GitHub Release directly (other targets are local-only for now). The tag must match `package.json`; publishing reuses auto-created empty releases, is serialized, and verifies asset names/sizes after upload.

## Architecture

- **Main process** `main.js` — windows, IPC (`db-exec`, `db-init`, `openUrl`, `quit-app`, `show-tray`, `clipboard-read-image`), `leanote://` via `protocol.handle`; main-only helpers use the `*_main.js` suffix (`src/db_main.js`, `src/pdf_main.js`, `src/clipboard_main.js`).
- **Renderer** `note.html` / `login.html` — no bundler; code is loaded via `<script>` tags, plugins via RequireJS in `public/plugins/`.
- **Startup**: always loads `note.html` first; with no active user it switches to `login.html` through the renderer's `openUrl` IPC.
- **No preload** — `preload.js` has been removed; renderer services are globals from `<script>` tags, not `window.api` / `loadService`.
- **HTML-loaded scripts** (`src/browser/*.js`, `public/md/modern-markdown.js`): their `require()` paths resolve from the project root (`./src/...`, never `../`), and they use `var` for globals.
- **Markdown editor**: Vditor 4 IR mode, mounted by `public/md/modern-markdown.js`; assets are vendored in `public/vditor/dist` (`vditor` is a devDependency only). `window.MD` maps `setContent/getContent/insertLink/setTheme`; the old textarea/preview DOM is hidden. `Ctrl+F` uses `#mdFindBar` + CSS Highlight API.
- **Theme persistence**: selected theme is stored in `<appData>/leanote/theme.json` via `theme-get`/`theme-set` IPC, because `public/config.js` is read-only inside asar.
- **DB**: nedb in the main process, proxied via `@electron/remote` IPC (see `src/nedb_proxy.js`).
- **Security**: `nodeIntegration: true`, `contextIsolation: false` (legacy Electron patterns).
- **Config**: runtime config is the tracked `public/config.js`.
- **i18n / themes**: locales in `public/langs/`; CSS sources in `public/themes/` (color themes swapped by rewriting `#theme` href to `public/themes/themes/<name>/theme.css`).

## Style

- Callback-style Node.js (little async/await).
- Global `window` objects for shared renderer state.
- Chinese comments mixed with English code; commit messages are in Chinese, one feature/fix per commit.
