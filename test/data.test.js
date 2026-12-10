import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildData } from '../scripts/build-data.js';

const D = buildData();
const has = (p) => fs.existsSync(new URL('../public' + p, import.meta.url));

test('chaque arme a une image webp et un Cookie existant', () => {
  const ids = new Set(D.cookies.cookies.map((c) => c.id));
  assert.equal(D.artifacts.weapons.length, 62);
  for (const w of D.artifacts.weapons) { assert.match(w.image, /\.webp$/); assert.ok(has(w.image), w.id); assert.ok(ids.has(w.cookie), w.id); }
});
test('les images de promotion et d\'affection existent', () => {
  for (const c of D.cookies.cookies) {
    const d = c.detail; if (!d) continue;
    for (const p of d.promotions || []) assert.ok(has(`/assets/promo/${c.id}/${p.star}.webp`), c.id);
    if (d.affection?.images) for (const f of ['f1', 'f2', 'f3', 'd1']) assert.ok(has(`/assets/affection/${c.id}/${f}.webp`), c.id);
  }
});
test('aucune mention de « fiche » dans les données publiées', () => {
  assert.ok(!/fiche/i.test(JSON.stringify(D)));
});
test('les données privées ne sont pas publiées', () => {
  assert.ok(!JSON.stringify(D).includes('cool-mint'));
});
