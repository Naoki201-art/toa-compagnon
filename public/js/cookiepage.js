// Fiche Cookie « moderne » : rendu + interactions, réutilisable pour tous les Cookies.
// Aucune donnée n'est inventée : tout champ absent est affiché « À vérifier ».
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

export function cookiePage(c, up, H) {
  const { getLang, esc, state, list, todo, kindTag, T_GAME, T_REC, T_TODO, portrait, elTag, roleTag, dispName, srcLinks, lookupSea, progressForm, cookieById, modeById, TYPE, EL, ROLE, frTag, missing } = H;
  const d = c.detail || {}; const mine = state.roster[c.id]; const P = state.data.progression; const th = d.theme || {};
  const fx = th.fx || FX_BY_ELEMENT[c.element || 'none'];
  const ov = d.overview || {};
  const icon = (k) => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[k] || GLYPH.autre}" fill="currentColor"/></svg>`;
  const sec = (id, title, lead, body) => `<section class="sec fade" id="${id}" aria-labelledby="h-${id}"><h2 id="h-${id}" tabindex="-1">${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}${body}</section>`;
  const more = (label, body) => `<details class="more"><summary>${label}</summary><div class="morebody">${body}</div></details>`;
  const ghostMissing = (t) => `<p class="missing">${T_TODO} ${esc(t)}</p>`;

  // ---------- Compétences : normalisation
  const given = (d.skills || []).map((s) => ({ ...s, key: kindKey(s.kind) }));
  const placeholder = !given.length;
  const skills = placeholder ? SLOTS.map((k) => ({ kind: k, key: kindKey(k), missing: true })) : given;
  let main = skills.findIndex((s) => s.main);
  if (main < 0) { const pr = skills.filter((s) => s.priority).sort((a, b) => a.priority - b.priority)[0]; main = pr ? skills.indexOf(pr) : skills.findIndex((s) => s.key === 'special'); }
  if (main < 0) main = 0;
  const parts = (s) => {
    const all = sentences(s.text); const cd = s.cooldown || all.find((x) => /^recharge\b/i.test(x)) || null;
    const rest = all.filter((x) => !/^recharge\b/i.test(x));
    return { cd, dmg: s.damage ? [].concat(s.damage) : rest.filter((x) => DMG.test(x)), eff: s.effects || rest.filter((x) => !DMG.test(x)), cond: s.conditions || [] };
  };
  const summary = (s) => { if (s.summary) return s.summary; const p = parts(s); const t = (p.dmg[0] || p.eff[0] || ''); return t ? (t.length > 88 ? t.slice(0, 85).replace(/\s+\S*$/, '') + '…' : t) : 'À renseigner'; };
  const lvlTable = (s) => {
    if (!d.skillLevels || !s.levelColumns?.length) return '';
    const cols = s.levelColumns; const rec = s.recommendedLevel;
    return `<div class="tablewrap"><table class="lvl"><thead><tr><th>Niv.</th>${cols.map((i) => `<th>${esc(d.skillLevels.columns[i])}</th>`).join('')}</tr></thead><tbody>${d.skillLevels.rows.map((r) => `<tr${rec && r[0] === rec ? ' class="reached"' : ''}><td>${esc(r[0])}</td>${cols.map((i) => `<td>${esc(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const blk = (title, body, cls = '') => `<div class="blk ${cls}"><h4>${title}</h4>${body}</div>`;
  const skillPanel = (s) => {
    if (s.missing) return `<div class="sp-head"><span class="ico k-${s.key}">${icon(s.key)}</span><div><span class="tag">${esc(s.kind)}</span><h3>Compétence à renseigner</h3></div></div>${ghostMissing('Nom, effet, temps de recharge et progression de cette compétence ne figurent pas dans la fiche reçue. Envoyez-les et cette carte se remplira toute seule.')}`;
    const p = parts(s);
    const when = s.when ? `<p class="when"><b>Quand l'utiliser</b> ${kindTag(s.whenKind || 'recommandation')} ${esc(s.when)}</p>` : `<p class="when missing">${T_TODO} Quand l'utiliser : non indiqué par la fiche.</p>`;
    const recLvl = s.recommendedLevel ? `<div class="reclvl"><span class="big">${esc(s.recommendedLevel)}</span><div><b>Niveau recommandé</b> ${T_REC}<br><span class="hint">${s.why ? esc(s.why) : 'La fiche ne précise pas pourquoi ce niveau est conseillé.'}</span></div></div>` : `<div class="reclvl none"><span class="big">?</span><div><b>Niveau recommandé</b> ${T_TODO}<br><span class="hint">Non renseigné pour cette compétence${d.skillPlan ? ' (voir le plan global au-dessus)' : ''}.</span></div></div>`;
    const lv = lvlTable(s);
    return `<div class="sp-head"><span class="ico k-${s.key}">${icon(s.key)}</span><div><span class="tag">${esc(s.kind)}</span>${s.priority ? ` <span class="tag site">Priorité ${esc(s.priority)}</span>` : ''}<h3>${esc(s.nameFr || s.nameEn || s.kind)}${s.nameFr ? ` <small class="hint">${esc(s.nameEn)}</small>` : ''}</h3></div></div>
    <p class="what"><b>Ce que ça fait</b> ${T_GAME} ${esc(s.text || 'Effet non renseigné.')}</p>${when}
    <div class="blocks">${blk('Temps de recharge', p.cd ? `<p class="val">${esc(p.cd.replace(/^recharge\s*/i, '').replace(/\.$/, ''))}</p>` : '<p class="hint">Non indiqué</p>')}${blk('Dégâts / soins', p.dmg.length ? list(p.dmg) : '<p class="hint">Non indiqué</p>')}${blk('Effets', p.eff.length ? list(p.eff) : '<p class="hint">Aucun autre effet indiqué</p>')}${blk('Conditions particulières', p.cond.length ? list(p.cond) : '<p class="hint">Non renseignées</p>')}</div>
    ${recLvl}${lv ? blk('Progression par niveau', lv, 'wide') : (d.skillLevels ? `<p class="hint">Progression par niveau : colonnes du tableau global non rattachées à cette compétence.</p>` : '<p class="hint">Progression par niveau non renseignée.</p>')}`;
  };
  const plan = d.skillPlan ? `<div class="plan rec"><div><b>À viser</b> ${kindTag(d.skillPlan.kind)}</div>${d.skillPlan.firstTarget ? `<p><span class="step">1</span> <b>En premier :</b> ${esc(d.skillPlan.firstTarget)}</p>` : ''}${d.skillPlan.investMore ? `<p><span class="step">2</span> <b>En investissant plus :</b> ${esc(d.skillPlan.investMore)}</p>` : ''}<p class="hint">${d.skillPlan.why ? esc(d.skillPlan.why) : 'La fiche n\'explique pas pourquoi ces niveaux sont conseillés.'}</p></div>` : ghostMissing('Niveau à viser en premier et gain d\'un investissement supplémentaire non renseignés.');
  const ranked = skills.filter((s) => s.priority).sort((a, b) => a.priority - b.priority);
  const skillCards = `<div class="skillgrid" role="group" aria-label="Compétences de ${esc(dispName(c))}">${skills.map((s, i) => `<button type="button" class="skillcard${s.missing ? ' is-missing' : ''}" id="sk-${i}" aria-expanded="${i === main}" aria-controls="skill-panel" data-i="${i}"><span class="ico k-${s.key}">${icon(s.key)}</span><span class="txt"><small>${esc(s.kind)}${s.priority ? ` · priorité ${esc(s.priority)}` : ''}</small><b>${esc(s.missing ? 'À renseigner' : (s.nameFr || s.nameEn))}</b><em>${esc(s.missing ? 'Nom et effet non fournis' : summary(s))}</em></span></button>`).join('')}</div>
    <div class="skillpanel" id="skill-panel" role="region" aria-live="polite" aria-labelledby="sk-${main}"></div>${skills.map((s, i) => `<template id="sp-${i}">${skillPanel(s)}</template>`).join('')}`;
  const promos = d.promotions?.length ? `<h3>Promotions ${T_GAME}</h3><ul class="promos">${d.promotions.map((p) => `<li><span class="stars">★${esc(p.star)}</span><span>${esc(p.text)}</span>${p.rating ? `<span class="tag site">${esc(p.rating)}</span>` : ''}</li>`).join('')}</ul>` : '';
  const skillsSec = sec('competences', 'Compétences', placeholder ? `${T_TODO} Les noms et effets des compétences ne sont pas dans la fiche reçue : les cartes ci-dessous attendent ces données.` : `${T_GAME} Effets décrits d'après ${srcLinks([d.source])}`,
    `${plan}${ranked.length ? `<p class="hint">Ordre d'amélioration ${T_REC} : ${ranked.map((s) => `<b>${esc(s.nameFr || s.nameEn)}</b>${s.recommendedLevel ? ` (niv. ${esc(s.recommendedLevel)})` : ''}`).join(' → ')}</p>` : ''}${skillCards}${promos}${d.skillLevels ? more('Tableau complet des niveaux de compétence', `<div class="tablewrap"><table><thead><tr>${d.skillLevels.columns.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${d.skillLevels.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`) : ''}`);

  // ---------- Builds
  const lookup = (id) => [...state.data.artifacts.sets, ...state.data.artifacts.weapons].find((x) => x.id === id);
  const buildCards = d.builds?.length ? `<div class="cards2">${d.builds.map((b) => { const st = lookup(b.setId), w = lookup(b.weaponId), sea = b.seasoniteId && lookupSea(b.seasoniteId); return `<article class="card rec"><div class="chips">${kindTag(b.kind)}</div><h3>${esc(b.name)}</h3>
    <dl class="kv"><dt>Set</dt><dd>${st ? `<a href="/artefacts/${esc(st.id)}" data-link>${esc(st.nameEn)}</a>` : esc(b.setLabel || b.setId || 'à vérifier')} <span class="hint">(effets à vérifier)</span></dd><dt>Arme</dt><dd>${w ? `<a href="/artefacts/${esc(w.id)}" data-link>${esc(w.nameEn)}</a>` : esc(b.weaponLabel || 'à vérifier')}</dd><dt>Sésamite</dt><dd>${sea ? `<a class="inl" href="/artefacts/${esc(b.seasoniteId)}" data-link><img src="${esc(sea.image)}" alt="" height="30"> ${esc(b.seasonite)}</a>` : esc(b.seasonite || 'à vérifier')}</dd></dl>
    <p class="mini"><b>Statistiques visées</b></p><ul class="chips-ul">${(b.stats || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>`; }).join('')}</div>${d.artifacts?.length ? `<h3>Artefacts ${T_REC}</h3><div class="arts">${d.artifacts.map((x) => { const ar = state.data.artifacts.artifacts.find((y) => y.id === x.id); return ar ? `<a class="artcard" href="/artefacts/${esc(ar.id)}" data-link>${ar.image ? `<img src="${esc(ar.image)}" alt="" loading="lazy">` : ''}<b>${esc(ar.nameEn)}</b><span>${x.rating ? `<span class="tag site">${esc(x.rating)}</span> ` : ''}<span class="tag">${esc(ar.rarity)}</span></span></a>` : ''; }).join('')}</div><p class="hint">Passifs des artefacts à vérifier.</p>` : ''}${d.buildNote ? more('Note sur les builds', `<p>${esc(d.buildNote)}</p>`) : ''}` : todo('Aucun build renseigné pour ce Cookie.');
  const buildsSec = sec('builds', 'Builds', `${T_REC} Conseils tirés de la fiche : à comparer avec votre équipement.`, buildCards);

  // ---------- Sésamites
  const sz = d.sesamites;
  const stoneImg = (name) => { const k = String(name).toLowerCase().replace(/[es]$/, ''); const s = (state.data.artifacts.seasonites || []).find((x) => x.image && String(x.color).toLowerCase().startsWith(k)); return s?.image; };
  const seaCard = (x, big) => { const sea = (x.ids || []).map(lookupSea).filter(Boolean); const eff = sea[0]?.effect;
    return `<article class="card ${big ? 'rec seac' : 'seac alt'}"><div class="seaimgs">${sea.length ? sea.map((s) => `<a href="/artefacts/${esc(s.id)}" data-link><img src="${esc(s.image)}" alt="Sésamite ${esc(x.name)}" loading="lazy"></a>`).join('') : `<span class="seaph" aria-hidden="true">${icon('autre')}</span>`}</div><div><h3>${esc(x.name)}</h3>${big ? '<span class="tag site">Recommandé</span>' : ''}
    <p>${esc(x.why || '')}</p>${big ? `<p class="mini"><b>Statistiques à privilégier</b></p><p>${x.stats ? esc(x.stats) : `${T_TODO} non indiquées`}</p><p class="mini"><b>Quand l'utiliser</b></p><p>${x.when ? esc(x.when) : `${T_TODO} situation non précisée par la fiche`}</p>` : ''}${eff ? `<p class="effect"><b>Effet de la pierre</b> ${T_GAME}<br>${esc(eff.textFr)}${sea[0].color !== 'rouge' ? '<br><span class="hint">Effet attribué par correspondance de symbole : à confirmer.</span>' : ''}</p>` : ''}</div></article>`; };
  let sesBody = `<p class="hint">Le jeu les nomme <b>Seasonite</b> (« Sésamites » en français courant). ${T_TODO} Nom français officiel non confirmé.</p>`;
  if (sz) {
    sesBody += sz.usable?.length ? `<div class="stones" aria-label="Couleurs utilisables">${sz.usable.map((u) => `<span class="stone">${stoneImg(u) ? `<img src="${esc(stoneImg(u))}" alt="" height="28">` : ''}${esc(u)}</span>`).join('')}</div>` : todo('Liste des Sésamites utilisables non renseignée.');
    sesBody += sz.preferred?.length ? `<div class="cards2">${sz.preferred.map((x) => seaCard(x, true)).join('')}</div>` : todo('Sésamites à privilégier non renseignées.');
    if (sz.alternatives?.length) sesBody += `<h3>Alternatives</h3><div class="cards2">${sz.alternatives.map((x) => seaCard(x, false)).join('')}</div>`;
    if (sz.note) sesBody += `<p class="hint">${esc(sz.note)}</p>`;
  } else sesBody += todo('Aucune donnée sur les Sésamites de ce Cookie. Système général : ' + P.systems.find((s) => s.id === 'seasonite').info);
  const sesSec = sec('sesamites', 'Sésamites', sz ? kindTag(sz.kind) + ' Choix conseillés par la fiche.' : '', sesBody);

  // ---------- Équipes
  const teams = [...(d.teams || []), ...state.data.teams.teams.filter((t) => t.members.includes(c.id))];
  const tile = (id) => { const m = cookieById(id); if (!m) return `<li class="mem"><span class="portrait noimg sm">?</span><b>${esc(id)}</b></li>`; return `<li class="mem${id === c.id ? ' me' : ''}"><a href="/personnages/${esc(m.id)}" data-link aria-label="${esc(dispName(m))}">${portrait(m, 'md')}</a><b>${esc(dispName(m))}</b><span class="chips">${elTag(m)}${id === c.id ? '<span class="tag site">ce Cookie</span>' : `<span class="tag">${ROLE[m.role] || 'rôle ?'}</span>`}</span></li>`; };
  const teamCard = (t) => { const mode = t.mode ? modeById(t.mode) : null;
    const subs = (t.substitutes || []).map((s) => { const a = cookieById(s.with), b = cookieById(s.replace); return `<li>${a ? portrait(a, 'xs') : ''}<span><b>${esc(dispName(a || { nameEn: s.with }))}</b> à la place de <b>${esc(dispName(b || { nameEn: s.replace }))}</b>${s.why ? `<br><span class="hint">${esc(s.why)}</span>` : ''}</span></li>`; }).join('');
    return `<article class="card teamx rec"><div class="chips">${kindTag(t.kind)}${mode ? `<span class="tag">Mode : ${esc(dispName(mode))}</span>` : t.element ? `<span class="tag">${EL[t.element]}</span>` : '<span class="tag todo">mode à préciser</span>'}</div><h3>${esc(t.label)}</h3>
    <ul class="members">${t.members.map(tile).join('')}</ul>
    ${t.role ? `<p><b>Rôle de ${esc(dispName(c))} :</b> ${esc(t.role)}</p>` : todo('Rôle du Cookie dans cette équipe non renseigné.')}
    <div class="syn"><b>Synergie</b>${t.synergies?.length ? list(t.synergies) : `<p class="missing">${T_TODO} non renseignée</p>`}${t.why ? `<p>${esc(t.why)}</p>` : ''}</div>
    <div class="subs"><b>Remplacements possibles</b>${subs ? `<ul>${subs}</ul>` : '<p class="hint">Aucun remplacement fiable renseigné.</p>'}</div>
    ${t.reference ? `<p class="hint">${esc(t.reference)}</p>` : ''}${t.sources ? `<p class="hint">${srcLinks(t.sources)}</p>` : ''}<a class="btn btn-sm" href="/team-builder?team=${t.members.join(',')}${t.mode ? '&mode=' + esc(t.mode) : ''}" data-link>Envoyer au Team Builder</a></article>`; };
  const teamsSec = sec('equipes', 'Équipes', teams.length ? 'Compositions avec le rôle de chaque Cookie, le mode concerné et la synergie.' : '', teams.length ? `<div class="cards2">${teams.map(teamCard).join('')}</div>` : todo('Aucune équipe renseignée pour ce Cookie.'));

  // ---------- Affection
  const af = d.affection || {}; const cur = Number(mine?.affection) || 0; const tiers = P.affectionTiers; const bon = new Map((af.bonuses || []).map((b) => [b.level, b]));
  const pts = (n) => n.toLocaleString('fr-FR');
  const curTier = tiers.find((t) => t.level === cur); const nextTier = tiers.find((t) => t.level === cur + 1);
  const def = cur ? Math.min(cur + 1, tiers.length) : 3;
  const tierDetail = (t) => { const [cat] = AFF_CAT(t.reward); const b = bon.get(t.level); return `<h4>Niveau ${t.level} <span class="tag">${cat}</span></h4><p><b>${pts(t.points)}</b> points cumulés</p><p>${esc(t.reward)}</p>${/stats/i.test(t.reward) ? `<p>${b ? `Bonus du Cookie : PV +${b.hp} · ATK +${b.atk} · DEF +${b.def} ${T_GAME}` : `${T_TODO} Valeurs des bonus propres à ${esc(dispName(c))} non renseignées`}</p>` : ''}`; };
  const affBar = cur ? `<div class="affbar"><div class="fill" style="width:${Math.round(cur / tiers.length * 100)}%"></div></div><p><b>Votre niveau : ${cur} / ${tiers.length}</b>${curTier ? ` · ${pts(curTier.points)} points` : ''}${nextTier ? ` · prochain palier (${nextTier.level}) : ${esc(nextTier.reward)}, à ${pts(nextTier.points)} points` : ' · palier maximum atteint'}</p>` : `<p class="hint">${state.user ? 'Renseignez votre niveau d\'affection dans « Ma progression » pour voir votre avancée ici.' : 'Connectez-vous pour afficher votre progression d\'affection.'}</p>`;
  const track = `<div class="afftrack" role="group" aria-label="Paliers d'affection">${tiers.map((t) => { const [cat, k] = AFF_CAT(t.reward); return `<button type="button" class="affnode k-${k}${cur >= t.level ? ' reached' : ''}${t.level === cur ? ' now' : ''}" data-l="${t.level}" aria-pressed="${t.level === def}" aria-label="Niveau ${t.level} : ${esc(t.reward)}"><b>${t.level}</b><small>${cat}</small>${t.level === cur ? '<i class="heart" aria-hidden="true">♥</i>' : ''}</button>`; }).join('')}</div><div class="affdetail" id="aff-detail" aria-live="polite"></div>${tiers.map((t) => `<template id="af-${t.level}">${tierDetail(t)}</template>`).join('')}`;
  const how = `<ul class="how">${P.affectionHow.map((x, i) => `<li><span class="ico">${['R', 'F', '♥', '★'][i] || '•'}</span><span>${esc(x)}</span></li>`).join('')}</ul><p class="hint">${srcLinks(['src-wiki-boarding'])}</p>`;
  const taste = (label, arr, cls) => arr?.length ? `<div class="taste ${cls}"><b>${label}</b><ul>${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const tastes = af.favorites?.length || af.likes?.length ? `<div class="tastes">${taste('Préférés', af.favorites, 'fav')}${taste('Appréciés', af.likes, 'like')}${taste('Détesté', af.dislikes, 'dis')}</div>` : todo('Goûts en cadeaux de ce Cookie non renseignés.');
  const affSec = sec('affection', 'Affection', `${T_GAME} Paliers, récompenses et façons de gagner des points.`, `${affBar}${track}<h3>Comment la faire monter</h3>${how}<h3>Goûts de ${esc(dispName(c))}</h3>${tastes}${more('Valeurs des cadeaux par rareté', `<div class="tablewrap"><table><thead><tr>${P.affectionGifts.cols.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${P.affectionGifts.rows.map((r) => `<tr>${r.map((x) => `<td>${typeof x === 'number' ? pts(x) : x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)}${more('Tableau complet des paliers', `<div class="tablewrap"><table><thead><tr><th>Niv.</th><th>Points</th><th>Récompense</th><th>Bonus du Cookie</th></tr></thead><tbody>${tiers.map((t) => `<tr${cur >= t.level ? ' class="reached"' : ''}><td>${t.level}</td><td>${pts(t.points)}</td><td>${esc(t.reward)}</td><td>${bon.get(t.level) ? `PV +${bon.get(t.level).hp} · ATK +${bon.get(t.level).atk} · DEF +${bon.get(t.level).def}` : (/stats/i.test(t.reward) ? 'à vérifier' : '—')}</td></tr>`).join('')}</tbody></table></div>`)}${af.title ? `<p>Titre : ${esc(af.title)}</p>` : ''}`);

  // ---------- Autres
  let other = d.stats?.length ? `<div class="chips">${d.stats.map((s) => `<span class="stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></span>`).join('')}</div>` : todo('Statistiques non renseignées.');
  if (d.equipment?.artifactEn || d.equipment?.weaponEn) { const art = state.data.artifacts.artifacts.find((a) => a.nameEn === d.equipment.artifactEn); other += `<h3>Équipement signature ${T_GAME}</h3><p>Artefact : ${art ? `<a href="/artefacts/${esc(art.id)}" data-link>${esc(art.nameEn)}</a>` : esc(d.equipment.artifactEn || '—')} · Arme : ${esc(d.equipment.weaponEn || '—')}</p><p class="hint">Effets et images à vérifier.</p>`; }
  if (d.tips?.length) other += `<h3>Conseils de progression ${T_REC}</h3>${list(d.tips)}`;
  const otherSec = sec('autres', 'Autres données', '', other);
  const mineBox = up ? '' : sec('progression', 'Ma progression', '', state.user ? progressForm(c, mine) : `<p class="panel">Connectez-vous pour suivre ce Cookie. <a class="btn btn-gold btn-sm" href="/compte" data-link>Se connecter</a></p>`);

  // ---------- Essentiel d'un coup d'œil
  const b0 = d.builds?.[0], p0 = sz?.preferred?.[0], t0 = teams[0];
  const e = (href, title, body, tag) => `<a class="ess jump" href="${href}"><small>${title}</small>${body}<span class="go">Voir le détail →</span>${tag || ''}</a>`;
  const sea0 = p0 && (p0.ids || []).map(lookupSea).filter(Boolean)[0];
  const essentials = `<div class="essentials" aria-label="L'essentiel en un coup d'œil">
   ${e('#competences', 'Compétences à monter', d.skillPlan?.firstTarget ? `<b>${esc(d.skillPlan.firstTarget)}</b>` : `<b class="na">À vérifier</b>`, d.skillPlan ? kindTag(d.skillPlan.kind) : T_TODO)}
   ${e('#builds', 'Build conseillé', b0 ? `<b>${esc(b0.name)}</b><span>${esc(lookup(b0.setId)?.nameEn || '')}</span>` : '<b class="na">À vérifier</b>', b0 ? kindTag(b0.kind) : T_TODO)}
   ${e('#sesamites', 'Sésamite conseillée', p0 ? `${sea0 ? `<img src="${esc(sea0.image)}" alt="" height="44">` : ''}<b>${esc(p0.name)}</b>` : '<b class="na">À vérifier</b>', p0 ? kindTag(sz.kind) : T_TODO)}
   ${e('#equipes', 'Équipe type', t0 ? `<span class="mini-team">${t0.members.map((id) => cookieById(id) ? portrait(cookieById(id), 'xs') : '').join('')}</span><span>${esc(t0.label)}</span>` : '<b class="na">À vérifier</b>', t0 ? kindTag(t0.kind) : T_TODO)}
  </div>`;

  const art = th.art ? `<img class="bigart" src="${esc(th.art)}" alt="Illustration de ${esc(dispName(c))}">` : portrait(c, 'xl');
  const RAR = { commun: 1, rare: 2, 'épique': 3, 'légendaire': 4 };
  const rarTag = (x) => { const r = x.rarity; if (!r) return '<span class="tag todo">rareté à vérifier</span>'; const k = { commun: 'common', rare: 'rare', 'épique': 'epic', 'légendaire': 'legend' }[r] || 'common'; return `<span class="rar rar-${k}" title="Rareté d'après le wiki et la liste fournie"><span class="rar-st" aria-hidden="true">${'★'.repeat(RAR[r] || 1)}</span>${esc(r[0].toUpperCase() + r.slice(1))}</span>`; };
  const hero = `<header class="hero2 fx-${fx} hero-${c.rarity === 'légendaire' ? 'legend' : 'std'}" id="banner"><div class="fxlayer" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>${c.rarity === 'légendaire' ? '<div class="lg-orn" aria-hidden="true"><b></b><b></b><b></b><b></b></div><div class="lg-ribbon"><span aria-hidden="true">✦</span> Légendaire <span aria-hidden="true">✦</span></div>' : ''}
   <div class="hero2-art">${art}</div>
   <div class="hero2-info"><h1>${esc(dispName(c))}</h1><p class="sub">${dispName(c) !== c.nameEn ? esc(c.nameEn) + ' ' : (H.getLang() === 'fr' ? '<span class="tag todo">nom FR à fournir</span> ' : '')}${frTag(c)}</p>
   <div class="chips">${rarTag(c)}${elTag(c)}${roleTag(c)}${c.attackType ? `<span class="tag">${TYPE[c.attackType]}</span>` : ''}${up ? '<span class="tag prov">À venir — réservé à l\'administrateur</span>' : ''}${mine?.owned ? '<span class="tag officiel">possédé</span>' : ''}</div>
   ${ov.quote ? `<p class="quote">« ${esc(ov.quote.replace(/^«\s*|\s*»$/g, ''))} »</p>` : ''}
   <p class="usage"><b>Comment le jouer</b> ${ov.usage ? `${kindTag(ov.usageKind)} ${esc(ov.usage)}` : `${T_TODO} Utilité du Cookie non renseignée.`}</p>
   ${ov.strengths?.length || ov.limits?.length ? `<div class="pc">${ov.strengths?.length ? `<div><b>Points forts</b>${list(ov.strengths)}</div>` : ''}${ov.limits?.length ? `<div><b>Limites</b>${list(ov.limits)}</div>` : ''}</div>` : ''}</div></header>`;

  const nav = [['competences', 'Compétences'], ['builds', 'Builds'], ['sesamites', 'Sésamites'], ['equipes', 'Équipes'], ['affection', 'Affection'], ['autres', 'Autres données'], ...(up ? [] : [['progression', 'Ma progression']])];
  return `<div class="wrap cookie-page cp2 th-${c.element || 'none'}${c.rarity === 'légendaire' ? ` lg lg-${esc(c.id.replace('-cookie', ''))}` : ''}">${up ? '<a class="backlink" href="/admin/a-venir" data-link>← Retour aux Cookies à venir</a>' : '<a class="backlink" href="/personnages" data-link>← Retour à la liste des personnages</a>'}
  ${hero}${essentials}
  <nav class="tabs pagenav" aria-label="Sections de la fiche">${nav.map(([id, t]) => `<a class="jump" href="#${id}">${t}</a>`).join('')}<a class="jump totop" href="#banner" aria-label="Haut de la fiche">↑</a></nav>
  ${skillsSec}${buildsSec}${sesSec}${teamsSec}${affSec}${otherSec}${mineBox}
  <p class="hint">Sources : ${srcLinks(c.sources)}</p>${c.releaseNote ? `<p class="hint">${esc(c.releaseNote)}</p>` : ''}${c.nameStatus ? `<p class="hint">${esc(c.nameStatus)}</p>` : ''}${missing(c.missing.filter((x) => !['skills', 'builds', 'teams'].includes(x)))}${(c.conflicts || []).map((x) => `<p class="missing">${T_TODO} ${esc(x)}</p>`).join('')}</div>`;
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
  }

  // Affection : paliers cliquables
  const nodes = [...page.querySelectorAll('.affnode')]; const det = page.querySelector('#aff-detail');
  if (nodes.length && det) {
    const show = (n) => { nodes.forEach((x) => x.setAttribute('aria-pressed', String(x === n))); det.innerHTML = page.querySelector('#af-' + n.dataset.l).innerHTML; if (!reduced()) { det.classList.remove('swap'); void det.offsetWidth; det.classList.add('swap'); } };
    nodes.forEach((n, i) => { n.addEventListener('click', () => show(n)); n.addEventListener('keydown', (ev) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (k && nodes[i + k]) { ev.preventDefault(); nodes[i + k].focus(); show(nodes[i + k]); } }); });
    show(nodes.find((n) => n.getAttribute('aria-pressed') === 'true') || nodes[0]);
  }
}
