const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireAdmin);

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function validProduct(p) {
  return p && p.name && p.category && p.price !== undefined && !Number.isNaN(Number(p.price));
}

// POST /api/admin/products  { name, category, price, description, image, stock, gender }
router.post('/products', (req, res) => {
  if (!validProduct(req.body)) return res.status(400).json({ error: 'Name, category, and price are required.' });
  const { name, category, price, description = '', image = '', stock = 100, gender = 'unisex' } = req.body;
  const info = db
    .prepare('INSERT INTO products (name, category, price, description, image, stock, gender) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(name, category, Number(price), description, image, Number(stock), gender);
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
});

// POST /api/admin/products/bulk  [ {name, category, price, ...}, ... ]  (purane products import karne ke liye)
router.post('/products/bulk', (req, res) => {
  const list = Array.isArray(req.body) ? req.body : req.body?.products;
  if (!Array.isArray(list) || !list.length) return res.status(400).json({ error: 'Please provide an array of products.' });
  const ins = db.prepare('INSERT INTO products (name, category, price, description, image, stock, gender) VALUES (?, ?, ?, ?, ?, ?, ?)');
  let added = 0;
  db.transaction(() => {
    for (const p of list) {
      if (!validProduct(p)) continue;
      ins.run(p.name, p.category, Number(p.price), p.description || '', p.image || '', Number(p.stock ?? 100), p.gender || 'unisex');
      added++;
    }
  })();
  res.status(201).json({ added, skipped: list.length - added });
});

// PUT /api/admin/products/:id  (jo fields bhejein wahi update hoti hain)
router.put('/products/:id', (req, res) => {
  const current = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!current) return res.status(404).json({ error: 'Product not found.' });
  const m = { ...current, ...req.body };
  db.prepare('UPDATE products SET name=?, category=?, price=?, description=?, image=?, stock=?, gender=? WHERE id=?')
    .run(m.name, m.category, Number(m.price), m.description, m.image, Number(m.stock), m.gender || current.gender || 'unisex', current.id);
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(current.id));
});

// DELETE /api/admin/products/:id
router.delete('/products/:id', (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Product not found.' });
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
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(', ')}` });
  const info = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Order not found.' });
  res.json(db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id));
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at,
           (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
           (SELECT COALESCE(SUM(total), 0) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelled') AS total_spent
    FROM users u
    ORDER BY u.id DESC
  `).all();
  res.json(users);
});

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  const totalUsers = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const customerCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").get().n;
  const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
  const totalOrders = db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
  const pendingOrders = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").get().n;
  const confirmedOrders = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'confirmed'").get().n;
  const deliveredOrders = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'delivered'").get().n;
  const revenue = db.prepare("SELECT COALESCE(SUM(total), 0) AS s FROM orders WHERE status != 'cancelled'").get().s;
  const products = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;

  res.json({
    products,
    users: totalUsers,
    customers: customerCount,
    admins: adminCount,
    orders: totalOrders,
    pendingOrders,
    confirmedOrders,
    deliveredOrders,
    revenue,
  });
});

// POST /api/admin/sync-local (Migrates any offline localStorage users/orders into SQLite)
router.post('/sync-local', (req, res) => {
  const { users = [], orders = [] } = req.body || {};
  let usersAdded = 0;
  let ordersAdded = 0;

  db.transaction(() => {
    const checkUser = db.prepare('SELECT id FROM users WHERE email = ?');
    const insUser = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, '', 'customer')");

    for (const u of users) {
      if (!u || !u.email) continue;
      const em = u.email.trim().toLowerCase();
      if (!checkUser.get(em)) {
        insUser.run((u.name || 'User').trim(), em);
        usersAdded++;
      }
    }

    const insOrder = db.prepare(
      `INSERT INTO orders (user_id, total, full_name, phone, address, city, payment_method)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const insOrderItem = db.prepare('INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)');

    for (const o of orders) {
      if (!o) continue;
      const customerEmail = (o.account || (o.customer && o.customer.email) || '').trim().toLowerCase();
      let userRow = customerEmail ? checkUser.get(customerEmail) : null;
      let uid = userRow ? userRow.id : null;
      if (!uid && customerEmail) {
        const info = insUser.run((o.customer && o.customer.name) || 'Customer', customerEmail);
        uid = info.lastInsertRowid;
      }
      if (!uid) {
        const def = db.prepare("SELECT id FROM users LIMIT 1").get();
        uid = def ? def.id : 1;
      }

      const tot = Number(o.total || (o.totals ? o.totals.total : 0)) || 0;
      const cName = (o.customer && o.customer.name) || o.full_name || 'Customer';
      const cAddress = (o.customer && o.customer.address) || o.address || 'Standard Address';
      const cCity = (o.customer && o.customer.city) || o.city || 'Karachi';
      const cPhone = (o.customer && (o.customer.phone || o.customer.postal)) || o.phone || '';
      const cMethod = o.payment || o.paymentMethod || 'cod';

      const existingOrder = db.prepare('SELECT id FROM orders WHERE user_id = ? AND total = ? AND full_name = ?').get(uid, tot, cName);
      if (!existingOrder) {
        const orderInfo = insOrder.run(uid, tot, cName, cPhone, cAddress, cCity, cMethod);
        const orderId = orderInfo.lastInsertRowid;
        const items = Array.isArray(o.items) ? o.items : [];
        for (const it of items) {
          insOrderItem.run(orderId, it.id || null, it.name || 'Product', Number(it.price) || 0, Number(it.qty || it.quantity) || 1);
        }
        ordersAdded++;
      }
    }
  })();

  res.json({ usersAdded, ordersAdded });
});

module.exports = router;
