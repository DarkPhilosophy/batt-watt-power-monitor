# Changelog

## v24 (2026-12-04) - GNOME 51 SUPPORT, SAFE MIGRATION & ASYNC LOGGING

- **GNOME Shell 51**: Add support for the GNOME 51 series. When Quick Settings is not ready at login, the panel override is installed on the next regular refresh (#12). Automatic selection uses the only battery directly, or, for multiple batteries, UPower's composite battery if available and the first present battery otherwise. The stock icon follows the selected battery, including GNOME's plugged-in glyph.
- **Settings migration**: Upgrade saved preferences in one GSettings transaction without launching `dconf` from GNOME Shell. Existing values in the new keys take precedence.
- **Preferences**: Keep the six-page sidebar and its icons. Fix the GNOME 51 page-ownership error ("Extension did not provide any UI") and the error raised when closing the window.
- **Panel text**: Watts appear only while charging or discharging; the `?` shown for an unknown state is gone. While a hide option is active, the Quick Settings title is cleared instead of keeping stale text.
- **Packaging**: Stop the build on Shexli findings, including warnings.
- **Battery selection**: Use one UPower device for percentage, remaining time and watts, with a matching sysfs fallback and automatic selection when the chosen pack is unavailable.
- **Debug logging**: Batch file writes asynchronously, preserving redaction, order and the previous log backup.
- **Build and release**: Make ZIPs reproducible without modifying sources. Validate pull requests read-only and publish only from matching release tags.

## v23 (2026-07-20) - SETTINGS MIGRATION, POWER FIX & TEST SUITE

> **RELIABILITY, IDIOMATIC CLEANUP & TEST COVERAGE**

- **Power Reading Fix (#10)**: Fixed wattage getting stuck at a constant, bogus value (e.g. `-7.7 W`) on batteries that expose `power_now` but not `current_now`. The power source is now re-evaluated every cycle (`computePower`) instead of caching a one-shot detection that could be poisoned by the async file-cache race at boot. It falls back to `current_now * voltage_now` only when both are readable, otherwise reports `0` instead of a negative sentinel, and self-corrects once `power_now` resolves.
- **Kebab-case Settings Schema**: Renamed all flat GSettings keys to idiomatic kebab-case (e.g. `showicon` to `show-icon`, `loglevel` to `log-level`). A one-time migration at first enable copies any existing user values straight from dconf into the new keys and then removes the legacy keys, so upgrades keep your configuration.
- **Sanitized Logging**: Every log line is now redacted (Bearer tokens, JWT-like values, access/refresh tokens) and length-capped before being written to the console or a file.
- **Refined About Page**: Dedicated rows with icons for Extension version, Build date, Build ID (debug-gated), Data source, Project Homepage, and Report an Issue.
- **Refined Debug Page**: Added a Diagnostics group - copy sanitized configuration as JSON, and a Recent Log Events viewer showing the last 80 sanitized log lines.
- **Live Debug Toggle**: Changing debug or logging settings now reconfigures the logger immediately instead of requiring a re-enable.
- **Build Tooling Modernized**: Migrated all `.scripts` to ES modules (`.mjs`), made linting blocking, and switched build-metadata injection (`BUILD_DATE` / `BUILD_ID`) to value-agnostic regex so it never depends on a hardcoded placeholder value.
- **Test Suite**: Added Node (`node --test`) and GJS test modules covering credential redaction, log path resolution and formatting, the #10 power selection, constants, utility formatting and colors, plus structural regression guards.

## v22 (2026-04-13/2026-04-15) - TEXT STROKE, DRY REFACTOR & CIRCULAR FONT REFRESH

> **VISUAL POLISH & CODE QUALITY**

- **Stock Icon Mode**: Added a new preference to use the native GNOME battery icon instead of the custom bar or circular indicator.
- ~~**Charging Color Tuning**: Colored mode now falls back to the theme foreground while charging, avoiding misleading low-battery red/orange states.~~
- **Panel Sync**: The stock icon path now respects the same panel visibility flow as the custom indicators.
- **Version Art**: Added a dedicated `v22` SVG concept icon under `assets/`.
- **Text Stroke Setting**: Added a global "Text Stroke" preference that toggles a dark outline around percentage text and the charging bolt SVG across all indicator modes (bar, landscape, circular).
- **DRY Stroke Helpers**: Extracted duplicated stroke-rendering logic into reusable `drawTextStroke()` and `drawBoltStroke()` helpers in `drawing.js`, eliminating ~150 lines of inline duplicate code across indicator modules.
- **Circular Font Size**: Increased `CIRCLE.FONT_SIZE_RATIO` from 0.42 to 0.5 for better legibility at typical panel sizes (e.g., 37px diameter).
- **Bolt Stroke Fix**: Fixed bolt SVG stroke not respecting the textStroke toggle in circular mode (with text displayed), ensuring stroke is disabled consistently when the setting is off.
- **Preferences Cleanup**: Added `close-request` handler to destroy `Gtk.ListBox` and `Adw.ToastOverlay` objects when the preferences window closes, fixing EGO-L-006 warning.
- **Charging Color Refactor**: Removed the invalid implicit charging fallback and restored `Gradient` as the default color logic for both charging and discharging.
- **Explicit Charging Overrides**: Added `Charging Icon Color` and `Charging Text Color` modes with explicit `Gradient`, `Theme Foreground`, and `Custom Color` behavior.
- **Defaults Update**: `Color Gradient Icon` and `Color Gradient Text` now default to `true`.
- **Preferences Polish**: Cleaned up inconsistent preferences icons and replaced invalid symbolic icon names with working ones.

## v21 (2026-01-29) - PREFERENCES & LOGGING REFINEMENTS

> **PREFERENCES & LOGGING REFINEMENTS**

- Attach the first real PreferencesPage to the window (avoids Adw warnings without dummy pages).
- Logging UI: Open Log Folder + Clear Log File actions (shown only when debug + file logging enabled).
- Log file path resolution now respects custom paths and defaults to cache directory when empty.

## v20 (2026-01-28) - CLEANUP & DEDUPLICATION

> **MAINTENANCE & OPTIMIZATION**

- **Cleanup**: Removed unused exports in `utils.js`.
- **Deduplication**: Reused the shared settings snapshot in `sync.js` to avoid drift.
- **Bug Fix**: Hide custom indicators and restore stock status when no battery is detected (prevents empty battery icon on desktops).

## v19 (2026-01-26) - PANEL POSITION, ORIENTATION & HARDENING

> **AESTHETICS & LOGGING**

- **Indicator Position**: Added icon position selector in Preferences; left/right/default placement for bar and circle indicators.
- **Bar Orientation**: Added portrait/landscape battery bar option with new indicator modules.
- **Settings**: Position and bar orientation selectors in Preferences; interval changes now apply immediately.
- **Compatibility Hardening**: Added guards for Quick Settings internals and safe fallbacks when unavailable.
- **Code Cleanup**: Tightened long-form narrative comments inside the codebase.
- **Re-enabled logger initialization**: Logger for debugging purposes, reenabled from previous version. Logger is still disabled by default, but can be enabled in Preferences (Settings -> Debug -> Enable Debug Mode) and logs will be written to `~/.local/share/batt-watt-power-monitor.log` as default (not recommended for daily use).

## v18 (2026-01-17) - SYNCHRONOUS, VISUALS & CLEANUP

> **MAJOR REFACTOR & STABILITY RELEASE**

- **Synchronous Core Architecture**:
    - **The Change**: We completely removed the asynchronous `idle_add` pattern used in v17. The UI `updateUI` function is now fully synchronous.
    - **Why Better (Determinism)**: Asynchronous updates introduced "desync" race conditions where the internal state (battery level) and visual state (icon) could drift apart during rapid changes. Sync updates ensure atomic consistency—what you see is exactly what the system reports, instantly.
    - **Trade-off Mitigation**: While synchronous drawing on the main thread carries a risk of UI lag, we mitigated this by enforcing strict **SVG Caching**. Since heavy rendering is cached, the synchronous update is extremely lightweight (~microsecond scale), giving us the best of both worlds: instant updates with zero performance penalty.
- **Global Visibility Logic Refactor**:
    - **Previous Flaw**: Hiding the indicator in v17 occasionally left "phantom" spacing or failed to override GNOME's native icon fully because the override hook wasn't strictly enforced.
    - **The Fix**: The `sync.js` module now enforces a strict "nothing to show" contract. When "Hide when Charging" is active, the extension explicitly returns false to GNOME Shell's visibility checks, ensuring a cleaner panel layout.
- **Modular Library Architecture**:
    - **Refactor**: We have moved away from the monolithic `extension.js` design. Core logic is now split into specific modules under `extension/library/`: `drawing` (Cairo/SVG), `sync` (GNOME overrides), `indicators` (Battery/Circle), `system` (Panel), and `upower` (Device).
    - **Why**: This separation of concerns allows for safer feature additions, easier debugging, and reusable components (like the new `Logger` and `Settings` modules) without risking the stability of the main extension entry point.
- **Memory Prevention Strategy**:
    - **Refactor**: Wired the v17 `SVG_CACHE` logic directly into the main update loop via `purgeSvgCache()`.
    - **Why**: Caching without cleanup is just a memory leak by another name. v18 actively prunes unused surfaces (every 60s) and forces a deep clean on disable. This makes the extension robust enough for weeks of continuous runtime without bloating the heap.
- **Visual Refinement**:
    - **Centered Bolt**: The charging bolt icon is now perfectly centered within the battery bar.
    - **Dynamic Text Sizing**: Percentage text in the battery bar now adapts to both width and height, maximizing readability while preventing overflow on narrow configurations.
- **Build & Integrity System**:
    - **Schema Validation**: Introduced `.build-schema.json` to enforce strict file inclusion rules. The build pipeline now recursively scans the `extension/` directory and fails if any unknown or unexpected files are present.
    - **EGO Compliance**: This mechanism guarantees that release artifacts are clean, containing only the files explicitly required by GNOME Shell, adhering to Extension.gnome.org (EGO) review guidelines.
- **Cleanup**:
    - **Renamed**: 
        - `scripts/` to `.scripts/` 
        - `screenshot/` to `.screenshot/`
    - **Why**: To de-clutter the root directory.
- **Defaults**:
    - **Updated default dimensions** to 34x40 (Bar) and 36 (Circle) for better out-of-the-box aesthetics.
    - **Why**: These dimensions provide a good balance between visibility and minimalism, ensuring the extension is both functional and aesthetically pleasing.
- **Refactoring settings**:
    - **Added icons and vertical settings** panel to use the new `Settings` module.
    - **Why**: This refactoring improves the maintainability and scalability of the settings panel, making it easier to add new options and features in the future.
- **Upgrading the ESLint config**:
    - **ESLint 9.0.0**: Upgraded to the latest version of ESLint.
    - **Why**: This upgrade ensures that the codebase adheres to the latest best practices and standards, improving code quality and maintainability.
- **Upgrading the build pipeline**:
    - **Why**: This upgrade ensures that the codebase adheres to the latest best practices and standards, improving code quality and maintainability.


## v17 (2026-01-10) - EMERGENCY MEMORY LEAK FIX

> **CRITICAL SECURITY & STABILITY PATCH**

- **Memory Leak Fix**: SVG surfaces were reloaded on every repaint (~5 sec cycle) causing unbounded memory growth, leading to GNOME Shell crash (3.5GB accumulation). Now cached.
- **SVG Caching System**: Introduced `SVG_CACHE` Map with TTL (5min) and automatic purge mechanism. Surfaces cached by color+path hash, preventing reload cycles.
- **Memory Prevention Framework**: Added `purgeSvgCache()` with periodic cleanup (max 1x/min) to prevent cache unbounded growth.
- **Safe Cleanup**: `disable()` now explicitly clears SVG cache to prevent memory retention after unload.
- **Logging**: Added `[Memory Prevention]` debug logs for cache hit/purge events to monitor memory health.
- **Hard Cache Guard**: Added LRU-style cap, surface `finish()` on eviction, and color quantization to prevent unbounded SVG variants.
- **Performance Refactor**: DRY helpers for indicator status, Cairo clear, widget sizing, and cached sysfs path/status reads to reduce hot-path work.
- **Lint Pipeline**: Root ESLint config now covers `scripts/*.js`; CI lint output is plumbed into lint status updates.
- **Bug Fix**: Persisted "Show Colored" styling now resets on disable by restoring cached GNOME theme color.

> **Bug Fixes**:

- **Segmentation Fault (SIGSEGV)**: Fixed crash occurring after 37+ minutes of operation due to memory exhaustion.
- **Runaway Cairo Allocation**: SVG surfaces no longer re-allocated per frame; cached surfaces are reused.
- **Cache TTL Bounds**: Automatic expiry of unused SVG surfaces prevents indefinite memory accumulation.

## v16 (2026-01-09)

- **Logging**: Added structured log levels with timestamps, a UI log-level selector, and file logging with per-session rotation.
- **Visibility**: Respect hide-when-charging/full/idle by syncing indicator visibility with the override hook.
- **Display**: Avoid showing infinity when full; use percentage or blank depending on settings.
- **Show Battery Icon**: Hide only the icon/circular indicator without hiding text labels.
- **Show Colored**: Optional monochrome mode for the circular indicator ring/text.
- **Disable Cleanup**: Clear custom styles and restore default label visibility when disabling.
- **Icon Sizes**: Added size controls for battery and circular indicators.
- **Icon Percentage**: Option to show percentage inside the icon or outside as text.
- **Charging Bolt**: Show a bolt inside the battery icon while charging.
- **Settings Pages**: Added General and mode-specific settings pages with dynamic switching.
- **Battery Dimensions**: Separate width/height controls for the battery icon.
- **Debug Page**: Moved debug settings into a dedicated page.
- **Percentage Outside**: Percentage text now appears outside the icon even with circular mode enabled.
- **Circular Icon**: Larger inner battery icon with a visible, outlined charging bolt.
- **Overlay Layout**: The charging bolt is now an overlay badge, ensuring strict adherence to the configured battery width without expansion.
- **Procedural Stroke**: Implemented high-quality procedural outline for the charging bolt to ensure perfect visibility on all backgrounds.
- **Circular Text Outline**: Added a black outline to the circular percentage text to match the battery stroke.
- **Independent Sizing**: Battery Bar Width and Height settings are now fully decoupled, allowing precise aspect ratio control. Battery Circular Size setting controls the diameter of the circular indicator.
- **Settings Organization**: Preferences are now fracmented and restructured into dedicated **General**, **Battery Bar / Circular** (dynamic change), and **Debug** pages for better navigation.

> **Bug Fixes**:

- **Layout**: Fixed "Double Width" issue where specific combinations of settings caused the widget to expand incorrectly.
- **Rendering**: Fixed "Ghosting" and "Fill Outside" glitches caused by conflicting layout logic.
- **Z-Index**: Corrected drawing order so the charging bolt properly overlays the battery icon instead of being covered by it.
- **Alignment**: Fixed shifting issues when toggling text labels, ensuring the battery icon remains perfectly stable.
- **Logging Cleanup**: Removed legacy raw `console.log` traces. Better logging with structured log levels and timestamps.

## v15 (2026-01-04)

- **License Change**: Switched from MIT to **GNU GPLv3** to better align with the GNOME ecosystem's ideology of software freedom and ensure the project remains open-source forever.
- **Automatic Version Sync**: Version is now managed in `package.json` and automatically synchronized to all files (metadata, prefs, README, VERSION) during build/package.
- **CI/CD Enhancement**: Added GitHub Actions workflow to automatically lint code, validate GSettings schemas, and build release packages.
- **EGO Compliance**: Improved asynchronous file reading and fixed `gettext` definition.
- **Improved Battery Detection**: Refactored automatic path detection to support BAT0, BAT1, and BAT2 more robustly.
- **Version Status Tracking**: Added automated GNOME Extensions version comparison with visual badges (green for synced, yellow for pending release).
- **Circular Indicator**: Added optional color ring battery indicator with charging icon and percentage-in-ring support.
- **Display Behavior**: Fixed label visibility logic so time remaining and watts behave independently of percentage.
- **Visual Polish**: Improved spacing and sizing when the circular indicator is enabled.
- **Maintenance**: Fully cleaned up project root and removed obsolete/duplicate files.

## v14 (2025-12-27)

- Added debug mode toggle to show build info and enable logs
- Bumped version-name to 14 (skipped 13)
- Big restructure: moved extension sources into `extension/` as the single source of truth
- Updated build/package scripts to use the new layout
- Removed duplicate extension folder
