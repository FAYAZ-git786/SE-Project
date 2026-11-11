require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
require('./db'); // tables bana deta hai
require('./seed')(); // admin + sample products (sirf agar khali ho)

const app = express();
const PORT = process.env.PORT || 3000;
const SITE_DIR = path.join(__dirname, '..', 'frontend'); // SE Project/frontend

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// API routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api', (req, res) => res.status(404).json({ error: 'API route nahi mila' }));

// Backend folder (database waghera) ko browser se kabhi serve nahi karna
app.use('/backend', (req, res) => res.status(404).end());

// Frontend (HTML/CSS/JS) serve karo; /shop likhne par shop.html khul jayega
app.use(express.static(SITE_DIR, { extensions: ['html'] }));
app.use('/admin', express.static(path.join(__dirname, '..', 'Admin portal'), { extensions: ['html'] }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server mein masla aa gaya' });
});

app.listen(PORT, () => console.log(`AuraFit chal raha hai: http://localhost:${PORT}`));
