# AGENTS.md

This directory is the **desktop** wrapper of Architecture Evaluator: a **Tauri v2** (Rust) shell that bundles the built frontend (`../frontend/dist`), the Spring Boot Fat JAR (`src-tauri/resources/backend/app.jar`), and a custom `jlink` JRE 21 (`src-tauri/resources/jre`).

## Setup and commands

Run from the repository root (or inside `desktop/`):

```bash
# 1. Stage backend JAR + custom JRE 21
./desktop/scripts/prepare-backend.ps1      # Windows (PowerShell)
bash ./desktop/scripts/prepare-backend.sh  # Linux (Bash)

# 2. Install CLI dependencies (pnpm 12, Node 26+)
pnpm --dir desktop install --frozen-lockfile

# 3. Dev / Build
pnpm --dir desktop tauri:dev
pnpm --dir desktop tauri build --bundles nsis          # Windows
```

## Release & Linux Bundling Gotchas (Read Before Changing `desktop/` or `release-desktop.yml`)

1. **AppImage + bundled JRE (Linux `jre.tar.gz` archive):**
   - On Linux, `prepare-backend.sh` packages the `jlink` JRE 21 into a single `src-tauri/resources/jre.tar.gz` archive (declared in `src-tauri/tauri.linux.conf.json`, while Windows keeps unpacked `resources/jre` in `src-tauri/tauri.windows.conf.json`).
   - This prevents `linuxdeploy` from scanning JRE `.so` files (avoiding `libjvm.so` lookup errors, duplicate libraries, `patchelf` RPATH mutations, and `libfreetype.so` conflicts with GTK/WebKitGTK).
   - At runtime on Linux, `src-tauri/src/backend.rs` extracts `jre.tar.gz` once into `app_local_data_dir()/runtime/jre-<version>/` (atomic temp dir + rename) and cleans up older `jre-*` directories after updates.
   - Keep `APPIMAGE_EXTRACT_AND_RUN=1` and `NO_STRIP=true` on Ubuntu 22.04 runners, and `"bundle.linux.appimage.bundleMediaFramework": false` in `desktop/src-tauri/tauri.linux.conf.json`.
   - In `.github/workflows/release-desktop.yml`, Linux system packages are installed via `awalsh128/cache-apt-pkgs-action@v2` (bump its `version` input if you need to invalidate the apt cache), releases use `tauri-apps/tauri-action@v1`, and the `workflow_dispatch` dry-run step uses `shell: bash` so `--config` JSON quoting works on both Windows and Linux.

2. **`@tauri-apps/cli` version pin (`hash mismatch` on `libgsttauriasset-x86_64.so`):**
   - `@tauri-apps/cli@2.13.0` introduced a broken checksum for `gst-plugin-tauri-v0.0.2/libgsttauriasset-x86_64.so` that breaks Linux `.deb` bundling (`Failed to copy the asset GStreamer plugin: hash mismatch of downloaded file`).
   - Keep `@tauri-apps/cli` pinned to a verified version (currently `2.12.6`) in `desktop/package.json` and `desktop/pnpm-lock.yaml`. Before bumping it, validate Linux bundling via the `workflow_dispatch` dry-run in `.github/workflows/release-desktop.yml`.

3. **Version sync across files before tagging:**
   - `.github/workflows/release-desktop.yml` fails immediately if the pushed tag `v<version>` does not exactly match:
     - `desktop/src-tauri/tauri.conf.json` (`version`)
     - `desktop/src-tauri/Cargo.toml` (`package.version`)
   - Keep `desktop/src-tauri/Cargo.lock` and `desktop/package.json` aligned to the same version.
   - Any tag containing `-` (e.g. `v0.2.0-alpha.1`) is automatically marked as a GitHub **pre-release** (`prerelease=true`).

4. **Dry-run before tagging:**
   - Whenever modifying `desktop/`, `prepare-backend.*`, or `.github/workflows/release-desktop.yml`, run `.github/workflows/release-desktop.yml` via `workflow_dispatch` first to verify both Windows (`nsis`) and Linux (`deb,appimage`) builds before pushing a `v*.*.*` tag.
