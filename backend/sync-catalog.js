// backend/sync-catalog.js
// Database ke products ko frontend ki nayi list (frontend/js/products.js) ke mutabiq kar deta hai:
//   - naye products add karta hai
//   - jo naam pehle se hain unki price/photo/description/category update karta hai
//   - jo products nayi list mein nahi hain (purane products) hata deta hai
//
// Pehle bina kuch badle sirf dikhane ke liye (dry run):   node sync-catalog.js
// Asal mein lagane ke liye:                                node sync-catalog.js --apply
// Agar apne haath se admin panel se banaye products na hatane hon:  node sync-catalog.js --apply --keep-extra
//
// --apply se pehle database ki backup copy khud ban jati hai (aurafit.backup-...db).
// Users, orders aur accounts ko ye script haath nahi lagata.

const fs = require('fs');
const path = require('path');
const db = require('./db');

const APPLY = process.argv.includes('--apply');
const KEEP_EXTRA = process.argv.includes('--keep-extra');

// 1) frontend/js mein wo file dhoondo jis mein `const SNAPSHOT = [` likha hai
const jsDir = path.join(__dirname, '..', 'frontend', 'js');
let list = null;
for (const file of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
    const text = fs.readFileSync(path.join(jsDir, file), 'utf8');
    const start = text.indexOf('const SNAPSHOT = [');
    if (start === -1) continue;
    const open = text.indexOf('[', start);
    const end = text.indexOf('\n];', open);
    list = JSON.parse(text.slice(open, end + 2));
    console.log('Catalog mili:', file, '-', list.length, 'products');
    break;
}
if (!list || !list.length) {
    console.error('frontend/js mein SNAPSHOT wali file nahi mili.');
    process.exit(1);
}

// HTML ka &amp; saaf karo (nahi to photo ke link mein &amp; reh jata hai)
const clean = (s) => String(s == null ? '' : s).replace(/&amp;/g, '&');
const key = (s) => clean(s).trim().toLowerCase();

const wanted = list.map((p) => ({
    name: clean(p.name).trim(),
    category: String(p.cat).toLowerCase(),
    price: Number(p.price),
    description: clean(p.desc),
    image: clean(p.image),
    inStock: p.inStock !== false,
}));
const wantedKeys = new Set(wanted.map((w) => key(w.name)));

// 2) Database mein abhi kya hai
const rows = db.prepare('SELECT id, name, category, price, description, image, stock FROM products ORDER BY id').all();
const firstByName = new Map();
const extras = []; // nayi list mein nahi, ya same naam ki duplicate rows
for (const r of rows) {
    const k = key(r.name);
    if (wantedKeys.has(k) && !firstByName.has(k)) firstByName.set(k, r);
    else extras.push(r);
}

const toInsert = [];
const toUpdate = [];
let unchanged = 0;
for (const w of wanted) {
    const cur = firstByName.get(key(w.name));
    if (!cur) { toInsert.push(w); continue; }
    const stock = w.inStock ? (cur.stock > 0 ? cur.stock : 30) : 0;
    const same = cur.name === w.name && cur.category === w.category && Number(cur.price) === w.price &&
        cur.description === w.description && cur.image === w.image && cur.stock === stock;
    if (same) unchanged++; else toUpdate.push({ id: cur.id, w, stock });
}
const toDelete = KEEP_EXTRA ? [] : extras;

console.log('\nNayi list      :', wanted.length, 'products');
console.log('Database mein  :', rows.length, 'products');
console.log('Naye add honge :', toInsert.length);
console.log('Update honge   :', toUpdate.length);
console.log('Pehle jaise    :', unchanged);
console.log('Hatenge        :', toDelete.length, KEEP_EXTRA ? '(--keep-extra ki wajah se koi nahi)' : '');
if (toDelete.length) {
    console.log('\nHatne wale products (pehle 40):');
    toDelete.slice(0, 40).forEach((r) => console.log('  -', r.id, r.name, '(' + r.category + ')'));
    if (toDelete.length > 40) console.log('  ... aur', toDelete.length - 40);
}

if (!APPLY) {
    console.log('\nYe sirf dry run tha, kuch nahi badla. Asal mein lagane ke liye:  node sync-catalog.js --apply');
    process.exit(0);
}

// 3) Backup, phir changes
try { db.pragma('wal_checkpoint(TRUNCATE)'); } catch (e) { /* ignore */ }
const dbFile = path.join(__dirname, 'aurafit.db');
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const backup = path.join(__dirname, 'aurafit.backup-' + stamp + '.db');
fs.copyFileSync(dbFile, backup);
console.log('\nBackup ban gayi:', path.basename(backup));

const ins = db.prepare('INSERT INTO products (name, category, price, description, image, stock) VALUES (?, ?, ?, ?, ?, ?)');
const upd = db.prepare('UPDATE products SET name=?, category=?, price=?, description=?, image=?, stock=? WHERE id=?');
const del = db.prepare('DELETE FROM products WHERE id = ?');

db.exec('BEGIN');
try {
    toInsert.forEach((w) => ins.run(w.name, w.category, w.price, w.description, w.image, w.inStock ? 30 : 0));
    toUpdate.forEach((u) => upd.run(u.w.name, u.w.category, u.w.price, u.w.description, u.w.image, u.stock, u.id));
    toDelete.forEach((r) => del.run(r.id));
    db.exec('COMMIT');
} catch (err) {
    db.exec('ROLLBACK');
    console.error('Sync nahi ho saka (kuch nahi badla):', err.message);
    process.exit(1);
}
console.log('Ho gaya. Ab database mein', db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 'products hain.');
console.log('Server dobara chalayein (Ctrl+C phir node server.js).');
