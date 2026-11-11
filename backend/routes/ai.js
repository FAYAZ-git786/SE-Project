// backend/routes/ai.js
// AuraFit AI routes: /chat, /image-search, /stylist
// Setup: npm install @google/genai multer dotenv

const express = require('express');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');
const db = require('../db');

const router = express.Router();

// Fallback models in case primary model is unavailable
const MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
].filter(Boolean);

const CURRENCY = 'Rs';

// ---------------------------------------------------------------------------
// 1) PRODUCTS: aapke database ki products table se
// ---------------------------------------------------------------------------
async function getProducts() {
  const rows = db.prepare('SELECT * FROM products').all();
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    color: p.color || '',
    image: p.image || p.image_url || p.img || p.thumbnail || '',
    tags: [p.description, p.tags].filter(Boolean),
  }));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let client;
function getClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  client = client || new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

// Free tier rate limiter (15 requests per minute per IP)
const hits = new Map();
function limiter(req, res, next) {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
    if (recent.length >= 15) {
      return res.status(429).json({ error: 'Thori der ruk kar dobara try karein. (Rate limit)' });
    }
    recent.push(now);
    hits.set(ip, recent);
    next();
  }

  const wrap = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error('AI error:', err.message);
      if (err.message === 'GEMINI_API_KEY_MISSING' || !process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Render Environment Variables.',
        });
      }
      const busy = err.status === 429 || /quota|exhausted|rate/i.test(err.message);
      res.status(busy ? 429 : 500).json({
        error: busy
          ? 'AI service is currently busy. Please wait a moment and try again.'
          : (err.message || 'AI service could not process the request.'),
      });
    }
  };

  // Gemini se JSON mangwane ka helper with model fallback
  async function askJSON(parts) {
    let lastErr = null;
    for (const model of MODELS) {
      try {
        const response = await getClient().models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: { responseMimeType: 'application/json', temperature: 0.2 },
        });
        const clean = String(response.text).replace(/```json|```/g, '').trim();
        return JSON.parse(clean);
      } catch (e) {
        lastErr = e;
        if (e.status === 404 || /not found/i.test(e.message)) {
          console.warn(`Model ${model} not available, trying next fallback...`);
          continue;
        }
        throw e;
      }
    }
    throw lastErr;
  }

  const imagePart = (file) => ({
    inlineData: { mimeType: file.mimetype, data: file.buffer.toString('base64') },
  });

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

    let lastErr = null;
    for (const model of MODELS) {
      try {
        const response = await getClient().models.generateContent({
          model,
          contents,
          config: { systemInstruction, maxOutputTokens: 500, temperature: 0.5 },
        });
        return res.json({ reply: response.text });
      } catch (e) {
        lastErr = e;
        if (e.status === 404 || /not found/i.test(e.message)) continue;
        throw e;
      }
    }
    throw lastErr;
  }));

  // ---------------------------------------------------------------------------
  // 3) IMAGE-BASED PRODUCT SEARCH
  // ---------------------------------------------------------------------------
  router.post('/image-search', limiter, upload.single('image'), wrap(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a JPG, PNG or WebP image (up to 4MB).' });
    }

    const products = await getProducts();
    const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

    const found = await askJSON([
      imagePart(req.file),
      {
        text:
        'Analyze the main fashion/lifestyle/retail product in this image for an e-commerce catalog search. Return ONLY valid JSON: ' +
          `{"category": "one value strictly from ${JSON.stringify(categories)} or null", ` +
          '"colors": ["main color in English", "secondary color"], ' +
          '"item_type": "specific item name in English like sneakers, headphones, handbag, watch, hoodie, necklace, dress, boots", ' +
          '"keywords": ["4 to 8 single-word English attributes like sporty, leather, running, gold, casual, formal, floral, cotton"]}',
      },
    ]);

    const rawKeywords = [
      ...(Array.isArray(found.keywords) ? found.keywords : []),
      ...(Array.isArray(found.colors) ? found.colors : [found.color].filter(Boolean)),
      found.item_type,
    ].filter(Boolean);

    // Tokenize multi-word strings into individual keywords
    const tokens = [...new Set(
      rawKeywords
        .flatMap((k) => String(k).toLowerCase().split(/[\s,/-]+/))
        .filter((w) => w.length >= 3)
    )];

    const catStr = String(found.category || '').toLowerCase();
    const itemType = String(found.item_type || '').toLowerCase();

    const scored = products
      .map((p) => {
        let score = 0;
        const pText = text(p);
        const pCat = cat(p);
        const pName = String(p.name || '').toLowerCase();

        // Category matching
        if (catStr && pCat.includes(catStr)) score += 5;

        // Item type matching in product name or text
        if (itemType && pName.includes(itemType)) score += 4;
        else if (itemType && pText.includes(itemType)) score += 2;

        // Token matching
        tokens.forEach((t) => {
          if (pName.includes(t)) score += 2;
          else if (pText.includes(t)) score += 1;
        });

        return { p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.p);

    // Fallbacks if scoring was empty
    let results = scored;
    if (!results.length && catStr) {
      results = products.filter((p) => cat(p).includes(catStr)).slice(0, 8);
    }
    if (!results.length && itemType) {
      results = products.filter((p) => text(p).includes(itemType)).slice(0, 8);
    }
    if (!results.length) {
      results = products.slice(0, 6);
    }

    res.json({
      detected: {
        category: found.category || itemType || 'Product',
        color: Array.isArray(found.colors) ? found.colors.join(', ') : (found.color || ''),
        keywords: found.keywords || tokens,
      },
      products: results,
    });
  }));

  // ---------------------------------------------------------------------------
  // 4) AI PERSONAL STYLIST
  // ---------------------------------------------------------------------------
  const GROUPS = {
    shoes: (p) => cat(p).includes('shoe'),
    clothes: (p) => cat(p).includes('cloth'),
    watches: (p) => text(p).includes('watch') || cat(p).includes('watch') || cat(p).includes('electronic'),
    jewelry: (p) => cat(p).includes('jewel'),
    accessories: (p) => cat(p).includes('accessor') || cat(p).includes('bag'),
  };

  router.post('/stylist', limiter, upload.single('image'), wrap(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a JPG, PNG or WebP photo (up to 4MB).' });
    }

    const products = await getProducts();
    const catalog = products
      .slice(0, 150)
      .map((p) => `${p.id} | ${p.category} | ${p.name} | ${String((p.tags && p.tags[0]) || '').slice(0, 70)}`)
      .join('\n');

    const look = await askJSON([
      imagePart(req.file),
      {
        text:
          'Tum ek expert personal fashion stylist ho. Di gayi photo ko analyze karo (person selfie, portrait ya outfit). ' +
          'Agar photo mein insani chehra, outfit ya style nazar aaye to valid: true rakho. ' +
          'Sirf JSON do: ' +
          '{"valid": true, ' +
          '"skin_tone": "fair|light|medium|olive|tan|deep|neutral", ' +
          '"undertone": "warm|cool|neutral", ' +
          '"face_shape": "oval|round|square|heart|long|versatile", ' +
          '"hair": "short description in English", ' +
          '"best_colors": ["4 to 6 simple English color names like Navy, Emerald, Olive, Burgundy, Beige, Soft Pink"], ' +
          '"avoid_colors": ["2 to 3 colors"], ' +
          '"jewelry_metal": "gold|silver|rose gold", ' +
          '"style_tips": ["3 to 4 short actionable styling tips in simple English"], ' +
          '"picks": [{"id": "product ID number", "why": "one short sentence explaining why it suits their palette or aesthetic"}]}. ' +
          'picks mein neeche di gayi products ki list se 8 se 14 products chuno jo is person ke ' +
          'tones aur aesthetic par sab se behtareen lagen. ' +
          'Shoes, clothing, jewelry, watches aur accessories (bags, sunglasses, belts) har category mein se kam az kam ek chuno. ' +
          'id bilkul waisi likho jaisi list mein hai (sirf ID number). ' +
          'Sirf tab valid: false do agar image mein koi human, face, outfit ya fashion item bilkul na ho (jaise blank page ya abstract object).\n\n' +
          `Products (ID | Category | Name | Description):\n${catalog}`,
      },
    ]);

      if (look.valid === false) {
        return res.status(422).json({
          error: 'Please upload a photo of yourself, a portrait, or an outfit to get personalized styling advice.',
        });
      }

      const byId = new Map(products.map((p) => [String(p.id), p]));
      const picks = (Array.isArray(look.picks) ? look.picks : [])
        .map((x) => ({ p: byId.get(String(x && x.id)), why: String((x && x.why) || '').slice(0, 160) }))
        .filter((x) => x.p);
      delete look.picks;

      const best = (look.best_colors || []).map((c) => String(c).toLowerCase());
      const avoid = (look.avoid_colors || []).map((c) => String(c).toLowerCase());
      const metal = String(look.jewelry_metal || '').toLowerCase();

      const used = new Set();
      const recommendations = {};
      for (const [group, belongs] of Object.entries(GROUPS)) {
        let chosen = picks
          .filter((x) => belongs(x.p) && !used.has(x.p.id))
          .slice(0, 4)
      .map((x) => ({ ...x.p, why: x.why || 'Complements your skin tone and recommended palette.' }));

        if (!chosen.length) {
          // Fallback ranking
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
          chosen = ranked.slice(0, 4).map((x) => ({
            ...x.p,
            why: `Pairs harmoniously with your recommended ${look.best_colors && look.best_colors[0] ? look.best_colors[0] : 'color'} palette.`,
          }));
        }

        chosen.forEach((p) => used.add(p.id));
        recommendations[group] = chosen;
      }

      res.json({ analysis: look, recommendations });
    }));

  // Upload errors
  router.use((err, req, res, next) => {
    res.status(400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 4MB.' : 'Invalid upload request.',
    });
  });

  module.exports = router;
