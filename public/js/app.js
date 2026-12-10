import { cookiePage, wireCookiePage, applyTheme } from './cookiepage.js';
import { initI18n, setLang, getLang, tr } from './i18n.js';
import { buildTeams, evaluateTeam, MODE_RULES } from './builder.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const EL = { fire: 'Feu', water: 'Eau', earth: 'Terre', wind: 'Vent', light: 'Lumière', dark: 'Ombre', mystic: 'Mystic' };
const ROLE = { fighter: 'Fighter', tagger: 'Tagger', support: 'Support' };
const TYPE = { smash: 'Smash', slash: 'Slash', magic: 'Magic', ranged: 'Ranged', assist: 'Assist' };
const RARITIES = [['commun', 'common'], ['rare', 'rare'], ['épique', 'epic'], ['légendaire', 'legend']];
const RAR_CLS = Object.fromEntries(RARITIES);
const KIND = { 'officiel': ['officiel', 'Officiel'], 'wiki-communautaire': ['comm', 'Wiki communautaire'], 'presse': ['comm', 'Presse'], 'communautaire-classement': ['comm', 'Classement communautaire'], 'recommandation-communautaire': ['comm', 'Recommandation communautaire'] };
const state = { data: null, fromRect: null };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const cookieById = (id) => state.data.cookies.cookies.find((c) => c.id === id);
const modeById = (id) => state.data.modes.modes.find((m) => m.id === id);
const lookupSea = (id) => (state.data.artifacts.seasonites || []).find((x) => x.id === id);
const weaponOf = (cookieId) => state.data.artifacts.weapons.find((w) => w.cookie === cookieId);
const src = (id) => state.data.sources[id];
// Noms selon la langue : EN = nom anglais ; FR = nom français ; KO = nom coréen s'il existe, sinon nom anglais.
const dispName = (o) => { const l = getLang(); return (l === 'fr' ? o.nameFr : l === 'ko' ? o.nameKo : '') || o.nameEn; };
const altName = (o) => { const n = dispName(o); return n !== o.nameEn ? o.nameEn : ''; };
const srcLinks = (ids = []) => ids.map((i) => src(i)).filter((s) => s && KIND[s.kind]).map((s) => { const [cls, lab] = KIND[s.kind]; return `<span class="tag ${cls}">${lab}</span> <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.date ? ` <span class="hint">(${esc(s.date)})</span>` : ''}`; }).join('<br>');
const portrait = (c, cls = '') => `<div class="portrait ${c.portrait ? '' : 'noimg'} ${cls} el-${c.element || 'none'}">${c.portrait ? `<img src="${esc(c.portrait)}" alt="${esc(c.nameEn)}" loading="lazy">` : esc(c.nameEn.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join(''))}</div>`;
const elTag = (c) => c.element ? `<span class="tag">${EL[c.element]}</span>` : '';
const roleTag = (c) => c.role ? `<span class="tag">${ROLE[c.role]}</span>` : '';
const rarBadge = (r) => r ? `<span class="rar rar-${RAR_CLS[r] || 'common'}">${esc(cap(r))}</span>` : '';
const miniMember = (id, extra = '') => { const c = cookieById(id); return c ? `<a class="member" href="/cookies/${esc(c.id)}" data-link>${portrait(c, 'sm')}<b>${esc(dispName(c))}</b>${extra}</a>` : ''; };
const T_REC = '<span class="tag site">Recommandation de build</span>';
const kindTag = (k) => (k === 'recommandation' || k === 'recommandation-communautaire') ? T_REC : '';
const list = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const itemTile = (x, href, kind) => `<a class="ccard item-card" href="${href}" data-link>${x.image ? `<img class="art-img${x.square ? ' sq' : ''}" src="${esc(x.image)}" alt="${esc(x.nameEn)}" loading="lazy">` : `<div class="portrait noimg el-none">${esc(x.nameEn[0])}</div>`}<b>${esc(dispName(x))}</b>${altName(x) ? `<small>${esc(altName(x))}</small>` : ''}${kind || ''}</a>`;
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };

// ---------- vues ----------
const views = [];
const route = (re, fn, after) => views.push([re, fn, after]);

route(/^\/$/, () => {
  const d = state.data;
  const news = [...d.news.news].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const A = d.artifacts;
  const tiles = [['/cookies', `${d.cookies.cookies.length} Cookies`, 'Rareté, élément, rôle : trouvez le bon Cookie.'], ['/armes', `${A.weapons.length} Armes`, 'Chaque arme avec son Cookie.'], ['/artefacts', `${A.artifacts.length} Artefacts`, 'Classés par rareté.'], ['/seasonites', `${(A.seasonites || []).length} Seasonites`, 'Passifs, bonus et Cookies adaptés.'], ['/team-builder', 'Team Builder', 'Des équipes qui respectent les vraies règles.']];
  return `<div class="wrap">
  <section class="hero"><div class="stars"></div><div><h1>Gravissez la Tour avec les bons Cookies</h1><p>Compétences, promotions, affection, builds, Seasonites et Team Builder réunis au même endroit.</p><div class="chips"><a class="btn btn-gold" href="/cookies" data-link>Voir les Cookies</a><a class="btn" href="/team-builder" data-link>Team Builder</a></div></div><div class="hero-art" aria-hidden="true"></div></section>
  <section class="sec"><div class="grid g3">${tiles.map(([h, t, p]) => `<a class="panel tile" href="${h}" data-link><h3>${esc(t)}</h3><p>${esc(p)}</p></a>`).join('')}</div></section>
  <section class="sec"><h2>Nouveautés</h2><div class="grid g2">${news.map(newsCard).join('')}</div><p><a href="/nouveautes" data-link>Toutes les nouveautés →</a></p></section></div>`;
});

function newsCard(n) {
  return `<article class="panel"><span class="tag">${esc(n.category)}</span> <span class="hint">${esc(n.date)}</span><h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p><p><b>Pour le joueur :</b> ${esc(n.impact)}</p><p class="chips">${n.cookies.map((id) => cookieById(id) ? `<a class="chip" href="/cookies/${esc(id)}" data-link>${esc(dispName(cookieById(id)))}</a>` : '').join('')}</p><p class="hint">${srcLinks(n.sources)}</p></article>`;
}

route(/^\/nouveautes$/, () => {
  const cats = [...new Set(state.data.news.news.map((n) => n.category))];
  const l = [...state.data.news.news].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="wrap"><h1>Nouveautés</h1><div class="chips" id="newsf"><button class="chip" aria-pressed="true" data-c="">Tout</button>${cats.map((c) => `<button class="chip" aria-pressed="false" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><article class="panel news-hero"><span class="tag">À la une</span> <span class="hint">${esc(l[0].date)}</span><h2>${esc(l[0].title)}</h2><p>${esc(l[0].summary)}</p></article><div class="grid g2" id="newslist" style="margin-top:14px">${l.map(newsCard).join('')}</div></div>`;
}, () => {
  $('#newsf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#newsf').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const c = b.dataset.c; $('#newslist').innerHTML = [...state.data.news.news].sort((a, z) => z.date.localeCompare(a.date)).filter((n) => !c || n.category === c).map(newsCard).join(''); });
});

// --- Cookies
route(/^\/cookies$/, () => `<div class="wrap"><h1>Cookies</h1>
  <input id="q" type="search" placeholder="Rechercher un Cookie…" aria-label="Rechercher un Cookie" autocomplete="off">
  <div class="chips" id="fRar" role="group" aria-label="Filtre rareté">${RARITIES.map(([k, c]) => `<button class="chip chip-rar rar-${c}" data-k="${k}" aria-pressed="false">${cap(k)}</button>`).join('')}</div>
  <div class="chips" id="fEl" role="group" aria-label="Filtre élément">${Object.entries(EL).map(([k, v]) => `<button class="chip" data-k="${k}" aria-pressed="false">${v}</button>`).join('')}</div>
  <div class="chips" id="fRole" role="group" aria-label="Filtre rôle">${Object.entries(ROLE).map(([k, v]) => `<button class="chip" data-k="${k}" aria-pressed="false">${v}</button>`).join('')}</div>
  <p class="hint" id="count"></p><div class="grid g4" id="grid"></div></div>`, () => {
  const f = { q: '', rar: new Set(), el: new Set(), role: new Set() };
  const draw = () => {
    const q = norm(f.q);
    const l = state.data.cookies.cookies.filter((c) => (!q || norm(c.nameEn).includes(q) || norm(c.nameFr).includes(q)) && (!f.rar.size || f.rar.has(c.rarity)) && (!f.el.size || f.el.has(c.element)) && (!f.role.size || f.role.has(c.role)));
    $('#count').textContent = `${l.length} Cookie(s)`;
    $('#grid').innerHTML = l.map((c) => `<a class="ccard" href="/cookies/${esc(c.id)}" data-link data-id="${esc(c.id)}">${portrait(c, 'el-' + (c.element || 'none'))}<b>${esc(dispName(c))}</b>${altName(c) ? `<small>${esc(altName(c))}</small>` : ''}<span>${elTag(c)} ${roleTag(c)}</span>${rarBadge(c.rarity)}</a>`).join('') || '<p class="hint">Aucun résultat.</p>';
  };
  $('#q').addEventListener('input', (e) => { f.q = e.target.value; draw(); });
  for (const [id, set] of [['#fRar', f.rar], ['#fEl', f.el], ['#fRole', f.role]]) $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; set.has(b.dataset.k) ? set.delete(b.dataset.k) : set.add(b.dataset.k); b.setAttribute('aria-pressed', set.has(b.dataset.k)); draw(); });
  $('#grid').addEventListener('click', (e) => { const a = e.target.closest('.ccard'); if (a) state.fromRect = a.querySelector('.portrait').getBoundingClientRect(); });
  draw();
});

const makeH = () => ({ getLang, esc, state, list, kindTag, T_REC, portrait, elTag, roleTag, rarBadge, dispName, altName, lookupSea, weaponOf, cookieById, EL, ROLE, TYPE, cap });
route(/^\/cookies\/([\w-]+)$/, (m) => { const c = cookieById(m[1]); return c ? cookiePage(c, makeH()) : notFound(); }, (m) => {
  const c = cookieById(m[1]); if (!c) return; applyTheme(c);
  const b = $('#banner'); if (b && state.fromRect && !reduced()) { const r = b.getBoundingClientRect(), f = state.fromRect; b.style.setProperty('--dx', f.left + f.width / 2 - (r.left + r.width / 2) + 'px'); b.style.setProperty('--dy', f.top + f.height / 2 - (r.top + r.height / 2) + 'px'); b.style.setProperty('--s', Math.max(.15, f.width / r.width)); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  state.fromRect = null;
  wireCookiePage(document, reduced);
});

// --- Artefacts (artefacts uniquement)
route(/^\/artefacts$/, () => `<div class="wrap"><h1>Artefacts</h1><input id="aq" type="search" placeholder="Rechercher un artefact…" aria-label="Rechercher" autocomplete="off"><div id="alist"></div></div>`, () => {
  const draw = () => {
    const q = norm($('#aq').value); const r = state.data.artifacts.artifacts.filter((x) => !q || norm(x.nameEn).includes(q) || norm(x.nameFr).includes(q));
    $('#alist').innerHTML = RARITIES.map(([ra, cl]) => { const rr = r.filter((x) => x.rarity === ra); return rr.length ? `<h2><span class="rar rar-${cl}">${cap(ra)}</span> <small class="hint">${rr.length}</small></h2><div class="grid g4">${rr.map((x) => itemTile(x, `/artefacts/${esc(x.id)}`)).join('')}</div>` : ''; }).join('') || '<p class="hint">Aucun résultat.</p>';
  };
  $('#aq').addEventListener('input', draw); draw();
});
route(/^\/artefacts\/([\w-]+)$/, (m) => {
  const a = state.data.artifacts.artifacts.find((x) => x.id === m[1]); if (!a) return notFound();
  const users = state.data.cookies.cookies.filter((c) => (c.detail?.artifacts || []).some((x) => x.id === a.id));
  return `<div class="wrap"><a class="backlink" href="/artefacts" data-link>← Retour aux artefacts</a><h1>${esc(dispName(a))}</h1>${a.image ? `<img class="art-big${a.square ? ' sq' : ''}" src="${esc(a.image)}" alt="${esc(a.nameEn)}">` : ''}<p>${rarBadge(a.rarity)}${altName(a) ? ` <span class="hint">${esc(altName(a))}</span>` : ''}</p>
  ${users.length ? `<div class="panel" style="margin-top:12px"><h3>Cookies</h3><div class="team">${users.map((c) => miniMember(c.id)).join('')}</div></div>` : ''}</div>`;
});

// --- Armes
route(/^\/armes$/, () => `<div class="wrap"><h1>Armes</h1><input id="wq" type="search" placeholder="Rechercher une arme ou un Cookie…" aria-label="Rechercher" autocomplete="off"><p class="hint" id="wcount"></p><div class="grid g4" id="wlist"></div></div>`, () => {
  const draw = () => {
    const q = norm($('#wq').value);
    const r = state.data.artifacts.weapons.filter((w) => { const c = cookieById(w.cookie); return !q || norm(w.nameEn).includes(q) || norm(c?.nameEn).includes(q) || norm(c?.nameFr).includes(q); });
    $('#wcount').textContent = `${r.length}`;
    $('#wlist').innerHTML = r.map((w) => { const c = cookieById(w.cookie); return `<a class="ccard item-card" href="/armes/${esc(w.id)}" data-link><img class="art-img sq" src="${esc(w.image)}" alt="${esc(w.nameEn)}" loading="lazy"><b>${esc(dispName(w))}</b>${c ? `<span class="wcookie">${portrait(c, 'xs')}<small>${esc(dispName(c))}</small></span>` : ''}</a>`; }).join('') || '<p class="hint">Aucun résultat.</p>';
  };
  $('#wq').addEventListener('input', draw); draw();
});
route(/^\/armes\/([\w-]+)$/, (m) => {
  const w = state.data.artifacts.weapons.find((x) => x.id === m[1]); if (!w) return notFound(); const c = cookieById(w.cookie);
  return `<div class="wrap"><a class="backlink" href="/armes" data-link>← Retour aux armes</a><h1>${esc(dispName(w))}</h1><img class="art-big sq" src="${esc(w.image)}" alt="${esc(w.nameEn)}">${altName(w) ? `<p class="hint">${esc(altName(w))}</p>` : ''}
  ${c ? `<div class="panel" style="margin-top:12px"><h3>Cookie</h3><div class="team">${miniMember(c.id, `<br>${elTag(c)}`)}</div></div>` : ''}</div>`;
});

// --- Sets d'équipement
route(/^\/sets$/, () => `<div class="wrap"><h1>Sets d'équipement</h1><input id="sq" type="search" placeholder="Rechercher un set…" aria-label="Rechercher" autocomplete="off"><div class="grid g4" id="slist"></div></div>`, () => {
  const draw = () => { const q = norm($('#sq').value); $('#slist').innerHTML = state.data.artifacts.sets.filter((x) => !q || norm(x.nameEn).includes(q)).map((x) => itemTile(x, `/sets/${esc(x.id)}`)).join('') || '<p class="hint">Aucun résultat.</p>'; };
  $('#sq').addEventListener('input', draw); draw();
});
route(/^\/sets\/([\w-]+)$/, (m) => {
  const a = state.data.artifacts.sets.find((x) => x.id === m[1]); if (!a) return notFound();
  const users = state.data.cookies.cookies.filter((c) => (c.detail?.builds || []).some((b) => b.setId === a.id));
  return `<div class="wrap"><a class="backlink" href="/sets" data-link>← Retour aux sets</a><h1>${esc(dispName(a))}</h1>${a.image ? `<img class="art-big" src="${esc(a.image)}" alt="${esc(a.nameEn)}">` : ''}${users.length ? `<div class="panel" style="margin-top:12px"><h3>Cookies</h3><div class="team">${users.map((c) => miniMember(c.id)).join('')}</div></div>` : ''}</div>`;
});

// --- Seasonites : boutons → passif, bonus et Cookies adaptés
const SEA_GROUPS = [['rouge', 'Pepper Ruby'], ['bleue', 'Sodamarine'], ['jaune', 'Lemongracite'], ['rose', 'Lychee Coral'], ['grise (pâle)', 'Vanilla Almond'], ['verte', 'Verte'], ['violette', 'Violette'], ['turquoise', 'Turquoise']];
route(/^\/seasonites$/, () => {
  const list = state.data.artifacts.seasonites || [];
  return `<div class="wrap"><h1>Seasonites</h1>
  <div class="chips" id="seaf" role="group" aria-label="Couleur"><button class="chip" data-g="" aria-pressed="true">Toutes</button>${SEA_GROUPS.filter(([c]) => list.some((x) => x.color === c)).map(([c, n]) => `<button class="chip" data-g="${esc(c)}" aria-pressed="false">${esc(n)}</button>`).join('')}</div>
  <div class="sea-detail" id="seadet" aria-live="polite"></div>
  <div class="sea-grid" id="seagrid" role="group" aria-label="Seasonites">${list.map((x) => `<button type="button" class="sea-btn" data-id="${esc(x.id)}" data-g="${esc(x.color)}" aria-pressed="false" aria-label="${esc(x.nameEn)}"><img src="${esc(x.image)}" alt="" width="64" height="64" loading="lazy"><span>${esc(x.symbol)}</span></button>`).join('')}</div></div>`;
}, () => {
  const list = state.data.artifacts.seasonites || [];
  const use = {};
  for (const c of state.data.cookies.cookies) {
    const z = c.detail?.sesamites; if (!z) continue;
    for (const [k, arr] of [['pre', z.preferred], ['alt', z.alternatives]]) for (const p of arr || []) for (const id of p.ids || []) (use[id] ||= []).push({ c, k });
  }
  const cookieChip = ({ c, k }) => `<a class="member${k === 'pre' ? ' best' : ''}" href="/cookies/${esc(c.id)}" data-link>${portrait(c, 'sm')}<b>${k === 'pre' ? '<span class="bestmark" aria-label="Recommandé">★</span> ' : ''}${esc(dispName(c))}</b></a>`;
  const show = (id, scroll) => {
    const x = list.find((s) => s.id === id); if (!x) return;
    document.querySelectorAll('.sea-btn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
    const u = (use[id] || []).sort((a, b) => (a.k === 'pre' ? 0 : 1) - (b.k === 'pre' ? 0 : 1));
    const e = x.effect;
    $('#seadet').innerHTML = `<article class="panel sea-panel fade"><img src="${esc(x.image)}" alt="${esc(x.nameEn)}" width="96" height="96"><div><h2>${esc(dispName(x))}</h2><p class="chips"><span class="tag">${esc(x.symbol)}</span>${x.rarity ? `<span class="tag">${esc(cap(x.rarity))}</span>` : ''}</p>
      ${e ? `<h3>Passif</h3><p><b>${esc(e.nameEn)}</b><br>${esc(e.triggerFr)}<br>${esc(e.textFr)}</p>` : ''}
      ${x.secondary?.fr?.length ? `<h3>Bonus</h3><ul class="chips-ul">${x.secondary.fr.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      ${u.length ? `<h3>Cookies adaptés</h3><div class="team">${u.map(cookieChip).join('')}</div>` : ''}</div></article>`;
    history.replaceState({}, '', `/seasonites?s=${id}`);
    if (scroll && !reduced()) $('#seadet').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  $('#seagrid').addEventListener('click', (e) => { const b = e.target.closest('.sea-btn'); if (b) show(b.dataset.id, true); });
  $('#seaf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#seaf').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const g = b.dataset.g; document.querySelectorAll('.sea-btn').forEach((s) => { s.hidden = !!g && s.dataset.g !== g; }); const first = [...document.querySelectorAll('.sea-btn')].find((s) => !s.hidden); if (first) show(first.dataset.id); });
  const pre = new URLSearchParams(location.search).get('s');
  const start = list.find((x) => x.id === pre) || list[0]; if (start) show(start.id);
});

// --- Team Builder
route(/^\/team-builder$/, () => {
  const modes = [['', 'Aucun mode particulier'], ...state.data.modes.modes.filter((m) => ['abyss', 'raid', 'adventure', 'glass-labyrinth'].includes(m.id)).map((m) => [m.id, dispName(m)])];
  const q = new URLSearchParams(location.search);
  return `<div class="wrap"><h1>Team Builder</h1><div class="panel"><div class="row"><div><label for="mode">Mode</label><select id="mode">${modes.map(([v, l]) => `<option value="${v}" ${q.get('mode') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>
  <details open><summary>Cookies disponibles</summary><div class="chips" id="pool">${state.data.cookies.cookies.map((c) => `<button class="chip" data-id="${esc(c.id)}" aria-pressed="false">${esc(dispName(c))}</button>`).join('')}</div></details>
  <div class="chips"><button class="btn btn-gold" id="gen">Générer des équipes</button></div><p class="hint">Équipe de 3 Cookies.</p></div><div id="out" style="margin-top:16px"></div></div>`;
}, () => {
  const sel = new Set();
  $('#pool').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); });
  const ctx = () => ({ effects: state.data.synergies.effects, modeId: $('#mode').value || null });
  const teamHtml = (t, idx, extra = '') => `<article class="panel fade" style="margin-bottom:12px"><h3>${extra || `Équipe ${idx}`}</h3><div class="team">${t.members.map((c) => miniMember(c.id, `<br><span class="tag">${ROLE[c.role]}</span>`)).join('')}</div>${t.notes?.length ? `<h4>Synergies</h4><ul>${t.notes.map((n) => `<li class="ok">${esc(n)}</li>`).join('')}</ul>` : ''}${t.warnings?.length ? `<h4>Points faibles</h4><ul>${t.warnings.map((n) => `<li class="warn">${esc(n)}</li>`).join('')}</ul>` : ''}<p class="hint">Score ${t.score}</p>${t.substitutes?.length ? `<p class="hint">Remplaçants : ${t.substitutes.map((s) => `${esc(dispName(cookieById(s.with)))} pour ${esc(dispName(cookieById(s.replace)))}`).join(' · ')}</p>` : ''}</article>`;
  $('#gen').addEventListener('click', () => {
    const res = buildTeams([...sel].map(cookieById).filter(Boolean), ctx());
    $('#out').innerHTML = (res.teams.map((t, i) => teamHtml(t, i + 1)).join('')) + (res.missing.length ? `<div class="panel"><ul>${res.missing.map((x) => `<li class="warn">${esc(x)}</li>`).join('')}</ul></div>` : '') || '<p class="hint">Sélectionnez des Cookies.</p>';
  });
  const pre = new URLSearchParams(location.search).get('team');
  if (pre) { const ms = pre.split(',').map(cookieById).filter(Boolean); ms.forEach((c) => sel.add(c.id)); $('#pool').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', sel.has(b.dataset.id))); const e = evaluateTeam(ms, ctx()); $('#out').innerHTML = e.valid ? teamHtml(e, 0, 'Équipe importée') : `<div class="panel"><div class="team">${ms.map((c) => miniMember(c.id)).join('')}</div><ul>${e.warnings.map((w) => `<li class="warn">${esc(w)}</li>`).join('')}</ul></div>`; }
});

route(/^\/credits$/, () => `<div class="wrap"><h1>Crédits et sources</h1><p>Fan-site non officiel. CookieRun et Tower of Adventures, ainsi que leurs visuels, appartiennent à Devsisters / OvenGames.</p><ul>${Object.values(state.data.sources).filter((s) => KIND[s.kind]).map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> — ${esc(KIND[s.kind][1])}</li>`).join('')}</ul></div>`);

function notFound() { return `<div class="wrap"><h1>Page introuvable</h1><a href="/" data-link>Retour à l'accueil</a></div>`; }

// ---------- routeur ----------
const LEGACY = [[/^\/personnages(\/|$)/, '/cookies$1']];
function render() {
  document.body.className = ''; document.body.removeAttribute('style');
  let path = location.pathname.replace(/\/+$/, '') || '/';
  for (const [re, to] of LEGACY) if (re.test(path)) { path = path.replace(re, to); history.replaceState({}, '', path + location.search + location.hash); }
  { const seg = path.split('/').filter(Boolean); document.documentElement.dataset.page = !seg.length ? 'home' : seg[0] === 'cookies' && seg[1] ? 'fiche' : seg[0]; }
  for (const [re, fn, after] of views) { const m = path.match(re); if (m) { $('#main').innerHTML = fn(m); document.title = tr($('#main h1')?.textContent || 'Accueil') + ' — ' + tr('Compagnon de la Tour'); after?.(m); break; } }
  document.querySelectorAll('nav a').forEach((a) => { const h = a.getAttribute('href'); a.toggleAttribute('aria-current', h === '/' ? path === '/' : path.startsWith(h)); if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page'); });
  $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  if (!location.hash) window.scrollTo(0, 0); else document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
function go(url) { history.pushState({}, '', url); render(); }
document.addEventListener('click', (e) => { const a = e.target.closest('a[data-link]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return; const u = new URL(a.href); if (u.origin !== location.origin) return; if (u.pathname === location.pathname && u.hash) return; e.preventDefault(); const c = a.closest('.ccard'); const pe = c && c.querySelector('.portrait'); if (pe) state.fromRect = pe.getBoundingClientRect(); go(u.pathname + u.search + u.hash); });
window.addEventListener('popstate', render);
$('#burger').addEventListener('click', () => { const o = $('#nav').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); });

(async function init() {
  await initI18n(); wireLang();
  try { const r = await fetch('/data.json'); if (!r.ok) throw new Error(r.status); state.data = await r.json(); } catch (e) { $('#main').innerHTML = `<div class="wrap"><p class="panel">Impossible de charger les données (${esc(e.message)}).</p></div>`; return; }
  render();
})();
window.addEventListener('langchange', () => { if (state.data) render(); });
function wireLang() {
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === getLang()));
}
