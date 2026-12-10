// Page Cookie : rendu + interactions, réutilisable pour tous les Cookies.
// Un champ absent n'affiche rien.
// Personnalisation par Cookie (optionnelle) dans data/details/<id>.json → "theme" :
//   { "fx": "mist|embers|bubbles|streaks|dust|sparkle|none", "art": "/assets/art/<id>.png",
//     "vars": { "bg1": "#…", "bg2": "#…", "acc": "#…", "glow": "#…", "pan": "#…" } }

const FX_BY_ELEMENT = { dark: 'mist', fire: 'embers', water: 'bubbles', wind: 'streaks', earth: 'dust', light: 'sparkle', mystic: 'sparkle', none: 'none' };
const SLOTS = ['Passif', 'Attaque de base', 'Spécial', 'Ultime'];
const GLYPH = {
  passif: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  base: 'M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z',
  charge: 'M13 2L5 14h6l-1 8 8-12h-6z',
  special: 'M12 2l3 7 7 .8-5.3 4.8 1.6 7.4L12 18l-6.3 4 1.6-7.4L2 9.8 9 9z',
  ultime: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z',
  autre: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
};
const kindKey = (k = '') => { k = k.toLowerCase(); return k.includes('passif') ? 'passif' : k.includes('charg') ? 'charge' : k.includes('base') ? 'base' : k.includes('sp') ? 'special' : k.includes('ult') ? 'ultime' : 'autre'; };
const sentences = (t) => String(t || '').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9])/).map((s) => s.trim()).filter(Boolean);
const DMG = /dégâts|soin|% des PV|×\s?\d/i;
const AFF_CAT = (r = '') => /cristaux/i.test(r) ? ['Cristaux', 'c'] : /coffre/i.test(r) ? ['Coffres', 'k'] : /stats/i.test(r) ? ['Stats', 's'] : /arme/i.test(r) ? ['Arme', 'w'] : /titre/i.test(r) ? ['Titre', 't'] : /autocollant/i.test(r) ? ['Autocollant', 'a'] : ['Autre', 'o'];

let offScroll = null;

export function applyTheme(c) {
  document.body.className = 'th-' + (c?.element || 'none');
  document.body.removeAttribute('style');
  const v = c?.detail?.theme?.vars || {};
  for (const k of ['bg1', 'bg2', 'acc', 'glow', 'pan']) if (v[k]) document.body.style.setProperty('--' + k, v[k]);
}

export function cookiePage(c, H) {
  const { getLang, esc, state, list, kindTag, T_REC, portrait, elTag, roleTag, rarBadge, dispName, altName, lookupSea, weaponOf, cookieById, EL, ROLE, TYPE } = H;
  const d = c.detail || {}; const P = state.data.progression; const th = d.theme || {};
  const fx = th.fx || FX_BY_ELEMENT[c.element || 'none'];
  const ov = d.overview || {};
  const icon = (k) => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[k] || GLYPH.autre}" fill="currentColor"/></svg>`;
  const sec = (id, title, lead, body) => `<section class="sec fade" id="${id}" aria-labelledby="h-${id}"><h2 id="h-${id}" tabindex="-1">${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}${body}</section>`;
  const more = (label, body) => `<details class="more"><summary>${label}</summary><div class="morebody">${body}</div></details>`;
  const bestLogo = (cls = '') => `<span class="bestlogo ${cls}" role="img" aria-label="Meilleur choix" title="Meilleur choix"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor"/></svg></span>`;

  // ---------- Compétences (12 niveaux cliquables)
  const given = (d.skills || []).map((s) => ({ ...s, key: kindKey(s.kind) }));
  const skills = given.length ? given : SLOTS.map((k) => ({ kind: k, key: kindKey(k) }));
  let main = skills.findIndex((s) => s.main);
  if (main < 0) { const pr = skills.filter((s) => s.priority).sort((a, b) => a.priority - b.priority)[0]; main = pr ? skills.indexOf(pr) : skills.findIndex((s) => s.key === 'special'); }
  if (main < 0) main = 0;
  const levelsOf = (s) => {
    if (Array.isArray(s.levels) && s.levels.length) return s.levels;
    if (d.skillLevels && s.levelColumns?.length) return d.skillLevels.rows.map((r) => Object.fromEntries(s.levelColumns.map((i) => [d.skillLevels.columns[i], r[i]])));
    return [];
  };
  const parts = (s) => {
    const all = sentences(s.text); const cd = s.cooldown || all.find((x) => /^recharge\b/i.test(x)) || null;
    const rest = all.filter((x) => !/^recharge\b/i.test(x));
    return { cd, dmg: s.damage ? [].concat(s.damage) : rest.filter((x) => DMG.test(x)), eff: s.effects || rest.filter((x) => !DMG.test(x)), cond: s.conditions || [] };
  };
  const summary = (s) => { if (s.summary) return s.summary; const p = parts(s); const t = (p.dmg[0] || p.eff[0] || ''); return t ? (t.length > 88 ? t.slice(0, 85).replace(/\s+\S*$/, '') + '…' : t) : ''; };
  const blk = (title, body, cls = '') => `<div class="blk ${cls}"><h4>${title}</h4>${body}</div>`;
  const lvlWidget = (s) => `<div class="lvls" data-levels="${esc(JSON.stringify(levelsOf(s)))}"><h4>Niveau de compétence</h4><div class="lvlbtns" role="group" aria-label="Niveaux 1 à 12">${Array.from({ length: 12 }, (_, i) => `<button type="button" class="lvlbtn" data-n="${i + 1}" aria-pressed="false">${i + 1}</button>`).join('')}</div><div class="lvlcmp" aria-live="polite"></div></div>`;
  const skillPanel = (s) => {
    const p = parts(s); const blocks = [p.cd && blk('Temps de recharge', `<p class="val">${esc(p.cd.replace(/^recharge\s*/i, '').replace(/\.$/, ''))}</p>`), p.dmg.length && blk('Dégâts / soins', list(p.dmg)), p.eff.length && blk('Effets', list(p.eff)), p.cond.length && blk('Conditions particulières', list(p.cond))].filter(Boolean).join('');
    return `<div class="sp-head"><span class="ico k-${s.key}">${icon(s.key)}</span><div><span class="tag">${esc(s.kind)}</span>${s.priority ? ` <span class="tag site">Priorité ${esc(s.priority)}</span>` : ''}${s.nameEn || s.nameFr ? `<h3>${esc(s.nameFr || s.nameEn)}${s.nameFr ? ` <small class="hint">${esc(s.nameEn)}</small>` : ''}</h3>` : ''}</div></div>
    ${s.text ? `<p class="what">${esc(s.text)}</p>` : ''}${s.when ? `<p class="when"><b>Quand l'utiliser</b> ${kindTag(s.whenKind || 'recommandation')} ${esc(s.when)}</p>` : ''}${blocks ? `<div class="blocks">${blocks}</div>` : ''}${lvlWidget(s)}`;
  };
  const plan = d.skillPlan?.levels?.length ? `<div class="plan rec"><b>Niveaux à viser</b> ${kindTag(d.skillPlan.kind)}<div class="planlv">${d.skillPlan.levels.map((l) => `<span class="planchip${l.best ? ' best' : ''}"><b>${l.level}</b>${l.best ? bestLogo('sm') : ''}</span>`).join('')}</div></div>` : '';
  const skillCards = `<div class="skillgrid" role="group" aria-label="${esc(dispName(c))}">${skills.map((s, i) => `<button type="button" class="skillcard" id="sk-${i}" aria-expanded="${i === main}" aria-controls="skill-panel" data-i="${i}"><span class="ico k-${s.key}">${icon(s.key)}</span><span class="txt"><small>${esc(s.kind)}${s.priority ? ` · priorité ${esc(s.priority)}` : ''}</small>${s.nameFr || s.nameEn ? `<b>${esc(s.nameFr || s.nameEn)}</b>` : ''}${summary(s) ? `<em>${esc(summary(s))}</em>` : ''}</span></button>`).join('')}</div>
    <div class="skillpanel" id="skill-panel" role="region" aria-live="polite" aria-labelledby="sk-${main}"></div>${skills.map((s, i) => `<template id="sp-${i}">${skillPanel(s)}</template>`).join('')}`;

  // ---------- Promotions : image seule, meilleure repérée, rang ★2–★5
  const promos = (d.promotions || []).length ? `<h3>Promotions</h3><ul class="promos" aria-label="Promotions">${d.promotions.map((p) => `<li class="promo${p.best ? ' is-best' : ''}"><span class="pimg"><img src="/assets/promo/${esc(c.id)}/${esc(p.star)}.webp" alt="${'★'.repeat(p.star)}" width="112" height="112" loading="lazy">${p.best ? bestLogo() : ''}</span><span class="pstars" aria-label="${p.star} étoiles">${'★'.repeat(p.star)}</span></li>`).join('')}</ul>` : '';
  const skillsSec = sec('competences', 'Compétences', '', `${plan}${skillCards}${promos}`);

  // ---------- Builds
  const lookupSet = (id) => state.data.artifacts.sets.find((x) => x.id === id);
  const wp = weaponOf(c.id);
  const buildCards = d.builds?.length ? `<div class="cards2">${d.builds.map((b) => { const st = lookupSet(b.setId), sea = b.seasoniteId && lookupSea(b.seasoniteId); const setLbl = st ? `<a href="/sets/${esc(st.id)}" data-link>${esc(st.nameEn)}</a>` : esc(b.setLabel || ''); return `<article class="card rec"><div class="chips">${kindTag(b.kind)}</div><h3>${esc(b.name)}</h3>
    <dl class="kv">${setLbl ? `<dt>Set</dt><dd>${setLbl}</dd>` : ''}${wp ? `<dt>Arme</dt><dd><a class="inl" href="/armes/${esc(wp.id)}" data-link><img src="${esc(wp.image)}" alt="" height="34"> ${esc(dispName(wp))}</a></dd>` : ''}${sea ? `<dt>Seasonite</dt><dd><a class="inl" href="/seasonites?s=${esc(sea.id)}" data-link><img src="${esc(sea.image)}" alt="" height="30"> ${esc(b.seasonite)}</a></dd>` : ''}</dl>
    ${b.stats?.length ? `<p class="mini"><b>Statistiques visées</b></p><ul class="chips-ul">${b.stats.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</article>`; }).join('')}</div>` : '';
  const artList = (d.artifacts || []).map((x) => state.data.artifacts.artifacts.find((y) => y.id === x.id && x)).filter(Boolean);
  const arts = artList.length ? `<h3>Artefacts ${T_REC}</h3><div class="arts">${(d.artifacts || []).map((x) => { const ar = state.data.artifacts.artifacts.find((y) => y.id === x.id); return ar ? `<a class="artcard" href="/artefacts/${esc(ar.id)}" data-link>${ar.image ? `<img src="${esc(ar.image)}" alt="" loading="lazy">` : ''}<b>${esc(ar.nameEn)}</b><span>${x.rating ? `<span class="tag site">${esc(x.rating)}</span> ` : ''}${rarBadge(ar.rarity)}</span></a>` : ''; }).join('')}</div>` : '';
  const buildsSec = (buildCards || arts || wp) ? sec('builds', 'Builds', '', `${buildCards}${!buildCards && wp ? `<div class="cards2"><article class="card"><dl class="kv"><dt>Arme</dt><dd><a class="inl" href="/armes/${esc(wp.id)}" data-link><img src="${esc(wp.image)}" alt="" height="34"> ${esc(dispName(wp))}</a></dd></dl></article></div>` : ''}${arts}`) : '';

  // ---------- Seasonites
  const sz = d.sesamites;
  const stoneImg = (name) => { const k = String(name).toLowerCase().replace(/[es]$/, ''); const s = (state.data.artifacts.seasonites || []).find((x) => x.image && String(x.color).toLowerCase().startsWith(k)); return s?.image; };
  const seaCard = (x, big) => { const sea = (x.ids || []).map(lookupSea).filter(Boolean); const eff = sea[0]?.effect;
    return `<article class="card ${big ? 'rec seac' : 'seac alt'}"><div class="seaimgs">${sea.map((s) => `<a href="/seasonites?s=${esc(s.id)}" data-link><img src="${esc(s.image)}" alt="${esc(x.name)}" loading="lazy"></a>`).join('')}</div><div><h3>${esc(x.name)}</h3>${big ? '<span class="tag site">Recommandé</span>' : ''}${x.stats ? `<p class="mini"><b>Statistiques à privilégier</b></p><p>${esc(x.stats)}</p>` : ''}${x.when ? `<p class="mini"><b>Quand l'utiliser</b></p><p>${esc(x.when)}</p>` : ''}${eff ? `<p class="effect">${esc(eff.textFr)}</p>` : ''}</div></article>`; };
  let sesBody = '';
  if (sz) {
    if (sz.usable?.length) sesBody += `<div class="stones" aria-label="Couleurs utilisables">${sz.usable.map((u) => `<span class="stone">${stoneImg(u) ? `<img src="${esc(stoneImg(u))}" alt="" height="28">` : ''}${esc(u)}</span>`).join('')}</div>`;
    if (sz.preferred?.length) sesBody += `<div class="cards2">${sz.preferred.map((x) => seaCard(x, true)).join('')}</div>`;
    if (sz.alternatives?.length) sesBody += `<h3>Alternatives</h3><div class="cards2">${sz.alternatives.map((x) => seaCard(x, false)).join('')}</div>`;
  }
  const sesSec = sesBody ? sec('sesamites', 'Seasonites', sz.kind ? kindTag(sz.kind) : '', sesBody) : '';

  // ---------- Équipes
  const teams = [...(d.teams || []), ...state.data.teams.teams.filter((t) => t.members.includes(c.id))];
  const tile = (id) => { const m = cookieById(id); if (!m) return ''; return `<li class="mem${id === c.id ? ' me' : ''}"><a href="/cookies/${esc(m.id)}" data-link aria-label="${esc(dispName(m))}">${portrait(m, 'md')}</a><b>${esc(dispName(m))}</b><span class="chips">${elTag(m)}${id === c.id ? '' : `<span class="tag">${ROLE[m.role] || ''}</span>`}</span></li>`; };
  const teamCard = (t) => { const mode = t.mode ? state.data.modes.modes.find((m) => m.id === t.mode) : null;
    const subs = (t.substitutes || []).map((s) => { const a = cookieById(s.with), b = cookieById(s.replace); return a && b ? `<li>${portrait(a, 'xs')}<span><b>${esc(dispName(a))}</b> ⇄ <b>${esc(dispName(b))}</b>${s.why ? `<br><span class="hint">${esc(s.why)}</span>` : ''}</span></li>` : ''; }).join('');
    return `<article class="card teamx rec"><div class="chips">${kindTag(t.kind)}${mode ? `<span class="tag">${esc(dispName(mode))}</span>` : t.element ? `<span class="tag">${EL[t.element]}</span>` : ''}</div><h3>${esc(t.label)}</h3>
    <ul class="members">${t.members.map(tile).join('')}</ul>
    ${t.role ? `<p><b>Rôle de ${esc(dispName(c))} :</b> ${esc(t.role)}</p>` : ''}${t.synergies?.length || t.why ? `<div class="syn"><b>Synergie</b>${t.synergies?.length ? list(t.synergies) : ''}${t.why ? `<p>${esc(t.why)}</p>` : ''}</div>` : ''}
    ${subs ? `<div class="subs"><b>Remplacements possibles</b><ul>${subs}</ul></div>` : ''}<a class="btn btn-sm" href="/team-builder?team=${t.members.join(',')}${t.mode ? '&mode=' + esc(t.mode) : ''}" data-link>Envoyer au Team Builder</a></article>`; };
  const teamsSec = teams.length ? sec('equipes', 'Équipes', '', `<div class="cards2">${teams.map(teamCard).join('')}</div>`) : '';

  // ---------- Affection
  const af = d.affection || {}; const tiers = P.affectionTiers; const bon = new Map((af.bonuses || []).map((b) => [b.level, b]));
  const pts = (n) => n.toLocaleString(getLang() === 'fr' ? 'fr-FR' : getLang() === 'ko' ? 'ko-KR' : 'en-US');
  const bonusTxt = (b) => `PV +${b.hp} · ATK +${b.atk} · DEF +${b.def}`;
  const tierDetail = (t) => { const [cat] = AFF_CAT(t.reward); const b = bon.get(t.level); return `<h4>Niveau ${t.level} <span class="tag">${cat}</span></h4><p><b>${pts(t.points)}</b> points cumulés</p><p>${esc(t.reward)}</p>${/stats/i.test(t.reward) && b ? `<p>${bonusTxt(b)}</p>` : ''}`; };
  const def = 3;
  const track = `<div class="afftrack" role="group" aria-label="Paliers d'affection">${tiers.map((t) => { const [cat, k] = AFF_CAT(t.reward); return `<button type="button" class="affnode k-${k}" data-l="${t.level}" aria-pressed="${t.level === def}" aria-label="Niveau ${t.level} : ${esc(t.reward)}"><b>${t.level}</b><small>${cat}</small></button>`; }).join('')}</div><div class="affdetail" id="aff-detail" aria-live="polite"></div>${tiers.map((t) => `<template id="af-${t.level}">${tierDetail(t)}</template>`).join('')}`;
  const how = `<ul class="how">${P.affectionHow.map((x, i) => `<li><span class="ico">${['R', 'F', '♥', '★'][i] || '•'}</span><span>${esc(x)}</span></li>`).join('')}</ul>`;
  const hasAff = !!af.images;
  const tastes = hasAff ? `<div class="tastes"><div class="taste fav"><span class="tlabel"><span aria-hidden="true">♥</span> Préférés</span><div class="titems">${[1, 2, 3].map((i) => `<img src="/assets/affection/${esc(c.id)}/f${i}.webp" alt="" loading="lazy">`).join('')}</div></div><div class="taste dis"><span class="tlabel"><span aria-hidden="true">✕</span> Détesté</span><div class="titems"><img class="big" src="/assets/affection/${esc(c.id)}/d1.webp" alt="" loading="lazy"></div></div></div>` : '';
  const affSec = sec('affection', 'Affection', '', `${tastes}${track}<h3>Comment la faire monter</h3>${how}${more('Valeurs des cadeaux par rareté', `<div class="tablewrap"><table><thead><tr>${P.affectionGifts.cols.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${P.affectionGifts.rows.map((r) => `<tr>${r.map((x) => `<td>${typeof x === 'number' ? pts(x) : x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)}${more('Tableau complet des paliers', `<div class="tablewrap"><table><thead><tr><th>Niv.</th><th>Points</th><th>Récompense</th><th>Bonus du Cookie</th></tr></thead><tbody>${tiers.map((t) => `<tr><td>${t.level}</td><td>${pts(t.points)}</td><td>${esc(t.reward)}</td><td>${bon.get(t.level) ? bonusTxt(bon.get(t.level)) : '—'}</td></tr>`).join('')}</tbody></table></div>`)}${af.title ? `<p>Titre : ${esc(af.title)}</p>` : ''}`);

  // ---------- Autres
  let other = d.stats?.length ? `<div class="chips">${d.stats.map((s) => `<span class="stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></span>`).join('')}</div>` : '';
  if (d.tips?.length) other += `<h3>Conseils de progression ${T_REC}</h3>${list(d.tips)}`;
  const otherSec = other ? sec('autres', 'Autres données', '', other) : '';

  // ---------- Essentiel d'un coup d'œil
  const b0 = d.builds?.[0], p0 = sz?.preferred?.[0], t0 = teams[0];
  const e = (href, title, body) => `<a class="ess jump" href="${href}"><small>${title}</small>${body}<span class="go">Voir le détail →</span></a>`;
  const sea0 = p0 && (p0.ids || []).map(lookupSea).filter(Boolean)[0];
  const essentials = [
    d.skillPlan?.levels?.length ? e('#competences', 'Compétences à monter', `<b>${d.skillPlan.levels.map((l) => l.level).join(' · ')}</b>`) : '',
    b0 ? e('#builds', 'Build conseillé', `<b>${esc(b0.name)}</b>${wp ? `<img src="${esc(wp.image)}" alt="" height="44">` : ''}`) : '',
    p0 ? e('#sesamites', 'Seasonite conseillée', `${sea0 ? `<img src="${esc(sea0.image)}" alt="" height="44">` : ''}<b>${esc(p0.name)}</b>`) : '',
    t0 ? e('#equipes', 'Équipe type', `<span class="mini-team">${t0.members.map((id) => cookieById(id) ? portrait(cookieById(id), 'xs') : '').join('')}</span>`) : '',
  ].join('');

  const art = th.art ? `<img class="bigart" src="${esc(th.art)}" alt="${esc(dispName(c))}">` : portrait(c, 'xl');
  const hero = `<header class="hero2 fx-${fx} hero-${c.rarity === 'légendaire' ? 'legend' : 'std'}" id="banner"><div class="fxlayer" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>${c.rarity === 'légendaire' ? '<div class="lg-orn" aria-hidden="true"><b></b><b></b><b></b><b></b></div><div class="lg-ribbon"><span aria-hidden="true">✦</span> Légendaire <span aria-hidden="true">✦</span></div>' : ''}
   <div class="hero2-art">${art}</div>
   <div class="hero2-info"><h1>${esc(dispName(c))}</h1>${altName(c) ? `<p class="sub">${esc(altName(c))}</p>` : ''}
   <div class="chips">${rarBadge(c.rarity)}${elTag(c)}${roleTag(c)}${c.attackType ? `<span class="tag">${TYPE[c.attackType]}</span>` : ''}</div>
   ${ov.quote ? `<p class="quote">« ${esc(ov.quote.replace(/^«\s*|\s*»$/g, ''))} »</p>` : ''}
   ${ov.usage ? `<p class="usage">${kindTag(ov.usageKind)} ${esc(ov.usage)}</p>` : ''}
   ${ov.strengths?.length || ov.limits?.length ? `<div class="pc">${ov.strengths?.length ? `<div><b>Points forts</b>${list(ov.strengths)}</div>` : ''}${ov.limits?.length ? `<div><b>Limites</b>${list(ov.limits)}</div>` : ''}</div>` : ''}</div></header>`;

  const nav = [['competences', 'Compétences', true], ['builds', 'Builds', !!buildsSec], ['sesamites', 'Seasonites', !!sesSec], ['equipes', 'Équipes', !!teamsSec], ['affection', 'Affection', true], ['autres', 'Autres données', !!otherSec]].filter((x) => x[2]);
  return `<div class="wrap cookie-page cp2 th-${c.element || 'none'}${c.rarity === 'légendaire' ? ` lg lg-${esc(c.id.replace('-cookie', ''))}` : ''}"><a class="backlink" href="/cookies" data-link>← Retour aux Cookies</a>
  ${hero}${essentials ? `<div class="essentials">${essentials}</div>` : ''}
  <nav class="tabs pagenav" aria-label="Sections">${nav.map(([id, t]) => `<a class="jump" href="#${id}">${t}</a>`).join('')}<a class="jump totop" href="#banner" aria-label="Haut de la page">↑</a></nav>
  ${skillsSec}${buildsSec}${sesSec}${teamsSec}${affSec}${otherSec}</div>`;
}

// ---------- Interactions
export function wireCookiePage(root, reduced) {
  const page = root.querySelector('.cp2'); if (!page) return;
  const smooth = () => (reduced() ? 'auto' : 'smooth');

  // Raccourcis (navigation + cartes « essentiel »)
  page.addEventListener('click', (ev) => {
    const a = ev.target.closest('a.jump'); if (!a) return;
    const t = document.getElementById(a.getAttribute('href').slice(1)); if (!t) return;
    ev.preventDefault(); t.scrollIntoView({ behavior: smooth(), block: 'start' });
    const h = t.querySelector('h2') || t.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  });

  // Surbrillance de la rubrique visible
  const links = [...page.querySelectorAll('.pagenav a:not(.totop)')]; const secs = links.map((l) => document.getElementById(l.getAttribute('href').slice(1)));
  const spy = () => { let k = 0; secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= 170) k = i; }); links.forEach((l, i) => i === k ? l.setAttribute('aria-current', 'location') : l.removeAttribute('aria-current')); };
  if (offScroll) offScroll(); let tick = false; const onS = () => { if (!tick) { tick = true; requestAnimationFrame(() => { tick = false; spy(); }); } };
  window.addEventListener('scroll', onS, { passive: true }); offScroll = () => window.removeEventListener('scroll', onS); spy();

  // Compétences : cartes + panneau (sous la carte sur mobile)
  const box = page.querySelector('.skillgrid'); const panel = page.querySelector('#skill-panel');
  if (box && panel) {
    const cards = [...box.querySelectorAll('.skillcard')]; const mq = matchMedia('(max-width: 760px)'); let sel = cards.findIndex((c) => c.getAttribute('aria-expanded') === 'true'); if (sel < 0) sel = 0;
    const place = () => { if (mq.matches) cards[sel].after(panel); else box.after(panel); };
    const select = (i, { focus = false, animate = true } = {}) => {
      const before = cards[i].getBoundingClientRect().top; sel = i;
      cards.forEach((c, j) => { c.setAttribute('aria-expanded', String(j === i)); c.classList.toggle('on', j === i); c.tabIndex = j === i ? 0 : -1; });
      panel.setAttribute('aria-labelledby', cards[i].id); panel.innerHTML = page.querySelector('#sp-' + i).innerHTML; place();
      if (animate && !reduced()) { panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap'); }
      if (mq.matches) { const dy = cards[i].getBoundingClientRect().top - before; if (Math.abs(dy) > 1) window.scrollBy(0, dy); }
      if (focus) cards[i].focus();
    };
    cards.forEach((c, i) => {
      c.addEventListener('click', () => select(i));
      c.addEventListener('keydown', (ev) => { const n = cards.length; const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (k) { ev.preventDefault(); select((i + k + n) % n, { focus: true }); } else if (ev.key === 'Home') { ev.preventDefault(); select(0, { focus: true }); } else if (ev.key === 'End') { ev.preventDefault(); select(n - 1, { focus: true }); } });
    });
    mq.addEventListener?.('change', place); select(sel, { animate: false });
    // 12 niveaux : un clic affiche la valeur du niveau précédent et l'évolution
    const NUM = /-?\d+(?:[.,]\d+)?/;
    const num = (v) => { const m = String(v ?? '').match(NUM); return m ? parseFloat(m[0].replace(',', '.')) : null; };
    const fmt = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
    panel.addEventListener('click', (ev) => {
      const b = ev.target.closest('.lvlbtn'); if (!b) return;
      const w = b.closest('.lvls'); const n = +b.dataset.n; let lv = []; try { lv = JSON.parse(w.dataset.levels || '[]'); } catch {}
      w.querySelectorAll('.lvlbtn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const cur = lv[n - 1] || {}, prev = n > 1 ? (lv[n - 2] || {}) : null; const keys = Object.keys(cur);
      const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const rows = keys.length ? keys.map((k) => { const a = num(prev?.[k]), z = num(cur[k]); const d = a != null && z != null ? z - a : null;
        return `<div class="cmprow"><span class="cmplabel">${esc(k)}</span>${prev ? `<span class="cmpprev"><small>${n - 1}</small><b>${esc(prev[k] ?? '—')}</b></span><span class="cmparrow" aria-hidden="true">→</span>` : ''}<span class="cmpnext"><small>${n}</small><b>${esc(cur[k])}</b></span>${d != null && d !== 0 ? `<span class="cmpdelta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ '}${fmt(d)}</span>` : ''}</div>`; }).join('')
        : `<div class="cmprow empty">${prev ? `<span class="cmpprev"><small>${n - 1}</small><b>—</b></span><span class="cmparrow" aria-hidden="true">→</span>` : ''}<span class="cmpnext"><small>${n}</small><b>—</b></span></div>`;
      const box = w.querySelector('.lvlcmp'); box.innerHTML = rows; if (!reduced()) { box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); }
    });
  }

  // Affection : paliers cliquables
  const nodes = [...page.querySelectorAll('.affnode')]; const det = page.querySelector('#aff-detail');
  if (nodes.length && det) {
    const show = (n) => { nodes.forEach((x) => x.setAttribute('aria-pressed', String(x === n))); det.innerHTML = page.querySelector('#af-' + n.dataset.l).innerHTML; if (!reduced()) { det.classList.remove('swap'); void det.offsetWidth; det.classList.add('swap'); } };
    nodes.forEach((n, i) => { n.addEventListener('click', () => show(n)); n.addEventListener('keydown', (ev) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (k && nodes[i + k]) { ev.preventDefault(); nodes[i + k].focus(); show(nodes[i + k]); } }); });
    show(nodes.find((n) => n.getAttribute('aria-pressed') === 'true') || nodes[0]);
  }
}
