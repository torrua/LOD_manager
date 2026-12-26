# LOD Manager

A desktop + mobile editor for the [Loglan](http://www.loglan.org) Online Dictionary (LOD).

Built with [Tauri v2](https://tauri.app) · Svelte 5 · Rust · SQLite (FTS5)

---

## Downloads

Pre-built binaries are on the [Releases](../../releases) page:

| Platform              | File                               |
| --------------------- | ---------------------------------- |
| Windows installer     | `LOD.Manager_1.14.x_x64-setup.exe` |
| Windows MSI           | `LOD.Manager_1.14.x_x64_en-US.msi` |
| macOS (Apple Silicon) | `LOD.Manager_1.14.x_aarch64.dmg`   |
| macOS (Intel)         | `LOD.Manager_1.14.x_x64.dmg`       |
| Android (ARM64)       | `LOD.Manager_1.14.x_aarch64.apk`   |

> **macOS note:** Release builds are currently not Apple-notarized. On first launch, right-click **LOD Manager.app** → **Open**, or run:
>
> ```bash
> xattr -cr "/Applications/LOD Manager.app"
> ```

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org) 24 LTS
- [Rust](https://rustup.rs) stable (msvc toolchain on Windows)
- **Windows only:** [Visual Studio Build Tools 2022](https://visualstudio.microsoft.com/downloads/) with "Desktop development with C++"
- **macOS only:** Xcode Command Line Tools (`xcode-select --install`)
- WebView2 (ships with Windows 11; installer available from Microsoft)

### Available commands

| Command                | Description                          |
| ---------------------- | ------------------------------------ |
| `npm run dev`          | Start Vite dev server                |
| `npm run tauri`        | Run Tauri app (dev mode)             |
| `npm run build`        | Build production bundle              |
| `npm run check`        | TypeScript check                     |
| `npm run lint`         | ESLint                               |
| `npm run format:check` | Prettier check only                  |
| `npm run ci:check`     | All frontend checks (format+lint+ts) |
| `npm run rust:fmt`     | Rustfmt format                       |
| `npm run rust:lint`    | Clippy lint (denies warnings)        |

### Run in development

```bash
npm install                         # install JS deps + linters
rustup component add rustfmt clippy # install Rust tools (once)
npm run tauri                       # starts Vite + Tauri dev window
```

### Build for Windows

```bash
npm run tauri build
# Output: src-tauri/target/release/bundle/msi/
#         src-tauri/target/release/bundle/nsis/
```

### Build for macOS

```bash
# Apple Silicon (M1–M4)
rustup target add aarch64-apple-darwin
npm run tauri build -- --target aarch64-apple-darwin

# Intel
rustup target add x86_64-apple-darwin
npm run tauri build -- --target x86_64-apple-darwin
# Output: src-tauri/target/<target>/release/bundle/dmg/
#         src-tauri/target/<target>/release/bundle/macos/
```

### Build for Android (local)

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi \
                   x86_64-linux-android i686-linux-android
cargo install cargo-ndk

export JAVA_HOME=/path/to/jdk17
export ANDROID_HOME=/path/to/android-sdk
export NDK_HOME=$ANDROID_HOME/ndk/26.3.11579264

npm run tauri android init   # once — generates src-tauri/gen/android/
npm run tauri android build --debug
```

---

## Releasing a new version

1. Bump version in **three files**:
   - `package.json` → `"version"`
   - `src-tauri/tauri.conf.json` → `"version"`
   - `src-tauri/Cargo.toml` → `version`
     (current: `1.14.2`)

2. Commit and push a tag:

```bash
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
git commit -m "chore(release): v1.14.2"
git tag v1.14.2
git push && git push --tags
```

GitHub Actions creates the release once (`prepare-release`), builds Windows (NSIS + MSI), macOS (Apple Silicon `aarch64` + Intel `x86_64`), and signed Android APK, merges updater metadata into `latest.json`, and attaches everything to the GitHub Release automatically.

---

## Importing data

The app reads original LOD text files (@ delimited):

| File                 | Contents                                     |
| -------------------- | -------------------------------------------- |
| `Words.txt`          | Word metadata (type, rank, match %, origins) |
| `WordSpell.txt`      | Spellings and event references               |
| `WordDefinition.txt` | Definitions                                  |
| `LexEvent.txt`       | Lexical events                               |
| `Author.txt`         | Authors                                      |
| `Type.txt`           | Word types                                   |

Use **Tools → Import** and select all files at once.
