import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { renderReleaseNotes } from '../.scripts/release-notes.mjs';

test('release notes default to the package major and only include that changelog section', () => {
    const root = mkdtempSync(join(tmpdir(), 'batt-watt-notes-'));
    try {
        mkdirSync(join(root, '.github'));
        writeFileSync(
            join(root, 'package.json'),
            JSON.stringify({ version: '24.0.0', repository: { url: 'git+https://example.test/extension.git' } }),
        );
        writeFileSync(
            join(root, '.github', 'CHANGELOG.md'),
            '## v240\n- wrong prefix\n\n## v24 (2026-12-04)\n- correct release\n\n## Unreleased\n- not released\n',
        );
        const notes = renderReleaseNotes(root);
        assert.match(notes, /- correct release/);
        assert.doesNotMatch(notes, /wrong prefix|not released|git\+https/);
        assert.throws(() => renderReleaseNotes(root, '2'), /Missing changelog entries for v2/);
    } finally {
        rmSync(join(root, '.github', 'CHANGELOG.md'));
        rmSync(join(root, 'package.json'));
        rmdirSync(join(root, '.github'));
        rmdirSync(root);
    }
});
