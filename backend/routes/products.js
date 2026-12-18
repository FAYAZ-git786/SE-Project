const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/products?category=shoes&search=nike&minPrice=10&maxPrice=500&sort=price_asc&gender=men&page=1&limit=24
router.get('/', (req, res) => {
  const { category, search, minPrice, maxPrice, sort, gender } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 24, 1), 100);

  const where = [];
  const params = [];
  if (category) { where.push('category = ?'); params.push(category); }
  if (search) { where.push('(name LIKE ? OR description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  if (minPrice) { where.push('price >= ?'); params.push(Number(minPrice)); }
  if (maxPrice) { where.push('price <= ?'); params.push(Number(maxPrice)); }
  if (gender) {
    if (gender === 'men' || gender === 'male') {
      where.push("(gender = 'men' OR gender = 'unisex')");
    } else if (gender === 'women' || gender === 'female') {
      where.push("(gender = 'women' OR gender = 'unisex')");
    } else {
      where.push('gender = ?');
      params.push(gender);
    }
  }

  const orderBy = {
    price_asc: 'price ASC',
    price_desc: 'price DESC',
    newest: 'id DESC',
    name: 'name ASC',
  }[sort] || 'id DESC';

  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM products ${clause}`).get(...params).n;
  const items = db
    .prepare(`SELECT * FROM products ${clause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);

  res.json({ items, total, page, pages: Math.ceil(total / limit) });
});

// GET /api/products/categories
router.get('/categories', (req, res) => {
  const rows = db.prepare('SELECT category, COUNT(*) AS count FROM products GROUP BY category ORDER BY category').all();
  res.json(rows);
});

// GET /api/products/:id
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });
  res.json(row);
});

module.exports = router;
