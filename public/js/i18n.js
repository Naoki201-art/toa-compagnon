// Internationalisation : EN (défaut), FR, KO.
// Les textes sources du site sont en français ; le traducteur remplace les textes affichés
// à partir de catalogues (/i18n/<lang>.json) : phrases exactes, modèles à paramètres et glossaires.
// Les textes absents du catalogue restent tels quels (jamais de traduction inventée à la volée).
export const LANGS = { en: 'English', fr: 'Français', ko: '한국어' };
const KEY = 'toa-lang';
let lang = 'en';
let cat = { exact: {}, patterns: [], glossary: {} };
const orig = new WeakMap();   // nœud texte -> texte source
const last = new WeakMap();   // nœud texte -> dernier texte écrit par le traducteur
const aorig = new WeakMap();  // élément -> { attr: source }
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
export const getLang = () => lang;

export function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang'); if (q && LANGS[q]) return q;
    const s = localStorage.getItem(KEY); if (s && LANGS[s]) return s;
  } catch { /* stockage indisponible */ }
  return 'en';
}
async function loadCat(l) {
  try { const r = await fetch(`/i18n/${l}.json`); if (r.ok) return await r.json(); } catch { /* ignore */ }
  return { exact: {}, patterns: [], glossary: {} };
}
const compiled = new Map();
let _nr, _nrCat;
function namesRx() {
  if (_nrCat !== cat) { _nrCat = cat; const k = Object.keys(cat.names || {}).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); _nr = new RegExp('(?<![A-Za-z0-9\\u00C0-\\u024F])(?:' + (k.join('|') || '(?!)') + ')(?![A-Za-z0-9\\u00C0-\\u024F])', 'gu'); }
  return _nr;
}
function rx(src, flags) { const k = src + '/' + flags; if (!compiled.has(k)) compiled.set(k, new RegExp(src, flags || '')); return compiled.get(k); }

// glossaire : traduit chaque élément d'une liste (séparée par + , / « et » « ou »)
function gloss(name, s) {
  const g = cat.glossary[name] || {};
  if (g[s] != null) return g[s];
  const parts = s.split(/(\s*\+\s*|,\s+| et | ou |\s*\/\s*)/);
  if (parts.length === 1) return s;
  return parts.map((p, i) => (i % 2 ? sepOut(p) : (g[p.trim()] ?? p))).join('');
}
function sepOut(p) {
  const m = cat.glossary._sep || {};
  return m[p] ?? p;
}
function fill(tpl, m) {
  return tpl.replace(/\{(g|s):([a-z]+:)?(\d)\}|\$(\d)/g, (all, kind, gname, n1, n2) => {
    if (n2) return m[+n2] ?? '';
    const v = m[+n1] ?? '';
    return kind === 'g' ? gloss(gname.slice(0, -1), v) : tr(v);
  });
}
function exactOrPattern(s) {
  if (cat.exact[s] != null) return cat.exact[s];
  for (const [src, flags, tpl] of cat.patterns) {
    const m = s.match(rx(src, flags)); if (m) return fill(tpl, m);
  }
  return null;
}
export function tr(str) {
  if (lang === 'fr' && !cat.exact && !cat.patterns) return str;
  const m = String(str).match(/^(\s*)([\s\S]*?)(\s*)$/); const core = m[2].replace(/[\u00a0\u202f]/g, ' '); if (!core) return str;
  let out = exactOrPattern(core);
  if (out == null) {
    // phrase par phrase
    const parts = core.split(/(?<=[.!?;])\s+/);
    if (parts.length > 1) {
      const res = parts.map((p) => exactOrPattern(p) ?? p);
      if (res.some((r, i) => r !== parts[i])) out = res.join(' ');
    }
  }
  if (out == null) return str;
  if (cat.names && lang !== 'fr') out = out.replace(namesRx(), (x) => cat.names[x] || x);
  return m[1] + out + m[3];
}
function textNode(n) {
  if (!orig.has(n) || (last.get(n) !== n.nodeValue && orig.get(n) !== n.nodeValue)) { orig.set(n, n.nodeValue); }
  const src = orig.get(n); const out = tr(src);
  if (n.nodeValue !== out) n.nodeValue = out; last.set(n, out);
}
function attrs(el) {
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    let o = aorig.get(el); if (!o) { o = {}; aorig.set(el, o); }
    const cur = el.getAttribute(a);
    if (!(a in o) || (o[a + '_out'] !== cur && o[a] !== cur)) o[a] = cur;
    const out = tr(o[a]); if (cur !== out) el.setAttribute(a, out); o[a + '_out'] = out;
  }
}
export function translateTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { if (root.parentNode && !/^(SCRIPT|STYLE)$/.test(root.parentNode.nodeName)) textNode(root); return; }
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n = w.currentNode === root ? w.nextNode() : w.currentNode; attrs(root);
  while (n) {
    if (n.nodeType === 3) { if (!/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) textNode(n); } else attrs(n);
    n = w.nextNode();
  }
}
export function trTitle(t) { return tr(t); }

let mo;
function observe() {
  if (mo) mo.disconnect();
  mo = new MutationObserver((muts) => {
    mo.disconnect();
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach((x) => translateTree(x));
      else if (m.type === 'characterData') textNode(m.target);
      else if (m.type === 'attributes') attrs(m.target);
    }
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
export async function setLang(l, { persist = true } = {}) {
  if (!LANGS[l]) l = 'en';
  lang = l; cat = await loadCat(l);
  document.documentElement.lang = l;
  if (persist) { try { localStorage.setItem(KEY, l); } catch { /* ignore */ } }
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === l));
  translateTree(document.body);
  const d = document.querySelector('meta[name="description"]'); if (d) { if (!d.dataset.src) d.dataset.src = d.content; d.content = tr(d.dataset.src); }
  observe();
  window.dispatchEvent(new CustomEvent('langchange', { detail: l }));
}
export async function initI18n() { await setLang(detectLang(), { persist: false }); }
