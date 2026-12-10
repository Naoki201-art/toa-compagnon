// Assemble data/*.json (+ data/details/<id>.json) en un seul fichier statique : public/data.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const NAMES = ['cookies', 'artifacts', 'modes', 'teams', 'progression', 'news', 'sources', 'synergies'];

export function buildData() {
  const load = (n) => JSON.parse(fs.readFileSync(path.join(DATA, `${n}.json`), 'utf8'));
  const out = Object.fromEntries(NAMES.map((n) => [n, load(n)]));
  const dd = path.join(DATA, 'details');
  for (const c of out.cookies.cookies) {
    const f = path.join(dd, `${c.id}.json`);
    if (fs.existsSync(f)) c.detail = JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  // sources internes (fournies par l'éditeur) : non publiées
  out.sources = Object.fromEntries(Object.entries(out.sources).filter(([id]) => !id.startsWith('src-user')));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dest = path.join(ROOT, 'public', 'data.json');
  fs.writeFileSync(dest, JSON.stringify(buildData()));
  console.log(`data.json écrit (${(fs.statSync(dest).size / 1024).toFixed(0)} Ko)`);
}
