/* DOM injection helpers (hardening 0556).
 *
 * Every helper here replaces the legacy `el.innerHTML = markup` pattern with
 * explicit parsing + node import. Markup is parsed by DOMParser (never by an
 * innerHTML setter), passed through a baseline allowlist sanitizer, and then
 * imported as nodes. Callers keep passing the exact same markup strings, so
 * the resulting DOM is identical to the old innerHTML output for trusted,
 * app-generated SVG/HTML.
 *
 * The sanitizer is defence in depth: it strips script-capable elements,
 * inline event handlers, javascript:/vbscript: URLs and unsafe CSS while
 * leaving the drawing primitives (paths, gradients, filters, text, spans…)
 * untouched.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Elements that can execute code, load remote documents, or rewrite the page base. */
const BLOCKED_TAGS = new Set(['script', 'iframe', 'object', 'embed', 'base', 'meta', 'link', 'template']);
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'srcset', 'action', 'formaction', 'poster', 'data']);
const UNSAFE_URL = /^\s*(?:javascript|vbscript|data:text\/html)/i;
const UNSAFE_CSS = /(expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import)/i;

function sanitizeAttributes(el: Element): void {
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const value = attr.value;
    if (name.startsWith('on')) { el.removeAttribute(attr.name); continue; }
    if (URL_ATTRS.has(name) && UNSAFE_URL.test(value)) { el.removeAttribute(attr.name); continue; }
    if (name === 'style' && UNSAFE_CSS.test(value)) { el.removeAttribute(attr.name); continue; }
    if (name === 'srcdoc' || name === 'http-equiv') { el.removeAttribute(attr.name); }
  }
}

function sanitizeTree(root: Element): void {
  const walker = root.ownerDocument.createTreeWalker(root, 0x1 /* NodeFilter.SHOW_ELEMENT */);
  const doomed: Element[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node as Element;
    if (BLOCKED_TAGS.has(el.localName.toLowerCase())) { doomed.push(el); continue; }
    sanitizeAttributes(el);
    if (el.localName.toLowerCase() === 'style' && UNSAFE_CSS.test(el.textContent || '')) doomed.push(el);
  }
  for (const el of doomed) el.remove();
}

function importChildren(source: Element, target: Element): void {
  target.replaceChildren();
  const doc = target.ownerDocument;
  for (let child = source.firstChild; child; child = child.nextSibling) {
    target.appendChild(doc.importNode(child, true));
  }
}

/** Replace an HTML element's children with sanitized nodes parsed from `markup`. */
export function setHtmlMarkup(el: Element, markup: string): void {
  if (!markup) { el.replaceChildren(); return; }
  const doc = new DOMParser().parseFromString(markup, 'text/html');
  sanitizeTree(doc.body);
  importChildren(doc.body, el);
}

/** Replace an SVG element's children with sanitized SVG nodes parsed from `markup`. */
export function setSvgMarkup(el: Element, markup: string): void {
  if (!markup) { el.replaceChildren(); return; }
  // Parse in an <svg> wrapper so the HTML parser applies its SVG foreign-content
  // rules (namespace, camelCase tag/attribute adjustment) exactly like innerHTML
  // on an SVG element did.
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${markup}</svg>`, 'text/html');
  const root = doc.body.querySelector('svg');
  if (!root) { el.replaceChildren(); return; }
  sanitizeTree(root);
  importChildren(root, el);
}
