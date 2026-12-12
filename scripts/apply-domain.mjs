/* Single source of truth for the production origin (CF P0-1 / CC P0).
   Rewrites canonical + og:url/og:image in index.html and the Sitemap line in public/robots.txt
   from SCHEMARICK_BASE_URL (default: the https://schemarick.example placeholder, so a plain
   build is a no-op). The sitemap generator reads the same env var.
   Usage:  SCHEMARICK_BASE_URL=https://schemarick.com npm run build */
import { readFileSync, writeFileSync } from 'node:fs';

const base = (process.env.SCHEMARICK_BASE_URL || process.env.SITEMAP_BASE_URL || 'https://bnbcast.github.io/Schemarick').replace(/\/+$/, '');

let html = readFileSync('index.html', 'utf8');
if (!/(property="og:url" content=")[^"]+(")/.test(html) || !/(rel="canonical" href=")[^"]+(")/.test(html)) {
  console.error('FAIL apply-domain: no canonical/og tags matched in index.html'); process.exit(1);
}
html = html
  .replace(/(property="og:url" content=")[^"]+(")/, '$1' + base + '/$2')
  .replace(/(property="og:image" content=")[^"]+(")/, '$1' + base + '/og-image.svg$2')
  .replace(/(rel="canonical" href=")[^"]+(")/, '$1' + base + '/$2');

// twitter:image mirrors og:image when present
if (/name="twitter:image"/.test(html)) html = html.replace(/(name="twitter:image" content=")[^"]+(")/, '$1' + base + '/og-image.svg$2');
writeFileSync('index.html', html);

let robots = readFileSync('public/robots.txt', 'utf8');
if (!/^Sitemap:/m.test(robots)) { console.error('FAIL apply-domain: no Sitemap directive in public/robots.txt'); process.exit(1); }
robots = robots.replace(/^Sitemap:.*/m, 'Sitemap: ' + base + '/sitemap-core.xml');
writeFileSync('public/robots.txt', robots);

console.log('apply-domain: origin = ' + base);
