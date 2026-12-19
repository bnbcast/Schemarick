/* Schemarick app: hash router, Wikipedia-style articles, virtualized 10k catalog, circuit Studio. */
'use strict';
var L = window.SchemarickLogic;
var D = window.SCHEMARICK_DATA;
var CATALOG = D.generateCatalog();
var bySlug = new Map();
CATALOG.forEach(function (c) { bySlug.set(c.slug, c); });

var CAT_ICON = { 'Microcontrollers': ['⬢', '#0A84FF'], 'Sensors': ['◎', '#30D158'], 'Actuators & Displays': ['✦', '#BF5AF2'], 'Passive Components': ['∿', '#FF9F0A'], 'Power & Modules': ['⚡', '#FFD60A'] };
var PIN_COLORS = { power: '#FF9F0A', gnd: '#8A8F98', digital: '#30D158', 'analog-in': '#64D2FF', 'analog-out': '#7D7AFF', pwm: '#BF5AF2', i2c: '#409CFF', spi: '#FF6482', uart: '#FFD60A', signal: '#A7ADB8' };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function md(s) { // minimal markdown: **bold**, `code`
  return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
}
function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function toast(msg) {
  var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2600);
}
function catIcon(cat) { var c = CAT_ICON[cat] || ['▪', '#8A8F98']; return c; }

/* search haystacks (light index) */
CATALOG.forEach(function (c) {
  c._hay = norm(c.name + ' ' + c.slug + ' ' + c.cat + ' ' + (c.aliases || []).join(' ') + ' ' + c.specs.slice(0, 3).map(function (s) { return s[1]; }).join(' '));
  c._proto = (c.pins || []).map(function (p) { return p.type; }).join(' ');
});
function searchCatalog(q) {
  q = norm(q).trim(); if (!q) return CATALOG;
  var toks = q.split(/\s+/);
  var exact = [], partial = [];
  for (var i = 0; i < CATALOG.length; i++) {
    var c = CATALOG[i], ok = true;
    for (var j = 0; j < toks.length; j++) if (c._hay.indexOf(toks[j]) === -1) { ok = false; break; }
    if (ok) (c.core || norm(c.name).indexOf(q) === 0 ? exact : partial).push(c);
  }
  return exact.concat(partial);
}
function hl(text, q) {
  if (!q) return esc(text);
  var t = norm(q).split(/\s+/)[0]; if (!t) return esc(text);
  var i = norm(text).indexOf(t); if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + t.length)) + '</mark>' + esc(text.slice(i + t.length));
}

/* ---------------- Sidebar / chrome ---------------- */
var COUNTS = {};
CATALOG.forEach(function (c) { COUNTS[c.cat] = (COUNTS[c.cat] || 0) + 1; });
function buildNav(route) {
  var main = [
    ['#/','⌂','Home',''], ['#/explore','⌕','Explore catalog', CATALOG.length.toLocaleString()],
    ['#/studio','∿','Circuit Studio',''], ['#/projects','✦','Projects','12'], ['#/tools','⚙','Calculators',''], ['#/about','ⓘ','About & agents','']
  ];
  document.getElementById('main-nav').innerHTML = main.map(function (m) {
    return '<button class="nav-item' + (route === m[0].slice(2) || (m[0] === '#/' && route === '') ? ' active' : '') + '" data-nav="' + m[0] + '"><span class="ic">' + m[1] + '</span>' + m[2] + (m[3] ? '<span class="cnt">' + m[3] + '</span>' : '') + '</button>';
  }).join('');
  document.getElementById('cat-nav').innerHTML = D.CATEGORIES.map(function (cat) {
    var ic = catIcon(cat);
    return '<button class="nav-item" data-cat="' + esc(cat) + '"><span class="ic" style="color:' + ic[1] + '">' + ic[0] + '</span>' + esc(cat) + '<span class="cnt">' + (COUNTS[cat] || 0).toLocaleString() + '</span></button>';
  }).join('');
  var feat = ['arduino-uno', 'esp32-devkit', 'dht22', 'esp-8266', 'ne555', 'oled-ssd1306', 'sg90-servo', 'hc-sr04'].map(function (s) { return bySlug.get(s) || bySlug.get('nodemcu-esp8266'); }).filter(Boolean);
  document.getElementById('feat-nav').innerHTML = feat.map(function (c) {
    return '<button class="nav-item" data-open="' + c.slug + '"><span class="ic" style="color:' + catIcon(c.cat)[1] + '">' + catIcon(c.cat)[0] + '</span><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(c.name) + '</span></button>';
  }).join('');
}
document.addEventListener('click', function (e) {
  var n = e.target.closest('[data-nav]'); if (n) { location.hash = n.getAttribute('data-nav'); document.getElementById('sidebar').classList.remove('open'); return; }
  var c = e.target.closest('[data-cat]'); if (c) { location.hash = '#/explore?cat=' + encodeURIComponent(c.getAttribute('data-cat')); document.getElementById('sidebar').classList.remove('open'); return; }
  var o = e.target.closest('[data-open]'); if (o) { location.hash = '#/c/' + o.getAttribute('data-open'); document.getElementById('sidebar').classList.remove('open'); return; }
});
document.getElementById('sidebar-toggle').addEventListener('click', function () { document.getElementById('sidebar').classList.toggle('open'); });
var THEMES = ['dark', 'light'];
function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('schemarick:theme', t); } catch (e) {} }
(function initTheme() {
  var saved = null; try { saved = localStorage.getItem('schemarick:theme'); } catch (e) {}
  applyTheme(saved || (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
})();
document.getElementById('theme-btn').addEventListener('click', function () {
  var cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark'); toast('Appearance: ' + document.documentElement.getAttribute('data-theme'));
});
document.getElementById('tl-close').addEventListener('click', function () { toast('This is a web app — your real tabs are safe. ⌘W closes for real.'); });
document.getElementById('tl-min').addEventListener('click', function () { document.getElementById('sidebar').classList.toggle('open'); });
document.getElementById('tl-max').addEventListener('click', function () {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
});
if (navigator.platform && navigator.platform.indexOf('Mac') === -1) document.getElementById('mod-key').textContent = 'Ctrl K';

/* ---------------- Home ---------------- */
function renderHome() {
  var core = D.CORE;
  var featured = ['arduino-uno', 'esp32-devkit', 'dht22', 'bme280', 'ne555', 'sg90-servo', 'oled-ssd1306', 'hc-sr04'].map(function (s) { return bySlug.get(s); });
  document.getElementById('view').innerHTML =
    '<div class="view">' +
    '<section class="hero"><span class="hero-badge">● Wikipedia × Wokwi/Tinkercad · live simulations</span>' +
    '<h2>Every component.<br><span class="grad">Every pin. Every circuit.</span></h2>' +
    '<p>Schemarick is an electronics encyclopedia you can <b style="color:var(--text-1)">wire up</b>. Read the article, study the pinout, grab the official datasheet PDF — then run it in the simulator.</p>' +
    '<div class="hero-cta"><a class="btn btn-primary" href="#/studio" style="text-decoration:none">▶ Open Circuit Studio</a>' +
    '<a class="btn" href="#/explore" style="text-decoration:none">Browse ' + CATALOG.length.toLocaleString() + ' components</a></div>' +
    '<div class="stat-row">' +
    '<div class="stat"><b>' + CATALOG.length.toLocaleString() + '</b><span>catalog entries</span></div>' +
    '<div class="stat"><b>' + core.length + '</b><span>deep articles</span></div>' +
    '<div class="stat"><b>' + D.PRESETS.length + '</b><span>runnable circuits</span></div>' +
    '<div class="stat"><b>12</b><span>projects</span></div></div></section>' +
    '<div class="sec-head"><h2>Browse by family</h2><span class="sub">counts include every generated variant</span></div>' +
    '<div class="card-grid">' + D.CATEGORIES.map(function (cat) {
      var ic = catIcon(cat);
      return '<button class="glass cat-card" data-cat="' + esc(cat) + '"><div class="big-ic" style="color:' + ic[1] + '">' + ic[0] + '</div><h3>' + esc(cat) + '</h3><p>' + (COUNTS[cat] || 0).toLocaleString() + ' entries · pinouts, specs &amp; sims</p></button>';
    }).join('') + '</div>' +
    '<div class="sec-head"><h2>Featured articles</h2><a href="#/explore">All components →</a></div>' +
    '<div class="card-grid">' + featured.map(tileHTML).join('') + '</div>' +
    '<div class="sec-head"><h2>Start building</h2><span class="sub">pre-wired starter circuits — hit Run</span><a href="#/projects">All 12 projects →</a></div>' +
    '<div class="card-grid">' + D.PRESETS.slice(0, 4).map(function (p) {
      return '<a class="glass tile" style="text-decoration:none" href="#/studio?preset=' + p.id + '"><span class="tile-ic" style="background:linear-gradient(135deg,#0A84FF,#BF5AF2)">∿</span><span><h4>' + esc(p.title.split('·')[1] || p.title) + '</h4><p>' + esc(p.desc.slice(0, 120)) + '…</p></span></a>';
    }).join('') + '</div>' +
    '<div class="sec-head"><h2>How Schemarick works</h2></div>' +
    '<div class="grid2"><div class="glass" style="padding:18px"><h3 style="margin-top:0">📖 Read like Wikipedia</h3><p class="muted small">Lead definition, infobox, table of contents, pinout diagrams, specification tables, citations and official datasheet PDFs — for every part.</p></div>' +
    '<div class="glass" style="padding:18px"><h3 style="margin-top:0">∿ Simulate like Wokwi</h3><p class="muted small">Drag parts on the schematic, click pins to wire, press Run. Sensor sliders feed real nodal-analysis voltages into LEDs, servos, OLEDs and the serial monitor.</p></div></div>' +
    '</div>';
}
function tileHTML(c) {
  var ic = catIcon(c.cat);
  return '<a class="glass tile" style="text-decoration:none" href="#/c/' + c.slug + '"><span class="tile-ic" style="background:' + ic[1] + '">' + ic[0] + '</span><span><h4>' + esc(c.name) + '</h4><p>' + esc(c.summary) + '</p></span></a>';
}

/* ---------------- Explore (virtualized) ---------------- */
var exploreState = { q: '', cat: '', proto: '' };
function filteredCatalog() {
  var list = CATALOG, q = norm(exploreState.q).trim();
  if (q) list = list.filter(function (c) { return q.split(/\s+/).every(function (t) { return c._hay.indexOf(t) !== -1; }); });
  if (exploreState.cat) list = list.filter(function (c) { return c.cat === exploreState.cat; });
  if (exploreState.proto) list = list.filter(function (c) { return c._proto.indexOf(exploreState.proto) !== -1; });
  return list;
}
var ROW_H = 56, OVERSCAN = 6, vpList = null, vpRaf = 0;
function renderExplore(params) {
  if (params && params.cat) exploreState.cat = params.cat;
  document.getElementById('view').innerHTML =
    '<div class="view"><div class="sec-head" style="margin-top:0"><h2>Explore the catalog</h2><span class="sub" id="exp-count"></span></div>' +
    '<div class="explore-tools"><label class="search-field"><span aria-hidden="true">⌕</span><input id="exp-q" type="search" placeholder="Search by name, value, alias… e.g. 4.7 kohm, dht, servo" value="' + esc(exploreState.q) + '" aria-label="Search components"></label>' +
    '<select id="exp-cat" aria-label="Category"><option value="">All categories</option>' + D.CATEGORIES.map(function (c) { return '<option value="' + esc(c) + '"' + (exploreState.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
    '<select id="exp-proto" aria-label="Protocol"><option value="">Any interface</option>' + [['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART'], ['analog-in', 'Analog in'], ['pwm', 'PWM'], ['power', 'Power']].map(function (p) { return '<option value="' + p[0] + '"' + (exploreState.proto === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="vp-wrap"><div class="vp-head"><span id="exp-pos" role="status">—</span><span>Virtualized list · scroll keeps 60fps at 10k+</span></div>' +
    '<div class="vp" id="vp" tabindex="0" role="listbox" aria-label="Components — showing windowed results"><div class="vp-spacer" id="vp-spacer"><div class="vp-window" id="vp-window"></div></div></div></div>' +
    '<div class="fam-counts">' + D.CATEGORIES.map(function (c) { return '<span class="chip">' + esc(c) + ': ' + (COUNTS[c] || 0).toLocaleString() + '</span>'; }).join('') + '</div></div>';
  vpList = filteredCatalog();
  var vp = document.getElementById('vp'), spacer = document.getElementById('vp-spacer');
  spacer.style.height = (vpList.length * ROW_H) + 'px';
  document.getElementById('exp-count').textContent = vpList.length.toLocaleString() + ' components';
  function paint() {
    vpRaf = 0;
    var start = Math.max(0, Math.floor(vp.scrollTop / ROW_H) - OVERSCAN);
    var count = Math.ceil(vp.clientHeight / ROW_H) + OVERSCAN * 2;
    var end = Math.min(vpList.length, start + count);
    var win = document.getElementById('vp-window');
    win.style.transform = 'translateY(' + (start * ROW_H) + 'px)';
    var html = '';
    for (var i = start; i < end; i++) {
      var c = vpList[i], ic = catIcon(c.cat);
      var specLine = c.specs.length ? c.specs[0][1] + (c.specs[1] ? ' · ' + c.specs[1][1] : '') : '';
      html += '<button class="vrow" role="option" aria-rowindex="' + (i + 1) + '" data-slug="' + c.slug + '"><span class="dot" style="background:' + ic[1] + '"></span><span class="nm">' + esc(c.name) + '</span><span class="spec">' + esc(specLine) + '</span><span class="meta">' + esc(c.cat) + (c.core ? ' · ★' : '') + '</span></button>';
    }
    win.innerHTML = html || '<div style="padding:22px" class="muted">No components match. Try a shorter search.</div>';
    var pos = document.getElementById('exp-pos');
    if (pos) pos.textContent = vpList.length ? ('Rows ' + (start + 1) + '–' + end + ' of ' + vpList.length.toLocaleString()) : '0 results';
  }
  vp.addEventListener('scroll', function () { if (!vpRaf) vpRaf = requestAnimationFrame(paint); }, { passive: true });
  vp.addEventListener('click', function (e) { var r = e.target.closest('[data-slug]'); if (r) location.hash = '#/c/' + r.getAttribute('data-slug'); });
  vp.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { vp.scrollTop += ROW_H * 3; e.preventDefault(); }
    if (e.key === 'ArrowUp') { vp.scrollTop -= ROW_H * 3; e.preventDefault(); }
    if (e.key === 'PageDown') { vp.scrollTop += vp.clientHeight; e.preventDefault(); }
    if (e.key === 'PageUp') { vp.scrollTop -= vp.clientHeight; e.preventDefault(); }
  });
  var debounce;
  document.getElementById('exp-q').addEventListener('input', function (e) {
    clearTimeout(debounce);
    debounce = setTimeout(function () {
      exploreState.q = e.target.value; vpList = filteredCatalog();
      spacer.style.height = (vpList.length * ROW_H) + 'px'; vp.scrollTop = 0;
      document.getElementById('exp-count').textContent = vpList.length.toLocaleString() + ' components'; paint();
    }, 90);
  });
  document.getElementById('exp-cat').addEventListener('change', function (e) { exploreState.cat = e.target.value; vpList = filteredCatalog(); spacer.style.height = (vpList.length * ROW_H) + 'px'; vp.scrollTop = 0; document.getElementById('exp-count').textContent = vpList.length.toLocaleString() + ' components'; paint(); });
  document.getElementById('exp-proto').addEventListener('change', function (e) { exploreState.proto = e.target.value; vpList = filteredCatalog(); spacer.style.height = (vpList.length * ROW_H) + 'px'; vp.scrollTop = 0; document.getElementById('exp-count').textContent = vpList.length.toLocaleString() + ' components'; paint(); });
  paint();
}

/* ---------------- Component art (parametric SVG) ---------------- */
function svgArt(c) {
  var col = catIcon(c.cat)[1], beh = c.sim && c.sim.behavior || '';
  var pins = c.pins || [], W = 280, H = 150;
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="150" role="img" aria-label="' + esc(c.name) + ' illustration">';
  if (beh === 'led') {
    var lc = c.colorHex || '#ff453a';
    s += '<circle cx="140" cy="62" r="40" fill="' + lc + '" opacity="0.25"/><circle cx="140" cy="62" r="27" fill="' + lc + '" opacity="0.85"/><circle cx="131" cy="52" r="8" fill="#fff" opacity="0.55"/>' +
      '<rect x="118" y="88" width="7" height="42" fill="#C7CDD6"/><rect x="155" y="94" width="7" height="36" fill="#C7CDD6"/>' +
      '<text x="121" y="145" fill="var(--text-2)" font-size="11">+</text><text x="158" y="145" fill="var(--text-2)" font-size="11">−</text>';
  } else if (beh === 'resistor' && c.params && c.params.ohms) {
    var bands = L.resistorColorBands(c.params.ohms, c.params.tolPct || 5);
    s += '<rect x="8" y="72" width="52" height="5" fill="#C7CDD6"/><rect x="220" y="72" width="52" height="5" fill="#C7CDD6"/>' +
      '<rect x="60" y="58" width="160" height="32" rx="15" fill="#C9A227"/>';
    if (bands) bands.slice(0, 5).forEach(function (b, i) { s += '<rect x="' + (82 + i * 26) + '" y="58" width="13" height="32" fill="' + b.hex + '"/>'; });
    s += '<text x="140" y="118" text-anchor="middle" fill="var(--text-2)" font-size="12">' + esc(L.fmtOhms(c.params.ohms)) + '</text>';
  } else if (beh === 'servo') {
    s += '<rect x="95" y="48" width="90" height="62" rx="8" fill="#2E6FD8"/><rect x="72" y="66" width="136" height="14" rx="4" fill="#2456AD"/>' +
      '<circle cx="140" cy="79" r="17" fill="#D8DEE8"/><g transform="rotate(-38 140 79)"><rect x="134" y="34" width="12" height="48" rx="5" fill="#F2F4F8"/><circle cx="140" cy="38" r="5" fill="#9AA3B2"/></g>' +
      '<path d="M185 62 C 215 58, 225 84, 252 86" stroke="#FF7A1A" stroke-width="5" fill="none"/><path d="M185 79 C 215 79, 228 96, 252 98" stroke="#E0342B" stroke-width="5" fill="none"/><path d="M185 96 C 215 100, 228 108, 252 110" stroke="#5A4632" stroke-width="5" fill="none"/>';
  } else if (beh === 'oled' || c.slug === 'oled-ssd1306') {
    s += '<rect x="55" y="30" width="170" height="95" rx="8" fill="#1B2A4A"/><rect x="66" y="42" width="148" height="66" rx="4" fill="#05080F"/>' +
      '<text x="76" y="66" fill="#7DD3FF" font-family="monospace" font-size="13">24.0°C  45%RH</text><text x="76" y="86" fill="#7DD3FF" font-family="monospace" font-size="11">Schemarick</text>' +
      '<circle cx="78" cy="133" r="3" fill="#C7CDD6"/><circle cx="103" cy="133" r="3" fill="#C7CDD6"/><circle cx="128" cy="133" r="3" fill="#C7CDD6"/><circle cx="153" cy="133" r="3" fill="#C7CDD6"/>';
  } else if (beh === 'ne555') {
    s += '<rect x="105" y="30" width="70" height="95" rx="7" fill="#26262B" stroke="#3A3A42"/>' +
      '<path d="M124 30 a16 10 0 0 1 32 0" fill="#26262B" stroke="#3A3A42"/>' +
      '<text x="140" y="82" text-anchor="middle" fill="#E8EAF0" font-size="13" font-weight="bold">555</text>';
    var py = [44, 66, 88, 110];
    py.forEach(function (y) { s += '<rect x="92" y="' + (y - 3) + '" width="14" height="6" fill="#C7CDD6"/><rect x="174" y="' + (y - 3) + '" width="14" height="6" fill="#C7CDD6"/>'; });
  } else if (beh === 'battery') {
    s += '<rect x="45" y="52" width="190" height="46" rx="23" fill="#3E7CB1"/><rect x="45" y="52" width="60" height="46" rx="23" fill="#2B5C85"/>' +
      '<rect x="233" y="66" width="12" height="18" rx="3" fill="#C7CDD6"/><text x="140" y="82" text-anchor="middle" fill="#fff" font-size="13" font-weight="bold">18650 · 3.7V</text>' +
      '<text x="52" y="72" fill="#fff" font-size="16">−</text><text x="222" y="72" fill="#fff" font-size="16">+</text>';
  } else if (c.cat === 'Microcontrollers') {
    s += '<rect x="40" y="28" width="200" height="96" rx="10" fill="#0E7A5F"/><rect x="52" y="44" width="58" height="34" rx="4" fill="#D8DEE8"/>' +
      '<rect x="120" y="48" width="86" height="26" rx="4" fill="#20242B"/><text x="163" y="65" text-anchor="middle" fill="#E8EAF0" font-size="11">MCU</text>' +
      '<rect x="150" y="92" width="44" height="16" rx="3" fill="#9AA3B2"/>';
    for (var i = 0; i < 7; i++) { s += '<rect x="' + (52 + i * 24) + '" y="20" width="10" height="9" fill="#C7CDD6"/><rect x="' + (52 + i * 24) + '" y="124" width="10" height="9" fill="#C7CDD6"/>'; }
  } else {
    s += '<rect x="78" y="30" width="124" height="92" rx="10" fill="' + col + '" opacity="0.9"/><circle cx="140" cy="68" r="17" fill="rgba(255,255,255,.85)"/>' +
      '<text x="140" y="112" text-anchor="middle" fill="#fff" font-size="12" font-weight="bold">' + esc(c.name.split(' ')[0].slice(0, 14)) + '</text>';
    for (var j = 0; j < Math.min(6, pins.length); j++) { s += '<rect x="' + (92 + j * 18) + '" y="122" width="8" height="12" fill="#C7CDD6"/>'; }
  }
  return s + '</svg>';
}
function pinoutSVG(c) {
  var w = c.sim && c.sim.w ? Math.max(200, c.sim.w) : 240, h = c.sim && c.sim.h ? Math.max(120, c.sim.h) : 160;
  var pins = (c.pins || []).map(function (p, i) {
    var pos = p.pos;
    if (!pos) {
      var left = i % 2 === 0;
      pos = left ? [0, 14 + Math.floor(i / 2) * 24] : [w, 14 + Math.floor(i / 2) * 24];
      if (pos[1] > h - 8) pos[1] = h - 8;
    }
    return { p: p, x: pos[0], y: pos[1] };
  });
  var s = '<svg viewBox="-46 -14 ' + (w + 130) + ' ' + (h + 30) + '" width="100%" style="max-width:560px" role="img" aria-label="Pinout diagram for ' + esc(c.name) + '">';
  s += '<rect x="0" y="0" width="' + w + '" height="' + h + '" rx="10" fill="var(--surface-2)" stroke="var(--stroke-strong)"/>';
  s += '<text x="' + (w / 2) + '" y="' + (h / 2) + '" text-anchor="middle" fill="var(--text-2)" font-size="12" font-weight="bold">' + esc(c.name.slice(0, 26)) + '</text>';
  pins.forEach(function (o) {
    var left = o.x <= w / 2;
    var lx = left ? o.x - 8 : o.x + 8;
    s += '<g class="pin-hit" tabindex="0" role="button" data-pin="' + esc(o.p.id) + '" aria-label="Pin ' + esc(o.p.name) + ': ' + esc(o.p.desc) + '">' +
      '<circle cx="' + o.x + '" cy="' + o.y + '" r="7" fill="' + (PIN_COLORS[o.p.type] || '#888') + '" stroke="#0b0d10" stroke-width="1.5"/>' +
      '<text x="' + lx + '" y="' + (o.y + 4) + '" text-anchor="' + (left ? 'end' : 'start') + '" fill="var(--text-1)" font-size="11" font-weight="bold">' + esc(o.p.id) + '</text></g>';
  });
  return s + '</svg>';
}

/* ---------------- Component article (Wikipedia layout) ---------------- */
var HATNOTES = {
  'arduino-uno': 'Not to be confused with the Uno R4 WiFi (Renesas RA4M1) or the larger Mega 2560.',
  'dht22': 'Not to be confused with the lower-range DHT11.',
  'bme280': 'Not to be confused with the BMP280, which has no humidity channel.',
  'esp32-devkit': 'Not to be confused with the single-core ESP8266.',
  'pi-pico': 'Not to be confused with Raspberry Pi single-board computers, or the wireless Pico W.',
  'hc-sr04': 'Not to be confused with infrared distance sensors, which emit light instead of sound.',
  'ne555': 'Not to be confused with the CMOS 7555 and related low-power equivalents.',
  'oled-ssd1306': 'Not to be confused with displays using the similar SH1106 controller.',
  'pir-hc-sr501': 'Not to be confused with active infrared sensors, which emit radiation.',
  'relay-1ch': 'For the semiconductor equivalent, see solid-state relays.',
  'l298n-module': 'Not to be confused with the smaller L293D driver.',
  'led-5mm': 'Not to be confused with an OLED display — an LED is one emitter, not a matrix.',
  'potentiometer': 'When used as a two-terminal variable resistor, see rheostat.',
  'sn74hc595': 'Not to be confused with the 74HC165, which performs the opposite input function.',
  'mpu6050': 'Not to be confused with the 9-axis MPU9250, which adds a magnetometer.',
  'ds3231': 'Not to be confused with the DS1307, which lacks a temperature-compensated crystal.',
  'breadboard-830': 'Not to be confused with perfboard or stripboard, which require soldering.'
};
var WIRING_EXAMPLES = {
  'arduino-uno': [['sg90-servo', 'Servo sweep'], ['dht22', 'Temperature logger'], ['hc-sr04', 'Parking sensor']],
  'dht22': [['arduino-uno', 'DHT22 wired to D2 with 10 kΩ pull-up']],
  'sg90-servo': [['arduino-uno', 'SG90 signal on D9']],
  'ne555': [['led-5mm', '555 astable blinker (no MCU)']],
  'led-5mm': [['arduino-uno', 'Blink with 220 Ω on D9']],
  'oled-ssd1306': [['arduino-uno', 'I2C OLED on A4/A5 (0x3C)']],
  'hc-sr04': [['arduino-uno', 'TRIG D9 · ECHO D8']]
};
function wiringStepsFor(c) {
  var steps = [];
  if (c.slug === 'dht22' || c.slug === 'dht11') steps = ['VCC → 5 V (or 3.3 V)', 'DATA → D2, with 10 kΩ pull-up to VCC (modules include it)', 'GND → GND', 'Sample at most every 2 s'];
  else if (c.slug === 'sg90-servo') steps = ['Signal (orange) → D9', 'VCC (red) → 5 V regulated supply', 'GND (brown) → GND', 'Send 50 Hz PWM: 1.0 ms = 0°, 1.5 ms = 90°, 2.0 ms = 180°'];
  else if (c.slug === 'hc-sr04') steps = ['VCC → 5 V', 'TRIG → D9 (pulse ≥10 µs)', 'ECHO → D10 (divide to 3.3 V for 3.3 V MCUs)', 'GND → GND — distance = echo_µs × 0.0343 / 2'];
  else if (c.slug === 'bme280') steps = ['VIN → 3.3 V (breakouts accept 5 V)', 'SCL → A5 (SCL)', 'SDA → A4 (SDA) — I2C 0x76', 'GND → GND; I2C pull-ups 4.7 kΩ on long runs'];
  else if (c.slug === 'oled-ssd1306') steps = ['GND → GND', 'VCC → 3.3 V or 5 V', 'SCL → A5', 'SDA → A4 (I2C 0x3C)'];
  else if (c.slug === 'ne555') steps = ['Pin 8 → +5 V, pin 1 → GND, pin 4 → +5 V', 'Pin 5 → 10 nF capacitor → GND', 'RA: +5 V → pin 7 · RB: pin 7 → pins 2+6', 'Timing C: pins 2+6 → GND · OUT (pin 3) → 220 Ω → LED → GND'];
  else if (c.cat === 'Microcontrollers') steps = ['Power via USB or regulated input rail', 'Share GND with every connected module', 'Match logic voltage (5 V boards are not 3.3 V tolerant)'];
  else steps = ['Connect power pins to the same-voltage rail first', 'Signal pins last — check pinout above', 'Share GND between all modules and the controller'];
  return steps;
}
function miniSimHTML(c) {
  var sim = c.sim || { behavior: 'none', controls: [] };
  var controls = (sim.controls || []).filter(function (x) { return x.kind !== 'text'; });
  var hasParams = c.generated && c.params && Object.keys(c.params).length;
  var extra = '';
  if (c.slug === 'resistor' || (c.generated && c.params && c.params.ohms)) extra = '<div id="ms-bands"></div>';
  var rows = controls.map(function (ctl) {
    var mid = (ctl.min + ctl.max) / 2;
    return '<div class="ctl-row"><label for="ms-' + ctl.id + '">' + esc(ctl.label) + '</label>' +
      '<input type="range" id="ms-' + ctl.id + '" data-ctl="' + ctl.id + '" min="' + ctl.min + '" max="' + ctl.max + '" step="' + (ctl.step || (ctl.max - ctl.min) / 100) + '" value="' + ctl.def + '">' +
      '<output id="ms-out-' + ctl.id + '"></output></div>';
  }).join('');
  if (sim.behavior === 'led') rows += '<div class="ctl-row"><label for="ms-vs">Supply voltage</label><input type="range" id="ms-vs" min="0" max="12" step="0.1" value="5"><output id="ms-out-vs"></output></div>';
  var stage = '';
  if (sim.behavior === 'led') stage = '<div class="sim-stage"><div id="ms-led" style="width:84px;height:84px;border-radius:50%;background:radial-gradient(circle at 35% 35%, #fff3, transparent 40%), var(--ledc,#ff453a);opacity:.25;transition:opacity .15s;box-shadow:0 0 42px var(--ledc,#ff453a)"></div></div>';
  else if (sim.behavior === 'servo') stage = '<div class="sim-stage"><svg viewBox="0 0 200 150" width="210"><rect x="58" y="55" width="84" height="58" rx="8" fill="#2E6FD8"/><circle cx="100" cy="84" r="15" fill="#D8DEE8"/><g id="ms-horn" transform="rotate(0 100 84)"><rect x="94" y="34" width="12" height="54" rx="5" fill="#F2F4F8"/><circle cx="100" cy="40" r="5" fill="#9AA3B2"/></g></svg></div>';
  else if (sim.behavior === 'oled' || sim.behavior === 'lcd') stage = '<div class="sim-stage"><div id="ms-screen" style="width:240px;height:104px;border-radius:8px;background:#05080F;border:3px solid #1B2A4A;padding:12px 14px;font-family:var(--mono);font-size:13px;color:#7DD3FF;box-sizing:border-box">Schemarick<br><span style="opacity:.75">128 × 64 · I2C 0x3C</span></div></div>';
  else if (sim.behavior === 'resistor') stage = '<div class="sim-stage"><div id="ms-resistor" style="width:240px;height:54px;border-radius:27px;background:#C9A227;position:relative;box-shadow:inset 0 -8px 14px rgba(0,0,0,.25)"></div></div>';
  else if (sim.behavior === 'ws2812') stage = '<div class="sim-stage"><div id="ms-ws" style="width:84px;height:84px;border-radius:18px;background:#0A84FF;box-shadow:0 0 44px #0A84FF"></div></div>';
  else if (sim.behavior === 'potentiometer') stage = '<div class="sim-stage"><svg viewBox="0 0 200 120" width="200"><circle cx="100" cy="62" r="40" fill="none" stroke="var(--surface-3)" stroke-width="10"/><g id="ms-pot" transform="rotate(-90 100 62)"><line x1="100" y1="62" x2="100" y2="30" stroke="#FF9F0A" stroke-width="6" stroke-linecap="round"/></g><text x="100" y="118" text-anchor="middle" fill="var(--text-3)" font-size="11">wiper</text></svg></div>';
  return '<div class="glass mini-sim" id="mini-sim"><h3 style="margin:0 0 6px">▶ Live simulation</h3>' +
    (controls.length || sim.behavior === 'led' ? '<p class="muted small" style="margin:0 0 8px">Drag the controls — this model runs the same equations as the Studio physics.</p>' + rows + stage + extra + '<div class="mini-readout" id="ms-readout" aria-live="polite">…</div>'
      : '<p class="muted small">This part is simulated in the full <a href="#/studio">Circuit Studio</a> — add it from the palette, wire its pins, and press Run.</p>' + (hasParams ? '<div class="mini-readout">' + esc(c.name) + '</div>' : '')) +
    '</div>';
}
function miniSimUpdate(c) {
  var sim = c.sim || {}; var vals = {};
  (sim.controls || []).forEach(function (ctl) {
    var el = document.getElementById('ms-' + ctl.id); if (!el) return;
    var v = parseFloat(el.value);
    if (ctl.kind === 'logselect') v = ctl.min * Math.pow(ctl.max / ctl.min, (+el.max === 1000 ? parseFloat(el.value) / 1000 : (v - ctl.min) / (ctl.max - ctl.min)));
    vals[ctl.id] = v;
    var out = document.getElementById('ms-out-' + ctl.id);
    if (out) out.textContent = fmtCtlValue(ctl, v);
    el.style.setProperty('--fill', ((v - ctl.min) / (ctl.max - ctl.min) * 100) + '%');
  });
  var vsEl = document.getElementById('ms-vs');
  var readout = document.getElementById('ms-readout'); if (!readout) return;
  var beh = sim.behavior;
  if (beh === 'led') {
    var vs = vsEl ? parseFloat(vsEl.value) : 5; var vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    var vsOut = document.getElementById('ms-out-vs'); if (vsOut) vsOut.textContent = vs.toFixed(1) + ' V';
    if (vsEl) vsEl.style.setProperty('--fill', (vs / 12 * 100) + '%');
    var iMa = Math.max(0, (vs - vf) / 220 * 1000);
    var b = L.clamp(iMa / 20, 0, 1);
    var ledEl = document.getElementById('ms-led');
    if (ledEl) { ledEl.style.opacity = String(0.18 + 0.82 * b); ledEl.style.setProperty('--ledc', c.colorHex || '#ff453a'); ledEl.style.boxShadow = '0 0 ' + (10 + 44 * b) + 'px ' + (c.colorHex || '#ff453a'); }
    readout.textContent = 'Vs ' + vs.toFixed(1) + 'V · Vf ' + vf.toFixed(1) + 'V · via 220 Ω → ' + iMa.toFixed(1) + ' mA → ' + Math.round(b * 100) + '% brightness' + (iMa > 30 ? '  ⚠ overcurrent!' : '');
  } else if (beh === 'servo') {
    var deg = vals.targetDeg != null ? vals.targetDeg : 90;
    var horn = document.getElementById('ms-horn'); if (horn) horn.setAttribute('transform', 'rotate(' + (deg - 90) + ' 100 84)');
    readout.textContent = 'pulse ' + (1 + deg / 180).toFixed(2) + ' ms every 20 ms → ' + Math.round(deg) + '°';
  } else if (beh === 'sensor-env') {
    readout.textContent = 'Temperature ' + (+vals.tempC).toFixed(1) + ' °C · Humidity ' + Math.round(vals.humidity) + ' %RH' + (vals.pressureHPa != null ? ' · Pressure ' + (+vals.pressureHPa).toFixed(1) + ' hPa · altitude ≈ ' + Math.round(44330 * (1 - Math.pow(vals.pressureHPa / 1013.25, 0.1903))) + ' m' : '') + '  (update ≥ every 2 s on real hardware)';
  } else if (beh === 'sensor-distance') {
    var cm = vals.distanceCm || 85, us = Math.round(L.ultrasonicUs(cm));
    readout.textContent = 'echo ' + us.toLocaleString() + ' µs → ' + cm.toFixed(0) + ' cm' + (cm < 50 ? ' · 🔴 RED zone' : cm < 100 ? ' · 🟡 YELLOW zone' : ' · 🟢 CLEAR zone');
  } else if (beh === 'resistor') {
    var ohms = vals.ohms || 220;
    var bands = L.resistorColorBands(ohms, c.params && c.params.tolPct);
    var bEl = document.getElementById('ms-bands');
    if (bEl && bands) bEl.innerHTML = '<div class="band-row">' + bands.map(function (b) { return '<span><span class="band" style="display:block;background:' + b.hex + '"></span><span class="band-lab">' + esc(b.name.split(' ')[0]) + '</span></span>'; }).join('') + '<b style="margin-left:8px">' + L.fmtOhms(ohms) + '</b></div>';
    var rEl = document.getElementById('ms-resistor');
    if (rEl && bands) rEl.innerHTML = bands.slice(0, 5).map(function (b, i) { return '<span style="position:absolute;left:' + (52 + i * 34) + 'px;top:0;width:16px;height:100%;background:' + b.hex + '"></span>'; }).join('');
    readout.textContent = L.fmtOhms(ohms) + ' · at 5 V → ' + (5 / ohms * 1000).toFixed(1) + ' mA · P = ' + (25 / ohms).toFixed(3) + ' W';
  } else if (beh === 'potentiometer') {
    var w = (vals.wiper != null ? vals.wiper : 50) / 100;
    var pot = document.getElementById('ms-pot'); if (pot) pot.setAttribute('transform', 'rotate(' + (-90 + w * 270) + ' 100 62)');
    readout.textContent = 'wiper at ' + Math.round(w * 100) + '% → ' + (5 * w).toFixed(2) + ' V (of 5 V) · ADC ≈ ' + Math.round(1023 * w);
  } else if (beh === 'ne555') {
    var r = L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5);
    readout.textContent = 'f = ' + r.fHz.toFixed(2) + ' Hz · duty ' + Math.round(r.duty * 100) + '% · T = ' + (r.periodS * 1000).toFixed(1) + ' ms';
  } else if (beh === 'ldr') {
    var ohms2 = L.ldrOhms(vals.lux || 300), vout = L.voltageDivider(5, ohms2, 10000);
    readout.textContent = vals.lux + ' lux → R ≈ ' + L.fmtOhms(Math.round(ohms2)) + ' → divider (10 kΩ) = ' + vout.toFixed(2) + ' V · ADC ≈ ' + L.voltageToAdc(vout, 10, 5);
  } else if (beh === 'sensor-motion') {
    readout.textContent = vals.motion > 0.5 ? 'MOTION — OUT = HIGH (3.3 V)' : 'no motion — OUT = LOW';
  } else if (beh === 'capacitor') {
    var cv = vals.chargeV || 3;
    readout.textContent = 'example 470 µF at ' + cv.toFixed(1) + ' V → E = ½CV² = ' + (L.capEnergy(470e-6, cv) * 1000).toFixed(2) + ' mJ · Q = 1.41 mC';
  } else if (beh === 'ws2812') {
    var hue = vals.hue || 200, br = (vals.brightness || 80) / 100;
    var col = 'hsl(' + hue + ',100%,' + (30 + br * 30) + '%)';
    var wEl = document.getElementById('ms-ws'); if (wEl) { wEl.style.background = col; wEl.style.boxShadow = '0 0 ' + (20 + br * 36) + 'px ' + col; }
    readout.textContent = 'GRB frame @800 kbps · hue ' + hue + '° · ' + Math.round(br * 100) + '% · ≈ ' + (1 + br * 59).toFixed(0) + ' mA at full white';
  } else if (beh === 'regulator') {
    var vin = vals.vin || 12, il = vals.loadA || 0.5;
    var vout = vin >= 7 ? 5 : Math.max(0, vin - 2);
    readout.textContent = 'Vin ' + vin.toFixed(1) + 'V → Vout ' + vout.toFixed(1) + 'V' + (vin < 7 ? ' (dropout!)' : '') + ' · dissipation ' + Math.max(0, (vin - vout) * il).toFixed(2) + ' W — use a heatsink above ~1 W';
  } else if (beh === 'sensor-analog' || beh === 'sensor-imu') {
    var parts = Object.keys(vals).map(function (k) { return k + '=' + (+vals[k]).toFixed(1); }).join(' · ');
    readout.textContent = parts || '—';
  } else {
    var parts2 = Object.keys(vals).map(function (k) { return k + '=' + (+vals[k]).toFixed(1); }).join(' · ');
    readout.textContent = parts2 || 'Add this part in the Studio to simulate it wired into a circuit.';
  }
}
function fmtCtlValue(ctl, v) {
  if (ctl.kind === 'logselect' || ctl.id === 'ohms') return L.fmtOhms(Math.round(v));
  if (ctl.id === 'cFarad') return L.fmtFarad(v);
  if (ctl.id === 'henry') return L.fmtHenry(v);
  if (ctl.unit === 'Ω') return L.fmtOhms(Math.round(v));
  return (+v).toFixed(Math.abs(ctl.step) < 1 ? 1 : 0) + (ctl.unit ? ' ' + ctl.unit : '');
}
var PRESET_BY_SLUG = {};
D.PRESETS.forEach(function (p) { p.build.forEach(function (b) { if (!PRESET_BY_SLUG[b.slug]) PRESET_BY_SLUG[b.slug] = p.id; }); });

function renderComponent(slug) {
  var c = bySlug.get(slug);
  if (!c) { document.getElementById('view').innerHTML = '<div class="view"><h2>Article not found</h2><p class="muted">No component with slug “' + esc(slug) + '”.</p><a class="btn" href="#/explore">Browse catalog</a></div>'; document.title = 'Not found | Schemarick'; return; }
  document.title = c.name + ' | Schemarick';
  var fam = c.generated && c.familySlug ? bySlug.get(c.familySlug) : c;
  var lead = (fam && fam.lead) || c.summary;
  var how = (fam && fam.how) || c.summary;
  var wiring = (fam && fam.wiringNote) || '';
  var hat = HATNOTES[c.slug] || (fam && HATNOTES[fam.slug]) || '';
  var specs = c.specs.length ? c.specs : (fam ? fam.specs : []);
  var related = D.CORE.filter(function (x) { return x.cat === c.cat && x.slug !== c.slug; }).slice(0, 6);
  var toc = [['overview', 'Overview'], ['pinout', 'Pinout'], ['specifications', 'Specifications'], ['wiring', 'Wiring'], ['simulation', 'Simulation'], ['datasheet', 'Datasheet & references']];
  var rating = c.core ? '★★★★★' : '★★★★☆';
  var variantNote = c.generated ? '<div class="callout blue"><b>Catalog variant.</b> This entry is one of ' + CATALOG.length.toLocaleString() + ' generated permutations of the <a href="#/c/' + esc(fam.slug) + '">' + esc(fam.name) + '</a> family — pins, behaviour and datasheet are inherited; value, tolerance, rating and package are specific to this variant (see infobox).</div>' : '';
  var preset = PRESET_BY_SLUG[c.slug] || (fam && PRESET_BY_SLUG[fam.slug]);
  document.getElementById('view').innerHTML =
    '<div class="view"><div class="crumb"><a href="#/">Home</a> › <a href="#/explore?cat=' + encodeURIComponent(c.cat) + '">' + esc(c.cat) + '</a> › <span>' + esc(c.name) + '</span></div>' +
    '<div class="article-grid">' +
    '<nav class="toc" aria-label="Table of contents"><h4>Contents</h4>' + toc.map(function (t, i) { return '<a href="javascript:void(0)" data-toc="' + t[0] + '">' + (i + 1) + ' ' + t[1] + '</a>'; }).join('') + '</nav>' +
    '<article class="article"><h1 tabindex="-1" id="art-h1">' + esc(c.name) + '</h1>' +
    (hat ? '<p class="hatnote">' + esc(hat) + '</p>' : '') +
    '<p class="lead">' + md(lead.split('\n')[0]) + '</p>' + variantNote +
    '<p>' + md(how) + '</p>' +
    '<h2 id="pinout">Pinout</h2><p>Hover or focus a pin to see its function. Voltage matters: a 5 V output wired into a 3.3 V-only input is the #1 beginner board-killer.</p>' +
    '<div class="pinout-wrap"><div class="glass pinout-card">' + pinoutSVG(c) + '<div class="pin-tip" id="pin-tip">Pinout diagram — hover / tab to a pin.</div></div></div>' +
    '<table class="pin-table" aria-label="Pin list"><thead><tr><th>Pin</th><th>Name</th><th>Type</th><th>Function</th></tr></thead><tbody>' +
    (c.pins || []).map(function (p) { return '<tr data-pinrow="' + esc(p.id) + '"><td>' + esc(p.id) + '</td><td>' + esc(p.name) + '</td><td><span class="chip" style="color:' + (PIN_COLORS[p.type] || '#888') + '">' + esc(p.type) + '</span></td><td>' + esc(p.desc) + '</td></tr>'; }).join('') +
    '</tbody></table>' +
    '<h2 id="specifications">Specifications</h2><table class="spec-table">' + specs.map(function (s) { return '<tr><td>' + esc(s[0]) + '</td><td>' + esc(s[1]) + '</td></tr>'; }).join('') + '</table>' +
    '<h2 id="wiring">Wiring</h2>' + (wiring ? '<p>' + md(wiring) + '</p>' : '') + '<ol>' + wiringStepsFor(c).map(function (s) { return '<li>' + md(s) + '</li>'; }).join('') + '</ol>' +
    '<div class="callout">⚡ In the Studio, wire colors follow net voltage — orange ≈ 5 V, blue ≈ 3.3 V, green = mid signal, <b>dashed red = floating / short</b>. Press <b>Run</b> and watch.' + (preset ? ' <a href="#/studio?preset=' + preset + '">Open the pre-wired ' + esc(c.name) + ' circuit →</a>' : ' <a href="#/studio?add=' + c.slug + '">Open in Studio →</a>') + '</div>' +
    '<h2 id="simulation">Simulation</h2>' + miniSimHTML(c) +
    '<h2 id="datasheet">Datasheet &amp; references</h2><div class="refs"><ol>' +
    '<li>Manufacturer datasheet: <a href="' + esc((c.datasheet || {}).url || '') + '" target="_blank" rel="noopener">' + esc((c.datasheet || {}).label || 'Datasheet search') + ' ↗</a> <sup class="cite"><a href="javascript:void(0)" class="cite-link">[1]</a></sup></li>' +
    '<li>Distributor datasheet library search for “' + esc(c.name) + '”: <a href="https://www.digikey.com/en/products/result?keywords=' + encodeURIComponent(c.name) + '" target="_blank" rel="noopener">DigiKey ↗</a> <sup class="cite"><a href="javascript:void(0)" class="cite-link">[2]</a></sup></li>' +
    '<li>Wokwi component model &amp; Tinkercad circuit references (studied for the Schemarick simulator patterns). <sup class="cite"><a href="javascript:void(0)" class="cite-link">[3]</a></sup></li>' +
    '</ol><p class="small muted">Always verify pinouts against the exact vendor revision before PCB layout — packages and clones differ.</p></div>' +
    '<div class="cat-foot"><span class="chip blue">' + esc(c.cat) + '</span>' + (c.core ? '<span class="chip green">Deep article ★</span>' : '<span class="chip">Generated variant</span>') + '<span class="chip">' + (c.pins || []).length + ' pins</span></div>' +
    '<div class="sec-head"><h2 style="font-size:17px">Related components</h2></div><div class="card-grid">' + related.map(tileHTML).join('') + '</div>' +
    '</article>' +
    '<aside class="glass infobox" aria-label="Infobox"><div class="ib-art">' + svgArt(c) + '</div><div class="ib-head"><h3>' + esc(c.name) + '</h3><div class="rating" aria-label="Community rating">' + rating + ' <span style="color:var(--text-3);font-size:12px">4.8</span></div></div>' +
    '<table>' + specs.slice(0, 7).map(function (s) { return '<tr><td>' + esc(s[0]) + '</td><td>' + esc(s[1]) + '</td></tr>'; }).join('') +
    '<tr><td>Supply / logic</td><td>' + esc(c.voltage || (fam && fam.voltage) || '—') + '</td></tr>' +
    '<tr><td>Category</td><td>' + esc(c.cat) + '</td></tr>' +
    (c.generated ? '<tr><td>Family</td><td><a href="#/c/' + esc(fam.slug) + '">' + esc(fam.name) + '</a></td></tr>' : '') +
    '</table><div class="ib-actions">' +
    '<a class="btn btn-primary" style="text-decoration:none;text-align:center" href="' + esc((c.datasheet || {}).url || '#') + '" target="_blank" rel="noopener">⬇ Datasheet PDF</a>' +
    (preset ? '<a class="btn btn-green" style="text-decoration:none;text-align:center" href="#/studio?preset=' + preset + '">▶ Run in Studio</a>' : '<a class="btn" style="text-decoration:none;text-align:center" href="#/studio?add=' + c.slug + '">Open in Studio</a>') +
    '</div></aside></div></div>';
  // TOC scroll-spy + clicks
  document.querySelectorAll('[data-toc]').forEach(function (a) {
    a.addEventListener('click', function () {
      var id = a.getAttribute('data-toc');
      var target = id === 'overview' ? document.getElementById('art-h1') : document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  var tocLinks = document.querySelectorAll('[data-toc]');
  var art = document.querySelector('.article');
  document.getElementById('main').addEventListener('scroll', function spy() {
    var pos = document.getElementById('main').scrollTop + 120, cur = 'overview';
    toc.forEach(function (t) { var el = document.getElementById(t[0]); if (el && el.offsetTop <= pos) cur = t[0]; });
    tocLinks.forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-toc') === cur); });
  });
  // pin hover
  var tip = document.getElementById('pin-tip');
  function showPin(id) {
    var p = (c.pins || []).find(function (x) { return x.id === id; }); if (!p || !tip) return;
    tip.innerHTML = '<b>Pin ' + esc(p.id) + ' — ' + esc(p.name) + '</b> · ' + esc(p.type) + '<br>' + esc(p.desc);
    document.querySelectorAll('.pin-hit').forEach(function (g) { g.classList.toggle('hl', g.getAttribute('data-pin') === id); });
    document.querySelectorAll('[data-pinrow]').forEach(function (r) { r.style.background = r.getAttribute('data-pinrow') === id ? 'rgba(10,132,255,.13)' : ''; });
  }
  document.querySelectorAll('.pin-hit').forEach(function (g) {
    g.addEventListener('mouseenter', function () { showPin(g.getAttribute('data-pin')); });
    g.addEventListener('focus', function () { showPin(g.getAttribute('data-pin')); });
  });
  document.querySelectorAll('.cite-link').forEach(function (a) { a.addEventListener('click', function () { document.getElementById('datasheet').scrollIntoView({ behavior: 'smooth' }); }); });
  // mini sim wiring
  var ms = document.getElementById('mini-sim');
  if (ms) {
    ms.querySelectorAll('input[type=range]').forEach(function (inp) {
      var ctl = inp.id === 'ms-vs' ? null : (c.sim.controls || []).find(function (x) { return 'ms-' + x.id === inp.id; });
      if (ctl && ctl.kind === 'logselect') { inp.min = 0; inp.max = 1000; inp.step = 1; inp.value = 500; }
      inp.addEventListener('input', function () { miniSimUpdate(c); });
    });
    miniSimUpdate(c);
  }
  var h1 = document.getElementById('art-h1'); if (h1) h1.focus({ preventScroll: true });
}

/* ---------------- Circuit Studio ---------------- */
var studio = null;
function compDef(slug) {
  var c = bySlug.get(slug); if (!c) return null;
  return { c: c, w: (c.sim && c.sim.w) || 140, h: (c.sim && c.sim.h) || 90, pins: c.pins || [] };
}
function pinPosOf(inst, pinId) {
  var def = compDef(inst.slug);
  var pin = def.pins.find(function (p) { return p.id === pinId; });
  if (pin && pin.pos) return [inst.x + pin.pos[0], inst.y + pin.pos[1]];
  var idx = Math.max(0, def.pins.findIndex(function (p) { return p.id === pinId; }));
  var leftCount = Math.ceil(def.pins.length / 2);
  if (idx < leftCount) return [inst.x, inst.y + (idx + 1) * def.h / (leftCount + 1)];
  var r = idx - leftCount;
  return [inst.x + def.w, inst.y + (r + 1) * def.h / (def.pins.length - leftCount + 1)];
}
function instById(id) { return studio.instances.find(function (i) { return i.id === id; }); }
function newInstance(slug, x, y, params, k) {
  var def = compDef(slug);
  studio.counter = (studio.counter || 0) + 1;
  var p = {};
  var base = JSON.parse(JSON.stringify((def.c.sim && def.c.sim.params) || {}));
  Object.keys(base).forEach(function (key) { p[key] = base[key]; });
  (def.c.sim.controls || []).forEach(function (ctl) { if (p[ctl.id] == null) p[ctl.id] = ctl.def; });
  if (params) Object.keys(params).forEach(function (key) { p[key] = params[key]; });
  if (def.c.params) Object.keys(def.c.params).forEach(function (key) { if (p[key] == null) p[key] = def.c.params[key]; });
  var inst = { id: 'i' + studio.counter, k: k || ('part' + studio.counter), slug: slug, x: x, y: y, params: p, state: {} };
  studio.instances.push(inst);
  return inst;
}
function loadPreset(preset) {
  studio.instances = []; studio.wires = []; studio.selected = null; studio.pendingPin = null;
  studio.serial = []; studio.plot = []; studio.simMs = 0; studio.running = false;
  var idmap = {};
  preset.build.forEach(function (b) { var inst = newInstance(b.slug, b.x, b.y, b.params, b.k); idmap[b.k] = inst.id; });
  preset.wires.forEach(function (w) {
    if (!w || w.length < 4) return;
    if (idmap[w[0]] && idmap[w[2]]) studio.wires.push({ a: { inst: idmap[w[0]], pin: w[1] }, b: { inst: idmap[w[2]], pin: w[3] } });
  });
  studio.code = preset.code; studio.codeTitle = 'main.ino — ' + preset.title; studio.presetId = preset.id;
}
function manhattan(x1, y1, x2, y2) {
  var mx = Math.round((x1 + x2) / 2 / 10) * 10;
  return 'M ' + x1 + ' ' + y1 + ' H ' + mx + ' V ' + y2 + ' H ' + x2;
}
function wireColor(volts, isShort) {
  if (isShort) return '#FF453A';
  if (volts == null) return '#FF6961';
  if (volts === 0) return '#8A8F98';
  if (volts >= 4.2) return '#FF9F0A';
  if (volts >= 2.8) return '#409CFF';
  if (volts > 0.3) return '#30D158';
  return '#A7ADB8';
}
function buildNets() {
  var parent = new Map();
  function find(x) { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }
  function ensure(x) { if (!parent.has(x)) parent.set(x, x); }
  studio.instances.forEach(function (inst) { compDef(inst.slug).pins.forEach(function (p) { ensure(inst.id + ':' + p.id); }); });
  studio.wires.forEach(function (w) { ensure(w.a.inst + ':' + w.a.pin); ensure(w.b.inst + ':' + w.b.pin); parent.set(find(w.a.inst + ':' + w.a.pin), find(w.b.inst + ':' + w.b.pin)); });
  var nets = new Map();
  parent.forEach(function (v, key) {
    var r = find(key);
    if (!nets.has(r)) nets.set(r, []);
    nets.get(r).push(key);
  });
  var netIndex = new Map(); var list = [];
  nets.forEach(function (pins, root) { netIndex.set(root, list.length); list.push({ pins: pins, volts: null }); });
  function netOf(instId, pin) { var k = instId + ':' + pin; if (!parent.has(k)) return -1; return netIndex.get(find(k)); }
  return { list: list, netOf: netOf };
}
function solvePass(fixedByNet) {
  var nets = studio._nets; var n = nets.list.length;
  var fixed = new Map();
  Object.keys(fixedByNet).forEach(function (k) { fixed.set(+k, fixedByNet[k]); });
  var edges = [];
  studio.instances.forEach(function (inst) {
    var def = compDef(inst.slug), beh = def.c.sim && def.c.sim.behavior;
    function E(pinA, pinB, ohms) { var a = nets.netOf(inst.id, pinA), b = nets.netOf(inst.id, pinB); if (a >= 0 && b >= 0 && a !== b && ohms > 0) edges.push({ a: a, b: b, ohms: ohms }); }
    if (beh === 'resistor') E(def.pins[0] && def.pins[0].id, def.pins[1] && def.pins[1].id, Math.max(1, inst.params.ohms || 220));
    else if (beh === 'potentiometer') { var tot = inst.params.totalOhms || 10000, w = (inst.params.wiper || 50) / 100; E('1', '2', Math.max(1, (1 - w) * tot)); E('2', '3', Math.max(1, w * tot)); }
    else if (beh === 'ldr') E('1', '2', L.clamp(L.ldrOhms(inst.params.lux || 300), 50, 1e7));
    else if (beh === 'led') E('A', 'K', 240);
    else if (beh === 'button') { var closed = inst.params.pressed > 0.5; E('A1', 'B1', closed ? 1 : 1e7); E('A2', 'B2', closed ? 1 : 1e7); }
    else if (beh === 'diode') E('A', 'K', 120);
  });
  var sol = L.solveNodal(n, edges, fixed);
  nets.list.forEach(function (net, i) { net.volts = sol.volts[i]; });
  return sol;
}
function pinHasFixedConflict(netsData) {
  var shortNets = [];
  netsData.list.forEach(function (net) {
    var hasRail = false, hasGnd = false;
    net.pins.forEach(function (key) {
      var parts = key.split(':'); var inst = instById(parts[0]); if (!inst) return;
      var def = compDef(inst.slug); var pinId = parts.slice(1).join(':');
      var pin = def.pins.find(function (p) { return p.id === pinId; });
      if (!pin) return;
      if (pin.type === 'power' && (pinId === '5V' || pinId === '3V3' || pinId === 'VBUS')) hasRail = true;
      if (pin.type === 'power' && pinId === '+' && def.c.sim.behavior === 'battery') hasRail = true;
      if (pin.type === 'power' && pinId === 'GND' || pinId === 'GND2' || pinId === '-') hasGnd = true;
    });
    if (hasRail && hasGnd) shortNets.push(net);
  });
  return shortNets;
}
function tickStudio() {
  if (!studio) return;
  studio.simMs += 100;
  var nets = buildNets(); studio._nets = nets;
  var isShort = pinHasFixedConflict(nets).length > 0;
  studio.short = isShort;
  // ---- fixed rails (pass 1)
  var fixed = {};
  function setFixed(instId, pin, v) { var ni = nets.netOf(instId, pin); if (ni >= 0) fixed[ni] = v; }
  studio.instances.forEach(function (inst) {
    var beh = compDef(inst.slug).c.sim.behavior;
    var rail = inst.params.rail || (inst.slug === 'esp32-devkit' || inst.slug === 'nodemcu-esp8266' || inst.slug === 'pi-pico' || inst.slug === 'stm32-bluepill' ? 3.3 : 5);
    if (beh === 'controller') {
      if (inst.slug === 'esp32-devkit') setFixed(inst.id, '3V3', 3.3);
      else if (inst.slug === 'nodemcu-esp8266') setFixed(inst.id, '3V3', 3.3);
      else if (inst.slug === 'pi-pico') setFixed(inst.id, '3V3', 3.3);
      else setFixed(inst.id, '5V', 5);
      setFixed(inst.id, 'GND', 0); setFixed(inst.id, 'GND2', 0);
      inst._rail = rail;
    }
    if (beh === 'battery') { var pct = L.clamp(inst.params.chargePct || 80, 0, 100); setFixed(inst.id, '+', 3.0 + pct / 100 * 1.2); setFixed(inst.id, '-', 0); }
    if (beh === 'sensor-motion') { var mv = (inst.params.motion || 0) > 0.5 ? 3.3 : 0; setFixed(inst.id, 'OUT', mv); }
    if (beh === 'sensor-analog') {
      var vccNi = nets.netOf(inst.id, 'VCC'); var railV = vccNi >= 0 && fixed[vccNi] != null ? fixed[vccNi] : (fixed[vccNi] || 5);
      var ao = 0;
      if (inst.slug === 'soil-capacitive') ao = railV * (1 - (inst.params.moisturePct || 42) / 100) * 0.9;
      else ao = railV * L.clamp((inst.params.gasPpm || 300) / 10000, 0, 1);
      setFixed(inst.id, 'AO', ao);
    }
  });
  solvePass(isShort ? {} : fixed);
  if (isShort) { studio.warnings = ['⚠ Short circuit: a supply rail is wired directly to GND. Simulation halted — separate the red and black nets.']; paintStudioDynamic(); return; }
  // ---- controllers / smart sources (pass 2 fixed)
  var fixed2 = Object.assign({}, fixed);
  function setFixed2(instId, pin, v) { var ni = nets.netOf(instId, pin); if (ni >= 0) fixed2[ni] = v; }
  function netVolts(instId, pin) { var ni = nets.netOf(instId, pin); return ni >= 0 ? nets.list[ni].volts : null; }
  function findByBehavior(beh) { return studio.instances.filter(function (i) { return compDef(i.slug).c.sim.behavior === beh; }); }
  studio.instances.forEach(function (inst) {
    var beh = compDef(inst.slug).c.sim.behavior;
    var rail = inst._rail || 5;
    if (beh === 'controller') {
      var mode = inst.params.mode || 'blink'; var t = studio.simMs;
      var a0v = netVolts(inst.id, inst.slug === 'esp32-devkit' ? 'GPIO32' : 'A0');
      inst.state.a0v = a0v;
      if (mode === 'blink') { var on = (t % 1000) < 500; setFixed2(inst.id, 'D9', on ? rail : 0); setFixed2(inst.id, 'D13', on ? rail : 0); }
      else if (mode === 'traffic') {
        var cyc = t % 4700; var pinsOn = cyc < 2000 ? ['D11'] : cyc < 2700 ? ['D10'] : ['D9'];
        ['D9', 'D10', 'D11'].forEach(function (p) { setFixed2(inst.id, p, pinsOn.indexOf(p) >= 0 ? rail : 0); });
      } else if (mode === 'servoFollow') {
        var deg = a0v == null ? 90 : L.mapRange(L.clamp(a0v, 0, rail), 0, rail, 0, 180);
        setFixed2(inst.id, 'D9', rail * deg / 180);
        inst.state.deg = deg;
        if (t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V') + ' → servo ' + Math.round(deg) + '°');
      } else if (mode === 'sensorLog') {
        var sensors = studio.instances.filter(function (i) { var b = compDef(i.slug).c.sim.behavior; return b === 'sensor-env'; });
        sensors.forEach(function (sen) {
          var p = sen.params;
          if (t % 2000 === 0) logSerial((+p.tempC).toFixed(1) + ' C  ' + Math.round(p.humidity) + ' %RH' + (p.pressureHPa ? '  ' + (+p.pressureHPa).toFixed(1) + ' hPa' : ''));
          // OLED mirror: powered + SDA/SCL nets shared with controller
          findByBehavior('oled').forEach(function (oled) {
            var sdaShared = nets.netOf(oled.id, 'SDA') === nets.netOf(inst.id, 'A4') && nets.netOf(oled.id, 'SDA') >= 0;
            var sclShared = nets.netOf(oled.id, 'SCL') === nets.netOf(inst.id, 'A5') && nets.netOf(oled.id, 'SCL') >= 0;
            oled.state.lines = (sdaShared && sclShared) ? [(+p.tempC).toFixed(1) + '°C  ' + Math.round(p.humidity) + '%RH', p.pressureHPa ? (+p.pressureHPa).toFixed(0) + ' hPa · alt ' + Math.round(44330 * (1 - Math.pow(p.pressureHPa / 1013.25, 0.1903))) + 'm' : 'DHT22 · I2C OK'] : ['NO I2C'];
          });
        });
        if (!sensors.length && t % 2000 === 0) logSerial('(no env sensor found — add DHT22/BME280)');
      } else if (mode === 'ultrasonic') {
        var sonar = studio.instances.filter(function (i) { return i.slug === 'hc-sr04'; })[0];
        var cm = sonar ? (sonar.params.distanceCm || 85) : 999;
        setFixed2(inst.id, 'D5', cm > 100 ? rail : 0);
        setFixed2(inst.id, 'D6', cm <= 100 && cm > 50 ? rail : 0);
        setFixed2(inst.id, 'D7', cm <= 50 ? rail : 0);
        var beepRate = cm > 100 ? 0 : cm > 50 ? 600 : 200;
        setFixed2(inst.id, 'D9', beepRate ? ((t % (beepRate * 2)) < beepRate ? rail : 0) : 0);
        if (sonar) sonar.state.cm = cm;
        if (t % 500 === 0) logSerial('distance ' + Math.round(cm) + ' cm → ' + (cm > 100 ? 'GREEN clear' : cm > 50 ? 'YELLOW slow-beep' : '🔴 RED fast-beep'));
      } else if (mode === 'ldrDimmer') {
        var duty = a0v == null ? 0 : 1 - L.clamp(a0v / rail, 0, 1);
        setFixed2(inst.id, 'D9', rail * duty);
        if (t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V') + ' → PWM duty ' + Math.round(duty * 100) + '%');
      } else if (mode === 'burglar') {
        var d2v = netVolts(inst.id, 'D2');
        var alarm = d2v != null && d2v > 1.5;
        setFixed2(inst.id, 'D9', alarm ? rail : 0);
        setFixed2(inst.id, 'D8', alarm ? rail : 0);
        if (inst.state._alarm !== alarm) { inst.state._alarm = alarm; logSerial(alarm ? '⚠ PIR MOTION — alarm sounding' : 'PIR clear — alarm off'); }
      } else if (mode === 'analogLog') {
        if (t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V (' + L.voltageToAdc(a0v, 10, rail) + ')'));
      }
    }
    if (beh === 'ne555') {
      var vccNi2 = nets.netOf(inst.id, '8'); var vcc = vccNi2 >= 0 ? (nets.list[vccNi2].volts || 5) : 5;
      var calc = L.ic555Astable(inst.params.raOhms || 1000, inst.params.rbOhms || 47000, inst.params.cFarad || 1e-5);
      inst.state.freq = calc.fHz; inst.state.duty = calc.duty;
      var phase = studio.simMs / 1000 % calc.periodS;
      setFixed2(inst.id, '3', phase < calc.tHigh ? vcc : 0);
    }
    if (inst.slug === 'lm7805') {
      var inV = netVolts(inst.id, '1');
      setFixed2(inst.id, 'OUT', inV == null ? null : (inV >= 7 ? 5 : Math.max(0, inV - 2)));
    }
  });
  // remove null fixed (floating regulator out)
  Object.keys(fixed2).forEach(function (k) { if (fixed2[k] == null) delete fixed2[k]; });
  solvePass(fixed2);
  // ---- actuators from pass-2 voltages
  studio.instances.forEach(function (inst) {
    var beh = compDef(inst.slug).c.sim.behavior;
    function V(pin) { return netVolts(inst.id, pin); }
    if (beh === 'led') {
      var va = V('A'), vk = V('K'); var vf = (inst.params && inst.params.vf) || compDef(inst.slug).c.vf || 2.0;
      if (va != null && vk != null && va - vk > vf * 0.75) inst.state.brightness = L.clamp((va - vk) / (vf + 1.6), 0, 1);
      else inst.state.brightness = 0;
      inst.state.va = va; inst.state.vk = vk;
    } else if (beh === 'servo') {
      var vs = V('SIG');
      if (vs != null) { var target = L.mapRange(L.clamp(vs / 5, 0, 1), 0, 1, 0, 180); inst.state.angle = (inst.state.angle == null ? target : inst.state.angle + L.clamp(target - inst.state.angle, -24, 24)); inst.params.targetDeg = target; }
      if (inst.state.angle == null) inst.state.angle = inst.params.targetDeg || 90;
    } else if (beh === 'buzzer') {
      var pinV = V('VCC'); inst.state.on = pinV != null && pinV > 2.2;
    } else if (beh === 'oled') {
      if (!inst.state.lines) { /* set by sensorLog; else if directly powered */ var pwr = V('VCC'); inst.state.lines = pwr != null && pwr > 2 ? ['I2C ready', 'waiting for sensor…'] : ['NO POWER']; }
    } else if (beh === 'relay') {
      var inv = V('IN'); var vcc = V('VCC');
      inst.state.on = vcc != null && vcc > 2 && inv != null && inv < 1.2;
    } else if (beh === 'motor-load') {
      inst.state.rpm = (inst.state.rpm || 0) * 0.9 + (inst.params.drivePct || 0) * 60 * 0.1;
      inst.state.rot = ((inst.state.rot || 0) + inst.state.rpm * 0.36) % 360;
    } else if (beh === 'stepper') {
      inst.state.rot = ((inst.state.rot || 0) + (inst.params.stepRate || 0) * 0.1 * 0.088) % 360;
    } else if (beh === 'sensor-distance') {
      inst.state.cm = inst.params.distanceCm;
    }
  });
  // plot first controller A0
  var ctrl = studio.instances.filter(function (i) { return compDef(i.slug).c.sim.behavior === 'controller'; })[0];
  if (ctrl && ctrl.state.a0v != null) { studio.plot.push(ctrl.state.a0v); if (studio.plot.length > 140) studio.plot.shift(); }
  studio.warnings = [];
  paintStudioDynamic();
}
function logSerial(line) {
  if (!studio) return;
  var t = (studio.simMs / 1000).toFixed(1) + 's';
  studio.serial.push('[' + t + '] ' + line);
  if (studio.serial.length > 300) studio.serial.shift();
  var el = document.getElementById('serial-view');
  if (el) { el.textContent = studio.serial.join('\n'); if (studio.autoscroll !== false) el.scrollTop = el.scrollHeight - 0; var pre = document.getElementById('serial-pre'); if (pre) pre.scrollTop = pre.scrollHeight; }
}
var CODE_BY_MODE = {
  blink: 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED, HIGH); delay(500);\n  digitalWrite(LED, LOW);  delay(500);\n}',
  traffic: 'int pins[] = {11, 10, 9}; // G Y R\nvoid setup(){ for(int i=0;i<3;i++) pinMode(pins[i],OUTPUT); }\nvoid loop(){\n  digitalWrite(11,HIGH); delay(2000); digitalWrite(11,LOW);\n  digitalWrite(10,HIGH); delay(700);  digitalWrite(10,LOW);\n  digitalWrite(9,HIGH);  delay(2000); digitalWrite(9,LOW);\n}',
  servoFollow: '#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); Serial.begin(9600); }\nvoid loop(){\n  int deg = map(analogRead(A0),0,1023,0,180);\n  s.write(deg); Serial.println(deg); delay(50);\n}',
  sensorLog: 'DHT dht(2, DHT22);\nvoid setup(){ Serial.begin(9600); dht.begin(); }\nvoid loop(){\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  Serial.print(t); Serial.print(" C  "); Serial.println(h);\n  delay(2000);\n}',
  ultrasonic: 'long cm = pulseIn(8, HIGH) * 0.0343 / 2;\n// D5 green >100 · D6 yellow 50–100 · D7 red <50\nSerial.println(cm); delay(200);',
  ldrDimmer: 'int raw = analogRead(A0);\nint pwm = map(raw, 0, 1023, 255, 0);\nanalogWrite(9, pwm);\nSerial.println(raw); delay(100);',
  burglar: 'if (digitalRead(2) == HIGH) { tone(9, 2000); digitalWrite(8,HIGH); }\nelse { noTone(9); digitalWrite(8,LOW); }\ndelay(100);',
  analogLog: 'void setup(){ Serial.begin(9600); }\nvoid loop(){\n  int raw = analogRead(A0);\n  Serial.println(raw); delay(500);\n}'
};
function studioSVG() {
  var defs = '<defs><radialGradient id="glowRed"><stop offset="0%" stop-color="#ff453a" stop-opacity=".9"/><stop offset="100%" stop-color="#ff453a" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="glowGreen"><stop offset="0%" stop-color="#30d158" stop-opacity=".9"/><stop offset="100%" stop-color="#30d158" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="glowBlue"><stop offset="0%" stop-color="#0a84ff" stop-opacity=".9"/><stop offset="100%" stop-color="#0a84ff" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="glowAmber"><stop offset="0%" stop-color="#ff9f0a" stop-opacity=".9"/><stop offset="100%" stop-color="#ff9f0a" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="glowPurple"><stop offset="0%" stop-color="#bf5af2" stop-opacity=".9"/><stop offset="100%" stop-color="#bf5af2" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="glowWhite"><stop offset="0%" stop-color="#ffffff" stop-opacity=".9"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>';
  var s = defs + '<g id="wires-layer"></g><g id="comps-layer"></g>';
  return s;
}
function compVisual(inst) {
  var def = compDef(inst.slug), c = def.c, beh = c.sim.behavior;
  var col = catIcon(c.cat)[1];
  var sel = studio.selected === inst.id ? ' selected' : '';
  var body = '<rect class="body-rect" x="0" y="0" width="' + def.w + '" height="' + def.h + '" rx="10" fill="var(--surface-2)" stroke="var(--stroke-strong)" stroke-width="1.5"/>';
  var inner = '';
  if (beh === 'led') {
    var lc = c.colorHex || '#ff453a';
    var grad = lc === '#30d158' ? 'glowGreen' : lc === '#0a84ff' ? 'glowBlue' : lc === '#ff9f0a' ? 'glowAmber' : lc === '#bf5af2' ? 'glowPurple' : lc === '#f5f6f8' ? 'glowWhite' : 'glowRed';
    inner = '<circle data-led-halo fill="url(#' + grad + ')" cx="' + def.w / 2 + '" cy="' + (def.h / 2 - 6) + '" r="34" opacity="0"/>' +
      '<circle data-led-body cx="' + def.w / 2 + '" cy="' + (def.h / 2 - 6) + '" r="15" fill="' + lc + '" opacity="0.3"/>' +
      '<text data-led-label x="' + def.w / 2 + '" y="' + (def.h - 6) + '" text-anchor="middle" fill="var(--text-3)" font-size="10">LED</text>';
  } else if (beh === 'servo') {
    inner = '<circle cx="' + def.w / 2 + '" cy="' + def.h / 2 + '" r="11" fill="#D8DEE8"/><g data-servo-horn transform="rotate(0 ' + def.w / 2 + ' ' + def.h / 2 + ')"><rect x="' + (def.w / 2 - 5) + '" y="' + (def.h / 2 - 34) + '" width="10" height="38" rx="4" fill="#F2F4F8"/></g>' +
      '<text data-servo-label x="' + def.w / 2 + '" y="' + (def.h - 6) + '" text-anchor="middle" fill="var(--text-2)" font-size="10">90°</text>';
  } else if (beh === 'oled') {
    inner = '<rect x="10" y="10" width="' + (def.w - 20) + '" height="' + (def.h - 34) + '" rx="5" fill="#05080F"/>' +
      '<text data-oled-1 x="16" y="30" fill="#7DD3FF" font-family="monospace" font-size="11">—</text><text data-oled-2 x="16" y="48" fill="#7DD3FF" font-family="monospace" font-size="10" opacity="0.8">—</text>' +
      '<text x="' + def.w / 2 + '" y="' + (def.h - 6) + '" text-anchor="middle" fill="var(--text-3)" font-size="10">SSD1306 · 0x3C</text>';
  } else if (beh === 'lcd') {
    inner = '<rect x="10" y="12" width="' + (def.w - 20) + '" height="' + (def.h - 36) + '" rx="5" fill="#9BC53D"/><text data-lcd-1 x="16" y="38" fill="#1A2A05" font-family="monospace" font-size="12">Schemarick</text><text data-lcd-2 x="16" y="56" fill="#1A2A05" font-family="monospace" font-size="12">16×2 · 0x27</text>';
  } else if (beh === 'resistor') {
    var bands = L.resistorColorBands(inst.params.ohms || 220, inst.params.tolPct || 5);
    inner = '<rect x="14" y="' + (def.h / 2 - 11) + '" width="' + (def.w - 28) + '" height="22" rx="11" fill="#C9A227"/>';
    if (bands) bands.slice(0, 5).forEach(function (b, i) { inner += '<rect x="' + (34 + i * (def.w - 80) / 4) + '" y="' + (def.h / 2 - 11) + '" width="9" height="22" fill="' + b.hex + '"/>'; });
    inner += '<text data-val-label x="' + def.w / 2 + '" y="' + (def.h - 8) + '" text-anchor="middle" fill="var(--text-2)" font-size="11">' + L.fmtOhms(inst.params.ohms || 220) + '</text>';
  } else if (beh === 'potentiometer') {
    inner = '<circle cx="' + def.w / 2 + '" cy="' + (def.h / 2 - 4) + '" r="24" fill="none" stroke="var(--surface-3)" stroke-width="7"/><g data-pot-arm><line x1="' + def.w / 2 + '" y1="' + (def.h / 2 - 4) + '" x2="' + def.w / 2 + '" y2="' + (def.h / 2 - 24) + '" stroke="#FF9F0A" stroke-width="5" stroke-linecap="round"/></g>' +
      '<text x="' + def.w / 2 + '" y="' + (def.h - 6) + '" text-anchor="middle" fill="var(--text-2)" font-size="10">POT 10k</text>';
  } else if (beh === 'sensor-env') {
    inner = '<text data-env-label x="' + def.w / 2 + '" y="' + (def.h / 2 + 4) + '" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="12">—</text><text x="' + def.w / 2 + '" y="' + (def.h - 8) + '" text-anchor="middle" fill="var(--text-3)" font-size="10">' + esc(c.name.split(' ')[0]) + '</text>';
  } else if (beh === 'sensor-distance') {
    inner = '<path d="M14 ' + (def.h / 2) + ' Q ' + def.w / 2 + ' ' + (def.h / 2 - 26) + ' ' + (def.w - 14) + ' ' + (def.h / 2) + '" stroke="#64D2FF" stroke-width="3" fill="none" stroke-dasharray="5 5"/>' +
      '<text data-dist-label x="' + def.w / 2 + '" y="' + (def.h - 8) + '" text-anchor="middle" fill="var(--text-2)" font-size="11">85 cm</text>';
  } else if (beh === 'buzzer') {
    inner = '<circle cx="' + def.w / 2 + '" cy="' + def.h / 2 + '" r="17" fill="#26262B" stroke="#3A3A42"/><circle cx="' + def.w / 2 + '" cy="' + def.h / 2 + '" r="9" fill="#3A3A42"/>' +
      '<text data-buzz-label x="' + def.w / 2 + '" y="' + (def.h - 8) + '" text-anchor="middle" fill="var(--text-3)" font-size="10">BUZZER</text>';
  } else if (beh === 'motor-load') {
    inner = '<circle cx="' + def.w / 2 + '" cy="' + def.h / 2 + '" r="20" fill="#3A3A42"/><g data-motor-rot><line x1="' + (def.w / 2 - 16) + '" y1="' + def.h / 2 + '" x2="' + (def.w / 2 + 16) + '" y2="' + def.h / 2 + '" stroke="#C7CDD6" stroke-width="4"/></g>';
  } else {
    inner = '<text x="' + def.w / 2 + '" y="' + (def.h / 2 - 2) + '" text-anchor="middle" fill="var(--text-1)" font-size="12" font-weight="bold">' + esc(c.name.slice(0, 22)) + '</text>' +
      '<text data-state-label x="' + def.w / 2 + '" y="' + (def.h / 2 + 15) + '" text-anchor="middle" fill="var(--text-3)" font-size="10"></text>';
  }
  var pinsHtml = def.pins.map(function (p) {
    var xy = pinPosOf({ slug: inst.slug, x: 0, y: 0 }, p.id);
    var pend = studio.pendingPin && studio.pendingPin.inst === inst.id && studio.pendingPin.pin === p.id ? ' pending' : '';
    return '<g class="pin' + pend + '" data-pin-inst="' + inst.id + '" data-pin-id="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Pin ' + esc(p.name) + '"><circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="6" fill="' + (PIN_COLORS[p.type] || '#888') + '" stroke="#0b0d10" stroke-width="1.5"/><text x="' + xy[0] + '" y="' + (xy[1] - 9) + '" text-anchor="middle" fill="var(--text-2)" font-size="9" font-weight="bold">' + esc(p.id) + '</text></g>';
  }).join('');
  return '<g class="comp-body' + sel + '" data-inst="' + inst.id + '" transform="translate(' + inst.x + ' ' + inst.y + ')" tabindex="0" role="button" aria-label="' + esc(c.name) + '">' + body + inner + pinsHtml + '</g>';
}
function paintWires() {
  var layer = document.getElementById('wires-layer'); if (!layer) return;
  var nets = studio._nets;
  var html = studio.wires.map(function (w, wi) {
    var a = instById(w.a.inst), b = instById(w.b.inst); if (!a || !b) return '';
    var pa = pinPosOf(a, w.a.pin), pb = pinPosOf(b, w.b.pin);
    var ni = nets ? nets.netOf(w.a.inst, w.a.pin) : -1;
    var volts = ni >= 0 && nets.list[ni] ? nets.list[ni].volts : null;
    var col = wireColor(volts, studio.short);
    var selCls = studio.selWire === wi ? ' sel' : '';
    var d = manhattan(pa[0], pa[1], pb[0], pb[1]);
    var flow = (volts != null && volts > 0.3) ? '<path class="wire-flow" d="' + d + '"/>' : '';
    var dash = volts == null ? ' stroke-dasharray="6 5"' : '';
    return '<path class="wire' + selCls + '" data-wire="' + wi + '" d="' + d + '" stroke="' + col + '"' + dash + '/>' + flow;
  }).join('');
  if (studio.pendingPin) {
    var inst = instById(studio.pendingPin.inst);
    if (inst && studio.mouseXY) {
      var p0 = pinPosOf(inst, studio.pendingPin.pin);
      html += '<path d="' + manhattan(p0[0], p0[1], studio.mouseXY[0], studio.mouseXY[1]) + '" stroke="#fff" stroke-width="2.5" fill="none" stroke-dasharray="4 4"/>';
    }
  }
  layer.innerHTML = html;
}
function paintStudioDynamic() {
  var svg = document.getElementById('studio-svg'); if (!svg) return;
  var comps = document.getElementById('comps-layer'); if (!comps) return;
  comps.innerHTML = studio.instances.map(compVisual).join('');
  paintWires();
  // warnings
  var wb = document.getElementById('warn-bar');
  if (wb) { if (studio.warnings && studio.warnings.length) { wb.textContent = studio.warnings.join(' '); wb.classList.add('show'); } else wb.classList.remove('show'); }
  // inspector pin voltages (if visible)
  paintInspectorPins();
  // plotter
  var pc = document.getElementById('plot-canvas');
  if (pc && studio.dockTab === 'plot') drawPlot(pc);
  var st = document.getElementById('sim-clock'); if (st) st.textContent = 't = ' + (studio.simMs / 1000).toFixed(1) + ' s' + (studio.short ? ' · SHORT!' : '');
}
function drawPlot(pc) {
  var ctx = pc.getContext('2d'); var W = pc.width, H = pc.height;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(128,128,128,.25)'; ctx.lineWidth = 1;
  for (var i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 5); ctx.lineTo(W, H * i / 5); ctx.stroke(); }
  if (!studio.plot.length) { ctx.fillStyle = '#888'; ctx.font = '12px sans-serif'; ctx.fillText('No signal yet — run a circuit with an analog input (A0).', 12, 26); return; }
  ctx.strokeStyle = '#30D158'; ctx.lineWidth = 2; ctx.beginPath();
  studio.plot.forEach(function (v, i) {
    var x = i / 139 * W, y = H - 8 - (Math.max(0, v) / 5.2) * (H - 20);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  var last = studio.plot[studio.plot.length - 1];
  ctx.fillStyle = '#7DD3FF'; ctx.font = '12px monospace';
  ctx.fillText('A0 = ' + last.toFixed(2) + ' V', 10, 16);
}
function paintInspectorPins() {
  var el = document.getElementById('insp-pins'); if (!el || !studio._nets) return;
  var inst = instById(studio.selected); if (!inst) { el.innerHTML = ''; return; }
  var def = compDef(inst.slug);
  el.innerHTML = def.pins.map(function (p) {
    var ni = studio._nets.netOf(inst.id, p.id);
    var v = ni >= 0 ? studio._nets.list[ni].volts : null;
    return '<div class="insp-pin"><span><b>' + esc(p.id) + '</b> ' + esc(p.name) + '</span><span class="mono" style="color:' + wireColor(v, false) + '">' + (v == null ? 'float' : v.toFixed(2) + ' V') + '</span></div>';
  }).join('');
}
function codeHTML(code) {
  var e = esc(code);
  e = e.replace(/(\/\/[^\n]*)/g, '<span class="cm">$1</span>');
  e = e.replace(/\b(void|int|long|float|const|if|else|for|return|include)\b/g, '<span class="kw">$1</span>');
  e = e.replace(/(#[a-z]+)/g, '<span class="kw">$1</span>');
  e = e.replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="num">$1</span>');
  e = e.replace(/(&quot;[^&]*?&quot;)/g, '<span class="str">$1</span>');
  return e;
}
function renderStudio(params) {
  if (!studio) {
    studio = { instances: [], wires: [], selected: null, pendingPin: null, running: false, simMs: 0, serial: [], plot: [], dockTab: 'serial', counter: 0, autoscroll: true, timer: null, code: '', codeTitle: '', warnings: [], presetId: '' };
  }
  var wantPreset = params && params.preset ? D.PRESETS.find(function (p) { return p.id === params.preset; }) : null;
  var wantAdd = params && params.add ? bySlug.get(params.add) : null;
  var wantImport = params && params.s ? null : null;
  if (params && params.s) {
    try {
      var json = decodeURIComponent(escape(atob(params.s.replace(/-/g, '+').replace(/_/g, '/'))));
      var data = JSON.parse(json);
      studio.instances = []; studio.wires = []; studio.counter = 0;
      (data.instances || []).forEach(function (it) { var inst = newInstance(it.slug, it.x, it.y, it.params); inst.k = it.k; });
      var byK = {}; studio.instances.forEach(function (i) { byK[i.k] = i.id; });
      (data.wires || []).forEach(function (w) { if (byK[w.a.k] && byK[w.b.k]) studio.wires.push({ a: { inst: byK[w.a.k], pin: w.a.pin }, b: { inst: byK[w.b.k], pin: w.b.pin } }); });
      studio.code = data.code || CODE_BY_MODE.blink; studio.codeTitle = 'main.ino — shared circuit';
      toast('Shared circuit loaded.');
    } catch (e) { toast('Could not decode shared circuit link.'); }
  } else if (wantPreset) loadPreset(wantPreset);
  else if (wantAdd) {
    loadPreset(D.PRESETS[0]);
    var slug = wantAdd.core ? wantAdd.slug : (wantAdd.familySlug || wantAdd.slug);
    newInstance(slug, 620, 300, {}, 'added');
    toast('Added ' + wantAdd.name + ' to the Studio — click a pin, then another pin to wire.');
  } else if (!studio.instances.length) loadPreset(D.PRESETS[0]);

  var palCats = D.CATEGORIES;
  document.getElementById('view').innerHTML =
    '<div class="view-wide">' +
    '<div class="studio-head"><h2>Circuit Studio</h2><span class="muted small">Click pin → click pin to wire · drag parts · Esc cancels</span>' +
    '<span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
    '<select id="preset-sel" aria-label="Starter circuit">' + D.PRESETS.map(function (p) { return '<option value="' + p.id + '"' + (studio.presetId === p.id ? ' selected' : '') + '>' + esc(p.title) + '</option>'; }).join('') + '</select>' +
    '<button class="btn btn-sm" id="st-reset">↺ Reset</button>' +
    '<button class="btn btn-sm btn-green" id="st-run">▶ Run</button>' +
    '<button class="btn btn-sm" id="st-step">Step</button>' +
    '<span class="mono small" id="sim-clock">t = 0.0 s</span></span></div>' +
    '<div class="warn-bar" id="warn-bar" role="alert"></div>' +
    '<div class="studio-grid">' +
    '<aside class="panel" aria-label="Component palette"><div class="panel-head">Parts <span class="muted" style="text-transform:none;letter-spacing:0">(click to add)</span></div>' +
    '<div style="padding:8px 10px 0"><label class="search-field" style="flex:none;display:flex"><span>⌕</span><input id="pal-q" type="search" placeholder="Filter parts…" aria-label="Filter palette"></label></div>' +
    '<div class="panel-body" id="pal-body"></div></aside>' +
    '<section class="panel" aria-label="Canvas"><div class="toolbar-row">' +
    '<button class="btn btn-sm" id="st-clearwires">Clear wires</button>' +
    '<button class="btn btn-sm" id="st-export">⬇ Export JSON</button>' +
    '<label class="btn btn-sm" style="cursor:pointer">⬆ Import<input type="file" id="st-import" accept=".json" hidden></label>' +
    '<button class="btn btn-sm" id="st-share">Copy share link</button>' +
    '<button class="btn btn-sm" id="st-bom">BOM ↓</button>' +
    '<span class="kbd-hint" style="margin-left:auto">Del removes selection · ⌘K searches all ' + CATALOG.length.toLocaleString() + '</span></div>' +
    '<div class="canvas-wrap" id="canvas-wrap"><svg id="studio-svg" viewBox="0 0 980 620" role="group" aria-label="Circuit canvas">' + studioSVG() + '</svg></div>' +
    '<div class="dock"><div class="dock-tabs"><div class="segmented" role="tablist" aria-label="Bottom dock">' +
    ['code', 'serial', 'plot'].map(function (t) { return '<button role="tab" data-dock="' + t + '" aria-selected="' + (studio.dockTab === t) + '" class="' + (studio.dockTab === t ? 'active' : '') + '">' + ({ code: 'Code', serial: 'Serial', plot: 'Plotter' })[t] + '</button>'; }).join('') +
    '</div><span style="margin-left:auto;display:flex;gap:7px;align-items:center" id="dock-actions"></span></div>' +
    '<div class="dock-body" id="dock-body"></div></div></section>' +
    '<aside class="panel inspector" aria-label="Inspector"><div class="panel-head">Inspector</div><div class="panel-body" id="insp-body"></div></aside>' +
    '</div></div>';

  function paintPalette(filter) {
    var f = (filter || '').toLowerCase();
    var html = palCats.map(function (cat) {
      var items = D.CORE.filter(function (c) { return c.cat === cat && (!f || norm(c.name + ' ' + c.slug).indexOf(f) !== -1); });
      if (!items.length) return '';
      var ic = catIcon(cat);
      return '<div class="nav-sec" style="margin:10px 4px 4px">' + esc(cat) + '</div>' + items.map(function (c) {
        return '<button class="pal-item" data-add="' + c.slug + '"><span class="dot" style="background:' + ic[1] + '"></span>' + esc(c.name) + '<small>' + (c.pins || []).length + 'p</small></button>';
      }).join('');
    }).join('');
    document.getElementById('pal-body').innerHTML = html || '<p class="muted small" style="padding:6px">No core parts match — all ' + CATALOG.length.toLocaleString() + ' variants are in Explore; the Studio palette uses the 42 core families.</p>';
  }
  paintPalette('');
  document.getElementById('pal-q').addEventListener('input', function (e) { paintPalette(e.target.value); });
  document.getElementById('pal-body').addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]'); if (!b) return;
    var n = studio.instances.length;
    var inst = newInstance(b.getAttribute('data-add'), 70 + (n * 37) % 560, 60 + (n * 53) % 380, {});
    studio.selected = inst.id;
    tickStudio(); paintInspector();
    toast('Added ' + bySlug.get(inst.slug).name + ' — click a brass pin, then a target pin.');
  });
  /* wire-by-list (a11y) + inspector */
  function paintInspector() {
    var body = document.getElementById('insp-body'); if (!body) return;
    var inst = instById(studio.selected);
    var pinOpts = [];
    studio.instances.forEach(function (i2) { compDef(i2.slug).pins.forEach(function (p) { pinOpts.push({ inst: i2, pin: p }); }); });
    var wireUI = '<h4 style="margin:2px 0 6px">Connect pins (keyboard)</h4>' +
      '<div style="display:grid;gap:7px"><select id="wb-from" aria-label="From pin">' + pinOpts.map(function (o, ix) { return '<option value="' + ix + '">' + esc(o.inst.k) + ' · ' + esc(o.pin.id) + ' (' + esc(o.pin.name) + ')</option>'; }).join('') + '</select>' +
      '<select id="wb-to" aria-label="To pin">' + pinOpts.map(function (o, ix) { return '<option value="' + ix + '">' + esc(o.inst.k) + ' · ' + esc(o.pin.id) + ' (' + esc(o.pin.name) + ')</option>'; }).join('') + '</select>' +
      '<button class="btn btn-sm btn-primary" id="wb-connect">Connect</button></div>' +
      '<p class="small muted">Or click two pins on the canvas. Mouse users: drag parts by their body.</p>';
    if (!inst) { body.innerHTML = wireUI + '<p class="small muted" style="margin-top:14px">Nothing selected. Click a part to edit its sliders (sensor values, servo target, resistances…).</p>'; bindWireUI(pinOpts); return; }
    var def = compDef(inst.slug), c = def.c;
    var ctrls = (c.sim.controls || []).map(function (ctl) {
      if (ctl.kind === 'toggle') return '<div class="ctl-row"><label><input type="checkbox" data-param="' + ctl.id + '" ' + (inst.params[ctl.id] > 0.5 ? 'checked' : '') + '> ' + esc(ctl.label) + '</label></div>';
      if (ctl.kind === 'logselect') return '<div class="ctl-row"><label>' + esc(ctl.label) + '</label><input type="range" data-param="' + ctl.id + '" data-log="1" min="0" max="1000" step="1" value="' + Math.round(Math.log((inst.params[ctl.id] || ctl.def) / ctl.min) / Math.log(ctl.max / ctl.min) * 1000) + '"><output data-param-out="' + ctl.id + '"></output></div>';
      if (ctl.kind === 'text') return '<div class="ctl-row"><label>' + esc(ctl.label) + '</label><input class="txt-in" type="text" data-param="' + ctl.id + '" value="' + esc(inst.params[ctl.id] || '') + '"></div>';
      return '<div class="ctl-row"><label>' + esc(ctl.label) + '</label><input type="range" data-param="' + ctl.id + '" min="' + ctl.min + '" max="' + ctl.max + '" step="' + (ctl.step || (ctl.max - ctl.min) / 100) + '" value="' + inst.params[ctl.id] + '"><output data-param-out="' + ctl.id + '"></output></div>';
    }).join('');
    var modeUI = '';
    if (c.sim.behavior === 'controller') {
      var modes = [['blink', 'Blink LED (D9/D13)'], ['traffic', 'Traffic light (D9/D10/D11)'], ['servoFollow', 'Servo from A0'], ['sensorLog', 'Env sensor → Serial + OLED'], ['ultrasonic', 'Ultrasonic zones (D5/D6/D7)'], ['ldrDimmer', 'LDR → PWM dimmer'], ['burglar', 'PIR alarm (D2 in)'], ['analogLog', 'Analog logger (A0)']];
      modeUI = '<div class="ctl-row"><label>Sketch mode</label><select id="insp-mode">' + modes.map(function (m) { return '<option value="' + m[0] + '"' + (inst.params.mode === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select></div>';
    }
    body.innerHTML = '<h3 style="margin:0 0 2px;font-size:15px">' + esc(c.name) + '</h3><p class="small muted" style="margin:0 0 8px">ref <span class="mono">' + esc(inst.k) + '</span> · <a href="#/c/' + inst.slug + '">article ↗</a></p>' +
      modeUI + ctrls +
      '<div style="display:flex;gap:7px;margin:10px 0"><button class="btn btn-sm" id="insp-dup">Duplicate</button><button class="btn btn-sm btn-danger" id="insp-del">Delete</button></div>' +
      '<h4 style="margin:12px 0 4px">Pin voltages</h4><div id="insp-pins"></div>' + wireUI;
    body.querySelectorAll('[data-param]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var id = inp.getAttribute('data-param');
        var ctl = (c.sim.controls || []).find(function (x) { return x.id === id; });
        if (inp.type === 'checkbox') inst.params[id] = inp.checked ? 1 : 0;
        else if (inp.getAttribute('data-log') === '1') inst.params[id] = ctl.min * Math.pow(ctl.max / ctl.min, parseFloat(inp.value) / 1000);
        else if (inp.type === 'text') inst.params[id] = inp.value;
        else inst.params[id] = parseFloat(inp.value);
        if (c.sim.behavior === 'controller' && id === 'mode') return;
        tickStudio();
        var out = body.querySelector('[data-param-out="' + id + '"]');
        if (out && ctl) out.textContent = fmtCtlValue(ctl, inst.params[id]);
      });
    });
    var modeSel = document.getElementById('insp-mode');
    if (modeSel) modeSel.addEventListener('change', function () {
      inst.params.mode = modeSel.value;
      studio.code = CODE_BY_MODE[modeSel.value] || studio.code; studio.codeTitle = 'main.ino — ' + modeSel.value;
      if (studio.dockTab === 'code') paintDock();
      tickStudio(); toast('Sketch mode: ' + modeSel.options[modeSel.selectedIndex].text);
    });
    document.getElementById('insp-dup').addEventListener('click', function () {
      var copy = newInstance(inst.slug, inst.x + 40, inst.y + 40, JSON.parse(JSON.stringify(inst.params)), inst.k + 'b');
      studio.selected = copy.id; tickStudio(); paintInspector();
    });
    document.getElementById('insp-del').addEventListener('click', function () { deleteInstance(inst.id); });
    bindWireUI(pinOpts);
    paintInspectorPins();
  }
  function bindWireUI(pinOpts) {
    var btn = document.getElementById('wb-connect'); if (!btn) return;
    btn.addEventListener('click', function () {
      var a = pinOpts[+document.getElementById('wb-from').value], b = pinOpts[+document.getElementById('wb-to').value];
      if (!a || !b || (a.inst.id === b.inst.id && a.pin.id === b.pin.id)) { toast('Pick two different pins.'); return; }
      studio.wires.push({ a: { inst: a.inst.id, pin: a.pin.id }, b: { inst: b.inst.id, pin: b.pin.id } });
      tickStudio(); toast('Wired ' + a.inst.k + ':' + a.pin.id + ' → ' + b.inst.k + ':' + b.pin.id);
    });
  }
  function deleteInstance(id) {
    studio.instances = studio.instances.filter(function (i) { return i.id !== id; });
    studio.wires = studio.wires.filter(function (w) { return w.a.inst !== id && w.b.inst !== id; });
    studio.selected = null; tickStudio(); paintInspector();
  }
  window._paintInspector = paintInspector;
  /* dock */
  function paintDock() {
    var body = document.getElementById('dock-body'); var actions = document.getElementById('dock-actions');
    document.querySelectorAll('[data-dock]').forEach(function (t) { var on = t.getAttribute('data-dock') === studio.dockTab; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); });
    if (studio.dockTab === 'code') {
      actions.innerHTML = '<button class="btn btn-sm" id="dk-copy">Copy .ino</button><button class="btn btn-sm" id="dk-dl">Download .ino</button>';
      body.innerHTML = '<div class="small muted" style="margin-bottom:4px">' + esc(studio.codeTitle || 'main.ino') + ' · equivalent Arduino sketch for this circuit (read-only — the simulator runs the same logic natively)</div><pre class="code-view" id="code-pre">' + codeHTML(studio.code || '') + '</pre>';
      document.getElementById('dk-copy').addEventListener('click', function () {
        var txt = studio.code || '';
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('Copied sketch (' + txt.split('\n').length + ' lines)'); });
      });
      document.getElementById('dk-dl').addEventListener('click', function () { download('main.ino', studio.code || '', 'text/plain'); });
    } else if (studio.dockTab === 'serial') {
      actions.innerHTML = '<label class="small muted"><input type="checkbox" id="ser-auto" ' + (studio.autoscroll !== false ? 'checked' : '') + '> autoscroll</label><button class="btn btn-sm" id="ser-clear">Clear</button><span class="small muted">9600 baud · sim only</span>';
      body.innerHTML = '<pre class="serial-view" id="serial-pre" style="max-height:100%;overflow:auto">' + esc(studio.serial.join('\n') || '— waiting for output —\nPress ▶ Run. Sensor and controller events stream here.') + '</pre>';
      document.getElementById('ser-auto').addEventListener('change', function (e) { studio.autoscroll = e.target.checked; });
      document.getElementById('ser-clear').addEventListener('click', function () { studio.serial = []; paintDock(); });
    } else {
      actions.innerHTML = '<span class="small muted">First controller A0 · 0–5 V window</span>';
      body.innerHTML = '<canvas id="plot-canvas" width="900" height="150" style="width:100%;height:150px" role="img" aria-label="Analog input plot"></canvas>';
      drawPlot(document.getElementById('plot-canvas'));
    }
  }
  document.querySelectorAll('[data-dock]').forEach(function (t) { t.addEventListener('click', function () { studio.dockTab = t.getAttribute('data-dock'); paintDock(); }); });
  /* canvas interactions */
  var svg = document.getElementById('studio-svg');
  var drag = null;
  function svgPoint(e) { var r = svg.getBoundingClientRect(); return [ (e.clientX - r.left) * 980 / r.width, (e.clientY - r.top) * 620 / r.height ]; }
  svg.addEventListener('pointermove', function (e) {
    studio.mouseXY = svgPoint(e);
    if (drag) {
      var inst = instById(drag.id);
      inst.x = L.clamp(Math.round((studio.mouseXY[0] - drag.dx) / 5) * 5, -40, 920);
      inst.y = L.clamp(Math.round((studio.mouseXY[1] - drag.dy) / 5) * 5, -20, 560);
      var g = svg.querySelector('[data-inst="' + drag.id + '"]');
      if (g) g.setAttribute('transform', 'translate(' + inst.x + ' ' + inst.y + ')');
      paintWires();
    } else if (studio.pendingPin) paintWires();
  });
  svg.addEventListener('pointerdown', function (e) {
    var pinEl = e.target.closest('.pin');
    if (pinEl) {
      var instId = pinEl.getAttribute('data-pin-inst'), pinId = pinEl.getAttribute('data-pin-id');
      if (!studio.pendingPin) { studio.pendingPin = { inst: instId, pin: pinId }; toast('Wiring from ' + refOf(instId) + ':' + pinId + ' — click a target pin (Esc cancels)'); }
      else {
        if (studio.pendingPin.inst === instId && studio.pendingPin.pin === pinId) { studio.pendingPin = null; }
        else {
          studio.wires.push({ a: studio.pendingPin, b: { inst: instId, pin: pinId } });
          studio.pendingPin = null; tickStudio(); toast('Wire connected.');
        }
      }
      paintStudioDynamic(); return;
    }
    var wireEl = e.target.closest('.wire');
    if (wireEl) { studio.selWire = +wireEl.getAttribute('data-wire'); paintWires(); return; }
    var compEl = e.target.closest('.comp-body');
    if (compEl) {
      var id = compEl.getAttribute('data-inst'); var inst = instById(id);
      studio.selected = id;
      var pt = svgPoint(e);
      drag = { id: id, dx: pt[0] - inst.x, dy: pt[1] - inst.y };
      svg.setPointerCapture(e.pointerId);
      paintStudioDynamic(); paintInspector();
      return;
    }
    studio.selected = null; studio.selWire = null; paintStudioDynamic(); paintInspector();
  });
  svg.addEventListener('pointerup', function () { if (drag) { drag = null; tickStudio(); } });
  svg.addEventListener('pointermove', function () { /* drag handled above */ });
  function refOf(id) { var i = instById(id); return i ? i.k : id; }
  /* toolbar */
  document.getElementById('preset-sel').addEventListener('change', function (e) {
    var p = D.PRESETS.find(function (x) { return x.id === e.target.value; });
    if (p) { loadPreset(p); stopSim(); tickStudio(); paintInspector(); paintDock(); toast(p.title + ' loaded — press ▶ Run'); }
  });
  function stopSim() {
    studio.running = false;
    if (studio.timer) { clearInterval(studio.timer); studio.timer = null; }
    var b = document.getElementById('st-run'); if (b) b.textContent = '▶ Run';
  }
  document.getElementById('st-run').addEventListener('click', function () {
    if (studio.running) { stopSim(); toast('Simulation paused at t=' + (studio.simMs / 1000).toFixed(1) + 's'); return; }
    studio.running = true;
    this.textContent = '❚❚ Pause';
    if (!studio.serial.length) logSerial('Schemarick sim boot · 100 ms tick · nodal solver on');
    studio.timer = setInterval(tickStudio, 100);
    toast('Running — drag sensor sliders in the Inspector while it runs.');
  });
  document.getElementById('st-step').addEventListener('click', function () { tickStudio(); paintInspector(); });
  document.getElementById('st-reset').addEventListener('click', function () {
    var p = D.PRESETS.find(function (x) { return x.id === studio.presetId; }) || D.PRESETS[0];
    loadPreset(p); stopSim(); tickStudio(); paintInspector(); paintDock();
  });
  document.getElementById('st-clearwires').addEventListener('click', function () { studio.wires = []; studio.selWire = null; tickStudio(); toast('All wires cleared.'); });
  document.getElementById('st-export').addEventListener('click', function () {
    var payload = serializeCircuit();
    download('schemarick-circuit.json', JSON.stringify(payload, null, 2), 'application/json');
    toast('Circuit JSON exported (' + payload.instances.length + ' parts, ' + payload.wires.length + ' wires)');
  });
  document.getElementById('st-import').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (txt) {
      try {
        var data = JSON.parse(txt);
        studio.instances = []; studio.wires = []; studio.counter = 0;
        (data.instances || []).forEach(function (it) { var inst = newInstance(it.slug, it.x, it.y, it.params); inst.k = it.k; });
        var byK = {}; studio.instances.forEach(function (i) { byK[i.k] = i.id; });
        (data.wires || []).forEach(function (w) { if (byK[w.a.k] && byK[w.b.k]) studio.wires.push({ a: { inst: byK[w.a.k], pin: w.a.pin }, b: { inst: byK[w.b.k], pin: w.b.pin } }); });
        studio.code = data.code || CODE_BY_MODE.blink;
        tickStudio(); paintInspector(); paintDock(); toast('Circuit imported.');
      } catch (err) { toast('Import failed: not a Schemarick circuit JSON.'); }
    });
  });
  document.getElementById('st-share').addEventListener('click', function () {
    var payload = serializeCircuit();
    var json = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    var url = location.origin + location.pathname + '#/studio?s=' + json.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Share link copied (' + Math.round(url.length / 1024 * 10) / 10 + ' KB)'); }, function () { toast('Clipboard blocked — link is in the address bar after you navigate.'); location.hash = '/studio?s=' + url.split('?s=')[1]; });
  });
  document.getElementById('st-bom').addEventListener('click', function () {
    var rows = ['Ref,Type,Value,Family'];
    studio.instances.forEach(function (i, ix) {
      var c = bySlug.get(i.slug);
      var val = '';
      if (i.params.ohms) val = L.fmtOhms(Math.round(i.params.ohms));
      else if (i.params.cFarad) val = L.fmtFarad(i.params.cFarad);
      rows.push([i.k, c.name, val, c.cat].join(','));
    });
    download('bom.csv', rows.join('\n'), 'text/csv');
    toast('BOM downloaded (' + studio.instances.length + ' parts)');
  });
  function serializeCircuit() {
    return {
      schema: 'schemarick/circuit', version: 1,
      instances: studio.instances.map(function (i) { return { k: i.k, slug: i.slug, x: i.x, y: i.y, params: i.params }; }),
      wires: studio.wires.map(function (w) { return { a: { k: refOf(w.a.inst), pin: w.a.pin }, b: { k: refOf(w.b.inst), pin: w.b.pin } }; }),
      code: studio.code
    };
  }
  paintDock(); paintInspector();
  tickStudio();
  if (wantPreset) setTimeout(function () { var b = document.getElementById('st-run'); if (b) b.click(); }, 350);
}
function download(name, text, type) {
  var blob = new Blob([text], { type: type });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}

/* ---------------- Tools (calculators) ---------------- */
function numVal(id, def) { var el = document.getElementById(id); var v = el ? parseFloat(el.value) : def; return isNaN(v) ? def : v; }
function renderTools() {
  document.getElementById('view').innerHTML =
    '<div class="view"><div class="sec-head" style="margin-top:0"><h2>Calculators</h2><span class="sub">Same equations as the simulator — golden-value tested</span></div>' +
    '<div class="calc-grid">' +
    calcCard('ohm', 'Ohm’s law', 'V = I·R · P = V·I', [['v', 'Voltage V', 9], ['i', 'Current A', 0.09], ['r', 'Resistance Ω', 100]], '<div class="result" id="res-ohm"></div><p class="note">Provide any two; the third is solved. Power warns above 50% of a ¼ W rating.</p>') +
    calcCard('divider', 'Voltage divider', 'Vout = Vin · R2/(R1+R2)', [['vin', 'Vin (V)', 12], ['r1', 'R1 top (Ω)', 10000], ['r2', 'R2 bottom (Ω)', 10000]], '<div class="result" id="res-divider"></div><p class="note">Loading matters: a load RL across R2 pulls Vout down — R_eq = R2‖RL.</p>') +
    calcCard('ledcalc', 'LED series resistor', 'R = (Vs − Vf) / If', [['vs', 'Supply Vs (V)', 5], ['vf', 'Vf (V)', 2.0], ['if', 'Target current (mA)', 20]], '<div class="result" id="res-led"></div><p class="note">Red Vf≈2.0 · amber/yellow≈2.1 · green 2.2 · blue/white 3.2. Pick ≥2× the power.</p>') +
    calcCard('timer555', '555 astable timer', 'f = 1.44 / ((RA+2RB)·C)', [['ra', 'RA (Ω)', 1000], ['rb', 'RB (Ω)', 47000], ['cc', 'C (µF)', 10]], '<div class="result" id="res-555"></div><p class="note">Duty is always &gt;50% in the standard topology (unless a diode bypasses RB).</p>') +
    calcCard('rc', 'RC time constant', 'τ = R·C · Vc = Vs(1−e^(−t/τ))', [['rr', 'R (Ω)', 10000], ['cf', 'C (µF)', 10], ['tt', 't (ms)', 100]], '<div class="result" id="res-rc"></div><p class="note">63.2% at 1τ, 95% at 3τ, 99% at ~4.6τ. Vs assumed 5 V.</p>') +
    calcCard('adc', 'ADC converter', 'code = Vin/Vref · (2^bits − 1)', [['vin2', 'Vin (V)', 2.5], ['bits', 'Bits (10 or 12)', 10], ['vref', 'Vref (V)', 5]], '<div class="result" id="res-adc"></div><p class="note">Schemarick convention: LSB = Vref/(2^bits−1). ±½ LSB quantization.</p>') +
    calcCard('colorcode', 'Resistor color-band encoder', 'digit · digit · digit · multiplier · tolerance', [['ohms', 'Resistance (Ω)', 4700]], '<div id="res-bands"></div><div class="result" id="res-cc"></div><p class="note">Yellow-violet-brown-gold = 470 Ω ±5% is the classic example.</p>') +
    calcCard('power', 'Battery runtime estimator', 't = Ah · DoD · η · Vbat / Pload', [['cap', 'Capacity (Ah)', 2.6], ['pl', 'Load (W)', 2.5], ['eff', 'Efficiency %', 85]], '<div class="result" id="res-power"></div><p class="note">1S Li-ion (3.7 V avg, 90% depth of discharge). Size supplies for peaks, not averages — SIM800L bursts hit 2 A.</p>') +
    '</div></div>';
  document.querySelectorAll('[data-calc-scope]').forEach(function (scopeEl) {
    scopeEl.addEventListener('input', updateTools);
  });
  updateTools();
}
function calcCard(id, title, formula, fields, extra) {
  return '<section class="glass calc" data-calc-scope><h3>' + esc(title) + '</h3><div class="formula">' + esc(formula) + '</div>' +
    fields.map(function (f) { return '<div class="ctl-row"><label for="t-' + id + '-' + f[0] + '">' + esc(f[1]) + '</label><input id="t-' + id + '-' + f[0] + '" type="number" step="any" value="' + f[2] + '"></div>'; }).join('') + extra + '</section>';
}
function setRes(id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; }
function updateTools() {
  var v = numVal('t-ohm-v', 9), i = numVal('t-ohm-i', 0.09), r = numVal('t-ohm-r', 100);
  var o = null;
  if (v > 0 && i > 0) o = L.ohmLaw({ v: v, i: i });
  else if (v > 0 && r > 0) o = L.ohmLaw({ v: v, r: r });
  else if (i > 0 && r > 0) o = L.ohmLaw({ i: i, r: r });
  setRes('res-ohm', o ? ('I = ' + (o.i * 1000).toFixed(1) + ' mA · V = ' + o.v.toFixed(2) + ' V · P = ' + o.power.toFixed(3) + ' W' + (o.power > 0.125 ? ' ⚠ use a bigger resistor' : '')) : 'Enter two values.');
  var vin = numVal('t-divider-vin', 12), r1 = numVal('t-divider-r1', 10000), r2 = numVal('t-divider-r2', 10000);
  var vd = L.voltageDivider(vin, r1, r2);
  setRes('res-divider', vd == null ? 'Short — R1+R2 = 0' : ('Vout = ' + vd.toFixed(2) + ' V · Idiv = ' + (vin / (r1 + r2) * 1000).toFixed(2) + ' mA'));
  var vs = numVal('t-ledcalc-vs', 5), vf = numVal('t-ledcalc-vf', 2), ifm = numVal('t-ledcalc-if', 20);
  var lr = vs > vf && ifm > 0 ? L.ledResistor(vs, vf, ifm) : null;
  setRes('res-led', lr ? ('R = ' + Math.round(lr.ohms) + ' Ω (E24: ' + L.fmtOhms(lr.nearestE24) + ') · P = ' + (lr.powerW * 1000).toFixed(0) + ' mW → pick ≥ ' + (lr.powerW * 2 >= 0.25 ? '0.5' : '0.25') + ' W') : '⚠ No headroom: Vs must exceed Vf.');
  var ra = numVal('t-timer555-ra', 1000), rb = numVal('t-timer555-rb', 47000), cc = numVal('t-timer555-cc', 10);
  var t555 = (ra + 2 * rb) > 0 && cc > 0 ? L.ic555Astable(ra, rb, cc * 1e-6) : null;
  setRes('res-555', t555 ? ('f = ' + t555.fHz.toFixed(2) + ' Hz · duty ' + Math.round(t555.duty * 100) + '% · T = ' + (t555.periodS * 1000).toFixed(1) + ' ms') : 'Check RA/RB/C.');
  var rr = numVal('t-rc-rr', 10000), cf = numVal('t-rc-cf', 10), tt = numVal('t-rc-tt', 100);
  var tau = rr * cf * 1e-6;
  setRes('res-rc', tau > 0 ? ('τ = ' + (tau * 1000).toFixed(1) + ' ms · Vc(' + tt + ' ms) = ' + L.rcChargeAt(rr, cf * 1e-6, tt / 1000, 5).toFixed(2) + ' V (of 5 V)') : 'Check R/C.');
  var vin2 = numVal('t-adc-vin2', 2.5), bits = Math.max(2, Math.min(16, Math.round(numVal('t-adc-bits', 10)))), vref = numVal('t-adc-vref', 5);
  var code = L.voltageToAdc(vin2, bits, vref);
  setRes('res-adc', vref > 0 ? ('code = ' + code + ' · recon = ' + L.adcVoltage(code, bits, vref).toFixed(3) + ' V · LSB = ' + (vref / (Math.pow(2, bits) - 1) * 1000).toFixed(2) + ' mV' + (vin2 > vref ? ' ⚠ overrange — clamps at max' : '')) : 'Vref must be > 0.');
  var ohms = numVal('t-colorcode-ohms', 4700);
  var bands = L.resistorColorBands(ohms, 5);
  var bEl = document.getElementById('res-bands');
  if (bEl && bands) bEl.innerHTML = '<div class="band-row">' + bands.map(function (b) { return '<span><span class="band" style="display:block;background:' + b.hex + '"></span><span class="band-lab">' + esc(b.name) + '</span></span>'; }).join('') + '</div>';
  setRes('res-cc', bands ? L.fmtOhms(ohms) + ' ±5%' : 'Enter a positive resistance.');
  var cap = numVal('t-power-cap', 2.6), pl = numVal('t-power-pl', 2.5), eff = L.clamp(numVal('t-power-eff', 85) / 100, 0.05, 1);
  var hours = pl > 0 ? (cap * 3.7 * 0.9 * eff) / pl : 0;
  setRes('res-power', pl > 0 ? ('Runtime ≈ ' + hours.toFixed(2) + ' h (' + (hours * 60).toFixed(0) + ' min) · battery draw ≈ ' + (pl / eff / 3.7).toFixed(2) + ' A @ 3.7 V') : 'Enter a load.');
}

/* ---------------- Projects ---------------- */
function renderProjects() {
  document.getElementById('view').innerHTML =
    '<div class="view"><div class="sec-head" style="margin-top:0"><h2>Projects curriculum</h2><span class="sub">12 builds · ★ difficulty · mapped straight into the Studio</span></div>' +
    '<div class="card-grid">' + D.PROJECTS.map(function (p, i) {
      var parts = p.parts.map(function (s) { var c = bySlug.get(s); return c ? '<a class="chip" href="#/c/' + s + '" style="text-decoration:none">' + esc(c.name) + '</a>' : ''; }).join('');
      return '<article class="glass proj"><div class="small muted">' + (i + 1) + ' · ' + p.d + ' · ' + p.time + '</div><h3>' + esc(p.t) + '</h3><p>' + esc(p.blurb) + '</p><div class="parts">' + parts + '</div>' +
        (p.preset ? '<a class="btn btn-primary btn-sm" style="text-decoration:none" href="#/studio?preset=' + p.preset + '">▶ Open in Studio</a>' : '<a class="btn btn-sm" style="text-decoration:none" href="#/studio">Open Studio</a>') + '</article>';
    }).join('') + '</div>' +
    '<div class="callout blue" style="margin-top:22px"><b>Pedagogy notes.</b> 555 timers teach MCU-free timing; the DHT22 teaches sample-period discipline; servo and pump projects warn never to draw actuator current from an MCU 5 V pin on real hardware.</div></div>';
}

/* ---------------- About ---------------- */
function familyCounts() {
  var m = {};
  CATALOG.forEach(function (c) {
    var fam = c.generated ? (c.familySlug || 'generated') : 'core-deep-article';
    m[fam] = (m[fam] || 0) + 1;
  });
  return m;
}
function renderAbout() {
  var fc = familyCounts();
  var famRows = Object.keys(fc).sort(function (a, b) { return fc[b] - fc[a]; }).map(function (k) {
    var c = bySlug.get(k);
    return '<tr><td>' + (c ? '<a href="#/c/' + k + '">' + esc(c.name) + '</a>' : esc(k)) + '</td><td>' + fc[k].toLocaleString() + '</td></tr>';
  }).join('');
  document.getElementById('view').innerHTML =
    '<div class="view"><div class="sec-head" style="margin-top:0"><h2>About Schemarick</h2></div>' +
    '<p style="max-width:760px" class="muted">Schemarick is a single-page app (no build step, no server) that fuses three proven patterns: <b style="color:var(--text-1)">Wikipedia</b> articles (lead, infobox, table of contents, citations, categories), <b style="color:var(--text-1)">Wokwi/Tinkercad</b> circuit simulation (palette, click-to-wire, live sensor sliders, serial monitor &amp; plotter), and <b style="color:var(--text-1)">Apple macOS</b> interface principles (vibrancy sidebar, traffic lights, grouped inset lists, segmented controls, spring motion, ⌘K palette).</p>' +
    '<div class="grid2"><div class="glass" style="padding:18px"><h3 style="margin-top:0">Scaling to 10,000+ — permutations, not prose</h3><p class="small muted">42 hand-written core articles define family templates (pins, specs, behaviour, datasheet). A deterministic generator expands them by E-series values × tolerance × power × package (resistors), capacitance × voltage × dielectric × package (capacitors), colors × packages (LEDs), board/sensor variants, and more — <b style="color:var(--text-1)">' + CATALOG.length.toLocaleString() + ' entries, all addressable, all unique slugs</b>. The Explore list is virtualized (only ~30 DOM rows exist at any scroll position), so searching 10k parts feels instant.</p><table class="kv"><thead><tr><th>Family</th><th>Entries</th></tr></thead><tbody>' + famRows + '</tbody></table></div>' +
    '<div><div class="glass" style="padding:18px;margin-bottom:16px"><h3 style="margin-top:0">The 100-agent plan</h3><p class="small muted">The site was planned by a 100-role specialist swarm executed as parallel agent clusters (see <span class="mono">PLAN.md</span> / <span class="mono">agents.json</span> in the repo): microcontrollers, sensors, actuators, passives, power/comms, simulation engine, Wikipedia IA, macOS HIG design, datasheet verification, data architecture, virtualization, physics, accessibility, QA goldens, curriculum, motion design and more. Waves keep refining — audit cluster AD re-tests the shipped site.</p></div>' +
    '<div class="glass" style="padding:18px"><h3 style="margin-top:0">Shortcuts</h3><table class="kv"><tbody>' +
    '<tr><td><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd></td><td>Command palette — search all components</td></tr>' +
    '<tr><td><kbd>↵</kbd> / <kbd>⌘↵</kbd></td><td>Open article / open in Studio (in palette)</td></tr>' +
    '<tr><td><kbd>Esc</kbd></td><td>Cancel wiring · close palette</td></tr>' +
    '<tr><td><kbd>Del</kbd></td><td>Delete selected wire/part (Studio)</td></tr>' +
    '<tr><td><kbd>↑↓</kbd> <kbd>PgUp</kbd> <kbd>PgDn</kbd></td><td>Scroll the virtual catalog (Studio canvas has select-based wiring for keyboards)</td></tr>' +
    '</tbody></table></div></div></div></div>';
  document.title = 'About | Schemarick';
}

/* ---------------- Palette (Cmd+K) ---------------- */
var palState = { index: 0, results: [] };
function paletteResults(q) {
  if (!q.trim()) {
    var recent = ['arduino-uno', 'esp32-devkit', 'dht22', 'ne555', 'sg90-servo'].map(function (s) { return bySlug.get(s); }).filter(Boolean);
    return recent;
  }
  var list = searchCatalog(q);
  return list.slice(0, 40);
}
function paintPaletteResults(q) {
  palState.results = paletteResults(q);
  palState.index = Math.min(palState.index, Math.max(0, palState.results.length - 1));
  var el = document.getElementById('palette-results');
  el.innerHTML = palState.results.length ? palState.results.map(function (c, i) {
    var ic = catIcon(c.cat);
    return '<button class="pal-row' + (i === palState.index ? ' active' : '') + '" role="option" data-pal="' + i + '"><span style="color:' + ic[1] + '">' + ic[0] + '</span><span>' + hl(c.name, q) + '</span><span class="sub">' + esc(c.cat) + (c.core ? ' · ★ article' : '') + '</span></button>';
  }).join('') : '<div style="padding:18px" class="muted">No results for “' + esc(q) + '”.</div>';
  el.querySelectorAll('[data-pal]').forEach(function (b) {
    b.addEventListener('click', function () { openPal(+b.getAttribute('data-pal'), false); });
    b.addEventListener('mouseenter', function () { palState.index = +b.getAttribute('data-pal'); paintPaletteResults(document.getElementById('palette-input').value); });
  });
}
function openPal(i, toStudio) {
  var c = palState.results[i]; if (!c) return;
  closePalette();
  if (toStudio) location.hash = '#/studio?add=' + c.slug;
  else location.hash = '#/c/' + c.slug;
}
function openPalette() {
  var back = document.getElementById('palette-back');
  back.classList.add('open');
  var inp = document.getElementById('palette-input');
  palState.index = 0; inp.value = '';
  paintPaletteResults('');
  setTimeout(function () { inp.focus(); }, 30);
}
function closePalette() {
  document.getElementById('palette-back').classList.remove('open');
}
document.getElementById('open-palette').addEventListener('click', openPalette);
document.getElementById('palette-back').addEventListener('click', function (e) { if (e.target === this) closePalette(); });
document.getElementById('palette-input').addEventListener('input', function (e) { palState.index = 0; paintPaletteResults(e.target.value); });
document.getElementById('palette-input').addEventListener('keydown', function (e) {
  if (e.key === 'ArrowDown') { palState.index = Math.min(palState.results.length - 1, palState.index + 1); paintPaletteResults(e.target.value); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { palState.index = Math.max(0, palState.index - 1); paintPaletteResults(e.target.value); e.preventDefault(); }
  else if (e.key === 'Enter') { openPal(palState.index, e.metaKey || e.ctrlKey); }
  else if (e.key === 'Escape') closePalette();
});
document.addEventListener('keydown', function (e) {
  var mod = e.metaKey || e.ctrlKey;
  if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); document.getElementById('palette-back').classList.contains('open') ? closePalette() : openPalette(); return; }
  if (e.key === 'Escape') {
    if (document.getElementById('palette-back').classList.contains('open')) { closePalette(); return; }
    if (studio && studio.pendingPin) { studio.pendingPin = null; paintStudioDynamic(); toast('Wiring cancelled.'); return; }
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && studio && location.hash.indexOf('/studio') === 0) {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (studio.selWire != null && studio.wires[studio.selWire]) { studio.wires.splice(studio.selWire, 1); studio.selWire = null; tickStudio(); toast('Wire deleted.'); }
    else if (studio.selected) {
      var id = studio.selected;
      studio.instances = studio.instances.filter(function (i) { return i.id !== id; });
      studio.wires = studio.wires.filter(function (w) { return w.a.inst !== id && w.b.inst !== id; });
      studio.selected = null; tickStudio(); if (window._paintInspector) window._paintInspector(); toast('Part deleted.');
    }
  }
});

/* ---------------- Router ---------------- */
var currentRoute = '';
function parseHash() {
  var h = (location.hash || '#/').slice(1); // starts with /
  var q = '';
  var qi = h.indexOf('?');
  if (qi >= 0) { q = h.slice(qi + 1); h = h.slice(0, qi); }
  var params = {};
  q.split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
  var parts = h.split('/').filter(Boolean);
  return { path: h, parts: parts, params: params };
}
function route() {
  var r = parseHash();
  var key = '/' + r.parts.join('/');
  currentRoute = key;
  buildNav(key || '');
  if (studio && studio.timer) { clearInterval(studio.timer); studio.timer = null; studio.running = false; }
  document.getElementById('main').scrollTop = 0;
  if (r.parts.length === 0) { renderHome(); document.title = 'Schemarick — Electronics encyclopedia & circuit simulator'; }
  else if (r.parts[0] === 'explore') { renderExplore(r.params); document.title = 'Explore ' + CATALOG.length.toLocaleString() + ' components | Schemarick'; }
  else if (r.parts[0] === 'c' && r.parts[1]) { renderComponent(r.parts[1]); }
  else if (r.parts[0] === 'studio') { renderStudio(r.params); document.title = 'Circuit Studio | Schemarick'; }
  else if (r.parts[0] === 'tools') { renderTools(); document.title = 'Calculators | Schemarick'; }
  else if (r.parts[0] === 'projects') { renderProjects(); document.title = 'Projects | Schemarick'; }
  else if (r.parts[0] === 'about') { renderAbout(); }
  else {
    document.getElementById('view').innerHTML = '<div class="view"><h2>Page not found</h2><p class="muted">“' + esc(key) + '” doesn’t exist in the encyclopedia.</p><a class="btn" href="#/explore">Browse the catalog</a></div>';
    document.title = 'Not found | Schemarick';
  }
}
window.addEventListener('hashchange', route);
route();
