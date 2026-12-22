import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BREAKING_HEADER_RE = /^[a-z]+(?:\([^)]+\))?!:/i;
const BREAKING_BODY_RE = /^BREAKING[ -]CHANGE:/m;
const FEAT_RE = /^feat(?:\([^)]+\))?:/i;
const PATCH_RE = /^(?:fix|hotfix|perf|revert)(?:\([^)]+\))?:/i;
const RELEASE_RE = /^chore\(release\):/i;

const BUMP_RANK = { none: 0, patch: 1, minor: 2, major: 3 };

/**
 * Určí typ povýšení verze (`major` | `minor` | `patch` | `none`) pro jednu commit zprávu.
 * Funguje jak pro běžné commity, tak pro squash-merge commity z PR.
 */
export function detectBumpForCommit(commitMessage) {
  const text = (commitMessage || '').trim();
  if (!text) return 'none';

  const firstLine = text.split(/\r?\n/, 1)[0].trim();
  if (RELEASE_RE.test(firstLine)) return 'none';
  if (BREAKING_HEADER_RE.test(firstLine) || BREAKING_BODY_RE.test(text)) return 'major';
  if (FEAT_RE.test(firstLine)) return 'minor';
  if (PATCH_RE.test(firstLine)) return 'patch';
  return 'none';
}

/**
 * Z pole commit zpráv vybere nejvyšší potřebný bump (major > minor > patch > none).
 */
export function detectHighestBump(commitMessages) {
  let highest = 'none';
  for (const msg of commitMessages) {
    const bump = detectBumpForCommit(msg);
    if (BUMP_RANK[bump] > BUMP_RANK[highest]) {
      highest = bump;
    }
  }
  return highest;
}

/**
 * Povýší semver řetězec `X.Y.Z` podle `bump` typu.
 */
export function incrementSemver(currentVersion, bump) {
  const match = String(currentVersion).trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    throw new Error(`Neplatná semver verze: "${currentVersion}"`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`;
  return currentVersion;
}

function getCommitsSinceLastTag() {
  let lastTag = '';
  try {
    lastTag = execSync('git describe --tags --abbrev=0 --match "v*.*.*"', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    // Zatím neexistuje žádný tag – vezmeme poslední commit (squash PR / push)
  }

  const range = lastTag ? `${lastTag}..HEAD` : '-n 1';
  const raw = execSync(`git log ${range} --format=%B%x1e`, { encoding: 'utf8' });
  return raw
    .split('\x1e')
    .map((s) => s.trim())
    .filter(Boolean);
}

function setOutput(key, value) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (outPath) {
    writeFileSync(outPath, `${key}=${value}\n`, { flag: 'a' });
  }
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const pkgPath = resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const currentVersion = pkg.version;

  const commits = getCommitsSinceLastTag();
  const bump = detectHighestBump(commits);

  if (bump === 'none') {
    console.log(`Žádný commit nevyžaduje povýšení verze (aktuální: v${currentVersion}).`);
    setOutput('bumped', 'false');
    setOutput('version', currentVersion);
    return;
  }

  const nextVersion = incrementSemver(currentVersion, bump);
  console.log(`Detekován bump "${bump}": v${currentVersion} -> v${nextVersion}`);

  if (!dryRun) {
    execSync(`npm version ${nextVersion} --no-git-tag-version`, { stdio: 'inherit' });
  }

  setOutput('bumped', 'true');
  setOutput('bump_type', bump);
  setOutput('previous_version', currentVersion);
  setOutput('version', nextVersion);
  setOutput('tag', `v${nextVersion}`);
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main();
}
