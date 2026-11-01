const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function withItems(orders) {
  const stmt = db.prepare('SELECT product_id, name, price, quantity FROM order_items WHERE order_id = ?');
  return orders.map((o) => ({ ...o, items: stmt.all(o.id) }));
}

// POST /api/orders  { fullName, phone, address, city, paymentMethod }
// Cart se order banata hai, stock kam karta hai, cart khali kar deta hai.
router.post('/', (req, res) => {
  const { fullName, phone, address, city, paymentMethod } = req.body || {};
  if (!fullName || !phone || !address || !city) {
    return res.status(400).json({ error: 'Name, phone, address aur city zaroori hain' });
  }

  const checkout = db.transaction(() => {
    const cart = db
      .prepare(
        `SELECT p.id, p.name, p.price, p.stock, c.quantity
         FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?`
      )
      .all(req.user.id);
    if (!cart.length) throw Object.assign(new Error('Cart khali hai'), { status: 400 });

    for (const item of cart) {
      if (item.quantity > item.stock) {
        throw Object.assign(new Error(`"${item.name}" ka stock kam hai (${item.stock} bacha hai)`), { status: 400 });
      }
    }

    const total = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const order = db
      .prepare(
        `INSERT INTO orders (user_id, total, full_name, phone, address, city, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(req.user.id, total, fullName, phone, address, city, paymentMethod || 'cod');

    const insItem = db.prepare('INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES (?, ?, ?, ?, ?)');
    const decStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    for (const item of cart) {
      insItem.run(order.lastInsertRowid, item.id, item.name, item.price, item.quantity);
      decStock.run(item.quantity, item.id);
    }
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
    return order.lastInsertRowid;
  });

  try {
    const id = checkout();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    res.status(201).json(withItems([order])[0]);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /api/orders  (meri orders)
router.get('/', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json(withItems(orders));
});

// GET /api/orders/:id
router.get('/:id', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order nahi mila' });
  res.json(withItems([order])[0]);
});

module.exports = router;
