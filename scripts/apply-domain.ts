/* Single source of truth for the production origin (CF P0-1 / CC P0).
   Rewrites canonical + og:url/og:image in index.html and the Sitemap line in public/robots.txt
   from SCHEMARICK_BASE_URL (default: the GitHub Pages origin, so a plain build is a no-op).
   The sitemap generator reads the same env var.
   Usage:  SCHEMARICK_BASE_URL=https://your-domain npm run build
           node --experimental-strip-types scripts/apply-domain.ts --self-test
   --self-test proves the rewrite is idempotent (running it twice never doubles or
   corrupts URLs / metadata) without touching any file (hardening 0937). */
import { readFileSync, writeFileSync } from 'node:fs';

const base = (process.env.SCHEMARICK_BASE_URL || process.env.SITEMAP_BASE_URL || 'https://bnbcast.github.io/Schemarick').replace(/\/+$/, '');

function applyHtml(html: string, origin: string): string {
  if (!/(property="og:url" content=")[^"]+(")/.test(html) || !/(rel="canonical" href=")[^"]+(")/.test(html)) {
    console.error('FAIL apply-domain: no canonical/og tags matched in index.html');
    process.exit(1);
  }
  let out = html
    .replace(/(property="og:url" content=")[^"]+(")/, '$1' + origin + '/$2')
    .replace(/(property="og:image" content=")[^"]+(")/, '$1' + origin + '/og-image.svg$2')
    .replace(/(rel="canonical" href=")[^"]+(")/, '$1' + origin + '/$2');
  // twitter:image mirrors og:image when present
  if (/name="twitter:image"/.test(out)) out = out.replace(/(name="twitter:image" content=")[^"]+(")/, '$1' + origin + '/og-image.svg$2');
  return out;
}

function applyRobots(robots: string, origin: string): string {
  if (!/^Sitemap:/m.test(robots)) {
    console.error('FAIL apply-domain: no Sitemap directive in public/robots.txt');
    process.exit(1);
  }
  return robots.replace(/^Sitemap:.*/m, 'Sitemap: ' + origin + '/sitemap-core.xml');
}

const html = readFileSync('index.html', 'utf8');
const robots = readFileSync('public/robots.txt', 'utf8');

if (process.argv.includes('--self-test')) {
  try { new URL(base); } catch (e) { console.error('FAIL apply-domain self-test: invalid origin ' + base); process.exit(1); }
  const htmlOnce = applyHtml(html, base);
  const htmlTwice = applyHtml(htmlOnce, base);
  const robotsOnce = applyRobots(robots, base);
  const robotsTwice = applyRobots(robotsOnce, base);
  const doubled = htmlTwice.match(new RegExp(base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[^"]*' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'));
  if (htmlOnce !== htmlTwice || robotsOnce !== robotsTwice || doubled) {
    console.error('FAIL apply-domain is not idempotent' + (doubled ? ` (doubled origin: ${doubled[0]})` : ''));
    process.exit(1);
  }
  console.log('apply-domain self-test: idempotent for ' + base);
  process.exit(0);
}

writeFileSync('index.html', applyHtml(html, base));
writeFileSync('public/robots.txt', applyRobots(robots, base));
console.log('apply-domain: origin = ' + base);
