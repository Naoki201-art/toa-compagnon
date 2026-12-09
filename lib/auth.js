import crypto from 'node:crypto';

const SESSION_MS = 1000 * 60 * 60 * 24 * 30;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function hashPassword(password, saltHex = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
  return { salt: saltHex, hash };
}
export function verifyPassword(password, saltHex, hashHex) {
  const a = Buffer.from(hashPassword(password, saltHex).hash, 'hex');
  const b = Buffer.from(hashHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(sha(token), userId, Date.now() + SESSION_MS);
  return token;
}
export function userFromToken(db, token) {
  if (!token) return null;
  const row = db.prepare(`SELECT u.id,u.email,u.display_name,u.is_admin FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`).get(sha(token), Date.now());
  return row || null;
}
export function destroySession(db, token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token));
}
export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
export const SESSION_MAX_AGE = SESSION_MS / 1000;
