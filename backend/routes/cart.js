const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function getCart(userId) {
  const items = db
    .prepare(
      `SELECT p.id AS product_id, p.name, p.price, p.image, p.stock, c.quantity,
              (p.price * c.quantity) AS line_total
       FROM cart_items c JOIN products p ON p.id = c.product_id
       WHERE c.user_id = ? ORDER BY c.rowid`
    )
    .all(userId);
  const total = items.reduce((sum, i) => sum + i.line_total, 0);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  return { items, total, count };
}

// GET /api/cart
router.get('/', (req, res) => res.json(getCart(req.user.id)));

// POST /api/cart  { productId, quantity }  (adds to existing quantity)
router.post('/', (req, res) => {
  const productId = Number(req.body?.productId);
  const qty = Math.max(parseInt(req.body?.quantity) || 1, 1);
  const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'Product nahi mila' });

  const current = db.prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?').get(req.user.id, productId);
  const newQty = (current?.quantity || 0) + qty;
  if (newQty > product.stock) return res.status(400).json({ error: `Sirf ${product.stock} items stock mein hain` });

  db.prepare(
    `INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
     ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = excluded.quantity`
  ).run(req.user.id, productId, newQty);
  res.status(201).json(getCart(req.user.id));
});

// PUT /api/cart/:productId  { quantity }  (sets quantity; 0 removes)
router.put('/:productId', (req, res) => {
  const productId = Number(req.params.productId);
  const qty = parseInt(req.body?.quantity);
  if (Number.isNaN(qty) || qty < 0) return res.status(400).json({ error: 'Quantity sahi nahi hai' });

  if (qty === 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, productId);
    return res.json(getCart(req.user.id));
  }
  const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'Product nahi mila' });
  if (qty > product.stock) return res.status(400).json({ error: `Sirf ${product.stock} items stock mein hain` });

  const info = db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?').run(qty, req.user.id, productId);
  if (!info.changes) return res.status(404).json({ error: 'Ye item cart mein nahi hai' });
  res.json(getCart(req.user.id));
});

// DELETE /api/cart/:productId
router.delete('/:productId', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, Number(req.params.productId));
  res.json(getCart(req.user.id));
});

// DELETE /api/cart  (clear)
router.delete('/', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  res.json(getCart(req.user.id));
});

module.exports = router;
