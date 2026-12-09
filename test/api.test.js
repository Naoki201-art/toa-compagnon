import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const { server } = createApp({ dbFile: ':memory:' });
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());

function client() {
  let sid = '';
  return async (method, path, body) => {
    const r = await fetch(base + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(sid ? { cookie: sid } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) sid = set.split(';')[0].includes('sid=') && !/sid=;/.test(set) ? set.split(';')[0] : '';
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
}
const A = client(), B = client(), anon = client();

test('inscription, déconnexion, reconnexion, données retrouvées', async () => {
  let r = await A('POST', '/auth/register', { email: 'a@x.fr', password: 'motdepasse1', displayName: 'Alice' });
  assert.equal(r.status, 201);
  r = await A('PUT', '/roster/chamomile-cookie', { owned: true, level: 42, skillLevel: 5, promotion: 2, affection: 9, equipment: { artifact: 'Afternoon Tea' } });
  assert.equal(r.status, 200);
  r = await A('POST', '/teams', { name: 'Vent', modeId: 'abyss', members: ['rye-cookie', 'chamomile-cookie', 'ninja-cookie'] });
  assert.equal(r.status, 201);
  await A('POST', '/auth/logout', {});
  assert.equal((await A('GET', '/roster')).status, 401);
  const A2 = client();
  assert.equal((await A2('POST', '/auth/login', { email: 'a@x.fr', password: 'motdepasse1' })).status, 200);
  const ro = (await A2('GET', '/roster')).json.roster;
  assert.equal(ro[0].level, 42); assert.equal(ro[0].equipment.artifact, 'Afternoon Tea');
  assert.equal((await A2('GET', '/teams')).json.teams.length, 1);
});
test('mauvais mot de passe refusé', async () => {
  assert.equal((await anon('POST', '/auth/login', { email: 'a@x.fr', password: 'faux' })).status, 401);
});
test('isolation : B ne voit ni ne modifie les données de A', async () => {
  await B('POST', '/auth/register', { email: 'b@x.fr', password: 'motdepasse2', displayName: 'Bob' });
  assert.equal((await B('GET', '/roster')).json.roster.length, 0);
  assert.equal((await B('GET', '/teams')).json.teams.length, 0);
  const a = client(); await a('POST', '/auth/login', { email: 'a@x.fr', password: 'motdepasse1' });
  const tid = (await a('GET', '/teams')).json.teams[0].id;
  assert.equal((await B('PUT', `/teams/${tid}`, { name: 'x', members: ['rye-cookie'] })).status, 404);
  assert.equal((await B('DELETE', `/teams/${tid}`)).status, 404);
  assert.equal((await anon('GET', '/roster')).status, 401);
});
test('validation : cookie inconnu, niveau hors bornes, équipe trop grande', async () => {
  assert.equal((await B('PUT', '/roster/nimporte', { level: 5 })).status, 400);
  assert.equal((await B('PUT', '/roster/rye-cookie', { level: 99 })).status, 400);
  assert.equal((await B('POST', '/teams', { name: 'x', members: ['rye-cookie', 'ninja-cookie', 'gingerbrave', 'cherry-cookie'] })).status, 400);
});
test('guildes : publier, retrouver, modifier, retirer ; droits du propriétaire', async () => {
  assert.equal((await anon('POST', '/guilds', { guildName: 'X', contact: 'y' })).status, 401);
  const a = client(); await a('POST', '/auth/login', { email: 'a@x.fr', password: 'motdepasse1' });
  let r = await a('POST', '/guilds', { guildName: 'Les Biscuits', region: 'EU', language: 'fr', goals: 'Abysse', requirements: 'Niv. 35', slots: 3, contact: 'discord: biscuit#1' });
  assert.equal(r.status, 201); const id = r.json.post.id;
  assert.ok((await anon('GET', '/guilds?language=fr')).json.posts.some((p) => p.id === id));
  assert.ok(!JSON.stringify((await anon('GET', '/guilds')).json).includes('a@x.fr'), 'l\'e-mail ne doit pas fuiter');
  assert.equal((await B('PUT', `/guilds/${id}`, { guildName: 'Pirate', contact: 'z' })).status, 404);
  r = await a('PUT', `/guilds/${id}`, { guildName: 'Les Biscuits 2', language: 'fr', slots: 1, contact: 'discord: biscuit#1' });
  assert.equal(r.json.post.guildName, 'Les Biscuits 2');
  assert.equal((await a('DELETE', `/guilds/${id}`)).status, 200);
  assert.equal((await anon('GET', `/guilds/${id}`)).status, 404);
});
test('import/export de roster, et rejet atomique', async () => {
  const exp = (await B('GET', '/roster')).json.roster;
  assert.equal((await B('POST', '/roster/import', { roster: [{ cookieId: 'rye-cookie', level: 10 }, { cookieId: 'zzz' }] })).status, 400);
  assert.equal((await B('GET', '/roster')).json.roster.length, exp.length);
  assert.equal((await B('POST', '/roster/import', { roster: [{ cookieId: 'rye-cookie', level: 10 }] })).status, 200);
});
test('URL directe d\'une fiche servie (fallback SPA) et CSRF origine croisée refusée', async () => {
  const r = await fetch(base + '/personnages/chamomile-cookie'); assert.equal(r.status, 200); assert.match(await r.text(), /<main/);
  const x = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' });
  assert.equal(x.status, 403);
});
