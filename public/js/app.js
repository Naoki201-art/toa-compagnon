import { cookiePage, wireCookiePage, applyTheme } from './cookiepage.js';
import { initI18n, setLang, getLang, LANGS, tr, trTitle } from './i18n.js';
import { buildTeams, evaluateTeam, MODE_RULES } from './builder.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const EL = { fire: 'Feu', water: 'Eau', earth: 'Terre', wind: 'Vent', light: 'Lumière', dark: 'Ombre', mystic: 'Mystic' };
const ROLE = { fighter: 'Fighter', tagger: 'Tagger', support: 'Support' };
const TYPE = { smash: 'Smash', slash: 'Slash', magic: 'Magic', ranged: 'Ranged', assist: 'Assist' };
const KIND = { 'officiel': ['officiel', 'Officiel'], 'wiki-communautaire': ['comm', 'Wiki communautaire'], 'presse': ['comm', 'Presse'], 'communautaire-classement': ['comm', 'Classement communautaire'], 'recommandation-communautaire': ['comm', 'Recommandation communautaire'] };
const state = { data: null, user: null, roster: {}, teams: [], fromRect: null };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

async function api(method, path, body) {
  const r = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
  return j;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

const lookupSea = (id) => (state.data.artifacts.seasonites || []).find((x) => x.id === id);
const cookieById = (id) => state.data.cookies.cookies.find((c) => c.id === id);
const modeById = (id) => state.data.modes.modes.find((m) => m.id === id);
const src = (id) => state.data.sources[id];
// Noms selon la langue : EN = nom anglais ; FR = nom français fourni ; KO = nom coréen (nameKo) sinon nom anglais (aucun nom coréen inventé).
const dispName = (o) => { const l = getLang(); return (l === 'fr' ? o.nameFr : l === 'ko' ? o.nameKo : '') || o.nameEn; };
const altName = (o) => { const l = getLang(); const n = dispName(o); return n !== o.nameEn ? o.nameEn : (l === 'fr' ? '' : ''); };
const names = (o) => { const a = altName(o); return `${esc(dispName(o))}${a ? `<small>${esc(a)}</small>` : (getLang() === 'fr' ? '<small>nom FR à fournir</small>' : '')}`; };
const frTag = (o) => (getLang() === 'fr' && o.nameFr && o.nameFrStatus === 'provisoire') ? '<span class="tag prov">traduction provisoire</span>' : '';
const modeName = (m) => `${esc(dispName(m))}${altName(m) ? ` <small class="hint">(${esc(altName(m))})</small>` : ''}`;
const noFr = (o) => getLang() === 'fr' && !o.nameFr;
const srcLinks = (ids = []) => ids.map((i) => src(i)).filter(Boolean).map((s) => { const [cls, lab] = KIND[s.kind] || ['comm', s.kind]; return `<span class="tag ${cls}">${lab}</span> <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.date ? ` <span class="hint">(${esc(s.date)})</span>` : ''}`; }).join('<br>');
const missing = (list) => list?.length ? `<p class="missing">À compléter : ${list.map(esc).join(', ')}.</p>` : '';
const portrait = (c, cls = '') => `<div class="portrait ${c.portrait ? '' : 'noimg'} ${cls} el-${c.element || 'none'}" role="img" aria-label="Emplacement du portrait de ${esc(c.nameEn)}">${c.portrait ? `<img src="${esc(c.portrait)}" alt="" loading="lazy">` : esc(c.nameEn.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join(''))}</div>`;
const elTag = (c) => c.element ? `<span class="tag">${EL[c.element]}</span>` : '<span class="tag todo">élément ?</span>';
const roleTag = (c) => c.role ? `<span class="tag">${ROLE[c.role]}</span>` : '<span class="tag todo">rôle ?</span>';
const miniMember = (id, extra = '') => { const c = cookieById(id); return c ? `<a class="member" href="/personnages/${esc(c.id)}" data-link>${portrait(c, 'sm')}<b>${esc(dispName(c))}</b><br>${elTag(c)}${extra}</a>` : ''; };

async function loadSession() {
  try { state.user = (await api('GET', '/auth/me')).user; } catch { state.user = null; }
  state.roster = {}; state.teams = []; state.upcoming = [];
  if (state.user?.isAdmin) { try { state.upcoming = (await api('GET', '/admin/upcoming')).cookies; } catch {} }
  $('#nav-admin')?.remove();
  if (state.user?.isAdmin) $('#nav').insertAdjacentHTML('beforeend', '<a id="nav-admin" href="/admin/a-venir" data-link>À venir (admin)</a>');
  if (state.user) {
    try { for (const r of (await api('GET', '/roster')).roster) state.roster[r.cookieId] = r; state.teams = (await api('GET', '/teams')).teams; } catch {}
  }
  const b = $('#login-btn'); b.textContent = state.user ? `Mon compte (${state.user.displayName})` : 'Se connecter';
}

// ---------- vues ----------
const views = [];
const route = (re, fn, after) => views.push([re, fn, after]);

route(/^\/$/, () => {
  const d = state.data; const s4 = d.seasons.seasons.at(-1);
  const news = [...d.news.news].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const mine = state.user ? `<div class="panel fade"><h3>Mon espace</h3><p>${Object.values(state.roster).filter((r) => r.owned).length} Cookie(s) dans votre roster · ${state.teams.length} équipe(s) enregistrée(s).</p><div class="chips"><a class="btn btn-sm" href="/personnages?mine=1" data-link>Mon roster</a><a class="btn btn-sm" href="/team-builder" data-link>Mes équipes</a></div></div>` : '';
  return `<div class="wrap">
  <section class="hero"><div class="stars"></div><div><span class="tag">Fan-site non officiel · en français</span><h1>Gravissez la Tour avec les bons Cookies</h1><p>Fiches Cookie, passifs, progression, modes et Team Builder qui applique les vraies règles. Chaque donnée porte sa source ; ce qui n'est pas vérifié est signalé.</p><div class="chips"><a class="btn btn-gold" href="/personnages" data-link>Voir les Cookies</a><a class="btn" href="/team-builder" data-link>Team Builder</a></div></div><div class="hero-art" aria-hidden="true"></div></section>
  <div class="grid g2" style="margin-top:16px">
   <div class="panel"><h3>Saison / mode en cours</h3><p class="missing">${esc(d.seasons.currentNote)}</p><p>Dernière saison documentée : <b>${esc(s4.nameEn)}</b> (Saison ${s4.number} de l'Abysse).</p><a class="btn btn-sm" href="/modes/abyss" data-link>Voir l'Abysse</a></div>
   ${mine}
  </div>
  <section class="sec"><h2>Nouveautés</h2><div class="grid g2">${news.map(newsCard).join('')}</div><p><a href="/nouveautes" data-link>Toutes les nouveautés →</a></p></section>
  <section class="sec"><div class="grid g2"><a class="panel" style="text-decoration:none;color:inherit" href="/personnages" data-link><h3>${d.cookies.cookies.length} Cookies</h3><p>Catalogue avec recherche FR/EN. ${d.cookies.cookies.filter((c) => c.element).length} ont un élément vérifié.</p></a><a class="panel" style="text-decoration:none;color:inherit" href="/team-builder" data-link><h3>Team Builder</h3><p>Équipes selon votre roster et le mode choisi.</p></a></div></section></div>`;
});

function newsCard(n) {
  return `<article class="panel"><span class="tag">${esc(n.category)}</span> <span class="hint">${esc(n.date)}</span><h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p><p><b>Pour le joueur :</b> ${esc(n.impact)}</p><p class="chips">${n.cookies.map((id) => cookieById(id) ? `<a class="chip" href="/personnages/${esc(id)}" data-link>${esc(dispName(cookieById(id)))}</a>` : '').join('')}${n.modes.map((id) => modeById(id) ? `<a class="chip" href="/modes/${esc(id)}" data-link>${esc(dispName(modeById(id)))}</a>` : '').join('')}</p><p class="hint">${srcLinks(n.sources)}</p></article>`;
}

route(/^\/nouveautes$/, () => {
  const cats = [...new Set(state.data.news.news.map((n) => n.category))];
  const list = [...state.data.news.news].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="wrap"><h1>Nouveautés</h1><div class="chips" id="newsf"><button class="chip" aria-pressed="true" data-c="">Tout</button>${cats.map((c) => `<button class="chip" aria-pressed="false" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><article class="panel news-hero"><span class="tag">À la une</span> <span class="hint">${esc(list[0].date)}</span><h2>${esc(list[0].title)}</h2><p>${esc(list[0].summary)}</p></article><div class="grid g2" id="newslist" style="margin-top:14px">${list.map(newsCard).join('')}</div></div>`;
}, () => {
  $('#newsf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#newsf').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const c = b.dataset.c; $('#newslist').innerHTML = [...state.data.news.news].sort((a, z) => z.date.localeCompare(a.date)).filter((n) => !c || n.category === c).map(newsCard).join('') || '<p class="hint">Aucune actualité.</p>'; });
});

// --- Catalogue
route(/^\/personnages$/, () => {
  const mineOnly = new URLSearchParams(location.search).get('mine') === '1';
  return `<div class="wrap"><h1>Personnages</h1><p class="hint">Recherche par nom français ou anglais. Les éléments et rôles absents sont marqués « ? » : aucune valeur n'est inventée.</p>
  <input id="q" type="search" placeholder="Rechercher un Cookie (FR ou EN)…" aria-label="Rechercher un Cookie" autocomplete="off">
  <div class="chips" id="fEl" aria-label="Filtre élément">${Object.entries(EL).map(([k, v]) => `<button class="chip" data-k="${k}" aria-pressed="false">${v}</button>`).join('')}</div>
  <div class="chips" id="fRole" aria-label="Filtre rôle">${Object.entries(ROLE).map(([k, v]) => `<button class="chip" data-k="${k}" aria-pressed="false">${v}</button>`).join('')}${state.user ? `<button class="chip" id="fMine" aria-pressed="${mineOnly}">Mes Cookies</button>` : ''}</div>
  <p class="hint" id="count"></p><div class="grid g4" id="grid"></div></div>`;
}, () => {
  const f = { q: '', el: new Set(), role: new Set(), mine: new URLSearchParams(location.search).get('mine') === '1' && !!state.user };
  const draw = () => {
    const q = norm(f.q);
    const list = state.data.cookies.cookies.filter((c) => (!q || norm(c.nameEn).includes(q) || norm(c.nameFr).includes(q)) && (!f.el.size || f.el.has(c.element)) && (!f.role.size || f.role.has(c.role)) && (!f.mine || state.roster[c.id]?.owned));
    $('#count').textContent = `${list.length} Cookie(s)`;
    $('#grid').innerHTML = list.map((c) => `<a class="ccard" href="/personnages/${esc(c.id)}" data-link data-id="${esc(c.id)}">${portrait(c, 'el-' + (c.element || 'none'))}<b>${esc(dispName(c))}</b><small>${altName(c) ? esc(altName(c)) : (noFr(c) ? 'nom FR à fournir' : '')}</small><span>${elTag(c)} ${roleTag(c)}</span>${c.rarity ? ` <span class="rar rar-${({ commun: 'common', rare: 'rare', 'épique': 'epic', 'légendaire': 'legend' })[c.rarity] || 'common'}">${esc(c.rarity)}</span>` : ''}${state.roster[c.id]?.owned ? ' <span class="tag officiel">possédé</span>' : ''}</a>`).join('') || '<p class="hint">Aucun résultat.</p>';
  };
  $('#q').addEventListener('input', (e) => { f.q = e.target.value; draw(); });
  for (const [id, set] of [['#fEl', f.el], ['#fRole', f.role]]) $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; set.has(b.dataset.k) ? set.delete(b.dataset.k) : set.add(b.dataset.k); b.setAttribute('aria-pressed', set.has(b.dataset.k)); draw(); });
  $('#fMine')?.addEventListener('click', (e) => { f.mine = !f.mine; e.currentTarget.setAttribute('aria-pressed', f.mine); draw(); });
  $('#grid').addEventListener('click', (e) => { const a = e.target.closest('.ccard'); if (a) state.fromRect = a.querySelector('.portrait').getBoundingClientRect(); });
  draw();
});

// --- Fiche Cookie (gabarit commun ; données dans data/details/<id>.json)
const T_GAME = '<span class="tag officiel">Donnée du jeu</span>';
const T_REC = '<span class="tag site">Recommandation de build</span>';
const T_TODO = '<span class="tag todo">À vérifier</span>';
const kindTag = (k) => (k === 'recommandation' || k === 'recommandation-communautaire') ? T_REC : T_GAME;
const todo = (t) => `<p class="missing">${T_TODO} ${esc(t)}</p>`;
const list = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

function teamCard(t, c) {
  const mode = t.mode ? modeById(t.mode) : null;
  const subs = (t.substitutes || []).map((s) => `<li>${esc(dispName(cookieById(s.with) || { nameEn: s.with }))} à la place de ${esc(dispName(cookieById(s.replace) || { nameEn: s.replace }))}${s.why ? ` — ${esc(s.why)}` : ''}</li>`).join('');
  return `<div class="panel"><div class="chips" style="margin:0 0 6px">${kindTag(t.kind)}${mode ? `<span class="tag">${esc(dispName(mode))}</span>` : t.element ? `<span class="tag">${EL[t.element]}</span>` : '<span class="tag todo">mode à préciser</span>'}</div><b>${esc(t.label)}</b>
  <div class="team" style="margin:10px 0">${t.members.map((id) => miniMember(id, id === c.id ? '<br><span class="tag site">ce Cookie</span>' : `<br><span class="tag">${ROLE[cookieById(id)?.role] || '?'}</span>`)).join('')}</div>
  ${t.role ? `<p><b>Rôle de ${esc(dispName(c))} :</b> ${esc(t.role)}</p>` : todo('Rôle du Cookie dans cette équipe non renseigné.')}
  ${t.synergies?.length ? `<p><b>Synergies</b></p>${list(t.synergies)}` : todo('Synergies non renseignées.')}
  ${subs ? `<p><b>Remplaçants</b></p><ul>${subs}</ul>` : (t.substitutes ? '' : '<p class="hint">Aucun remplaçant renseigné.</p>')}
  ${t.why ? `<p>${esc(t.why)}</p>` : ''}${t.reference ? `<p class="hint">${esc(t.reference)}</p>` : ''}${t.sources ? `<p class="hint">${srcLinks(t.sources)}</p>` : ''}
  <a class="btn btn-sm" href="/team-builder?team=${t.members.join(',')}${t.mode ? '&mode=' + esc(t.mode) : ''}" data-link>Envoyer au Team Builder</a></div>`;
}

const denied = () => `<div class="wrap"><h1>Accès réservé</h1><p class="panel">Cette page est réservée à l'administrateur du site.</p></div>`;
route(/^\/admin\/a-venir$/, () => {
  if (!state.user?.isAdmin) return denied();
  const l = state.upcoming || [];
  return `<div class="wrap"><h1>Cookies à venir</h1><p class="hint">Page privée (administrateur). Ces Cookies ne sont pas encore sortis : rien ici n'est visible du public ni utilisé dans le Team Builder. Les champs inconnus restent « à vérifier ».</p><div class="grid" id="upgrid">${l.map((c) => `<a class="ccard" href="/admin/a-venir/${esc(c.id)}" data-link>${portrait(c, 'el-' + (c.element || 'none'))}<b>${esc(dispName(c))}</b><small>${esc(c.nameStatus || '')}</small><span>${elTag(c)} ${roleTag(c)}</span><span class="tag prov">à venir</span></a>`).join('') || '<p>Aucun Cookie à venir enregistré.</p>'}</div></div>`;
});
const getC = (m) => m.input.startsWith('/admin/') ? (state.upcoming || []).find((x) => x.id === m[1]) : cookieById(m[1]);
const makeH = () => ({ getLang, esc, state, list, todo, kindTag, T_GAME, T_REC, T_TODO, portrait, elTag, roleTag, dispName, srcLinks, lookupSea, progressForm, cookieById, modeById, TYPE, EL, ROLE, frTag, missing });
route(/^\/(?:personnages|admin\/a-venir)\/([\w-]+)$/, (m) => {
  const up = m.input.startsWith('/admin/');
  if (up && !state.user?.isAdmin) return denied();
  const c = getC(m); if (!c) return notFound();
  return cookiePage(c, up, makeH());
}, (m) => {
  if (m.input.startsWith('/admin/') && !state.user?.isAdmin) return;
  const c = getC(m); applyTheme(c);
  const b = $('#banner'); if (b && state.fromRect && !reduced()) { const r = b.getBoundingClientRect(), f = state.fromRect; b.style.setProperty('--dx', f.left + f.width / 2 - (r.left + r.width / 2) + 'px'); b.style.setProperty('--dy', f.top + f.height / 2 - (r.top + r.height / 2) + 'px'); b.style.setProperty('--s', Math.max(.15, f.width / r.width)); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  state.fromRect = null;
  wireCookiePage(document, reduced);
  const form = $('#progform'); if (!form) return;
  form.addEventListener('submit', async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); try { const r = await api('PUT', `/roster/${m[1]}`, { owned: form.owned.checked, level: v.level, skillLevel: v.skillLevel, promotion: v.promotion, affection: v.affection, equipment: { artifact: v.artifact, weapon: v.weapon, pieces: v.pieces, seasonite: v.seasonite } }); state.roster[m[1]] = r.roster; toast('Progression enregistrée'); render(); } catch (err) { toast(err.message); } });
  $('#unown')?.addEventListener('click', async () => { await api('DELETE', `/roster/${m[1]}`); delete state.roster[m[1]]; toast('Retiré du roster'); render(); });
});

function progressForm(c, r) {
  const eq = r?.equipment || {}; const sig = c.detail?.signature;
  const rec = sig ? `<p><b>Artefact :</b> ${esc(sig.artifactEn)}<br><b>Arme :</b> ${esc(sig.weaponEn)}</p>` : '<p class="hint">Aucun build conseillé vérifié.</p>';
  return `<div class="compare"><form id="progform" class="panel cur"><span class="tag officiel">Mon build actuel</span>
  <label><input type="checkbox" name="owned" style="width:auto;min-height:0" ${r?.owned !== false && r ? 'checked' : ''}> Je possède ce Cookie</label>
  <div class="row"><div><label for="lv">Niveau (1–60)</label><input id="lv" name="level" type="number" inputmode="numeric" min="1" max="60" value="${esc(r?.level ?? '')}"></div><div><label for="sl">Compétences (1–12)</label><input id="sl" name="skillLevel" type="number" inputmode="numeric" min="1" max="12" value="${esc(r?.skillLevel ?? '')}"></div></div>
  <div class="row"><div><label for="pr">Promotion (★0–5)</label><input id="pr" name="promotion" type="number" inputmode="numeric" min="0" max="5" value="${esc(r?.promotion ?? '')}"></div><div><label for="af">Affection (1–20)</label><input id="af" name="affection" type="number" inputmode="numeric" min="1" max="20" value="${esc(r?.affection ?? '')}"></div></div>
  <label for="ar">Artefact</label><input id="ar" name="artifact" value="${esc(eq.artifact ?? '')}" maxlength="120"><label for="wp">Arme</label><input id="wp" name="weapon" value="${esc(eq.weapon ?? '')}" maxlength="120"><label for="pc">Pièces / sets d'équipement</label><input id="pc" name="pieces" value="${esc(eq.pieces ?? '')}" maxlength="120"><label for="se">Seasonite</label><input id="se" name="seasonite" value="${esc(eq.seasonite ?? '')}" maxlength="120">
  <div class="chips"><button class="btn btn-gold" type="submit">Enregistrer</button>${r ? '<button type="button" class="btn btn-danger" id="unown">Retirer</button>' : ''}</div></form>
  <div class="panel rec"><span class="tag site">Build conseillé</span>${rec}<p class="hint">Comparez avec votre build à gauche.</p></div></div>`;
}

// --- Artefacts
const equipGroups = () => { const a = state.data.artifacts; return [['artefacts', 'Artefacts', a.artifacts], ['sets', "Sets d'équipement", a.sets], ['armes', 'Armes', [...a.equipment, ...a.weapons]], ['sesamites', 'Sésamites (Seasonites)', a.seasonites || []]]; };
route(/^\/artefacts$/, () => {
  const a = state.data.artifacts;
  return `<div class="wrap"><h1>Artefacts et équipements</h1><p class="missing">${esc(a.meta.note)}</p>
  <input id="aq" type="search" placeholder="Rechercher un artefact, un set ou une arme…" aria-label="Rechercher" autocomplete="off"><div class="chips" id="agrp"><button class="chip" data-g="" aria-pressed="true">Tout</button>${equipGroups().map(([k, l, arr]) => `<button class="chip" data-g="${k}" aria-pressed="false">${l} (${arr.length})</button>`).join('')}</div>
  <div id="alist"></div><h2>Seasonites</h2><p>${esc(state.data.progression.systems.find((x) => x.id === 'seasonite').info)}</p></div>`;
}, () => {
  let g = '';
  const draw = () => { const q = norm($('#aq').value); $('#alist').innerHTML = equipGroups().filter(([k]) => !g || k === g).map(([k, l, arr]) => { const r = arr.filter((x) => !q || norm(x.nameEn).includes(q) || norm(x.nameFr).includes(q) || norm(x.color).includes(q) || norm(x.symbol).includes(q) || (x.aliases || []).some((al) => norm(al).includes(q))); const card = (x) => `<a class="ccard" href="/artefacts/${esc(x.id)}" data-link>${x.image ? `<img class="art-img${x.square ? ' sq' : ''}" src="${esc(x.image)}" alt="Illustration de ${esc(x.nameEn)}" loading="lazy">` : `<div class="portrait noimg el-none">${esc(x.nameEn[0])}</div>`}<b>${esc(dispName(x))}</b><small>${altName(x) ? esc(altName(x)) : (getLang() === 'fr' ? (x.nameStatus ? 'nom provisoire' : 'nom FR à fournir') : '')}</small>${x.rarity ? `<span class="tag">${esc(x.rarity)}</span>` : ''}</a>`;
    if (k === 'artefacts') return `<h2>${l} <small class="hint">${r.length} · classés par rareté puis par ordre de sortie du Cookie</small></h2>` + ['commun', 'rare', 'épique', 'légendaire'].map((ra) => { const rr = r.filter((x) => x.rarity === ra); return rr.length ? `<h3>${ra[0].toUpperCase() + ra.slice(1)} <small class="hint">${rr.length}</small></h3><div class="grid g4">${rr.map(card).join('')}</div>` : ''; }).join('') || '<p class="hint">Aucun résultat.</p>';
    return `<h2>${l} <small class="hint">${r.length}</small></h2><div class="grid g4">${r.map(card).join('') || '<p class="hint">Aucun résultat.</p>'}</div>`; }).join(''); };
  $('#aq').addEventListener('input', draw);
  $('#agrp').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; g = b.dataset.g; $('#agrp').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); });
  draw();
});
route(/^\/artefacts\/([\w-]+)$/, (m) => {
  const all = equipGroups().flatMap(([, , arr]) => arr); const a = all.find((x) => x.id === m[1]); if (!a) return notFound();
  const owner = a.signatureOf && cookieById(a.signatureOf);
  const users = state.data.cookies.cookies.filter((c) => (a.cookies || []).includes(c.id) || (c.detail && ((c.detail.builds || []).some((b) => b.setId === a.id || b.weaponId === a.id) || (c.detail.artifacts || []).some((x) => x.id === a.id) || (c.detail.builds || []).some((b) => b.seasoniteId === a.id) || c.detail.equipment?.weaponEn === a.nameEn)));
  return `<div class="wrap"><a class="backlink" href="/artefacts" data-link>← Retour aux artefacts et équipements</a><h1>${esc(dispName(a))}</h1>${a.image ? `<img class="art-big${a.square ? ' sq' : ''}" src="${esc(a.image)}" alt="Illustration de ${esc(a.nameEn)}">` : ''}<p><span class="tag">${esc(a.category)}</span>${a.rarity ? ` <span class="tag">${esc(a.rarity)}</span>` : ''}${a.color ? ` <span class="tag">${esc(a.color)}</span> <span class="tag">symbole ${esc(a.symbol)}</span>` : ''}${a.nameStatus ? ` <span class="tag prov">${esc(a.nameStatus)}</span>` : ''} ${a.nameFr ? '' : '<span class="tag todo">nom FR à fournir</span>'}${a.aliases?.length ? ` <span class="hint">Aussi nommé : ${a.aliases.map(esc).join(', ')}</span>` : ''}</p>
  ${a.rarityNote ? `<p class="hint">${esc(a.rarityNote)}</p>` : ''}${a.note ? `<p class="hint">${esc(a.note)}</p>` : ''}${a.order ? `<p class="hint">Rang dans la liste (ordre de sortie du Cookie, par rareté) : ${a.order}</p>` : ''}
  ${a.effect ? `<div class="panel"><h3>Effet principal ${T_GAME}</h3><p><b>${esc(a.effect.nameEn)}</b></p><p>${esc(a.effect.triggerFr)}</p><p>${esc(a.effect.textFr)}</p><p class="hint">Traduction provisoire. Original : ${esc(a.effect.textEn)}</p></div>${a.secondary ? `<div class="panel" style="margin-top:12px"><h3>Effets secondaires${a.stone ? ` — ${esc(a.stone)}` : ''} ${T_GAME}</h3>${list(a.secondary.fr)}<p class="hint">${a.secondary.en.map(esc).join(' · ')}</p></div>` : ''}` : `<div class="panel"><h3>Effet / passif</h3><p class="missing"><span class="tag todo">À vérifier</span> Effet, conditions et valeurs non renseignés.</p></div>`}
  ${owner ? `<div class="panel" style="margin-top:12px"><h3>Cookie associé</h3><div class="team">${miniMember(owner.id)}</div><p class="hint">Équipement signature selon le wiki communautaire.</p></div>` : ''}
  ${users.length ? `<div class="panel" style="margin-top:12px"><h3>Utilisé dans les builds de</h3><div class="team">${users.map((c) => miniMember(c.id)).join('')}</div></div>` : ''}
  ${missing(a.missing)}<p class="hint">${srcLinks(a.sources)}</p></div>`;
});

// --- Modes
route(/^\/modes$/, () => `<div class="wrap"><h1>Modes de jeu</h1>${getLang() === 'fr' ? '<p class="hint">Noms français provisoires, sauf mention contraire.</p>' : ''}<div class="grid g2">${state.data.modes.modes.map((m) => `<a class="panel" style="text-decoration:none;color:inherit" href="/modes/${esc(m.id)}" data-link><span class="tag">${esc(m.kind)}</span> ${getLang() === 'fr' && m.nameFrStatus === 'provisoire' ? '<span class="tag prov">FR provisoire</span>' : ''}<h3>${modeName(m)}</h3><p>${esc(m.description.slice(0, 140))}${m.description.length > 140 ? '…' : ''}</p></a>`).join('')}</div></div>`);
route(/^\/modes\/([\w-]+)$/, (m) => {
  const md = modeById(m[1]); if (!md) return notFound();
  const sd = state.data.seasons;
  let seasons = '';
  if (md.id === sd.modeId) {
    seasons = `<section class="sec"><h2>Saison actuelle</h2><p class="missing">${esc(sd.currentNote)}</p><h2>Historique des saisons</h2><div class="chips" id="sbtn">${sd.seasons.map((s, i) => `<button class="chip" data-i="${i}" aria-pressed="${i === sd.seasons.length - 1}">Saison ${s.number}</button>`).join('')}</div><div id="season"></div></section>`;
  }
  const rules = (md.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
  return `<div class="wrap"><a href="/modes" data-link>← Modes</a><h1>${modeName(md)}</h1><p><span class="tag">${esc(md.kind)}</span> ${getLang() !== 'fr' ? '' : md.nameFrStatus === 'provisoire' ? '<span class="tag prov">traduction provisoire</span>' : md.nameFr ? '' : '<span class="tag todo">nom FR à fournir</span>'}</p>
  <div class="grid g2"><div class="panel"><h3>Description</h3><p>${esc(md.description)}</p></div><div class="panel"><h3>Règles</h3><ul>${rules || '<li class="hint">Non documentées.</li>'}</ul>${MODE_RULES[md.id] ? `<p><span class="tag site">Appliqué par le Team Builder</span> ${esc(MODE_RULES[md.id].label)}</p>` : ''}</div></div>
  ${md.difficulties ? `<h3>Difficultés (Abyss Raid)</h3><div class="tablewrap"><table><thead><tr>${md.difficultyColumns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${md.difficulties.map((r) => `<tr>${r.map((x) => `<td>${typeof x === 'number' ? x.toLocaleString('fr-FR') : esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
  <div class="panel" style="margin-top:12px"><h3>Score</h3><p>${esc(md.scoring || 'Système de score non documenté.')}</p></div>${seasons}${missing(md.missing)}<p class="hint">${srcLinks(md.sources)}</p><a class="btn btn-gold" href="/team-builder?mode=${esc(md.id)}" data-link>Composer une équipe pour ce mode</a></div>`;
}, (m) => {
  const sd = state.data.seasons; const box = $('#season'); if (!box) return;
  const show = (i) => { const s = sd.seasons[i]; box.innerHTML = `<div class="panel fade"><h3>Saison ${s.number} — ${esc(s.nameEn)} <span class="tag todo">nom FR à fournir</span></h3><p>Période : ${s.period ? esc(s.period) : '<span class="missing">non vérifiée</span>'} · Boss : ${s.boss ? esc(s.boss) : '<span class="missing">non vérifié</span>'}</p><ul>${s.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p class="missing">${esc(s.recordsNote)} Aucune preuve (vidéo) vérifiée à lier.</p><p class="hint">${srcLinks(s.sources)}</p></div>`; };
  show(sd.seasons.length - 1);
  $('#sbtn').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#sbtn').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); show(+b.dataset.i); });
});

// --- Team Builder
route(/^\/team-builder$/, () => {
  const modes = [['', 'Aucun mode particulier'], ...state.data.modes.modes.filter((m) => ['abyss', 'raid', 'adventure', 'glass-labyrinth'].includes(m.id)).map((m) => [m.id, dispName(m)])];
  const q = new URLSearchParams(location.search);
  const pool = state.user ? `<p class="hint">Roster utilisé : ${Object.values(state.roster).filter((r) => r.owned).length} Cookie(s) enregistré(s). <a href="/personnages?mine=1" data-link>Modifier</a></p>` : `<p class="hint">Non connecté : cochez vos Cookies ci-dessous (non sauvegardé). <a href="/compte" data-link>Se connecter</a> pour utiliser votre roster.</p>`;
  return `<div class="wrap"><h1>Team Builder</h1><div class="panel"><div class="row"><div><label for="mode">Mode</label><select id="mode">${modes.map(([v, l]) => `<option value="${v}" ${q.get('mode') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>${pool}<details ${state.user ? '' : 'open'}><summary>Cookies disponibles</summary><div class="chips" id="pool">${state.data.cookies.cookies.map((c) => `<button class="chip" data-id="${esc(c.id)}" aria-pressed="${state.user ? !!state.roster[c.id]?.owned : false}">${esc(dispName(c))}</button>`).join('')}</div></details>
  <div class="chips"><button class="btn btn-gold" id="gen">Générer des équipes</button></div><p class="hint">Équipe de 3 Cookies (source GameLeap, 2024). Les Cookies sans élément ou rôle vérifié ne peuvent pas être évalués.</p></div><div id="out" style="margin-top:16px"></div>
  ${state.user ? `<h2>Mes équipes enregistrées</h2><div id="saved"></div>` : ''}</div>`;
}, () => {
  const sel = new Set(state.user ? Object.values(state.roster).filter((r) => r.owned).map((r) => r.cookieId) : []);
  $('#pool').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); if (state.user) toast('Sélection locale ; modifiez votre roster dans les fiches pour la sauvegarder'); });
  const ctx = () => ({ effects: state.data.synergies.effects, modeId: $('#mode').value || null, progress: Object.fromEntries(Object.values(state.roster).map((r) => [r.cookieId, r])) });
  const teamHtml = (t, idx, extra = '') => `<article class="panel fade" style="margin-bottom:12px"><h3>${extra || `Équipe ${idx}`} <span class="tag site">Généré par le site</span></h3><div class="team">${t.members.map((c) => miniMember(c.id, `<br><span class="tag">${ROLE[c.role]}</span>`)).join('')}</div>${t.notes?.length ? `<h4>Synergies</h4><ul>${t.notes.map((n) => `<li class="ok">${esc(n)}</li>`).join('')}</ul>` : ''}${t.warnings?.length ? `<h4>Points faibles</h4><ul>${t.warnings.map((n) => `<li class="warn">${esc(n)}</li>`).join('')}</ul>` : ''}<p class="hint">Score ${t.score} — ${esc(t.why || '')}</p>${t.substitutes?.length ? `<p class="hint">Remplaçants : ${t.substitutes.map((s) => `${esc(dispName(cookieById(s.with)))} pour ${esc(dispName(cookieById(s.replace)))}`).join(' · ')}</p>` : ''}${state.user ? `<button class="btn btn-sm save" data-m="${t.members.map((c) => c.id).join(',')}">Enregistrer</button>` : ''}</article>`;
  const run = () => {
    const pool = [...sel].map(cookieById).filter(Boolean);
    const res = buildTeams(pool, ctx());
    $('#out').innerHTML = (res.teams.map((t, i) => teamHtml(t, i + 1)).join('')) + (res.missing.length ? `<div class="panel"><h3>Ce qui manque</h3><ul>${res.missing.map((x) => `<li class="warn">${esc(x)}</li>`).join('')}</ul></div>` : '') + (res.excluded.length ? `<p class="hint">Non évalués (élément ou rôle manquant) : ${res.excluded.map((c) => esc(dispName(c))).join(', ')}.</p>` : '') || '<p class="hint">Sélectionnez des Cookies.</p>';
  };
  $('#gen').addEventListener('click', run);
  $('#out').addEventListener('click', async (e) => { const b = e.target.closest('.save'); if (!b) return; const name = prompt('Nom de l\'équipe ?', 'Mon équipe'); if (!name) return; try { const r = await api('POST', '/teams', { name, modeId: $('#mode').value || null, members: b.dataset.m.split(',') }); state.teams.unshift(r.team); drawSaved(); toast('Équipe enregistrée'); } catch (err) { toast(err.message); } });
  const drawSaved = () => { const s = $('#saved'); if (!s) return; s.innerHTML = state.teams.map((t) => `<div class="panel" style="margin-bottom:10px"><b>${esc(t.name)}</b> <span class="hint">${t.modeId ? esc(modeById(t.modeId)?.nameEn || '') : ''}</span><div class="team">${t.members.map((id) => miniMember(id)).join('')}</div><div class="chips"><button class="btn btn-sm ren" data-id="${t.id}">Renommer</button><button class="btn btn-sm btn-danger del" data-id="${t.id}">Supprimer</button></div></div>`).join('') || '<p class="hint">Aucune équipe enregistrée.</p>'; };
  $('#saved')?.addEventListener('click', async (e) => { const id = e.target.dataset.id; if (!id) return; const t = state.teams.find((x) => x.id == id); try { if (e.target.classList.contains('del')) { await api('DELETE', `/teams/${id}`); state.teams = state.teams.filter((x) => x.id != id); } else if (e.target.classList.contains('ren')) { const n = prompt('Nouveau nom ?', t.name); if (!n) return; Object.assign(t, (await api('PUT', `/teams/${id}`, { name: n, modeId: t.modeId, members: t.members, notes: t.notes })).team); } drawSaved(); } catch (err) { toast(err.message); } });
  drawSaved();
  const pre = new URLSearchParams(location.search).get('team');
  if (pre) { const ms = pre.split(',').map(cookieById).filter(Boolean); ms.forEach((c) => sel.add(c.id)); $('#pool').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', sel.has(b.dataset.id))); const e = evaluateTeam(ms, ctx()); $('#out').innerHTML = e.valid ? teamHtml({ ...e, why: 'Équipe reçue depuis une fiche.' }, 0, 'Équipe importée') : `<div class="panel"><h3>Équipe importée</h3><div class="team">${ms.map((c) => miniMember(c.id)).join('')}</div><ul>${e.warnings.map((w) => `<li class="warn">${esc(w)}</li>`).join('')}</ul></div>`; }
});

// --- Guildes
route(/^\/guildes$/, () => `<div class="wrap"><h1>Guildes</h1><div class="chips" id="gtabs"><button class="chip" data-t="find" aria-pressed="true">Trouver une guilde</button><button class="chip" data-t="rec" aria-pressed="false">Recruter pour ma guilde</button></div><div id="gbody"></div></div>`, () => {
  const body = $('#gbody');
  const card = (p, mine) => `<article class="panel" style="margin-bottom:10px"><h3>${esc(p.guildName)} <span class="tag">${esc(p.language)}</span> ${p.region ? `<span class="tag">${esc(p.region)}</span>` : ''} <span class="tag ${p.slots ? 'officiel' : 'todo'}">${p.slots} place(s)</span></h3><p><b>Objectifs :</b> ${esc(p.goals) || '—'}</p><p><b>Conditions :</b> ${esc(p.requirements) || '—'}</p><p><b>Contact :</b> ${esc(p.contact)}</p>${p.invite ? `<p><b>Invitation :</b> ${/^https?:\/\//i.test(p.invite) ? `<a href="${esc(p.invite)}" target="_blank" rel="noopener noreferrer nofollow">${esc(p.invite)}</a>` : esc(p.invite)}</p>` : ''}<p class="hint">Publié par ${esc(p.authorName)} · ${esc(p.updatedAt)}</p>${mine ? `<div class="chips"><button class="btn btn-sm edit" data-id="${p.id}">Modifier</button><button class="btn btn-sm btn-danger rm" data-id="${p.id}">Retirer</button></div>` : ''}</article>`;
  async function find() {
    body.innerHTML = `<div class="panel"><div class="row"><div><label for="gq">Recherche</label><input id="gq" type="search"></div><div><label for="gl">Langue</label><select id="gl"><option value="">Toutes</option><option>fr</option><option>en</option><option>ko</option><option>autre</option></select></div><div><label for="gr">Serveur / région</label><input id="gr"></div></div><label><input type="checkbox" id="go" style="width:auto;min-height:0"> Places disponibles uniquement</label><button class="btn btn-gold" id="gs" style="margin-top:8px">Filtrer</button></div><div id="glist" style="margin-top:12px"></div>`;
    const load = async () => { const q = new URLSearchParams({ q: $('#gq').value, language: $('#gl').value, region: $('#gr').value, openOnly: $('#go').checked ? '1' : '' }); [...q.keys()].forEach((k) => !q.get(k) && q.delete(k)); try { const { posts } = await api('GET', '/guilds?' + q); $('#glist').innerHTML = posts.map((p) => card(p)).join('') || '<p class="hint">Aucune annonce publiée pour ces critères.</p>'; } catch (e) { $('#glist').textContent = e.message; } };
    $('#gs').addEventListener('click', load); load();
  }
  async function recruit(edit) {
    if (!state.user) { body.innerHTML = `<div class="panel"><p>Connectez-vous pour publier et gérer vos annonces.</p><a class="btn btn-gold" href="/compte" data-link>Se connecter</a></div>`; return; }
    const { posts } = await api('GET', '/guilds/mine'); const e = edit ? posts.find((p) => p.id == edit) : null;
    body.innerHTML = `<form id="gf" class="panel"><h3>${e ? 'Modifier mon annonce' : 'Nouvelle annonce'}</h3><p class="missing" style="border-style:solid">Public : tout ce que vous saisissez ici (y compris le contact) est visible par tous les visiteurs, sans connexion. N'indiquez que ce que vous acceptez de partager.</p>
    <label for="f1">Nom de la guilde *</label><input id="f1" name="guildName" required maxlength="60" value="${esc(e?.guildName)}"><div class="row"><div><label for="f2">Serveur / région</label><input id="f2" name="region" maxlength="60" value="${esc(e?.region)}"></div><div><label for="f3">Langue</label><select id="f3" name="language">${['fr', 'en', 'ko', 'autre'].map((l) => `<option ${e?.language === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label for="f4">Places disponibles</label><input id="f4" name="slots" type="number" inputmode="numeric" min="0" max="100" value="${esc(e?.slots ?? 1)}"></div></div>
    <label for="f5">Objectifs</label><textarea id="f5" name="goals" maxlength="600">${esc(e?.goals)}</textarea><label for="f6">Conditions d'entrée</label><textarea id="f6" name="requirements" maxlength="600">${esc(e?.requirements)}</textarea><label for="f7">Moyen de contact * (Discord, pseudo en jeu…)</label><input id="f7" name="contact" required maxlength="200" value="${esc(e?.contact)}"><label for="f8">Code ou lien d'invitation (si le jeu en fournit un)</label><input id="f8" name="invite" maxlength="300" value="${esc(e?.invite)}">
    <div class="chips"><button class="btn btn-gold" type="submit">${e ? 'Enregistrer les modifications' : 'Publier'}</button>${e ? '<button type="button" class="btn" id="cancel">Annuler</button>' : ''}</div></form><h3>Mes annonces</h3><div id="mine">${posts.map((p) => card(p, true)).join('') || '<p class="hint">Aucune annonce.</p>'}</div>`;
    $('#gf').addEventListener('submit', async (ev) => { ev.preventDefault(); const v = Object.fromEntries(new FormData(ev.target)); try { e ? await api('PUT', `/guilds/${e.id}`, v) : await api('POST', '/guilds', v); toast(e ? 'Annonce modifiée' : 'Annonce publiée'); recruit(); } catch (err) { toast(err.message); } });
    $('#cancel')?.addEventListener('click', () => recruit());
    $('#mine').addEventListener('click', async (ev) => { const id = ev.target.dataset.id; if (!id) return; if (ev.target.classList.contains('edit')) recruit(id); if (ev.target.classList.contains('rm')) { await api('DELETE', `/guilds/${id}`); toast('Annonce retirée'); recruit(); } });
  }
  $('#gtabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#gtabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); b.dataset.t === 'find' ? find() : recruit(); });
  find();
});

// --- Compte
route(/^\/compte$/, () => {
  if (!state.user) return `<div class="wrap"><h1>Compte</h1><div class="grid g2"><form id="lf" class="panel"><h3>Se connecter</h3><label for="le">E-mail</label><input id="le" name="email" type="email" required autocomplete="email"><label for="lp">Mot de passe</label><input id="lp" name="password" type="password" required autocomplete="current-password"><button class="btn btn-gold" style="margin-top:12px">Se connecter</button></form><form id="rf" class="panel"><h3>Créer un compte</h3><label for="rn">Pseudo</label><input id="rn" name="displayName" required maxlength="40"><label for="re">E-mail</label><input id="re" name="email" type="email" required autocomplete="email"><label for="rp">Mot de passe (8 caractères min.)</label><input id="rp" name="password" type="password" minlength="8" required autocomplete="new-password"><button class="btn btn-gold" style="margin-top:12px">Créer mon compte</button></form></div><p class="hint">Votre mot de passe Devsisters n'est jamais demandé ici.</p></div>`;
  return `<div class="wrap"><h1>Compte</h1><div class="grid g2"><div class="panel"><h3>${esc(state.user.displayName)}</h3><p class="hint">${esc(state.user.email)}</p><p>${Object.values(state.roster).filter((r) => r.owned).length} Cookie(s) · ${state.teams.length} équipe(s)</p><button class="btn btn-danger" id="lo">Se déconnecter</button></div>
  <div class="panel"><h3>Liaison Devsisters</h3><p id="dev" class="hint">Vérification…</p></div>
  <div class="panel"><h3>Sauvegarde du roster</h3><div class="chips"><button class="btn" id="ex">Exporter (JSON)</button><label class="btn" style="margin:0">Importer<input id="im" type="file" accept="application/json" hidden></label></div></div></div></div>`;
}, () => {
  const done = async (p, b) => { try { state.user = (await api('POST', p, b)).user; await loadSession(); toast('Connecté'); go('/compte'); } catch (e) { toast(e.message); } };
  $('#lf')?.addEventListener('submit', (e) => { e.preventDefault(); done('/auth/login', Object.fromEntries(new FormData(e.target))); });
  $('#rf')?.addEventListener('submit', (e) => { e.preventDefault(); done('/auth/register', Object.fromEntries(new FormData(e.target))); });
  $('#lo')?.addEventListener('click', async () => { await api('POST', '/auth/logout', {}); await loadSession(); toast('Déconnecté'); go('/'); });
  if (state.user) {
    api('GET', '/devsisters/status').then((s) => { $('#dev').textContent = s.reason; });
    $('#ex').addEventListener('click', () => { const blob = new Blob([JSON.stringify({ version: 1, roster: Object.values(state.roster) }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'roster-toa.json'; a.click(); });
    $('#im').addEventListener('change', async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); const r = await api('POST', '/roster/import', { roster: j.roster }); await loadSession(); toast(`${r.imported} Cookie(s) importé(s)`); render(); } catch (err) { toast('Import impossible : ' + err.message); } });
  }
});


// ---------- Seasonites : passifs, bonus et Cookies conseillés
route(/^\/seasonites$/, () => {
  const A = state.data.artifacts, list = A.seasonites || [];
  const GROUPS = [['rouge', 'Pepper Ruby'], ['bleue', 'Sodamarine'], ['jaune', 'Lemongracite'], ['rose', 'Lychee Coral'], ['grise (pâle)', 'Vanilla Almond'], ['verte', ''], ['violette', ''], ['turquoise', '']];
  const COL = { rouge: 'Rouge', bleue: 'Bleue', jaune: 'Jaune', rose: 'Rose', 'grise (pâle)': 'Grise (pâle)', verte: 'Verte', violette: 'Violette', turquoise: 'Turquoise' };
  // Cookies dont la fiche cite la pierre (préférée = « BEST » / recommandée, ou alternative)
  const use = {};
  for (const c of state.data.cookies.cookies) {
    const z = c.detail?.sesamites; if (!z) continue;
    for (const [k, arr] of [['pre', z.preferred], ['alt', z.alternatives]]) for (const p of arr || []) for (const id of p.ids || []) { (use[id] ||= []).push({ c, k }); }
  }
  const chips = (arr) => arr.map(({ c }) => `<a class="chip" href="/personnages/${esc(c.id)}" data-link>${esc(dispName(c))}</a>`).join('');
  const card = (x) => {
    const u = use[x.id] || [], pre = u.filter((y) => y.k === 'pre'), alt = u.filter((y) => y.k === 'alt');
    const e = x.effect;
    return `<article class="card sea-card" data-g="${esc(x.color)}"><div class="seaimgs"><a href="/artefacts/${esc(x.id)}" data-link><img src="${esc(x.image)}" alt="" width="64" height="64" loading="lazy"></a></div><div>
      <h3><a href="/artefacts/${esc(x.id)}" data-link>${esc(x.nameEn)}</a></h3><p class="chips" style="margin:0 0 6px"><span class="tag">${esc(x.rarity || 'rareté à vérifier')}</span><span class="tag">${esc(x.symbol)}</span>${e ? T_GAME : T_TODO}</p>
      ${e ? `<p class="mini"><b>Passif</b></p><p>${esc(e.triggerFr)}<br>${esc(e.textFr)}${x.color !== 'rouge' ? '<br><span class="hint">Effet attribué par correspondance de symbole : à confirmer.</span>' : ''}</p>` : todo('Effet et bonus à fournir.')}
      ${x.secondary?.fr?.length ? `<p class="mini"><b>Bonus</b></p><ul class="chips-ul">${x.secondary.fr.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      <p class="mini"><b>Cookies les plus utiles</b> ${pre.length || alt.length ? T_REC : ''}</p>
      ${pre.length ? `<p class="hint">Recommandée par la fiche de :</p><p class="chips">${chips(pre)}</p>` : ''}${alt.length ? `<p class="hint">Alternative sur la fiche de :</p><p class="chips">${chips(alt)}</p>` : ''}${pre.length || alt.length ? '' : '<p class="hint">Aucun Cookie ne la recommande dans les fiches reçues.</p>'}
    </div></article>`;
  };
  const sections = GROUPS.map(([col, stone]) => { const l = list.filter((x) => x.color === col); if (!l.length) return ''; const users = new Map(); l.forEach((x) => (use[x.id] || []).filter((y) => y.k === 'pre').forEach(({ c }) => users.set(c.id, c)));
    return `<section class="sea-group" data-g="${esc(col)}"><h2>${stone ? esc(stone) : `Seasonite ${esc(COL[col].toLowerCase())}`} <small class="hint">(<span>${esc(COL[col])}</span>) · ${l.length}</small></h2>${users.size ? `<p class="hint">Cookies pour lesquels cette couleur est recommandée :</p><p class="chips">${[...users.values()].map((c) => `<a class="chip" href="/personnages/${esc(c.id)}" data-link>${esc(dispName(c))}</a>`).join('')}</p>` : ''}<div class="cards2">${l.map(card).join('')}</div></section>`; }).join('');
  return `<div class="wrap"><h1>Seasonites</h1>
  <p>Chaque Seasonite donne un passif et des bonus secondaires. Les pierres rouges (Pepper Ruby) viennent de captures du jeu ; pour les bleues, jaunes, roses et pâles, les effets sont attribués par correspondance de symbole (à confirmer) ; les vertes, violettes et turquoise ne sont pas renseignées.</p>
  <p class="hint">Les Cookies cités viennent des fiches Cookie reçues (« BEST » = meilleur choix) : ce n'est pas un classement officiel.</p>
  <div class="chips" id="seaf" role="group" aria-label="Filtrer par couleur"><button class="chip" data-g="" aria-pressed="true">Toutes</button>${GROUPS.filter(([c]) => list.some((x) => x.color === c)).map(([c, st]) => `<button class="chip" data-g="${esc(c)}" aria-pressed="false">${esc(st || COL[c])}</button>`).join('')}</div>
  ${sections}</div>`;
}, () => {
  $('#seaf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#seaf').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const g = b.dataset.g; document.querySelectorAll('.sea-group').forEach((s) => { s.hidden = !!g && s.dataset.g !== g; }); });
});

route(/^\/credits$/, () => `<div class="wrap"><h1>Crédits et sources</h1><p>Les icônes des Cookies appartiennent à Devsisters / OvenGames. Elles ont été fournies par l'éditeur du site (origine annoncée : NamuWiki) et agrandies par rééchantillonnage ; aucune licence de réutilisation n'a été vérifiée. Voir <code>data/credits.json</code> et <code>docs/ASSETS_TODO.md</code>.</p><ul>${Object.values(state.data.sources).map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> — ${esc((KIND[s.kind] || [0, s.kind])[1])}, consulté le ${esc(s.retrieved)}. <span class="hint">${esc(s.note)}</span></li>`).join('')}</ul></div>`);

function notFound() { return `<div class="wrap"><h1>Page introuvable</h1><a href="/" data-link>Retour à l'accueil</a></div>`; }

// ---------- routeur ----------
function render() {
  document.body.className = ''; document.body.removeAttribute('style');
  const path = location.pathname.replace(/\/+$/, '') || '/';
  { const seg = path.split('/').filter(Boolean); document.documentElement.dataset.page = !seg.length ? 'home' : seg[0] === 'personnages' && seg[1] ? 'fiche' : seg[0]; }
  for (const [re, fn, after] of views) { const m = path.match(re); if (m) { $('#main').innerHTML = fn(m); document.title = tr($('#main h1')?.textContent || 'Accueil') + ' — ' + tr('Compagnon de la Tour'); after?.(m); break; } }
  if (document.title.startsWith('Compagnon de la Tour')) document.title = tr(document.title);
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
  try { state.data = await api('GET', '/data'); } catch (e) { $('#main').innerHTML = `<div class="wrap"><p class="missing">Impossible de charger les données : ${esc(e.message)}</p></div>`; return; }
  await loadSession(); render();
})();
window.addEventListener('langchange', () => { if (state.data) render(); });
function wireLang() {
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === getLang()));
}
