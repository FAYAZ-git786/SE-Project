// backend/import-catalog.js
// Site ke asli products (frontend/js ki SNAPSHOT list) ko database mein daalta hai.
// Chalane ka tareeqa:  terminal mein  cd backend  phir  node import-catalog.js
// Dobara chalane par bhi duplicate nahi bante (jo naam pehle se hai wo skip ho jata hai).

const fs = require('fs');
const path = require('path');
const db = require('./db');

const FEMALE_KEYWORDS = [
  /\b(dress|dresses|floral dress|maxi|gown|frock)\b/i,
  /\b(skirt|skirts)\b/i,
  /\b(handbag|handbags|purse|purses|shoulder bag|clutch)\b/i,
  /\b(tote)\b.*(office|beach|everyday)?/i,
  /\b(ladies|women|woman|girl|girls|female)\b/i,
  /\b(earring|earrings|hoop|hoops|huggie|stud earrings?)\b/i,
  /\b(hair scarf|silk scarf|scrunchie)\b/i,
  /\b(heels?|stiletto|pump|pumps|ankle boots?)\b/i,
  /\b(pendant|pendants|necklace|necklaces|choker)\b/i,
  /\b(charm bracelet)\b/i,
  /\b(stackable.*rings?|statement ring)\b/i,
  /\b(wide-leg trousers)\b/i,
  /\b(minimal sandals)\b/i,
  /\b(lip tint|lipstick|lip gloss|compact powder|makeup|nail polish|mascara|blush)\b/i,
];

const MALE_KEYWORDS = [
  /\b(men|man|boy|boys|gents?|male)\b/i,
  /\b(polo shirt|check shirt|linen button shirt)\b/i,
  /\b(leather wallet|bifold wallet)\b/i,
];

function classifyGender(p) {
  if (p.gender && (p.gender === 'men' || p.gender === 'women' || p.gender === 'unisex')) return p.gender;
  const text = `${p.name || ''} ${p.desc || p.description || ''} ${p.cat || p.category || ''}`.toLowerCase();
  for (const pat of FEMALE_KEYWORDS) {
    if (pat.test(text)) return 'women';
  }
  for (const pat of MALE_KEYWORDS) {
    if (pat.test(text)) return 'men';
  }
  return 'unisex';
}

function importCatalog() {
  // 1) frontend/js mein wo file dhoondo jis mein `const SNAPSHOT = [` likha hai
  const jsDir = path.join(__dirname, '..', 'frontend', 'js');
  if (!fs.existsSync(jsDir)) {
    console.warn('frontend/js folder nahi mila');
    return 0;
  }

  let list = null;
  for (const file of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
    const text = fs.readFileSync(path.join(jsDir, file), 'utf8');
    const start = text.indexOf('const SNAPSHOT = [');
    if (start === -1) continue;
    const open = text.indexOf('[', start);
    const end = text.indexOf('\n];', open);
    if (open !== -1 && end !== -1) {
      try {
        list = JSON.parse(text.slice(open, end + 2));
        console.log('Catalog mili:', file, '-', list.length, 'products');
        break;
      } catch (e) {
        console.warn('JSON parse error in catalog snapshot:', e.message);
      }
    }
  }

  if (!list || !list.length) {
    console.warn('frontend/js mein SNAPSHOT wali catalog list nahi mili.');
    return 0;
  }

  // 2) Jo products pehle se database mein hain unhein chhor kar baqi daalo
  const have = new Set(db.prepare('SELECT name FROM products').all().map((r) => String(r.name).toLowerCase()));
  const insert = db.prepare(
    'INSERT INTO products (name, category, price, description, image, stock, gender) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );

  let added = 0;
  db.exec('BEGIN');
  try {
    for (const p of list) {
      if (have.has(String(p.name).toLowerCase())) continue;
      insert.run(
        p.name,
        String(p.cat || 'general').toLowerCase(),
        Number(p.price) || 0,
        p.desc || '',
        String(p.image || '').replace(/&amp;/g, '&'),
        p.inStock === false ? 0 : 30,
        p.gender || classifyGender(p)
      );
      added++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Import nahi ho saka:', err.message);
    throw err;
  }

  console.log('Naye products add hue:', added, '| Pehle se maujood:', list.length - added);
  return added;
}

module.exports = importCatalog;
if (require.main === module) {
  importCatalog();
}
