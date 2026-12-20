/* Generate Markdown changelog notes from git commits.
   Usage: node scripts/gen-changelog.mjs [--limit=40] [--write] */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith('--limit='));
const limit = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1], 10) || 40) : 40;
const shouldWrite = args.includes('--write');

const raw = execSync(`git log -n ${limit} --pretty=format:"%h|%ad|%s" --date=short`, { encoding: 'utf8' });
const lines = raw.split(/\r?\n/).filter(Boolean);

const groups = new Map();
for (const line of lines) {
  const [hash, date, ...rest] = line.split('|');
  const subject = rest.join('|').trim();
  if (!groups.has(date)) groups.set(date, []);
  groups.get(date).push(`- \`${hash}\` ${subject}`);
}

const out = ['# Changelog (generated)', ''];
for (const [date, entries] of groups) {
  out.push(`## ${date}`, '', ...entries, '');
}
const text = out.join('\n');

if (shouldWrite) {
  writeFileSync('CHANGELOG.generated.md', text);
  console.log(`CHANGELOG.generated.md written (${lines.length} commits)`);
} else {
  console.log(text);
}
