// Moteur du Team Builder — module pur (navigateur + tests Node).
// Règles utilisées (toutes sourcées dans data/) :
//  - équipe de 3 Cookies (GameLeap 2024) ; paramétrable via opts.teamSize
//  - Abysse (donjon) : équipes mono-élément (src-wiki-abyss)
//  - Tag élémentaire : un Tagger pose un tag de SON élément ; les Cookies du même élément remplissent la jauge vite (src-wiki-role)
//  - Un bonus à portée élémentaire ne compte que pour les Cookies de cet élément ; portée inconnue = non comptée.

export const MODE_RULES = {
  abyss: { monoElement: true, label: 'Abysse : équipe mono-élément obligatoire' },
};

const isDamage = (c) => c.role === 'fighter' || c.role === 'tagger';

export function effectCounts(effect, targetElement) {
  if (effect.scope === 'all') return true;
  if (effect.scope && Array.isArray(effect.scope.elements)) return effect.scope.elements.includes(targetElement);
  return false; // 'unknown' ou autre
}

export function evaluateTeam(members, ctx) {
  const { effects = {}, modeId = null, progress = {} } = ctx;
  const notes = []; const warnings = []; let score = 0;
  const known = members.filter((m) => m.element && m.role);
  const unknown = members.filter((m) => !(m.element && m.role));
  if (unknown.length) return { valid: false, score: -Infinity, notes, warnings: [`Données manquantes (élément ou rôle) : ${unknown.map((m) => m.nameEn).join(', ')}`], members };
  const rule = MODE_RULES[modeId];
  const elements = [...new Set(members.filter((m) => m.role !== 'support').map((m) => m.element))];
  const all = [...new Set(members.map((m) => m.element))];
  if (rule?.monoElement && all.length > 1) return { valid: false, score: -Infinity, notes, warnings: [rule.label], members };
  const dmg = members.filter(isDamage);
  if (!dmg.length) return { valid: false, score: -Infinity, notes, warnings: ['Aucun Fighter ni Tagger : pas de dégâts.'], members };
  // Cohérence d'élément
  const mainEl = (dmg.find((m) => m.role === 'fighter') || dmg[0]).element;
  const same = dmg.filter((m) => m.element === mainEl).length;
  score += same * 10;
  if (elements.length > 1) { score -= 8; warnings.push('Dégâts de plusieurs éléments : les tags et jauges d\'éclatement sont moins efficaces.'); }
  const fighter = members.find((m) => m.role === 'fighter');
  const tagger = members.find((m) => m.role === 'tagger');
  if (fighter && tagger) {
    if (tagger.element === fighter.element) { score += 12; notes.push(`${tagger.nameEn} pose un tag ${tagger.element} que ${fighter.nameEn} remplit vite (même élément).`); }
    else { score -= 6; warnings.push(`Le tag de ${tagger.nameEn} (${tagger.element}) ne correspond pas à l'élément de ${fighter.nameEn} (${fighter.element}).`); }
  } else if (!tagger) { warnings.push('Pas de Tagger : aucun tag élémentaire / éclatement.'); }
  // Supports : seuls les effets dont la portée couvre l'élément du DPS comptent
  for (const s of members.filter((m) => m.role === 'support')) {
    const list = effects[s.id] || [];
    if (!list.length) { warnings.push(`${s.nameEn} : effets d'équipe non documentés, aucun bonus compté.`); continue; }
    for (const e of list) {
      if (effectCounts(e, mainEl)) { score += 8; notes.push(`${s.nameEn} apporte : ${e.text}`); }
      else if (e.scope === 'unknown') warnings.push(`${s.nameEn} : ${e.text}`);
      else { warnings.push(`${s.nameEn} : bonus limité aux éléments ${e.scope.elements.join('/')} — ne compte pas pour un DPS ${mainEl}.`); }
    }
  }
  // Progression saisie
  let owned = 0, lv = 0, n = 0;
  for (const m of members) { const p = progress[m.id]; if (p?.level) { lv += p.level; n++; } owned++; }
  if (n) { score += Math.round(lv / n / 10); notes.push(`Niveau moyen saisi : ${Math.round(lv / n)}.`); }
  if (n < members.length) warnings.push('Niveaux non saisis pour certains Cookies : estimation sans la puissance.');
  return { valid: true, score, notes, warnings, members, mainElement: mainEl };
}

function* combos(arr, k, start = 0, cur = []) {
  if (cur.length === k) { yield cur.slice(); return; }
  for (let i = start; i < arr.length; i++) { cur.push(arr[i]); yield* combos(arr, k, i + 1, cur); cur.pop(); }
}

export function buildTeams(pool, ctx, opts = {}) {
  const size = opts.teamSize || 3; const top = opts.top || 3;
  const usable = pool.filter((c) => c.element && c.role);
  const excluded = pool.filter((c) => !(c.element && c.role));
  const result = { teams: [], excluded, missing: [], teamSize: size };
  if (usable.length < 1) { result.missing.push('Aucun Cookie de votre roster n\'a un élément et un rôle vérifiés : impossible de composer une équipe.'); return result; }
  const k = Math.min(size, usable.length);
  const evaluated = [];
  for (const c of combos(usable, k)) { const e = evaluateTeam(c, ctx); if (e.valid) evaluated.push(e); }
  evaluated.sort((a, b) => b.score - a.score);
  result.teams = evaluated.slice(0, top).map((e, i) => ({ ...e, rank: i + 1, substitutes: suggestSubs(e, usable, ctx), why: i === 0 ? 'Meilleur score selon les règles vérifiées.' : `Moins bien que l'équipe 1 de ${evaluated[0].score - e.score} points.` }));
  if (!evaluated.length) {
    const rule = MODE_RULES[ctx.modeId];
    result.missing.push(rule?.monoElement ? 'Aucune équipe mono-élément valide avec un damage dealer : il vous faut au moins un Fighter ou Tagger et d\'autres Cookies du même élément.' : 'Aucune équipe valide : il vous faut au moins un Fighter ou un Tagger.');
  } else {
    if (k < size) result.missing.push(`Roster trop petit pour ${size} Cookies : équipe de ${k}.`);
    if (!evaluated[0].members.some((m) => m.role === 'tagger')) result.missing.push('Il vous manque un Tagger de l\'élément de votre DPS.');
  }
  return result;
}

function suggestSubs(team, usable, ctx) {
  const ids = new Set(team.members.map((m) => m.id)); const out = [];
  for (const m of team.members) {
    const best = usable.filter((c) => !ids.has(c.id) && c.role === m.role).map((c) => ({ c, e: evaluateTeam(team.members.map((x) => (x.id === m.id ? c : x)), ctx) })).filter((x) => x.e.valid).sort((a, b) => b.e.score - a.e.score)[0];
    if (best) out.push({ replace: m.id, with: best.c.id, delta: best.e.score - team.score });
  }
  return out;
}
