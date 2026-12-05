#!/bin/bash

# Build the EGO ZIP without changing tracked sources. PACKAGE_OUT overrides its destination.
set -euo pipefail
umask 022

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXTENSION_UUID="batt-watt-power-monitor@DarkPhilosophy"
ZIP_NAME="${EXTENSION_UUID}.zip"
OUTPUT="${PACKAGE_OUT:-$PROJECT_DIR/$ZIP_NAME}"

npm --prefix "$PROJECT_DIR" run lint
node "$PROJECT_DIR/.scripts/validate-build.mjs"
glib-compile-schemas --strict --dry-run "$PROJECT_DIR/extension/schemas"

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf -- "$TEMP_DIR"' EXIT
STAGED="$TEMP_DIR/extension"
ZIP_PATH="$TEMP_DIR/$ZIP_NAME"
mkdir -- "$STAGED"
cp -R -- "$PROJECT_DIR/extension/." "$STAGED/"
node "$PROJECT_DIR/.scripts/sync-version.mjs" --package-stage "$STAGED"
"$PROJECT_DIR/.scripts/run-shexli.sh" "$STAGED"

# Normalize file metadata as well as entry order so identical inputs yield the same ZIP.
(
    cd "$STAGED"
    export TZ=UTC LC_ALL=C
    find . -type d -exec chmod 755 {} +
    find . -type f -exec chmod 644 {} +
    find . -mindepth 1 -exec touch -t 198001010000 {} +
    find . -mindepth 1 -print | sort | zip -X -q "$ZIP_PATH" -@
)

node --input-type=commonjs - "$ZIP_PATH" "$PROJECT_DIR/.build-schema.json" <<'NODE'
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const [zipPath, schemaPath] = process.argv.slice(2);
const { allowed_files, allowed_directories } = JSON.parse(readFileSync(schemaPath, 'utf8'));
const found = new Set(execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).trim().split('\n'));
const allowed = new Set([...allowed_files, ...allowed_directories.map(dir => `${dir}/`)]);
const missing = allowed_files.filter(file => !found.has(file));
const unexpected = [...found].filter(entry => !allowed.has(entry));
if (missing.length || unexpected.length) {
    console.error('ZIP validation failed', { missing, unexpected });
    process.exit(1);
}
NODE

mv -T -- "$ZIP_PATH" "$OUTPUT"
printf 'Extension package ready: %s\n' "$OUTPUT"
