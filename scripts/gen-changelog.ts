/* Generate changelog notes from Conventional Commits and validate commit
   messages / PR labels in CI (hardening 0924).
   Usage:
     node --experimental-strip-types scripts/gen-changelog.ts [--limit=40] [--write]
     node --experimental-strip-types scripts/gen-changelog.ts --check --range=origin/main..HEAD
     node --experimental-strip-types scripts/gen-changelog.ts --check --labels=feat,fix
   --check exits 1 when a commit in the range is not a Conventional Commit
   (merge/revert commits excepted), or when a PR label is unknown. */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const argValue = (name: string): string | undefined => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
};
const limit = Math.max(1, parseInt(argValue('limit') || '40', 10) || 40);
const range = argValue('range');
const labelsArg = argValue('labels');
const shouldWrite = args.includes('--write');
const checkMode = args.includes('--check');

const TYPES: Record<string, string> = {
  feat: 'Features', fix: 'Fixes', perf: 'Performance', refactor: 'Refactoring',
  docs: 'Documentation', test: 'Tests', build: 'Build', ci: 'CI',
  chore: 'Chores', style: 'Style', revert: 'Reverts'
};
const CONVENTIONAL = /^(feat|fix|perf|refactor|docs|test|build|ci|chore|style|revert)(\([^)]+\))?!?: .+/;
const IGNORED = /^(Merge |Revert "|Initial commit)/;

const gitRange = range ? `${range}` : `-n ${limit}`;
const raw = execSync(`git log ${gitRange} --pretty=format:"%h|%ad|%s" --date=short`, { encoding: 'utf8' });
const lines = raw.split(/\r?\n/).filter(Boolean);
const commits = lines.map((line) => {
  const [hash, date, ...rest] = line.split('|');
  const subject = rest.join('|').trim();
  const m = subject.match(CONVENTIONAL);
  return { hash, date, subject, type: m ? m[1] : '', scope: m && m[2] ? m[2].slice(1, -1) : '' };
});

if (checkMode) {
  let bad = 0;
  for (const c of commits) {
    if (c.type || IGNORED.test(c.subject)) continue;
    console.error(`FAIL non-conventional commit ${c.hash}: ${c.subject}`);
    bad++;
  }
  if (labelsArg !== undefined) {
    const known = new Set([...Object.keys(TYPES), 'skip-changelog', 'dependencies', 'documentation']);
    for (const label of labelsArg.split(',').map((l) => l.trim()).filter(Boolean)) {
      if (!known.has(label)) { console.error(`FAIL unknown PR label for changelog: ${label}`); bad++; }
    }
  }
  if (bad) { console.error(`CHANGELOG CHECK FAIL (${bad} issue(s))`); process.exit(1); }
  console.log(`CHANGELOG CHECK PASS (${commits.length} commit(s))`);
} else {
  const groups = new Map<string, typeof commits>();
  for (const c of commits) {
    const section = TYPES[c.type ?? ''] || 'Other';
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section)?.push(c);
  }
  const out = ['# Changelog (generated)', ''];
  for (const [section, entries] of groups) {
    out.push(`## ${section}`, '');
    for (const c of entries) out.push(`- \`${c.hash}\` ${c.scope ? `**${c.scope}:** ` : ''}${c.subject.replace(/^\w+(\([^)]+\))?!?: /, '')} (${c.date})`);
    out.push('');
  }
  const text = out.join('\n');
  if (shouldWrite) {
    writeFileSync('CHANGELOG.generated.md', text);
    console.log(`CHANGELOG.generated.md written (${commits.length} commits)`);
  } else {
    console.log(text);
  }
}
