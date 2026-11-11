// Admin account aur sample products banata hai (sirf tab jab pehle se na hon).
// Local par server khud chalata hai; haath se chalane ke liye: npm run seed
const bcrypt = require('bcryptjs');
const db = require('./db');

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@aurafit.com';
const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER;

function seedIfEmpty() {
  // Internet par ADMIN_PASSWORD environment variable se aata hai; local par default admin123
  const adminPassword = process.env.ADMIN_PASSWORD || (isProd ? null : 'admin123');

  if (!db.prepare('SELECT id FROM users WHERE email = ?').get(ADMIN_EMAIL)) {
    if (adminPassword) {
      db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
        .run('Admin', ADMIN_EMAIL, bcrypt.hashSync(adminPassword, 10));
      console.log(`Admin ban gaya: ${ADMIN_EMAIL}` + (isProd ? '' : ` / ${adminPassword}`));
    } else {
      console.log('ADMIN_PASSWORD set nahi hai, isliye admin account nahi bana');
    }
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM products').get().n < 10) {
    try {
      const importCatalog = require('./import-catalog');
      const count = importCatalog();
      console.log(`Catalog auto-imported: ${count} products.`);
    } catch (e) {
      console.warn('Catalog auto-import warning, using fallback samples:', e.message);
      const ins = db.prepare('INSERT INTO products (name, category, price, description, image, stock) VALUES (?, ?, ?, ?, ?, ?)');
      const samples = [
        ['Wireless Earbuds', 'electronics', 49.99, 'Bluetooth 5.3 earbuds', '', 50],
        ['Running Shoes', 'shoes', 79.0, 'Lightweight running shoes', '', 30],
        ['Gold Plated Necklace', 'jewelry', 35.5, 'Elegant necklace', '', 20],
        ['Cotton T-Shirt', 'clothing', 19.99, 'Soft cotton tee', '', 100],
        ['Table Lamp', 'home-decor', 24.0, 'Minimal desk lamp', '', 40],
      ];
      db.transaction(() => samples.forEach((s) => ins.run(...s)))();
      console.log(`${samples.length} sample products add ho gaye`);
    }
  }
}

module.exports = seedIfEmpty;
if (require.main === module) seedIfEmpty();
