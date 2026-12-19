# LOD Manager Constitution

## Core Principles

### I. Frontend ↔ Backend Model Parity (NON-NEGOTIABLE)

Every data struct in `src-tauri/src/models.rs` MUST stay strictly synchronized with its corresponding TypeScript interface in `src/types.ts` (field names and nullability). Changes to SQLite `json_object(...)` projections in `db::get_word` (`src-tauri/src/db.rs`) MUST match `models::Definition`, `models::SaveDefinition`, `src/types.ts::Definition`, and `WordDetail.svelte`.

### II. `loglan_core` Schema Compatibility (NON-NEGOTIABLE)

All SQL queries across `db.rs`, `export.rs`, `import.rs`, `converter/converter.rs`, and `lib.rs` tests MUST remain compatible with the canonical `torrua/loglan_core` / `export.db` schema. Do NOT enforce `UNIQUE(name, type)` on `words`, keep backward compatibility for legacy `'YYYY-01-01'` `year` values and `'null'` JSON `notes`, and explicitly delete child rows from referencing tables before parent rows for pre-0.6.0 databases even with `PRAGMA foreign_keys=ON`. Multi-statement migrations MUST safely handle both fresh and legacy databases.

### III. Modern Idiomatic Stack (Svelte 5 + Strict TS + Rust 2024)

Frontend code MUST use Svelte 5 Runes (`$state`, `$derived`, `$effect`, `$props()`) exclusively — never legacy `export let` or `writable` stores — and MUST NOT mutate `$state` arrays in-place inside derived computations. TypeScript MUST satisfy `strict`, `verbatimModuleSyntax`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`. Backend Rust code MUST follow Cargo edition `2024`, Unix `LF` line endings (enforced by `rustfmt.toml`), Clippy pedantic rules with `-D warnings`, and never use `.unwrap()` or `block_on()` inside Tauri command handlers.

### IV. Structured Tauri IPC Boundaries

Every new Tauri command MUST follow the 6-step contract: (1) update `src-tauri/src/models.rs` and `src/types.ts`, (2) implement the query in `src-tauri/src/db.rs`, (3) add the `#[tauri::command]` handler in `src-tauri/src/commands/*.rs` returning `Res<T>` via `with_db` / `with_db_mut`, (4) register it in `tauri::generate_handler![...]` in `src-tauri/src/lib.rs`, (5) add the `invoke(...)` wrapper in `src/lib/store.svelte.ts`, and (6) add a unit test in `src-tauri/src/lib.rs`.

### V. Full Verification Before Completion

All changes MUST pass the full CI verification pipeline before merging or marking work complete: frontend formatting/lint/typecheck (`npm run ci:check`), Rust formatting (`npm run rust:fmt:check`), Clippy (`npm run rust:lint`), and Rust tests (`cargo test --manifest-path src-tauri/Cargo.toml`).

### VI. Pixel-Perfect Design System & Smooth UX (NON-NEGOTIABLE)

All UI work MUST treat [`lod-design-guide.html`](../../lod-design-guide.html) and the `:global(:root)` / `[data-theme]` tokens in `src/App.svelte` as the single source of truth.

- **Tokens over magic values**: Use semantic tokens for colors (`--bg`, `--surf*`, `--border*`, `--text*`, `--gold`, `--green`, `--red`, `--blue`, `--teal` + `-d`/`-g` variants), spacing (4px grid: `--sp-1..6`), radii (`--r-sm..xl`), typography (`--fs-label..xl` in `JetBrains Mono`), and keycap geometry (`--kc-*`).
- **Uniform vertical rhythm**: Section/accordion headers (`.sec-row`) share a single zero-jump height token (`--sec-h`: `36px` desktop / `38px` mobile, accommodating `.btn-sm` and keycaps so edit/read-only toggles never shift layout), padding (`0`), and top gap (`var(--sp-2)` = `8px`); block content sits at `var(--sp-1)` top/bottom margin without ad-hoc pixel offsets.
- **Dual-theme parity**: Every component and interactive state (default, hover, focus-visible, active, disabled, empty, loading, error) MUST look balanced and legible in both `dark` and `light` themes.
- **Intuitive & smooth motion**: Use `--tr-fast` (`120ms cubic-bezier(0.2, 0, 0, 1)`) for micro-interactions and `--tr-phosphor` (`850ms cubic-bezier(0.04, 0.92, 0.12, 1)`) for emphasis/decay. Prefer GPU-friendly properties (`transform`, `opacity`), avoid layout jank/CLS, maintain `--focus-ring` keyboard visibility, and preserve `@media (prefers-reduced-motion: reduce)` support.
- **Cross-platform geometry**: Ensure pixel-clean alignment on desktop and comfortable touch targets / responsive layout on mobile and Telegram WebApp (`--bb-h`, mobile `--kc-*`).

## Technology Stack & Constraints

- **Frontend**: Svelte 5 (Runes), TypeScript 6.0, Vite 8.3; Prettier (semicolons, single quotes, 2 spaces, print width 100, trailing commas `es5`) and ESLint (`prefer-const`, `eqeqeq`, `object-shorthand`, `prefer-template`, `consistent-type-imports`, no `console.log`).
- **Backend**: Rust (edition `2024`, `rustfmt` edition `2021`, `max_width = 100`, `newline_style = "Unix"`), Tauri 2.12, `rusqlite` 0.40 (bundled SQLite + FTS5).
- **Windows Tooling**: Initialize MSVC `vcvars64.bat` if `link.exe` is not on the shell `PATH` before running `cargo test`.
- **Versioning**: Releases MUST bump the version across all three manifests simultaneously: `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.

## Development Workflow & Quality Gates

- Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `perf:`, `test:`, `docs:`, `chore:`).
- Consult [`PROJECT.md`](../../PROJECT.md), [`ARCHITECTURE.md`](../../ARCHITECTURE.md), and [`AGENTS.md`](../../AGENTS.md) as the authoritative reference for IPC commands, schema details, and ADRs.
- Keep diffs minimal and avoid unrelated changes outside the active specification/task scope.
- Quality gates run in order: `npm run ci:check` -> `npm run rust:fmt:check` -> `npm run rust:lint` -> `cargo test --manifest-path src-tauri/Cargo.toml`.

## Governance

This constitution supersedes ad-hoc practices for Spec Kit workflows in `LOD Manager`. Amendments MUST be documented, stay aligned with [`AGENTS.md`](../../AGENTS.md), and update the version and `Last Amended` date below. Runtime development guidelines live in [`AGENTS.md`](../../AGENTS.md).

**Version**: 1.1.0 | **Ratified**: 2026-12-19 | **Last Amended**: 2026-12-19
