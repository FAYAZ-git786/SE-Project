const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function withItems(orders) {
  const stmt = db.prepare('SELECT product_id, name, price, quantity FROM order_items WHERE order_id = ?');
  return orders.map((o) => ({ ...o, items: stmt.all(o.id) }));
}

// POST /api/orders  { fullName, email, phone, address, city, paymentMethod, items }
router.post('/', requireAuth, (req, res) => {
  const { fullName, email, phone, address, city, paymentMethod, items = [] } = req.body || {};
  if (!fullName || !address || !city) {
    return res.status(400).json({ error: 'Full name, address, and city are required.' });
  }

  const userId = req.user.id;
  const userRow = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(userId);
  const userEmail = (email || (userRow && userRow.email) || '').toLowerCase().trim();

  // Items from body or database cart
  let orderList = Array.isArray(items) && items.length ? items : [];
  if (!orderList.length && userId) {
    orderList = db.prepare(
      `SELECT p.id, p.name, p.price, p.stock, c.quantity AS qty
       FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?`
    ).all(userId);
  }

  if (!orderList.length) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  const total = orderList.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty || it.quantity) || 1), 0);

  const orderInfo = db.prepare(
    `INSERT INTO orders (user_id, total, full_name, phone, address, city, payment_method)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, total, fullName.trim(), phone || '', address.trim(), city.trim(), paymentMethod || 'cod');

  const insItem = db.prepare('INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)');
  for (const it of orderList) {
    insItem.run(orderInfo.lastInsertRowid, it.id || null, it.name || 'Product', Number(it.price) || 0, Number(it.qty || it.quantity) || 1);
  }

  // Clear database cart if existed
  if (userId) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
  }

  const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderInfo.lastInsertRowid);
  const itemsRows = db.prepare('SELECT product_id, name, price, quantity FROM order_items WHERE order_id = ?').all(orderInfo.lastInsertRowid);

  res.status(201).json({ ...createdOrder, items: itemsRows });
});

// GET /api/orders - Logged in user ke orders
router.get('/', requireAuth, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json(withItems(orders));
});

// GET /api/orders/:id
router.get('/:id', requireAuth, (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  res.json(withItems([order])[0]);
});

module.exports = router;
