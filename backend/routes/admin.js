const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireAdmin);

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function validProduct(p) {
  return p && p.name && p.category && p.price !== undefined && !Number.isNaN(Number(p.price));
}

// POST /api/admin/products  { name, category, price, description, image, stock }
router.post('/products', (req, res) => {
  if (!validProduct(req.body)) return res.status(400).json({ error: 'name, category aur price zaroori hain' });
  const { name, category, price, description = '', image = '', stock = 100 } = req.body;
  const info = db
    .prepare('INSERT INTO products (name, category, price, description, image, stock) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, category, Number(price), description, image, Number(stock));
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
});

// POST /api/admin/products/bulk  [ {name, category, price, ...}, ... ]  (purane products import karne ke liye)
router.post('/products/bulk', (req, res) => {
  const list = Array.isArray(req.body) ? req.body : req.body?.products;
  if (!Array.isArray(list) || !list.length) return res.status(400).json({ error: 'Products ki array bhejein' });
  const ins = db.prepare('INSERT INTO products (name, category, price, description, image, stock) VALUES (?, ?, ?, ?, ?, ?)');
  let added = 0;
  db.transaction(() => {
    for (const p of list) {
      if (!validProduct(p)) continue;
      ins.run(p.name, p.category, Number(p.price), p.description || '', p.image || '', Number(p.stock ?? 100));
      added++;
    }
  })();
  res.status(201).json({ added, skipped: list.length - added });
});

// PUT /api/admin/products/:id  (jo fields bhejein wahi update hoti hain)
router.put('/products/:id', (req, res) => {
  const current = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!current) return res.status(404).json({ error: 'Product nahi mila' });
  const m = { ...current, ...req.body };
  db.prepare('UPDATE products SET name=?, category=?, price=?, description=?, image=?, stock=? WHERE id=?')
    .run(m.name, m.category, Number(m.price), m.description, m.image, Number(m.stock), current.id);
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(current.id));
});

// DELETE /api/admin/products/:id
router.delete('/products/:id', (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Product nahi mila' });
  res.json({ deleted: true });
});

// GET /api/admin/orders?status=pending
router.get('/orders', (req, res) => {
  const { status } = req.query;
  const orders = status
    ? db.prepare('SELECT o.*, COALESCE(u.email, o.full_name) AS email FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.status = ? ORDER BY o.id DESC').all(status)
    : db.prepare('SELECT o.*, COALESCE(u.email, o.full_name) AS email FROM orders o LEFT JOIN users u ON u.id = o.user_id ORDER BY o.id DESC').all();
  const stmt = db.prepare('SELECT product_id, name, price, quantity FROM order_items WHERE order_id = ?');
  res.json(orders.map((o) => ({ ...o, items: stmt.all(o.id) })));
});

// PUT /api/admin/orders/:id/status  { status }
router.put('/orders/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status in mein se ho: ${STATUSES.join(', ')}` });
  const info = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Order nahi mila' });
  res.json(db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id));
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY id DESC').all();
  res.json(users);
});

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  res.json({
    products: db.prepare('SELECT COUNT(*) AS n FROM products').get().n,
    users: db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").get().n,
    orders: db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,
    revenue: db.prepare("SELECT COALESCE(SUM(total), 0) AS s FROM orders WHERE status != 'cancelled'").get().s,
  });
});

module.exports = router;
