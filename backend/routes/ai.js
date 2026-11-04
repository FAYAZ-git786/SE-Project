// backend/routes/ai.js
// AuraFit AI routes: /chat, /image-search, /stylist
// Setup: npm install @google/genai multer dotenv

const express = require('express');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');
const db = require('../db');

const router = express.Router();

// Model ka naam .env se aata hai. Agar "model not found" error aaye to
// Google AI Studio mein current free Flash model ka naam dekh kar .env mein badal dein.
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

// Agar aapki site par prices dollar mein hain to 'Rs' ki jagah '$' likh dein
const CURRENCY = 'Rs';

// ---------------------------------------------------------------------------
// 1) PRODUCTS: aapke database ki products table se
// ---------------------------------------------------------------------------
// Har product ka shape: { id, name, category, price, color, tags: [], image }
async function getProducts() {
  const rows = db.prepare('SELECT * FROM products').all();
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    color: p.color || '',
    image: p.image || p.image_url || p.img || p.thumbnail || '',
    // description aur tags se AI ko color/style ke words milte hain
    tags: [p.description, p.tags].filter(Boolean),
  }));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let client;
function getClient() {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY .env mein set nahi hai');
  client = client || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

// Free tier ki limit bachane ke liye: har IP se 10 requests per minute
// (Render par IP sahi milne ke liye server.js mein app.set('trust proxy', 1) likhein)
const hits = new Map();
function limiter(req, res, next) {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 10) {
    return res.status(429).json({ error: 'Thori der ruk kar dobara try karein.' });
  }
  recent.push(now);
  hits.set(req.ip, recent);
  next();
}

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error('AI error:', err.message);
    const busy = err.status === 429 || /quota|exhausted|rate/i.test(err.message);
    res.status(busy ? 429 : 500).json({
      error: busy ? 'AI abhi busy hai, thori der baad try karein.' : 'AI se jawab nahi aa saka.',
    });
  }
};

// Gemini se JSON mangwane ka helper (image ya text parts ke saath)
async function askJSON(parts) {
  const response = await getClient().models.generateContent({
    model: MODEL,
    contents: [{ role: 'user', parts }],
    config: { responseMimeType: 'application/json', temperature: 0.2 },
  });
  const clean = String(response.text).replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

const imagePart = (file) => ({
  inlineData: { mimeType: file.mimetype, data: file.buffer.toString('base64') },
});

// Photo disk par save nahi hoti: sirf memory mein rehti hai, request khatam to khatam
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

const text = (p) => [p.name, p.category, p.color, ...(p.tags || [])].join(' ').toLowerCase();
const cat = (p) => String(p.category || '').toLowerCase();

// ---------------------------------------------------------------------------
// 2) CHATBOT
// ---------------------------------------------------------------------------
router.post('/chat', limiter, wrap(async (req, res) => {
  const t0 = Date.now(); res.on('finish', () => console.log('Chat time:', Date.now() - t0, 'ms'));
  const message = String(req.body.message || '').trim();
  if (!message || message.length > 500) {
    return res.status(400).json({ error: 'Message khali ya bohat lamba hai.' });
  }

  const history = Array.isArray(req.body.history) ? req.body.history.slice(-8) : [];
  const products = await getProducts();
  const catalog = products
    .slice(0, 120)
    .map((p) => `${p.id} | ${p.name} | ${p.category} | ${CURRENCY} ${p.price}`)
    .join('\n');

  const systemInstruction =
    'Tum AuraFit online store ke friendly shopping assistant ho. ' +
    'Customer jis language mein likhe (English ya Roman Urdu) usi mein jawab do. ' +
    'Sirf AuraFit, products, shopping, order aur delivery se related sawalon ke jawab do; ' +
    'baaki topics par politely mana kar do. Jawab chote rakho (4-5 lines tak). ' +
    'Product suggest karo to sirf neeche di gayi list se, naam aur price ke saath. ' +
    'Agar cheez list mein nahi hai to saaf kaho ke abhi available nahi. ' +
    'Delivery, return ya price ki policy khud se invent mat karo.\n\n' +
    `Products (ID | Name | Category | Price):\n${catalog || '(abhi list khali hai)'}`;

  const contents = [
    ...history
      .filter((h) => h && typeof h.text === 'string' && h.text.length <= 500)
      .map((h) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.text }],
      })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const response = await getClient().models.generateContent({
    model: MODEL,
    contents,
    config: { systemInstruction, maxOutputTokens: 500, temperature: 0.5 },
  });

  res.json({ reply: response.text });
}));

// ---------------------------------------------------------------------------
// 3) IMAGE-BASED PRODUCT SEARCH
// ---------------------------------------------------------------------------
router.post('/image-search', limiter, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'JPG, PNG ya WEBP image upload karein (4MB tak).' });

  const products = await getProducts();
  // Categories seedha aapke database se aati hain, isliye hamesha match karti hain
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

  const found = await askJSON([
    imagePart(req.file),
    {
      text:
        'Is image mein jo main product hai usay analyze karo. Sirf JSON do: ' +
        `{"category": "ek value in ${JSON.stringify(categories)} ya null", ` +
        '"color": "main color English mein", ' +
        '"keywords": ["4 se 6 chote English words: product type, style, material"]}',
    },
  ]);

  const keywords = (found.keywords || []).map((k) => String(k).toLowerCase());

  const results = products
    .map((p) => {
      let score = 0;
      if (found.category && cat(p).includes(String(found.category).toLowerCase())) score += 3;
      if (found.color && text(p).includes(String(found.color).toLowerCase())) score += 2;
      keywords.forEach((k) => { if (text(p).includes(k)) score += 1; });
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.p);

  res.json({ detected: found, products: results });
}));

// ---------------------------------------------------------------------------
// 4) AI PERSONAL STYLIST
// ---------------------------------------------------------------------------
const GROUPS = {
  shoes: (p) => cat(p).includes('shoe'),
  clothes: (p) => cat(p).includes('cloth'),
  watches: (p) => text(p).includes('watch'),
  jewelry: (p) => cat(p).includes('jewel'),
  accessories: (p) => cat(p).includes('accessor'),
};

router.post('/stylist', limiter, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'JPG, PNG ya WEBP photo upload karein (4MB tak).' });

  const products = await getProducts();
  // AI ko products ki chhoti list dete hain, taake wo unmein se chun sake
  const catalog = products
    .slice(0, 150)
    .map((p) => `${p.id} | ${p.category} | ${p.name} | ${String((p.tags && p.tags[0]) || '').slice(0, 70)}`)
    .join('\n');

  const look = await askJSON([
    imagePart(req.file),
    {
      text:
        'Tum ek fashion stylist ho. Photo dekh kar sirf styling ke liye analysis do. ' +
        'Person ko pehchanne ki koshish mat karo. Sirf JSON do: ' +
        '{"valid": true, "skin_tone": "fair|light|medium|olive|tan|deep", ' +
        '"undertone": "warm|cool|neutral", "face_shape": "oval|round|square|heart|long", ' +
        '"hair": "chhoti si description", ' +
        '"best_colors": ["4 se 6 simple English color names"], ' +
        '"avoid_colors": ["2 se 3 colors"], ' +
        '"jewelry_metal": "gold|silver|rose gold", ' +
        '"style_tips": ["3 se 4 chote tips simple English mein"], ' +
        '"picks": [{"id": "product ki id", "why": "ek chhota jumla English mein"}]}. ' +
        'picks mein neeche di gayi products ki list se 8 se 12 products chuno jo is person ke ' +
        'skin tone, undertone aur face shape par sab se achhe lagen. ' +
        'Shoes, clothing, jewelry, watches aur accessories (sunglasses, bags, belts) mein se ' +
        'har ek mein se kam az kam ek chuno. id bilkul waisi likho jaisi list mein hai. ' +
        'Agar photo mein saaf insani chehra nazar na aaye to sirf {"valid": false} do.\n\n' +
        `Products (ID | Category | Name | Description):\n${catalog}`,
    },
  ]);

  if (!look.valid) {
    return res.status(422).json({ error: 'Chehra saaf nazar nahi aaya. Roshni mein seedhi photo upload karein.' });
  }

  const byId = new Map(products.map((p) => [String(p.id), p]));
  const picks = (Array.isArray(look.picks) ? look.picks : [])
    .map((x) => ({ p: byId.get(String(x && x.id)), why: String((x && x.why) || '').slice(0, 160) }))
    .filter((x) => x.p);
  delete look.picks;

  const best = (look.best_colors || []).map((c) => String(c).toLowerCase());
  const avoid = (look.avoid_colors || []).map((c) => String(c).toLowerCase());
  const metal = String(look.jewelry_metal || '').toLowerCase();

  const used = new Set(); // ek product sirf ek group mein dikhe
  const recommendations = {};
  for (const [group, belongs] of Object.entries(GROUPS)) {
    let chosen = picks
      .filter((x) => belongs(x.p) && !used.has(x.p.id))
      .slice(0, 4)
      .map((x) => ({ ...x.p, why: x.why }));

    if (!chosen.length) {
      // Agar AI ne is group mein kuch na chuna ho to colors ke hisaab se score karo
      const ranked = products
        .filter((p) => belongs(p) && !used.has(p.id))
        .map((p) => {
          let score = 0;
          best.forEach((c) => { if (text(p).includes(c)) score += 2; });
          avoid.forEach((c) => { if (text(p).includes(c)) score -= 2; });
          if ((group === 'jewelry' || group === 'watches') && metal && text(p).includes(metal)) score += 2;
          return { p, score };
        })
        .sort((a, b) => b.score - a.score);
      chosen = ranked.slice(0, 4).map((x) => x.p); // sab se zyada match wale pehle
    }

    chosen.forEach((p) => used.add(p.id));
    recommendations[group] = chosen;
  }

  res.json({ analysis: look, recommendations });
}));

// Upload ke errors (file bohat bari wagera)
router.use((err, req, res, next) => {
  res.status(400).json({
    error: err.code === 'LIMIT_FILE_SIZE' ? 'Image 4MB se choti honi chahiye.' : 'Request theek nahi thi.',
  });
});

module.exports = router;