require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
require('./db');
require('./seed')();

const app = express();
const PORT = process.env.PORT || 3000;
const SITE_DIR = path.join(__dirname, '..', 'frontend');

app.set('trust proxy', 1);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

app.use('/backend', (req, res) => res.status(404).end());

app.use(express.static(SITE_DIR, { extensions: ['html'] }));
app.get('/admin', (req, res) => res.redirect('/admin.html'));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => console.log(`AuraFit chal raha hai: http://localhost:${PORT}`));
