// backend/import-catalog.js
// Site ke asli 70 products (frontend/js ki SNAPSHOT list) ko database mein daalta hai.
// Chalane ka tareeqa:  terminal mein  cd backend  phir  node import-catalog.js
// Dobara chalane par bhi duplicate nahi bante (jo naam pehle se hai wo skip ho jata hai).

const fs = require('fs');
const path = require('path');
const db = require('./db');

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
if (!list) {
    console.error('frontend/js mein SNAPSHOT wali file nahi mili.');
    process.exit(1);
}

// 2) Jo products pehle se database mein hain unhein chhor kar baqi daalo
const have = new Set(db.prepare('SELECT name FROM products').all().map((r) => String(r.name).toLowerCase()));
const insert = db.prepare(
    'INSERT INTO products (name, category, price, description, image, stock) VALUES (?, ?, ?, ?, ?, ?)'
);

let added = 0;
db.exec('BEGIN');
try {
    for (const p of list) {
        if (have.has(String(p.name).toLowerCase())) continue;
        // category chhoti (lowercase) rakhi hai, taake purane sample products ke saath match kare
        insert.run(p.name, String(p.cat).toLowerCase(), p.price, p.desc || '', p.image || '', p.inStock === false ? 0 : 30);
        added++;
    }
    db.exec('COMMIT');
} catch (err) {
    db.exec('ROLLBACK');
    console.error('Import nahi ho saka:', err.message);
    process.exit(1);
}

console.log('Naye products add hue:', added, '| Pehle se maujood:', list.length - added);