import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PROJECT_DIR = path.resolve(__dirname, '..');
const PACKAGE_JSON_PATH = path.join(PROJECT_DIR, 'package.json');
const PACKAGE_LOCK_PATH = path.join(PROJECT_DIR, 'package-lock.json');
const VERSION_FILE_PATH = path.join(PROJECT_DIR, 'VERSION');
const CHANGELOG_PATH = path.join(PROJECT_DIR, '.github', 'CHANGELOG.md');
const README_PATH = path.join(PROJECT_DIR, '.github', 'README.md');
import syncGnomeBadge from './sync-gnome-badge.mjs';

function syncExtensionFiles(directory, version, changelog) {
    const metadataPath = path.join(directory, 'metadata.json');
    const prefsPath = path.join(directory, 'prefs.js');
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    metadata.version = Number(version);
    metadata['version-name'] = version;
    fs.writeFileSync(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);

    const text = extractChangelogForVersion(changelog, version);
    if (!text) return;
    const escaped = text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
    const prefs = fs.readFileSync(prefsPath, 'utf8');
    const block = /^const CHANGELOG = `(?:\\[\s\S]|[^\\`])*`;$/m;
    if (!block.test(prefs)) throw new Error('Missing CHANGELOG constant in preferences');
    fs.writeFileSync(
        prefsPath,
        prefs.replace(block, () => `const CHANGELOG = \`${escaped}\`;`),
    );
}

export function packageVersion(pkg) {
    const major = pkg.version.split('.')[0];
    if (!/^[1-9]\d*$/.test(major)) throw new Error('Expected a positive major version in package.json');
    return major;
}

function syncVersion() {
    try {
        // Read source of truth: package.json
        console.log('Reading package.json...');
        const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
        const newVersion = packageVersion(pkg);
        const repoUrl = pkg.url || pkg.repository?.url?.replace(/^git\+/, '').replace(/\.git$/, '') || null;
        console.log(`Detected version: ${newVersion}`);

        // 1b. Update package-lock.json to keep name/version in sync
        console.log('Updating package-lock.json...');
        try {
            const lockRaw = fs.readFileSync(PACKAGE_LOCK_PATH, 'utf8');
            const lock = JSON.parse(lockRaw);
            const pkgName = pkg.name || lock.name;
            if (pkgName) lock.name = pkgName;
            lock.version = pkg.version;
            if (lock.packages && lock.packages['']) {
                if (pkgName) lock.packages[''].name = pkgName;
                lock.packages[''].version = pkg.version;
            }
            fs.writeFileSync(PACKAGE_LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`);
        } catch (error) {
            if (error.code === 'ENOENT') {
                console.log('ℹ️  package-lock.json not found, skipping lockfile sync');
            } else {
                console.error('❌ Failed to update package-lock.json');
                console.error(error.stack || error);
                process.exit(1);
            }
        }

        // Update VERSION file
        console.log('Updating VERSION file...');
        fs.writeFileSync(VERSION_FILE_PATH, `${newVersion}\n`);

        const changelogMd = fs.readFileSync(CHANGELOG_PATH, 'utf8');
        syncExtensionFiles(path.join(PROJECT_DIR, 'extension'), newVersion, changelogMd);

        try {
            const entries = extractChangelogEntries(changelogMd, newVersion);
            if (entries.length > 0) {
                const latestBlock = `<!-- LATEST-VERSION-START -->
<details open>
<summary><strong>Latest Update (v${newVersion})</strong></summary>

${entries.join('\n')}

</details>
<!-- LATEST-VERSION-END -->`;
                const readmeContent = fs.readFileSync(README_PATH, 'utf8');
                const regex = /<!-- LATEST-VERSION-START -->[\s\S]*<!-- LATEST-VERSION-END -->/;
                if (regex.test(readmeContent)) {
                    let newContent = readmeContent.replace(regex, latestBlock);
                    const badgeRegex =
                        /\[!\[Version [^\]]+\]\(https:\/\/img\.shields\.io\/badge\/Version-[^-]+-green\.svg\)\]\([^)]+\)/;
                    if (repoUrl) {
                        const badge = `[![Version ${newVersion}](https://img.shields.io/badge/Version-${newVersion}-green.svg)](${repoUrl})`;
                        if (badgeRegex.test(newContent)) newContent = newContent.replace(badgeRegex, badge);
                    }
                    fs.writeFileSync(README_PATH, newContent);
                    console.log('✅ Updated README latest update block');
                } else {
                    console.log('ℹ️  No LATEST-VERSION block found in README.md');
                }
            } else {
                console.log(`ℹ️  No changelog entries found for v${newVersion}`);
            }
        } catch (error) {
            console.log(`ℹ️  Failed to update README latest update block: ${error.message}`);
        }

        console.log('Syncing GNOME badge...');
        syncGnomeBadge();

        console.log('✅ Version sync complete!');
    } catch (error) {
        console.error('❌ Error during version sync:', error);
        process.exit(1);
    }
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
    if (process.argv[2] === '--package-stage') {
        const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
        const changelog = fs.readFileSync(CHANGELOG_PATH, 'utf8');
        syncExtensionFiles(process.argv[3], packageVersion(pkg), changelog);
    } else {
        syncVersion();
    }
}

function findVersionSection(markdown, version) {
    const heading = [...markdown.matchAll(/^## v(\d+)(?=[ \t]|$).*$/gm)].find(match => match[1] === String(version));
    if (!heading) return null;
    const body = markdown.slice(heading.index + heading[0].length).split(/^## /m, 1)[0];
    return {
        heading: heading[0],
        lines: body.split(/\r?\n/),
    };
}

/**
 * Extract bullet items for a specific version from the changelog.
 *
 * @param {string} markdown - Changelog contents
 * @param {string} version - Version number (major)
 * @returns {string} Formatted changelog text
 */
function extractChangelogForVersion(markdown, version) {
    const section = findVersionSection(markdown, version);
    if (!section) return '';
    const entries = [];

    // Capture the header line (e.g. "SYNCHRONOUS, VISUALS & CLEANUP")
    const headerText = section.heading.replace(/^##\s*v\d+(\s*\(.*?\))?\s*-\s*/, '').trim();

    if (headerText) entries.push(headerText.toUpperCase());

    for (const line of section.lines) {
        // Allow indented bullets AND blockquotes
        if (!/^\s*[-*]/.test(line) && !/^\s*>/.test(line)) continue;

        let cleaned = line;

        // Handle blockquotes
        if (cleaned.trim().startsWith('>')) {
            cleaned = cleaned.replace(/^\s*>\s*/, '');
        }
        // Handle bullets
        else {
            cleaned = cleaned.replace(/^\s*[-*]\s*/, '');
        }

        // Remove code ticks but KEEP bolding/italics for emphasis in plain text
        cleaned = cleaned.replace(/`/g, '');
        cleaned = cleaned.replace(/\*\*/g, '');

        if (cleaned.trim()) entries.push(cleaned.trim());
    }

    if (entries.length === 0) return '';

    return `\n${entries.join('\n\n')}`;
}

/**
 * Extract raw bullet lines for a specific version.
 *
 * @param {string} markdown - Changelog contents
 * @param {string} version - Version number (major)
 * @returns {string[]} Raw bullet lines
 */

export function extractChangelogEntries(markdown, version) {
    return findVersionSection(markdown, version)?.lines.filter(line => /^\s*-\s/.test(line)) ?? [];
}
