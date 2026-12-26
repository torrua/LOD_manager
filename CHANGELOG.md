# Changelog

All notable changes to LOD Manager are documented here. See [conventional commits](https://www.conventionalcommits.org/) for commit guidelines.

---

## [1.14.2](https://github.com/torrua/LOD_manager/releases/tag/v1.14.2) — 2026-12-26

### CI & Release

- **macOS Builds (`aarch64` + `x86_64`)**:
  - Add matrix `macos` build job on `macos-latest` producing `.dmg` installers and updater archives (`.app.tar.gz` + `.sig`) for both Apple Silicon (`darwin-aarch64`) and Intel (`darwin-x86_64`).
  - Rename macOS updater archives with an architecture suffix (`LOD.Manager_<version>_<arch>.app.tar.gz`) to prevent filename collisions in GitHub Releases.
  - Register `icons/icon.icns` in `src-tauri/tauri.conf.json`.
- **Release Workflow Hardening**:
  - Add a `prepare-release` job to create the GitHub Release once and eliminate parallel `gh release create` race conditions.
  - Merge Windows and macOS updater metadata into a single `latest.json` via a dedicated `updater` job that runs whenever at least one desktop platform succeeds and warns on missing platforms.
  - Fail loudly on empty upload lists, missing updater archives, or empty signatures; pass all shell variables to inline Node scripts via `env:` / `process.env`.
  - Fix Android CI action resolution by switching `taiki-e/install-action@cargo-ndk` to `taiki-e/install-action@v2` with `tool: cargo-ndk`.
  - Upgrade GitHub Actions to Node.js 24 native majors (`actions/upload-artifact@v7`, `actions/download-artifact@v8`, `gradle/actions/setup-gradle@v6`).

---

## [1.14.1](https://github.com/torrua/LOD_manager/releases/tag/v1.14.1) — 2026-12-26

### Fixes & Improvements

- **Android Mobile Layout & Safe Areas**:
  - Fix search reticle badges (`type` / `def_count`) overflowing past the right border on Android overlay scrollbars when resizing the detail pane.
  - Keep the **Tools / Settings** drawer close button pinned and always visible by putting tabs in a horizontally scrollable container with compact mobile padding.
  - Respect `env(safe-area-inset-bottom)` / `env(safe-area-inset-top)` in `Toast`, `.workspace`, `.form-actions`, `.debug-panel`, and `ToolsDrawer`, and switch the type filter dropdown `max-height` from `100vh` to `100dvh`.
  - Allow the API server URL input and connect button row to wrap cleanly on narrow screens.
- **API Connection & Local DB Switch**:
  - Normalize custom API URLs (auto-prepend `https://` / `http://` for local hosts and strip trailing `/api/v2`) in both `getApiBase()` and `setCustomApiBase()`.
  - Add a button to switch back to the local database on Android when remote API mode is active, and avoid calling `openDb('')` when clearing the API URL.
- **Theme Mode (`System` / `Light` / `Dark`) & Android System Bars**:
  - Add a **System** theme mode alongside **Light** and **Dark** in Settings and cycle `system → light → dark` on the theme button with live `prefers-color-scheme` updates.
  - Sync Android status bar and navigation bar icon appearance via a native `AndroidThemeBridge` in `MainActivity.kt` (persisted in `SharedPreferences` and copied into the generated Android project in CI).

---

## [1.14.0](https://github.com/torrua/LOD_manager/releases/tag/v1.14.0) — 2026-12-26

### Features

- **Database Summary Breakdown**:
  - Show `Languages` (`2 (EN, RU)`), per-language `Definitions` counts, and total + per-language `Keywords` (`keys`) in the **Summary** box across both local SQLite and remote API modes.
  - Backwards-compatible optional fields (`definitions_by_language`, `key_count`, `keys_by_language`) for older API servers.
- **Multilingual Vernacular Search**:
  - Support filtering vernacular (`E→L`) search by one or more languages with normalized `NULL` language handling across SQLite and `loglan_api` v2 (`/api/v2/languages` and `/api/v2/search`).

---

## [1.13.1](https://github.com/torrua/LOD_manager/releases/tag/v1.13.1) — 2026-12-26

### Fixes & Improvements

- **ToolsDrawer UI**:
  - Align the `EDITOR` card full-width above `CHANGE HISTORY & TRASH` on the **History** tab (`column-span: all`).
  - Replace the custom event filter dropdown in **Settings** with the shared `CustomSelect` component for consistent styling across all tabs.
- **Debug Log Panel**:
  - Align **Clear** / **Hide** buttons to the right using design-system `.btn.btn-sm.btn-keycap` buttons.
  - Expand logging (last 200 entries) to include `[API]` HTTP requests (method, path, status, duration — without headers/tokens/bodies), `[SYNC]` status/results/resets, `[DB]` open/create events, `[ERR]`/`[INFO]` toasts, and `[UPD]` update checks.
- **Svelte 5.63 Migration & Dependency Updates**:
  - Migrate all 129 `class:` directives to `class={{ ... }}` / `class={[...]}` syntax, all 11 `{@const}` tags to `{const ... = $derived(...)}`, and `Icon.svelte` from `export let` to `$props()`.
  - Update 36 npm patch/minor packages (`svelte 5.63.0`, `vite 8.4.6`, `typescript-eslint 8.77.0`, `svelte-check 4.8.2`, etc.) and 38 Cargo crates (`tokio 1.55.0`, `zip 9.10.1`, `uuid 1.30.0`, `thiserror 2.0.24`, etc.).

---

## [1.13.0](https://github.com/torrua/LOD_manager/releases/tag/v1.13.0) — 2026-12-26

### Features

- **Multilingual Definition Import & Export**:
  - Support importing multilingual definitions from `.jsonl` and `.txt` files with lemma `keys` (local picker and GitHub download).
  - Export SQLite databases filtered by selected definition languages with atomic `VACUUM INTO`, orphaned key cleanup, and FTS5 index rebuild.
  - Harden import/export: deduplicate `words` on `(id_old, name, event_start)`, strip UTF-8 BOM, warn when importing `Words.txt` without `WordSpell.txt`, and prevent overwriting the active database.
- **`loglan_api` v2 Integration**: Integrate v2 users, roles, settings, and token management.
- **Origin Language Highlighting & Keyboard Reticle Sync**:
  - Highlight active-language origin segments in gold italic with `|` separators.
  - Sync sidebar search reticle word during keyboard arrow navigation.
  - Update `.jsonl` file placeholder text.

### Fixes & UI

- **Help Page Redesign**: Flatten nested section borders, fix clipped filter input and top spacing, sync the `kliri` preview card with `WordDetail` (metadata chip `min-width`, aligned section rules, language/count badges, EN/RU grouping, active origins), rename direction headings to _Vernacular_ / _Вернакулярный_, and deduplicate definition abbreviations.
- **Remote Users Panel**: Style inputs and headings with design tokens.

---

## [1.12.2](https://github.com/torrua/LOD_manager/releases/tag/v1.12.2) — 2026-12-25

### Fixes

- **Homonym Navigation**: Preserve exact word `id` (`affix_refs`, `used_in_refs`, `parent_refs`, `child_refs`) in `WordDetail` across SQLite and HTTP adapters so clicking related words (e.g., `durzo` → `duo`) opens the intended `Afx` entry instead of a homonymous `LW`.
- **Mobile/TMA Search Scroll**: Reset and clamp sidebar virtual-list scroll position when search narrows results so matches stay visible instead of scrolling out of view above the viewport.
- **TMA/Web Admin Check**: Verify admin rights directly against the API in TMA/Web mode.
- **Loglan Search**: Match `?` wildcard queries as prefixes when no `*` is present.
- **Mobile UI**:
  - Allow raising the mobile detail pane up to a single list row.
  - Clip scrolling sidebar rows below the top reticle gap.
  - Use `--surf` background token for the active mobile tab and `.main-content`.

---

## [1.12.1](https://github.com/torrua/LOD_manager/releases/tag/v1.12.1) — 2026-12-22

### Features & Improvements

- **User-Friendly Sync Recovery (`410 Gone`)**:
  - Replace technical cursor-expiry error with a plain-language recovery banner (`.sync-reset-box`) offering one-click **Resync** / **Save changes and update** and **View in History** actions
  - Persist `resetRequired`, `pendingLocalCount`, and `minAvailableChangeId` in `localStorage` via `hydrateSyncState()` so recovery state survives restarts
  - Disable the regular **Sync** button while `resetRequired` is active to prevent redundant pushes
  - Resume pulls from `max(0, min_available_change_id - 1)` instead of `0`, avoid overwriting `lastSyncChangeId` on token/network failures, and suppress duplicate toast notifications
- **Background Sync Status & Auto-Sync Toggle**:
  - Run lightweight `checkSyncStatus()` in the background when opening a local database with an API URL configured
  - Show a compact `+{count} new` badge next to the **Sync** button when the server has newer changes
  - Add an **Auto-sync when opening local DB** toggle (`app.prefs.autoSyncOnOpen`, off by default) that skips empty/tokenless runs and `resetRequired` states
- **Docs**: Update `TODO.md` to remove the completed two-way sync item and keep only remaining optional improvements

---

## [1.12.0](https://github.com/torrua/LOD_manager/releases/tag/v1.12.0) — 2026-12-21

### Features

- **Audit Log (`change_log`), Undo & Trash**:
  - Append-only `change_log` table with lossless JSON snapshots, `op_id`, `actor`, `source`, and `reverted_by` (preserving full `torrua/loglan_core` schema parity on all operational tables)
  - New **History / Trash** tab in `ToolsDrawer` supporting both local SQLite and remote API modes, plus moved **Editor** name field into History (placeholder `Loglis`)
  - Confirmation modal (`ConfirmDeleteModal`) before destructive deletes and **Undo** action button in `Toast`
- **Two-Way Sync with `loglan_api` v2**:
  - Incremental push/pull workflow (`src/lib/sync.svelte.ts`) with `id_map` local-to-server ID remapping, `create → delete` collapsing, unlimited `list_pending_changes(after_id)` queue, and contiguous cursor advancement that never skips blocked conflicts
  - Interactive conflict resolution modal (`SyncConflictModal`) with `conflict_fields`, `unique_constraint` ID remapping, `delete` remote resolution, and `force: true` local override
  - Unified **RFC 9457 Problem Details** error parser (`src/lib/api/problem.ts`) handling localized error `type` codes, `X-Request-ID` tracing for `>= 500` errors, `Retry-After` on `429`, and `X-Sync-Reset-Required` on `410 Gone`
- **Multilingual HTML Export**:
  - Replaced hardcoded direction buttons with two paired `CustomSelect` dropdowns (`Loglan ↔ English / Russian / All`) and an SVG `swap` button
  - Added real `language` filtering on both Rust (`export.rs`) and Web/HTTP (`htmlExport.ts`, `httpAdapter.ts`) exporters, treating legacy `NULL`/empty rows as `'en'`
  - Export event filter now defaults to the latest event via shared `getLatestEvent()` helper
- **UI & Design System Polish**:
  - Dynamic `ResizeObserver`-based compact collapsing for desktop Manila-folder tabs (`.main-tabs.compact`) with pixel-aligned folder borders
  - Unified `.settings-group` cards, `.conv-dir-input` focus styles matching design tokens, centered sidebar resize handle (`right: -11.5px; width: 10px`), unclipped inline ToolsDrawer scrollbar
  - Improved disabled `.btn-keycap` border visibility in both themes
  - Clicking the `LOD` logo/title closes settings and opens the **Words** tab
  - Raised `.desk-top` stacking order above sidebar search row and defaulted E→L search strategy to **KEYS**

### Bug Fixes

- Propagate SQL errors in `apply_remote_change` for `delete` operations instead of silently marking failed deletes as applied
- Fix `rune_outside_svelte` error by renaming `sync.ts` → `sync.svelte.ts`
- Remove dead references to deleted `AUDIT_REPORT.md` and legacy `NotchedCard.svelte`

---

## [1.7.1](https://github.com/torrua/LOD_manager/releases/tag/v1.7.1) — 2026-09-30

### Bug Fixes

- **Android: Database Persistence** — Auto-open canonical `app_data_dir/lod.db` at startup instead of showing useless file picker dialogs blocked by Scoped Storage (Android 10+); data now survives app restarts and updates
- **Android: content:// Import** — Copy imported database as `lod.db` (canonical path) instead of timestamped filename, ensuring data persists across restarts
- **Android: UI Adaptation** — Hide desktop-only controls (Switch DB, New DB, Close, Browse files, Text Converter) on Android; show "↓ From GitHub" as the primary import method
- **Mobile: Form Buttons** — Add bottom padding to Save/Cancel buttons so they're not hidden behind the mobile navigation bar
- **Import UI** — Make file list scrollable with max height to prevent overflow; enlarge Import and GitHub download buttons for better tap targets
- **Code Badges** — Restyle inline file name badges (`Types.txt`, etc.) to be thinner and more elegant

---

## [1.7.0](https://github.com/torrua/LOD_manager/releases/tag/v1.7.0) — 2026-09-30

### Features & `torrua/loglan_core` Compatibility

- **100% `torrua/loglan_core` (`export.db`) Schema Parity**:
  - Support canonical `"group"` (`types`) and `"match"` (`words`) columns with automatic legacy migration from `group_` / `match_`
  - Combine `definitions.slots` and `definitions.grammar_code` on read (e.g. `(2a)`, `(3v)`) and split leading slot digits on save/import
  - Extract word affixes (`djifoa`), derived complexes (`Used In`), morphological `Parents` (ordered by `origin` formula), and non-complex `Children` from `connect_words`
  - Resolve word `Source` and author word counts via `connect_authors` + JSON `words.notes`
  - Format `words.year` (`DATE` `'YYYY-01-01'`) and `words.rank` with JSON `words.notes` (`{"author", "year", "rank"}`), suppressing `'null'` strings
  - Support `loglan_core` `settings` schema (`date, db_version, last_word_id, db_release`) in database statistics
  - Add `syllables`, `keys`, `connect_keys`, and `connect_authors` tables to `init_schema`
- **Dedicated `Parents` & `Children` Sections**: Separate complex constituent words (`Parents`, sorted morphologically by `origin`) from derived words (`Children`) in `WordDetail.svelte`
- **Smart Affix vs. Word Navigation**: Prioritize `Afx`/`Affix` entries (including hyphenated forms like `hei-` and `-kai`) when clicking affix chips, while preferring standalone words (`LW`) in `{xref}`, `Used In`, `Parents`, and `Children`
- **Project & Architecture Documentation**: Add `PROJECT.md`, `ARCHITECTURE.md`, `AGENTS.md`, `CLAUDE.md`, `AUDIT_REPORT.md`, and `TODO.md`

### Bug Fixes

- Synchronize `Definition` and `SaveDefinition` IPC fields (`grammar` ↔ `grammar_code`, `tags` ↔ `case_tags`) so grammar codes and case tags display and save without data loss
- Remove `UNIQUE(name, type)` constraint on `words` to preserve all 11 homonymous/historical word pairs across events in `export.db`
- Fix `FOREIGN KEY constraint failed` when deleting words, definitions, or authors on `export.db` (where foreign keys lack `ON DELETE CASCADE`)
- Fix `db::save_type` (`SET type=?1`), `db::delete_type` (`NOT NULL` guard), `db::get_event_words` (`event_start`/`event_end`), and `db::save_word` (`id_old` preservation, `event_id` resolution, and `denormalize_word_fields` round-trip)
- Fix `import.rs` and `converter/converter.rs` column swaps (`annotation`/`suffix`, `parentable`/`description`), case-insensitive `"False"` boolean parsing, `event_end = 9999` handling, and multi-spelling `id_old -> Vec<word_id>` definition mapping
- Make `debug_update_check` async (`updater.check().await`) to prevent `block_on` panic on Tokio runtime
- Remove restrictive `max-width` truncation on event metadata chips (`From` / `Until`) and top-bar event badges when horizontal space is available
- Fix ` release.yml` JSON syntax for `windows-x86_64-msi` and update `tauri.conf.json` updater endpoint to GitHub Releases

### Performance & UX Improvements

- Incremental FTS5 cleanup on `delete_word` instead of full `rebuild_fts`
- Reuse active `AppState` connection in `rebuild_fts` and `compact_db`
- Direct in-memory Android import in `import_contents` without temporary disk round-trip
- Add live search filtering and `ArrowUp`/`ArrowDown` keyboard focus navigation on the `Events` tab
- Fix `NaN` date sorting on empty event dates and avoid in-place `$state` array mutation in `autoSelectLatestEvent`
- Introduce typed `AppError` enum in Rust backend

---

## [1.6.8](https://github.com/torrua/LOD_manager/releases/tag/v1.6.8) — 2026-04-04

### Features

- Add skipped rows tracking and reporting in import results
- Display import results in debug panel with detailed breakdown
- Enable WAL mode by default for better concurrent access
- Add file size validation (100MB limit) for Android imports

### Refactoring

- Split lib.rs (1304 lines) into 8 command submodules by domain
  - commands/database.rs — open, create, stats, default path
  - commands/words.rs — word/definition CRUD
  - commands/events.rs — event CRUD + get_event_words
  - commands/types.rs — type CRUD
  - commands/authors.rs — author CRUD
  - commands/import.rs — import commands
  - commands/search.rs — search, rebuild_fts, fts_is_ready
  - commands/export.rs — export commands

### Bug Fixes

- Replace `.unwrap()` in import transaction with proper error handling
- Fix potential panic during database import on locked/corrupt DB

### Testing

- Add 10 new tests: migrations, import/export, FTS rebuild, skipped rows
- Total test count: 11 → 24

### Documentation

- Add module-level documentation to db.rs, import.rs, lib.rs
- Document complex SQL strategy in get_word function

---

## [1.6.6](https://github.com/torrua/LOD_manager/releases/tag/v1.6.6) — 2026-04-02

### Bug Fixes

- Remove winres dependency to fix Windows linker duplicate VERSION resource error
- Fix Rust formatting in app.handle() chain

---

## [1.6.5](https://github.com/torrua/LOD_manager/releases/tag/v1.6.5) — 2026-04-02

### Features

- Add Tauri auto-updater with GitHub releases integration
- Embed Windows version info and metadata into exe
- Enable signed Android APK builds in release workflow

### Bug Fixes

- Add missing esbuild dependency required by vite 8
- Broaden APK find pattern and add debug output
- Patch build.gradle.kts to enable Android release signing

### Documentation

- Add MIT license
- Add SECURITY.md, PRIVACY.md, and NOTICES.md

### Dependencies

- Add `@tauri-apps/plugin-updater` and `@tauri-apps/plugin-process`
- Add `tauri-plugin-updater` and `tauri-plugin-process` (Rust)
- Add `winres` for Windows version resources
- Add `esbuild` for Vite 8 compatibility

## [1.6.4] — 2026-04-01

### 🚀 Performance Improvements

- **FTS Updates**: Implemented incremental FTS index updates on definition save/delete
- **Database Stats**: Optimized `get_db_stats` to use single query with subqueries
- **Import**: Added FTS rebuild to `import_lod_contents` command

### 🧪 Testing

- Added `test_fts_update_incremental` test for FTS functionality

## [1.6.0] — 2026-03-12

### 🚀 Performance Improvements

- **Search Speed**: Significantly improved English-to-Loglan search performance with optimized database queries
- **Database Indexes**: Added missing indexes for better query performance across all tables
- **FTS Rebuild**: Enhanced full-text search index rebuilding process with better error handling

### 🐛 Bug Fixes

- **Word Navigation**: Fixed jump to word functionality for smoother navigation between search results
- **Unicode Handling**: Fixed unicode escape sequences in keyword search patterns
- **Code Quality**: Resolved Clippy linting warnings and enforced stricter code standards
- **Formatting**: Fixed prettier formatting issues across frontend components

### 🔧 Technical Improvements

- **Database Schema**: Improved database consistency with proper indexing strategy
- **Error Handling**: Enhanced error handling in database operations
- **Build Process**: Improved CI/CD pipeline with comprehensive formatting checks
- **Documentation**: Updated inline documentation with proper markdown formatting

### 📝 Code Quality

- Enforced stricter Rust linting rules with Clippy
- Improved code comments for better maintainability
- Standardized error handling patterns

## [1.5.0] — 2026-03-11

- Add Settings button to desktop header
- Fix mobile "+" button to directly create new elements for current tab
- Remove sidebar completely for Types and Authors sections in desktop mode
- Improve button height consistency in header
- Fix linting issues and code quality
- Update version to 1.5.0

## [1.1.0] — 2026-03-09

- Add GitHub download functionality for LOD files
- Improve TypeScript typing for GitHub API responses
- Auto-create database in app directory on Android first launch
- Fix GitHub download list duplication on repeated clicks
- Add UNIQUE constraint on (word_id, position) for definitions to prevent duplicates on re-import

## [1.0.7] — 2026-03-09

- Bump version to 1.0.7

## [1.0.6] — 2026-03-09

- Bump version to 1.0.6

## [1.0.0] — Initial release

- Import LOD text files (Words, Definitions, Events, Types, Authors)
- Loglan → English dictionary browser with virtual scroll
- English → Loglan full-text search (FTS5) with LIKE fallback
- Edit words, definitions, events, types, authors
- Export to HTML (Loglan → English)
- Collapsible "Used In" and "Words Added / Removed" sections
- Dark / light theme
- Narrow (mobile) layout
