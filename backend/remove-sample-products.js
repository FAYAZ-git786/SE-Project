// backend/remove-sample-products.js
// Un purane sample products ko hatata hai jinki image khali hai.
// Chalane ka tareeqa:  terminal mein  cd backend  phir  node remove-sample-products.js

const db = require('./db');

const WHERE = "image IS NULL OR image = ''";
const rows = db.prepare(`SELECT id, name, category, price FROM products WHERE ${WHERE}`).all();

if (!rows.length) {
    console.log('Koi khali image wala product nahi mila.');
    process.exit(0);
}

console.log('Ye products hatenge:');
rows.forEach((r) => console.log(' -', r.id, r.name, '(' + r.category + ', ' + r.price + ')'));

try {
    const info = db.prepare(`DELETE FROM products WHERE ${WHERE}`).run();
    console.log('Hata diye gaye:', info.changes);
} catch (err) {
    console.error('Delete nahi ho saka:', err.message);
    process.exit(1);
}