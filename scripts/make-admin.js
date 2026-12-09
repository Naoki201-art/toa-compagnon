// Usage : node scripts/make-admin.js <e-mail>   (à lancer sur le serveur, après avoir créé le compte sur le site)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.js';
const email = (process.argv[2] || '').toLowerCase();
if (!email) { console.error('Usage : node scripts/make-admin.js <e-mail>'); process.exit(1); }
const file = process.env.DB_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'toa.sqlite');
const db = openDb(file);
const r = db.prepare('UPDATE users SET is_admin=1 WHERE email=?').run(email);
console.log(r.changes ? `${email} est maintenant administrateur.` : `Aucun compte avec l'e-mail ${email}. Créez-le d'abord sur le site.`);
