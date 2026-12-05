#!/bin/bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TARGET_PATH="${1:-}"
SHEXLI_AUTO_UPDATE="${SHEXLI_AUTO_UPDATE:-1}"

if [[ -z "$TARGET_PATH" || ! -d "$TARGET_PATH" ]]; then
    echo "Usage: .scripts/run-shexli.sh <extension-directory>" >&2
    exit 2
fi

PROJECT_VENV="$PROJECT_DIR/venv/shexli-py313"
PROJECT_SHEXLI="$PROJECT_VENV/bin/shexli"

if [[ -n "${SHEXLI_BIN:-}" && ! -x "$SHEXLI_BIN" ]]; then
    echo "SHEXLI_BIN is not executable: $SHEXLI_BIN" >&2
    exit 1
fi

if [[ -z "${SHEXLI_BIN:-}" && "$SHEXLI_AUTO_UPDATE" != "0" && ! -x "$PROJECT_SHEXLI" ]] &&
   command -v python3.13 >/dev/null 2>&1; then
    echo "Provisioning pinned SHEXLI with Python 3.13..."
    python3.13 -m venv "$PROJECT_VENV"
    "$PROJECT_VENV/bin/python" -m pip install --disable-pip-version-check --quiet \
        'shexli==0.2.1' 'tree-sitter==0.25.2' 'tree-sitter-javascript==0.25.0'
fi

PATH_SHEXLI="$(command -v shexli 2>/dev/null || true)"
SHEXLI_PATHS=()
for candidate in \
    "${SHEXLI_BIN:-}" \
    "$PROJECT_SHEXLI" \
    "$PATH_SHEXLI"; do
    if [[ -n "$candidate" && -x "$candidate" ]]; then
        duplicate=false
        for existing in "${SHEXLI_PATHS[@]:-}"; do
            if [[ "$existing" == "$candidate" ]]; then
                duplicate=true
                break
            fi
        done
        if [[ "$duplicate" == false ]]; then
            SHEXLI_PATHS+=("$candidate")
        fi
    fi
done

if [[ ${#SHEXLI_PATHS[@]} -eq 0 ]]; then
    echo "SHEXLI executable not found." >&2
    echo "Install Python 3.13 to provision the pinned project copy, or set SHEXLI_BIN." >&2
    exit 1
fi

STAGED_COPY="$(mktemp -d)"
cleanup() {
    rm -rf "$STAGED_COPY"
}
trap cleanup EXIT
cp -R "$TARGET_PATH/." "$STAGED_COPY/"

last_crash_status=1
for SHEXLI_PATH in "${SHEXLI_PATHS[@]}"; do
    echo "Running SHEXLI with $SHEXLI_PATH..."
    set +e
    shexli_output=$("$SHEXLI_PATH" --format json "$STAGED_COPY")
    shexli_status=$?
    set -e

    if [[ $shexli_status -eq 0 ]]; then
        # Shexli exits zero even with findings. Gate on the report, not only its exit code.
        if ! node -e '
            const { readFileSync } = require("node:fs");
            const { summary, findings } = JSON.parse(readFileSync(0, "utf8"));
            console.log(`shexli: ${summary.status} (${findings.length} findings)`);
            for (const { rule_id, severity, message, evidence, source_url } of findings) {
                if (rule_id === "EGO-M-004") {
                    // Shexli 0.2.1 hardcodes GNOME 50. Only accept this false positive
                    // for valid stable versions through 51, not malformed or future values.
                    const versions = JSON.parse(readFileSync(process.argv[1], "utf8"))["shell-version"];
                    if (Array.isArray(versions) && versions.includes("51") &&
                        versions.every(version => typeof version === "string" && /^(4[5-9]|5[01])$/.test(version))) {
                        console.log("EGO-M-004: confirmed false positive for stable GNOME Shell 51.");
                        continue;
                    }
                }
                console.log(`\n${rule_id} ${severity}: ${message}`);
                for (const { path, line } of evidence ?? []) console.log(`  ${path}${line == null ? "" : `:${line}`}`);
                if (source_url) console.log(`  ${source_url}`);
                process.exitCode = 1;
            }
        ' "$STAGED_COPY/metadata.json" <<< "$shexli_output"; then
            exit 1
        fi
        echo "SHEXLI passed."
        exit 0
    fi

    if [[ $shexli_status -ge 128 ]]; then
        if [[ -n "$shexli_output" ]]; then
            printf '%s\n' "$shexli_output" >&2
        fi
        echo "SHEXLI runtime crashed; trying the next executable." >&2
        last_crash_status=$shexli_status
        continue
    fi

    printf '%s\n' "$shexli_output"
    echo "SHEXLI found extension issues." >&2
    exit "$shexli_status"
done

echo "Every available SHEXLI executable crashed at runtime." >&2
exit "$last_crash_status"
