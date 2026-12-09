import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTeams, evaluateTeam } from '../public/js/builder.js';

const c = (id, element, role) => ({ id, nameEn: id, element, role });
const lightOnly = { 'sup-light': [{ kind: 'buff', scope: { elements: ['light'] }, text: 'Dégâts Lumière +20 %' }] };

test('un bonus Lumière ne compte pas pour un DPS Ombre', () => {
  const t = evaluateTeam([c('dps-dark', 'dark', 'fighter'), c('sup-light', 'light', 'support')], { effects: lightOnly });
  assert.ok(t.warnings.some((w) => /ne compte pas pour un DPS dark/.test(w)));
  assert.ok(!t.notes.some((n) => /Lumière/.test(n)));
});
test('le même bonus Lumière compte pour un DPS Lumière', () => {
  const t = evaluateTeam([c('dps-light', 'light', 'fighter'), c('sup-light', 'light', 'support')], { effects: lightOnly });
  assert.ok(t.notes.some((n) => /Lumière/.test(n)));
});
test('support à bonus universel compte pour tout élément', () => {
  const eff = { s: [{ kind: 'heal', scope: 'all', text: 'Soin' }, ...lightOnly['sup-light'].map((e) => e)] };
  const t = evaluateTeam([c('d', 'dark', 'fighter'), c('s', 'light', 'support')], { effects: eff });
  assert.ok(t.notes.some((n) => /Soin/.test(n)));
  assert.ok(t.warnings.some((w) => /limité/.test(w)));
});
test('portée inconnue : aucun bonus compté', () => {
  const t = evaluateTeam([c('d', 'fire', 'fighter'), c('s', 'fire', 'support')], { effects: { s: [{ kind: 'buff', scope: 'unknown', text: 'inconnu' }] } });
  assert.equal(t.notes.length, 0);
});
test('Abysse : mono-élément obligatoire', () => {
  const t = evaluateTeam([c('a', 'fire', 'fighter'), c('b', 'water', 'support')], { modeId: 'abyss', effects: {} });
  assert.equal(t.valid, false);
});
test('le tag d\'un Tagger d\'un autre élément est signalé', () => {
  const t = evaluateTeam([c('f', 'fire', 'fighter'), c('t', 'wind', 'tagger')], { effects: {} });
  assert.ok(t.warnings.some((w) => /ne correspond pas/.test(w)));
});
test('roster sans élément connu : explication, pas d\'équipe inventée', () => {
  const r = buildTeams([{ id: 'x', nameEn: 'x', element: null, role: null }], { effects: {} });
  assert.equal(r.teams.length, 0); assert.ok(r.missing.length);
});
test('Abysse avec roster hétérogène : aucune équipe de 3, repli mono-élément', () => {
  const pool = [c('f1', 'fire', 'fighter'), c('w1', 'water', 'fighter'), c('e1', 'earth', 'support')];
  const r = buildTeams(pool, { modeId: 'abyss', effects: {} }, { teamSize: 3 });
  assert.equal(r.teams.length, 0); assert.ok(r.missing.length);
});
test('buildTeams classe une équipe cohérente en tête', () => {
  const pool = [c('f', 'fire', 'fighter'), c('t', 'fire', 'tagger'), c('s', 'fire', 'support'), c('w', 'water', 'fighter')];
  const r = buildTeams(pool, { effects: {} });
  assert.deepEqual(r.teams[0].members.map((m) => m.id).sort(), ['f', 's', 't']);
});
