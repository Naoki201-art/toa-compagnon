import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './lib/db.js';
import { hashPassword, verifyPassword, createSession, userFromToken, destroySession, parseCookies, SESSION_MAX_AGE } from './lib/auth.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m) => new HttpError(400, m);

const str = (v, max, field, { required = false } = {}) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw bad(`Champ requis : ${field}`);
  if (s.length > max) throw bad(`Champ trop long : ${field} (max ${max})`);
  return s;
};
const intOrNull = (v, min, max, field) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`Valeur invalide : ${field} (${min}–${max})`);
  return n;
};

export function createApp({ dbFile = path.join(ROOT, 'db', 'toa.sqlite'), secureCookies = false } = {}) {
  const db = openDb(dbFile);
  const loadData = (n) => JSON.parse(fs.readFileSync(path.join(DATA, `${n}.json`), 'utf8'));
  const cookiesData = loadData('cookies');
  const cookieIds = new Set(cookiesData.cookies.map((c) => c.id));
  const modeIds = new Set(loadData('modes').modes.map((m) => m.id));
  const userDto = (u) => ({ id: u.id, email: u.email, displayName: u.display_name, isAdmin: !!u.is_admin });
  const UP = path.join(DATA, 'upcoming');
  const attempts = new Map(); // limitation simple des tentatives de connexion

  function throttle(key) {
    const now = Date.now();
    const list = (attempts.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
    if (list.length >= 10) throw new HttpError(429, 'Trop de tentatives. Réessayez dans quelques minutes.');
    list.push(now); attempts.set(key, list);
  }

  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 200_000) { reject(new HttpError(413, 'Requête trop volumineuse')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(bad('JSON invalide')); } });
    req.on('error', reject);
  });

  const send = (res, status, body, headers = {}) => {
    const isStr = typeof body === 'string' || Buffer.isBuffer(body);
    res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...(isStr ? {} : { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }), ...headers });
    res.end(isStr ? body : JSON.stringify(body));
  };

  const rosterRow = (r) => ({ cookieId: r.cookie_id, owned: !!r.owned, level: r.level, skillLevel: r.skill_level, promotion: r.promotion, affection: r.affection, equipment: JSON.parse(r.equipment), updatedAt: r.updated_at });
  const teamRow = (t) => ({ id: t.id, name: t.name, modeId: t.mode_id, members: JSON.parse(t.members), notes: t.notes, updatedAt: t.updated_at });
  const postPublic = (p) => ({ id: p.id, guildName: p.guild_name, region: p.region, language: p.language, goals: p.goals, requirements: p.requirements, slots: p.slots, contact: p.contact, invite: p.invite, updatedAt: p.updated_at, authorName: p.display_name });

  function normalizeRoster(b) {
    if (!cookieIds.has(b.cookieId)) throw bad('Cookie inconnu');
    const eq = b.equipment && typeof b.equipment === 'object' ? b.equipment : {};
    const equipment = {};
    for (const k of ['artifact', 'weapon', 'pieces', 'seasonite']) if (eq[k] !== undefined) equipment[k] = str(String(eq[k]), 120, `équipement.${k}`);
    return { owned: b.owned === false ? 0 : 1, level: intOrNull(b.level, 1, 60, 'niveau'), skill: intOrNull(b.skillLevel, 1, 12, 'compétence'), promotion: intOrNull(b.promotion, 0, 5, 'promotion'), affection: intOrNull(b.affection, 1, 20, 'affection'), equipment: JSON.stringify(equipment) };
  }
  function upsertRoster(uid, cookieId, n) {
    db.prepare(`INSERT INTO roster (user_id,cookie_id,owned,level,skill_level,promotion,affection,equipment,updated_at) VALUES (?,?,?,?,?,?,?,?,datetime('now'))
      ON CONFLICT(user_id,cookie_id) DO UPDATE SET owned=excluded.owned,level=excluded.level,skill_level=excluded.skill_level,promotion=excluded.promotion,affection=excluded.affection,equipment=excluded.equipment,updated_at=datetime('now')`)
      .run(uid, cookieId, n.owned, n.level, n.skill, n.promotion, n.affection, n.equipment);
  }
  function normalizeTeam(b) {
    const members = Array.isArray(b.members) ? b.members : [];
    if (members.length < 1 || members.length > 3) throw bad('Une équipe compte de 1 à 3 Cookies');
    for (const m of members) if (!cookieIds.has(m)) throw bad('Cookie inconnu dans l\'équipe');
    if (new Set(members).size !== members.length) throw bad('Cookie en double');
    const modeId = b.modeId ? String(b.modeId) : null;
    if (modeId && !modeIds.has(modeId)) throw bad('Mode inconnu');
    return { name: str(b.name, 80, 'nom', { required: true }), modeId, members: JSON.stringify(members), notes: str(b.notes ?? '', 1000, 'notes') };
  }
  function normalizePost(b) {
    const invite = str(b.invite ?? '', 300, 'invitation');
    if (invite && !/^[\w\- ]{3,300}$|^https?:\/\//i.test(invite)) throw bad('Invitation : code simple ou lien http(s)');
    const slots = intOrNull(b.slots ?? 1, 0, 100, 'places');
    return { guild_name: str(b.guildName, 60, 'nom de guilde', { required: true }), region: str(b.region ?? '', 60, 'serveur/région'), language: str(b.language ?? 'fr', 30, 'langue') || 'fr', goals: str(b.goals ?? '', 600, 'objectifs'), requirements: str(b.requirements ?? '', 600, 'conditions'), slots, contact: str(b.contact, 200, 'contact', { required: true }), invite };
  }

  async function api(req, res, url) {
    const method = req.method;
    const p = url.pathname.replace(/^\/api/, '');
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies.sid;
    const user = userFromToken(db, token);
    const needUser = () => { if (!user) throw new HttpError(401, 'Connexion requise'); return user; };
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Origine refusée');
      if (!(req.headers['content-type'] || '').includes('application/json') && method !== 'DELETE') throw new HttpError(415, 'JSON attendu');
    }
    let m;
    // ----- données publiques
    if (method === 'GET' && p === '/data') {
      const out = Object.fromEntries(['cookies', 'artifacts', 'modes', 'seasons', 'teams', 'progression', 'news', 'sources', 'synergies'].map((n) => [n, loadData(n)]));
      const dd = path.join(DATA, 'details');
      for (const c of out.cookies.cookies) { const f = path.join(dd, `${c.id}.json`); if (fs.existsSync(f)) c.detail = JSON.parse(fs.readFileSync(f, 'utf8')); }
      return send(res, 200, out);
      const names = ['cookies', 'artifacts', 'modes', 'seasons', 'teams', 'progression', 'news', 'sources', 'synergies'];
      return send(res, 200, Object.fromEntries(names.map((n) => [n, loadData(n)])));
    }
    // ----- authentification
    if (method === 'POST' && p === '/auth/register') {
      const b = await readBody(req);
      throttle('reg:' + clientIp(req));
      const email = str(b.email, 120, 'e-mail', { required: true }).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('E-mail invalide');
      const password = typeof b.password === 'string' ? b.password : '';
      if (password.length < 8 || password.length > 200) throw bad('Mot de passe : 8 caractères minimum');
      const display = str(b.displayName || email.split('@')[0], 40, 'pseudo', { required: true });
      if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new HttpError(409, 'Un compte existe déjà avec cet e-mail');
      const { salt, hash } = hashPassword(password);
      const r = db.prepare('INSERT INTO users (email,display_name,pw_salt,pw_hash) VALUES (?,?,?,?)').run(email, display, salt, hash);
      const t = createSession(db, Number(r.lastInsertRowid));
      return send(res, 201, { user: { id: Number(r.lastInsertRowid), email, displayName: display, isAdmin: false } }, { 'Set-Cookie': sessionCookie(t) });
    }
    if (method === 'POST' && p === '/auth/login') {
      const b = await readBody(req);
      const email = str(b.email, 120, 'e-mail', { required: true }).toLowerCase();
      throttle('login:' + email);
      const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
      if (!u || !verifyPassword(String(b.password ?? ''), u.pw_salt, u.pw_hash)) throw new HttpError(401, 'E-mail ou mot de passe incorrect');
      attempts.delete('login:' + email);
      const t = createSession(db, u.id);
      return send(res, 200, { user: userDto(u) }, { 'Set-Cookie': sessionCookie(t) });
    }
    if (method === 'POST' && p === '/auth/logout') {
      destroySession(db, token);
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
    }
    if (method === 'GET' && p === '/auth/me') return send(res, 200, { user: user ? userDto(user) : null });
    // ----- zone administrateur (Cookies à venir) : fermée par défaut
    if (method === 'GET' && (p === '/admin/upcoming' || (m = p.match(/^\/admin\/upcoming\/([\w-]+)\/portrait$/)))) {
      const u = needUser(); if (!u.is_admin) throw new HttpError(403, 'Réservé à l\'administrateur');
      const list = JSON.parse(fs.readFileSync(path.join(UP, 'cookies.json'), 'utf8')).cookies;
      if (p === '/admin/upcoming') {
        for (const c of list) { c.portrait = fs.existsSync(path.join(UP, 'portraits', `${c.id}.png`)) ? `/api/admin/upcoming/${c.id}/portrait` : null; const f = path.join(UP, `${c.id}.json`); if (fs.existsSync(f)) c.detail = JSON.parse(fs.readFileSync(f, 'utf8')); }
        return send(res, 200, { cookies: list });
      }
      if (!list.some((c) => c.id === m[1])) throw new HttpError(404, 'Introuvable');
      return send(res, 200, fs.readFileSync(path.join(UP, 'portraits', `${m[1]}.png`)), { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' });
    }
    // ----- roster (privé)
    if (method === 'GET' && p === '/roster') {
      const u = needUser();
      return send(res, 200, { roster: db.prepare('SELECT * FROM roster WHERE user_id=?').all(u.id).map(rosterRow) });
    }
    if (method === 'PUT' && (m = p.match(/^\/roster\/([\w-]+)$/))) {
      const u = needUser(); const b = await readBody(req);
      const n = normalizeRoster({ ...b, cookieId: m[1] });
      upsertRoster(u.id, m[1], n);
      return send(res, 200, { roster: rosterRow(db.prepare('SELECT * FROM roster WHERE user_id=? AND cookie_id=?').get(u.id, m[1])) });
    }
    if (method === 'DELETE' && (m = p.match(/^\/roster\/([\w-]+)$/))) {
      const u = needUser();
      db.prepare('DELETE FROM roster WHERE user_id=? AND cookie_id=?').run(u.id, m[1]);
      return send(res, 200, { ok: true });
    }
    if (method === 'POST' && p === '/roster/import') {
      const u = needUser(); const b = await readBody(req);
      if (!Array.isArray(b.roster) || b.roster.length > 200) throw bad('Roster invalide');
      const items = b.roster.map((r) => [r.cookieId, normalizeRoster(r)]); // valide tout avant d'écrire
      db.exec('BEGIN');
      try { for (const [id, n] of items) upsertRoster(u.id, id, n); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
      return send(res, 200, { imported: items.length });
    }
    // ----- équipes (privé)
    if (method === 'GET' && p === '/teams') {
      const u = needUser();
      return send(res, 200, { teams: db.prepare('SELECT * FROM teams WHERE user_id=? ORDER BY id DESC').all(u.id).map(teamRow) });
    }
    if (method === 'POST' && p === '/teams') {
      const u = needUser(); const n = normalizeTeam(await readBody(req));
      const r = db.prepare('INSERT INTO teams (user_id,name,mode_id,members,notes) VALUES (?,?,?,?,?)').run(u.id, n.name, n.modeId, n.members, n.notes);
      return send(res, 201, { team: teamRow(db.prepare('SELECT * FROM teams WHERE id=?').get(Number(r.lastInsertRowid))) });
    }
    if ((m = p.match(/^\/teams\/(\d+)$/))) {
      const u = needUser();
      const row = db.prepare('SELECT * FROM teams WHERE id=? AND user_id=?').get(Number(m[1]), u.id);
      if (!row) throw new HttpError(404, 'Équipe introuvable');
      if (method === 'PUT') {
        const n = normalizeTeam(await readBody(req));
        db.prepare("UPDATE teams SET name=?,mode_id=?,members=?,notes=?,updated_at=datetime('now') WHERE id=? AND user_id=?").run(n.name, n.modeId, n.members, n.notes, row.id, u.id);
        return send(res, 200, { team: teamRow(db.prepare('SELECT * FROM teams WHERE id=?').get(row.id)) });
      }
      if (method === 'DELETE') { db.prepare('DELETE FROM teams WHERE id=? AND user_id=?').run(row.id, u.id); return send(res, 200, { ok: true }); }
    }
    // ----- guildes
    if (method === 'GET' && p === '/guilds') {
      const q = url.searchParams; const where = []; const args = [];
      if (q.get('language')) { where.push('g.language=?'); args.push(q.get('language')); }
      if (q.get('region')) { where.push('g.region LIKE ?'); args.push(`%${q.get('region')}%`); }
      if (q.get('openOnly') === '1') where.push('g.slots>0');
      if (q.get('q')) { where.push('(g.guild_name LIKE ? OR g.goals LIKE ?)'); args.push(`%${q.get('q')}%`, `%${q.get('q')}%`); }
      const rows = db.prepare(`SELECT g.*,u.display_name FROM guild_posts g JOIN users u ON u.id=g.user_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY g.updated_at DESC LIMIT 100`).all(...args);
      return send(res, 200, { posts: rows.map(postPublic) });
    }
    if (method === 'GET' && p === '/guilds/mine') {
      const u = needUser();
      return send(res, 200, { posts: db.prepare('SELECT g.*,u.display_name FROM guild_posts g JOIN users u ON u.id=g.user_id WHERE g.user_id=? ORDER BY g.id DESC').all(u.id).map(postPublic) });
    }
    if (method === 'POST' && p === '/guilds') {
      const u = needUser(); const n = normalizePost(await readBody(req));
      const r = db.prepare('INSERT INTO guild_posts (user_id,guild_name,region,language,goals,requirements,slots,contact,invite) VALUES (?,?,?,?,?,?,?,?,?)').run(u.id, n.guild_name, n.region, n.language, n.goals, n.requirements, n.slots, n.contact, n.invite);
      return send(res, 201, { post: postPublic(db.prepare('SELECT g.*,u.display_name FROM guild_posts g JOIN users u ON u.id=g.user_id WHERE g.id=?').get(Number(r.lastInsertRowid))) });
    }
    if ((m = p.match(/^\/guilds\/(\d+)$/))) {
      const id = Number(m[1]);
      if (method === 'GET') {
        const row = db.prepare('SELECT g.*,u.display_name FROM guild_posts g JOIN users u ON u.id=g.user_id WHERE g.id=?').get(id);
        if (!row) throw new HttpError(404, 'Annonce introuvable');
        return send(res, 200, { post: postPublic(row) });
      }
      const u = needUser();
      const own = db.prepare('SELECT * FROM guild_posts WHERE id=? AND user_id=?').get(id, u.id);
      if (!own) throw new HttpError(404, 'Annonce introuvable');
      if (method === 'PUT') {
        const n = normalizePost(await readBody(req));
        db.prepare("UPDATE guild_posts SET guild_name=?,region=?,language=?,goals=?,requirements=?,slots=?,contact=?,invite=?,updated_at=datetime('now') WHERE id=? AND user_id=?").run(n.guild_name, n.region, n.language, n.goals, n.requirements, n.slots, n.contact, n.invite, id, u.id);
        return send(res, 200, { post: postPublic(db.prepare('SELECT g.*,u.display_name FROM guild_posts g JOIN users u ON u.id=g.user_id WHERE g.id=?').get(id)) });
      }
      if (method === 'DELETE') { db.prepare('DELETE FROM guild_posts WHERE id=? AND user_id=?').run(id, u.id); return send(res, 200, { ok: true }); }
    }
    // ----- liaison Devsisters : non disponible
    if (method === 'GET' && p === '/devsisters/status') return send(res, 200, { linking: false, import: false, reason: 'Aucune API publique ni OAuth tiers documenté par Devsisters pour ce jeu n\'a été trouvé. Saisie manuelle et export/import du roster disponibles.' });
    throw new HttpError(404, 'Route inconnue');
  }

  function sessionCookie(t, maxAge = SESSION_MAX_AGE) {
    return `sid=${encodeURIComponent(t)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;
  }

  function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) return send(res, 403, 'Interdit');
    let target = file;
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      if (path.extname(rel)) return send(res, 404, 'Introuvable', { 'Content-Type': 'text/plain; charset=utf-8' });
      target = path.join(PUBLIC, 'index.html'); // routes SPA (URLs directes)
    }
    const ext = path.extname(target);
    send(res, 200, fs.readFileSync(target), { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : (['.png', '.webp', '.svg', '.ico'].includes(ext) ? 'public, max-age=604800' : 'public, max-age=300') });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Méthode non autorisée');
      serveStatic(req, res, url);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: 'Erreur interne' });
    }
  });
  return { server, db };
}

// Derrière un proxy (hébergeur), l'IP réelle est dans X-Forwarded-For : activer TRUST_PROXY=1.
function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f; }
  return req.socket.remoteAddress;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createApp({ dbFile: process.env.DB_FILE || path.join(ROOT, 'db', 'toa.sqlite'), secureCookies: process.env.SECURE_COOKIES === '1' });
  server.listen(port, () => console.log(`Site compagnon ToA : http://localhost:${port}`));
}
