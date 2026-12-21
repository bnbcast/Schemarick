/* SEO / canonical-domain validation (hardening 0938, partial 0939):
   - robots.txt has exactly one absolute https Sitemap directive
   - sitemap-core.xml is well-formed-ish, same origin, unique absolute https locs,
     valid lastmod dates and priorities
   - index.html canonical / og:url agree, og:image + twitter:image exist in public/
   Validates the built copies in dist/ when present, otherwise public/.
   Run: node --experimental-strip-types scripts/check-seo.ts */
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
function check(ok: boolean, label: string, detail = ''): void {
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || !detail ? '' : ' — ' + detail));
  if (!ok) failures++;
}

const root = existsSync('dist/robots.txt') ? 'dist/' : 'public/';
const robots = readFileSync(root + 'robots.txt', 'utf8');
const sitemapXml = readFileSync(root + 'sitemap-core.xml', 'utf8');
const html = readFileSync(existsSync('dist/index.html') ? 'dist/index.html' : 'index.html', 'utf8');

check(/^User-agent: \*$/m.test(robots), 'robots.txt allows crawlers');
const sitemapLines = robots.split(/\r?\n/).filter((l) => /^Sitemap:/i.test(l));
check(sitemapLines.length === 1, 'robots.txt has exactly one Sitemap directive', String(sitemapLines.length));
const sitemapUrl = (sitemapLines[0] || '').replace(/^Sitemap:\s*/i, '').trim();
let sitemapOrigin = '';
try {
  const u = new URL(sitemapUrl);
  sitemapOrigin = u.origin;
  check(u.protocol === 'https:', 'robots.txt Sitemap uses https', sitemapUrl);
  check(u.pathname.endsWith('/sitemap-core.xml'), 'robots.txt Sitemap points at sitemap-core.xml', sitemapUrl);
} catch (e) { check(false, 'robots.txt Sitemap is an absolute URL', sitemapUrl); }

const canonical = (html.match(/rel="canonical" href="([^"]+)"/) || [])[1] || '';
const ogUrl = (html.match(/property="og:url" content="([^"]+)"/) || [])[1] || '';
let canonicalOrigin = '';
try { canonicalOrigin = new URL(canonical).origin; } catch (e) { /* checked below */ }
check(!!canonicalOrigin, 'index.html has an absolute canonical URL', canonical);
check(ogUrl === canonical, 'og:url matches canonical', `${ogUrl} vs ${canonical}`);
check(!!sitemapOrigin && sitemapOrigin === canonicalOrigin, 'robots.txt Sitemap origin matches canonical origin', `${sitemapOrigin} vs ${canonicalOrigin}`);

check(/^<\?xml version="1\.0" encoding="UTF-8"\?>/.test(sitemapXml), 'sitemap starts with an XML declaration');
check(/<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(sitemapXml), 'sitemap uses the sitemap 0.9 namespace');
check(/<\/urlset>\s*$/.test(sitemapXml), 'sitemap closes urlset');
check(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(sitemapXml), 'sitemap has no unescaped ampersands');

const entries = [...sitemapXml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
check(entries.length > 0, 'sitemap has entries', String(entries.length));
const seen = new Set<string>();
for (const entry of entries) {
  if (entry === undefined) continue;
  const loc = (entry.match(/<loc>([^<]+)<\/loc>/) || [])[1] || '';
  const lastmod = (entry.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1] || '';
  const priority = (entry.match(/<priority>([^<]+)<\/priority>/) || [])[1] || '';
  let ok = true;
  try {
    const u = new URL(loc);
    ok = u.protocol === 'https:' && u.origin === canonicalOrigin;
  } catch (e) { ok = false; }
  if (!ok || seen.has(loc)) { check(false, `sitemap loc is unique/absolute/canonical: ${loc}`); break; }
  seen.add(loc);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod) || isNaN(Date.parse(lastmod))) { check(false, `sitemap lastmod is a date: ${loc}`, lastmod); break; }
  if (!/^(0(\.\d+)?|1(\.0+)?)$/.test(priority)) { check(false, `sitemap priority is 0..1: ${loc}`, priority); break; }
}
check(true, `sitemap entries validated: ${seen.size}`);

const ogImage = (html.match(/property="og:image" content="([^"]+)"/) || [])[1] || '';
const twImage = (html.match(/name="twitter:image" content="([^"]+)"/) || [])[1] || '';
check(!!ogImage && /^https:\/\//.test(ogImage), 'og:image is an absolute https URL', ogImage);
check(twImage === ogImage, 'twitter:image mirrors og:image', `${twImage} vs ${ogImage}`);
for (const [label, url] of [['og:image', ogImage], ['twitter:image', twImage]] as const) {
  if (!url) continue;
  const path = 'public/' + new URL(url).pathname.split('/').pop();
  check(existsSync(path), `${label} file exists in public/`, path);
}
const ogSvg = 'public/og-image.svg';
if (existsSync(ogSvg)) {
  const svg = readFileSync(ogSvg, 'utf8');
  check(/^<svg[^>]+width="1200"[^>]+height="630"/.test(svg), 'og-image.svg is a 1200x630 SVG');
  check(/<text[^>]*>Schemarick<\/text>/.test(svg), 'og-image.svg contains the brand title');
}
// 0939: Slack/Teams/social previews do not render SVG, so the meta tag must point
// at the PNG fallback, and that PNG must really be 1200x630.
const ogPng = 'public/og-image.png';
check(existsSync(ogPng), 'og-image.png fallback exists', ogPng);
if (existsSync(ogPng)) {
  const b = readFileSync(ogPng);
  const isPng = b.length > 24 && b.readUInt32BE(0) === 0x89504e47;
  check(isPng, 'og-image.png is a valid PNG');
  check(isPng && b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630, 'og-image.png is 1200x630',
    isPng ? `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` : 'not a PNG');
}
check(/\.png$/.test(ogImage), 'og:image points at the PNG fallback', ogImage);

if (root === 'dist/') {
  const pubRobots = readFileSync('public/robots.txt', 'utf8');
  const pubSitemap = readFileSync('public/sitemap-core.xml', 'utf8');
  check(robots === pubRobots, 'dist/robots.txt matches public/robots.txt');
  check(sitemapXml === pubSitemap, 'dist/sitemap-core.xml matches public/sitemap-core.xml');
}

if (failures) {
  console.error(`SEO FAIL (${failures} check(s))`);
  process.exit(1);
}
console.log('SEO PASS');
