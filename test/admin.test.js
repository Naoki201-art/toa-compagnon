import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const { server, db } = createApp({ dbFile: ':memory:' });
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());
function client() {
  let sid = '';
  return async (method, path, body, raw) => {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(sid ? { cookie: sid } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set && !/sid=;/.test(set)) sid = set.split(';')[0];
    return { status: r.status, type: r.headers.get('content-type'), json: raw ? null : await r.json().catch(() => ({})) };
  };
}
const anon = client(), user = client(), admin = client();

test('zone « Cookies à venir » : fermée au public et aux comptes normaux', async () => {
  assert.equal((await anon('GET', '/api/admin/upcoming')).status, 401);
  assert.equal((await anon('GET', '/api/admin/upcoming/cool-mint-cookie/portrait', null, true)).status, 401);
  await user('POST', '/api/auth/register', { email: 'u@x.fr', password: 'motdepasse1' });
  assert.equal((await user('GET', '/api/admin/upcoming')).status, 403);
  assert.equal((await user('GET', '/api/admin/upcoming/cool-mint-cookie/portrait', null, true)).status, 403);
  assert.equal((await user('GET', '/api/auth/me')).json.user.isAdmin, false);
});
test('le Cookie à venir ne fuit pas dans les données publiques ni les fichiers statiques', async () => {
  const d = JSON.stringify((await anon('GET', '/api/data')).json);
  assert.ok(!d.includes('cool-mint'));
  assert.equal((await anon('GET', '/data/upcoming/cookies.json', null, true)).status, 404);
  assert.equal((await anon('GET', '/assets/cookies/cool-mint-cookie.png', null, true)).status, 404);
});
test('un administrateur y accède (promotion côté serveur uniquement)', async () => {
  await admin('POST', '/api/auth/register', { email: 'root@x.fr', password: 'motdepasse1' });
  assert.equal((await admin('GET', '/api/admin/upcoming')).status, 403);
  db.prepare('UPDATE users SET is_admin=1 WHERE email=?').run('root@x.fr');
  assert.equal((await admin('GET', '/api/auth/me')).json.user.isAdmin, true);
  const r = await admin('GET', '/api/admin/upcoming');
  assert.equal(r.status, 200);
  assert.equal(r.json.cookies[0].id, 'cool-mint-cookie');
  const img = await admin('GET', '/api/admin/upcoming/cool-mint-cookie/portrait', null, true);
  assert.equal(img.status, 200); assert.equal(img.type, 'image/png');
  assert.equal((await admin('GET', '/api/admin/upcoming/..%2Fcookies/portrait', null, true)).status, 404);
});
test("l'inscription ne permet pas de se déclarer administrateur", async () => {
  const x = client();
  const r = await x('POST', '/api/auth/register', { email: 'sneaky@x.fr', password: 'motdepasse1', isAdmin: true, is_admin: 1 });
  assert.equal(r.json.user.isAdmin, false);
});
