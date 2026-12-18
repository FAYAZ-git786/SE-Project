// backend/routes/ai.js
// AuraFit AI routes: /chat, /image-search, /stylist
// Setup: npm install @google/genai multer dotenv

const express = require('express');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Fallback models in case primary model is unavailable
const MODELS = [...new Set([
  process.env.GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
].filter(Boolean))];

const CURRENCY = 'Rs';

// Gender categorization helpers for styling recommendations
const FEMALE_KEYWORDS = [
  /\b(dress|dresses|floral dress|maxi|gown|frock)\b/i,
  /\b(skirt|skirts)\b/i,
  /\b(handbag|handbags|purse|purses|shoulder bag|clutch)\b/i,
  /\b(tote)\b/i,
  /\b(ladies|women|woman|girl|girls|female)\b/i,
  /\b(earring|earrings|hoop|hoops|huggie|stud earrings?)\b/i,
  /\b(hair scarf|silk scarf|scrunchie)\b/i,
  /\b(heels?|stiletto|pump|pumps|ankle boots?)\b/i,
  /\b(pendant|pendants|necklace|necklaces|choker)\b/i,
  /\b(charm bracelet)\b/i,
  /\b(stackable.*rings?|statement ring)\b/i,
  /\b(wide-leg trousers)\b/i,
  /\b(minimal sandals)\b/i,
  /\b(lip tint|lipstick|lip gloss|compact powder|makeup|nail polish|mascara|blush)\b/i,
];

const MALE_KEYWORDS = [
  /\b(men|man|boy|boys|gents?|male)\b/i,
  /\b(polo shirt|check shirt|linen button shirt)\b/i,
  /\b(leather wallet|bifold wallet)\b/i,
];

function classifyGender(p) {
  if (p.gender && (p.gender === 'men' || p.gender === 'women' || p.gender === 'unisex')) {
    return p.gender;
  }
  const fullText = `${p.name || ''} ${p.description || ''} ${p.category || ''}`.toLowerCase();
  for (const pat of FEMALE_KEYWORDS) {
    if (pat.test(fullText)) return 'women';
  }
  for (const pat of MALE_KEYWORDS) {
    if (pat.test(fullText)) return 'men';
  }
  return 'unisex';
}

function isProductAllowedForGender(p, targetGender) {
  const g = p.gender || classifyGender(p);
  const fullText = `${p.name || ''} ${p.description || ''} ${p.category || ''}`.toLowerCase();

  if (targetGender === 'men' || targetGender === 'male') {
    if (g === 'women') return false;
    for (const pat of FEMALE_KEYWORDS) {
      if (pat.test(fullText)) return false;
    }
    return true;
  }

  if (targetGender === 'women' || targetGender === 'female') {
    if (g === 'men') return false;
    for (const pat of MALE_KEYWORDS) {
      if (pat.test(fullText)) return false;
    }
    return true;
  }

  return true;
}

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
    gender: p.gender || classifyGender(p),
    description: p.description || '',
    color: p.color || '',
    image: String(p.image || p.image_url || p.img || p.thumbnail || '').replace(/&amp;/g, '&'),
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
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    recent.push(now);
    hits.set(ip, recent);
    next();
  }

  const wrap = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error('AI error:', err.status || '', err.message);
      if (err.message === 'GEMINI_API_KEY_MISSING' || !process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Render Environment Variables.',
        });
      }
      const rawMsg = String(err.message || '');
      let cleanMsg = rawMsg;
      try {
        const parsed = JSON.parse(rawMsg);
        if (parsed && parsed.error && parsed.error.message) cleanMsg = parsed.error.message;
      } catch {}

      if (/location is not supported/i.test(cleanMsg)) {
        return res.status(400).json({
          error: 'Gemini API is not supported from the server location. If hosted on Render, deploy the service in a US region (e.g. Oregon or Virginia) instead of EU/Frankfurt, or check your VPN.',
        });
      }

      const busy = err.status === 429 || /quota|exhausted|rate/i.test(cleanMsg);
      res.status(busy ? 429 : 500).json({
        error: busy
          ? 'AI service is currently busy. Please wait a moment and try again.'
          : (cleanMsg || 'AI service could not process the request.'),
      });
    }
  };

  function isRetryableBusy(err) {
    const status = err && err.status;
    const msg = String((err && err.message) || '');
    return status === 429 || status === 503 || /quota|exhausted|rate|busy|overloaded|unavailable/i.test(msg);
  }

  function shouldFallbackModel(err) {
    const status = err && err.status;
    const msg = String((err && err.message) || '');
    if (/location is not supported|API key not valid|API_KEY_INVALID/i.test(msg)) {
      return false;
    }
    return (
      isRetryableBusy(err) ||
      status === 404 ||
      /not found|not supported|deprecated|no longer available/i.test(msg)
    );
  }

  function parseModelJSON(rawText) {
    const clean = String(rawText || '').replace(/```json|```/gi, '').trim();
    try {
      return JSON.parse(clean);
    } catch {
      const match = clean.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
      throw new Error('AI returned an invalid JSON response.');
    }
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Try configured and fallback Gemini models, with a brief retry on transient 429/503
  async function generateWithFallback({ contents, config }) {
    let lastErr = null;
    const busyModels = [];
    for (const model of MODELS) {
      try {
        return await getClient().models.generateContent({ model, contents, config });
      } catch (e) {
        lastErr = e;
        if (shouldFallbackModel(e)) {
          if (isRetryableBusy(e)) busyModels.push(model);
          console.warn(`Model ${model} failed (${e.status || 'err'}: ${e.message}), trying next fallback...`);
          continue;
        }
        throw e;
      }
    }
    if (busyModels.length) {
      await wait(1200);
      for (const model of busyModels.slice(0, 2)) {
        try {
          return await getClient().models.generateContent({ model, contents, config });
        } catch (e) {
          lastErr = e;
          if (!shouldFallbackModel(e)) throw e;
        }
      }
    }
    throw lastErr;
  }

  // Gemini se JSON mangwane ka helper with model fallback
  async function askJSON(parts) {
    const response = await generateWithFallback({
      contents: [{ role: 'user', parts }],
      config: { responseMimeType: 'application/json', temperature: 0.2 },
    });
    return parseModelJSON(response.text);
  }

  const imagePart = (file) => ({
    inlineData: { mimeType: file.mimetype, data: file.buffer.toString('base64') },
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\/(jpe?g|png|webp)$/i.test(file.mimetype)),
  });

  const text = (p) => [p.name, p.category, p.color, ...(p.tags || [])].join(' ').toLowerCase();
  const cat = (p) => String(p.category || '').toLowerCase();

  // ---------------------------------------------------------------------------
  // 2) CHATBOT
  // ---------------------------------------------------------------------------
  router.post('/chat', requireAuth, limiter, wrap(async (req, res) => {
    const message = String(req.body.message || '').trim();
    if (!message || message.length > 500) {
      return res.status(400).json({ error: 'Message is empty or too long (max 500 characters).' });
    }

    const history = Array.isArray(req.body.history) ? req.body.history.slice(-8) : [];
    const products = await getProducts();
    const catalog = products
      .slice(0, 120)
      .map((p) => `${p.id} | ${p.name} | ${p.category} | ${CURRENCY} ${p.price}`)
      .join('\n');

    const systemInstruction =
      'You are the friendly shopping assistant for the AuraFit online store. ' +
      'Detect the user\'s language automatically: if they write in English, reply in English; if they write in Roman Urdu or Urdu script, reply in clear, natural Roman Urdu (using clean Latin spelling). ' +
      'Only answer questions related to AuraFit, products, shopping, orders, and delivery; ' +
      'politely decline unrelated topics. Keep replies concise (3-4 lines max). ' +
      'When suggesting products, only recommend items from the list below with their exact name and price. ' +
      'If an item is not in the list, clearly state that it is currently unavailable. ' +
      'Do not invent delivery, return, or pricing policies.\n\n' +
      `Products (ID | Name | Category | Price):\n${catalog || '(catalog is currently empty)'}`;

    const contents = [
      ...history
        .filter((h) => h && typeof h.text === 'string' && h.text.length <= 500)
        .map((h) => ({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: h.text }],
        })),
      { role: 'user', parts: [{ text: message }] },
    ];

    const response = await generateWithFallback({
      contents,
      config: { systemInstruction, maxOutputTokens: 500, temperature: 0.5 },
    });
    return res.json({ reply: response.text });
  }));

  // ---------------------------------------------------------------------------
  // 2B) AI VOICE ASSISTANT (conversational + cart & order actions)
  // ---------------------------------------------------------------------------
  const ALLOWED_VOICE_PAGES = new Set([
    'index.html', 'shop.html', 'cart.html', 'checkout.html', 'orders.html',
    'stylist.html', 'image-search.html', 'shoes.html', 'clothing.html',
    'electronics.html', 'jewelry.html', 'home-decor.html', 'beauty.html',
    'accessories.html', 'bags.html', 'sports.html', 'kitchen.html',
  ]);

  router.post('/voice', requireAuth, limiter, wrap(async (req, res) => {
    const transcript = String(req.body.transcript || req.body.message || '').trim();
    if (!transcript || transcript.length > 800) {
      return res.status(400).json({ error: 'Voice command is empty or too long (max 800 characters).' });
    }

    const history = Array.isArray(req.body.history) ? req.body.history.slice(-10) : [];
    const clientCart = Array.isArray(req.body.cart) ? req.body.cart.slice(0, 30) : [];
    const currentPage = String(req.body.currentPage || 'index.html').slice(0, 60);
    const userInfo = req.body.user && typeof req.body.user === 'object' ? req.body.user : {};

    const products = await getProducts();
    const catalogLines = products
      .slice(0, 200)
      .map((p) => `${p.id} | ${p.name} | ${p.category} | ${CURRENCY} ${p.price}`)
      .join('\n');

    const cartLines = clientCart.length
      ? clientCart.map((c) => `${c.id || ''} | ${c.name} | qty:${c.qty || 1} | ${CURRENCY} ${c.price || 0}`).join('\n')
      : '(cart is currently empty)';

    const systemInstruction =
      'You are AuraFit AI Voice Assistant, a helpful, natural-sounding voice shopping concierge for the AuraFit online store. ' +
      'LANGUAGE MATCHING (CRITICAL): Detect whether the customer spoke/wrote in English OR in Roman Urdu / Urdu / Hindi. ' +
      '- If they used English: reply in clear, natural English. ' +
      '- If they used Roman Urdu, Urdu script, or Hindi words (like "mujhe", "karo", "chahiye", "dikhao", "order karna hai", "batao", "kitne ka", or Urdu/Arabic script): reply in clear, polite, easy-to-pronounce Roman Urdu written in simple Latin letters (never use Urdu/Arabic script in reply, and avoid text slang like "khr", "nhi", "plz" — write full clean words like "ji bilkul", "aap ka", "nahi", "kar dein", "shukriya"). ' +
      'Keep "reply" concise (1 to 2 short sentences, NO markdown, NO asterisks, NO bullet lists, NO emojis) so Text-to-Speech speaks it smoothly.\n\n' +
      'Return ONLY valid JSON matching this schema:\n' +
      '{\n' +
      '  "lang": "en" or "ur",\n' +
      '  "reply": "Short spoken response to the user",\n' +
      '  "actions": [\n' +
      '    {"type": "add_to_cart", "productName": "exact name from catalog", "productId": "exact id from catalog", "qty": 1},\n' +
      '    {"type": "remove_from_cart", "productName": "exact name", "productId": "id"},\n' +
      '    {"type": "set_qty", "productName": "exact name", "productId": "id", "qty": 2},\n' +
      '    {"type": "clear_cart"},\n' +
      '    {"type": "search", "query": "search keywords", "category": "optional category name or empty"},\n' +
      '    {"type": "navigate", "page": "cart.html"},\n' +
      '    {"type": "place_order", "fullName": "customer name", "address": "street address", "city": "city", "phone": "phone or postal code", "paymentMethod": "Cash on Delivery"}\n' +
      '  ]\n' +
      '}\n\n' +
      'ACTION RULES:\n' +
      '1. Only include actions that the user asked for or clearly confirmed (in English or Roman Urdu/Urdu). If they are only asking a question, return "actions": [].\n' +
      '2. For add_to_cart / remove_from_cart / set_qty, match ONLY real products from the Catalog below and include both exact productName and productId.\n' +
      '3. If the user says "order <product>" / "buy <product>" / "<product> order karo" / "cart mein daalo" without having it in the cart yet, add it with add_to_cart first! If they also want to checkout/proceed, ask for their delivery address, city, and phone/postal code (in their language) unless already given.\n' +
      '4. If the user wants to proceed/checkout and the cart already has items (or you just added an item in this turn):\n' +
      '   - If they have NOT provided address, city, and phone/postal code yet (either in this message or recent conversation history), do NOT emit place_order yet; navigate to checkout.html only if they explicitly asked to open checkout, otherwise stay and politely ask for their street address, city, and phone or postal code.\n' +
      '   - Once you have address, city, and phone/postal code (using customer name from their profile if they did not say another name, and "Cash on Delivery" if payment method was not specified; valid methods: "Cash on Delivery", "JazzCash", "Easypaisa", "Bank Transfer"), emit place_order so the order is immediately submitted and confirmed!\n' +
      `5. Valid pages for navigate: ${[...ALLOWED_VOICE_PAGES].join(', ')}.\n\n` +
      `Customer Profile: Name="${String(userInfo.name || 'Customer')}", Current Page="${currentPage}"\n` +
      `Current Cart:\n${cartLines}\n\n` +
      `Catalog (ID | Name | Category | Price):\n${catalogLines || '(catalog is empty)'}`;

    const contents = [
      ...history
        .filter((h) => h && typeof h.text === 'string' && h.text.length <= 800)
        .map((h) => ({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: h.text }],
        })),
      { role: 'user', parts: [{ text: transcript }] },
    ];

    const response = await generateWithFallback({
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        maxOutputTokens: 700,
        temperature: 0.25,
      },
    });

    const parsed = parseModelJSON(response.text);
    const byId = new Map(products.map((p) => [String(p.id), p]));
    const byName = new Map(products.map((p) => [String(p.name || '').toLowerCase(), p]));

    const rawActions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const safeActions = [];
    for (const act of rawActions) {
      if (!act || typeof act.type !== 'string') continue;
      const t = act.type.trim();
      if (t === 'add_to_cart' || t === 'remove_from_cart' || t === 'set_qty') {
        const match =
          byId.get(String(act.productId || '')) ||
          byName.get(String(act.productName || '').toLowerCase().trim()) ||
          products.find((p) => String(p.name || '').toLowerCase().includes(String(act.productName || '').toLowerCase().trim()));
        if (match) {
          safeActions.push({
            type: t,
            productId: String(match.id),
            productName: match.name,
            price: match.price,
            category: match.category,
            qty: Math.max(1, Math.min(20, parseInt(act.qty, 10) || 1)),
          });
        }
      } else if (t === 'clear_cart') {
        safeActions.push({ type: 'clear_cart' });
      } else if (t === 'search') {
        safeActions.push({
          type: 'search',
          query: String(act.query || '').slice(0, 120),
          category: String(act.category || '').slice(0, 60),
        });
      } else if (t === 'navigate') {
        const page = String(act.page || '').trim().toLowerCase();
        if (ALLOWED_VOICE_PAGES.has(page)) {
          safeActions.push({ type: 'navigate', page });
        }
      } else if (t === 'place_order') {
        const address = String(act.address || '').trim();
        const city = String(act.city || '').trim();
        const phone = String(act.phone || act.postal || '').trim();
        if (address && city) {
          safeActions.push({
            type: 'place_order',
            fullName: String(act.fullName || userInfo.name || 'Customer').trim().slice(0, 100),
            address: address.slice(0, 200),
            city: city.slice(0, 80),
            phone: phone.slice(0, 40),
            paymentMethod: String(act.paymentMethod || 'Cash on Delivery').trim().slice(0, 60),
          });
        }
      }
    }

    const reply = String(parsed.reply || '').trim() || 'Done. How else can I help you?';
    const lang = parsed.lang === 'ur' ? 'ur' : 'en';
    return res.json({ reply, lang, actions: safeActions });
  }));

  // ---------------------------------------------------------------------------
  // 3) IMAGE-BASED PRODUCT SEARCH
  // ---------------------------------------------------------------------------
  router.post('/image-search', requireAuth, limiter, upload.single('image'), wrap(async (req, res) => {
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

  router.post('/stylist', requireAuth, limiter, upload.single('image'), wrap(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a JPG, PNG or WebP photo (up to 4MB).' });
    }

    let userGender = String(req.body.gender || '').trim().toLowerCase();
    if (userGender === 'male' || userGender === 'boy' || userGender === 'man') userGender = 'men';
    if (userGender === 'female' || userGender === 'girl' || userGender === 'woman') userGender = 'women';
    const isAutoGender = !userGender || userGender === 'auto';

    const allProducts = await getProducts();

    // If gender is explicitly known (men or women), pre-filter catalog so Gemini only sees compatible items
    const availableProducts = isAutoGender
      ? allProducts
      : allProducts.filter((p) => isProductAllowedForGender(p, userGender));

    const catalog = availableProducts
      .slice(0, 160)
      .map((p) => {
        const gTag = (p.gender || classifyGender(p)).toUpperCase();
        return `${p.id} | [${gTag}] ${p.category} | ${p.name} | ${String((p.tags && p.tags[0]) || p.description || '').slice(0, 70)}`;
      })
      .join('\n');

    let genderPromptInstructions = '';
    if (userGender === 'men') {
      genderPromptInstructions =
        'CUSTOMER GENDER: MALE (Boy/Man).\n' +
        'CRITICAL RULE: The customer is a male. You MUST ONLY recommend masculine and unisex products. ' +
        'Under NO circumstances should you select any female/girls items (such as dresses, skirts, ladies handbags, heels, women sandals, earrings, pearl studs, hair scarves, women purses, pendants, makeup).';
    } else if (userGender === 'women') {
      genderPromptInstructions =
        'CUSTOMER GENDER: FEMALE (Girl/Woman).\n' +
        'CRITICAL RULE: The customer is a female. You MUST ONLY recommend feminine and unisex products. ' +
        'Under NO circumstances should you select any male/boys items (such as men polo shirts, men check shirts, linen button shirts, men wallets).';
    } else {
      genderPromptInstructions =
        'GENDER DETECTION AND STRICT FILTERING:\n' +
        'Carefully analyze the face, hair and appearance in the photo to determine if the person is "male" or "female". ' +
        'Set "detected_gender": "male" or "female" in the JSON.\n' +
        'STRICT RULE: ' +
        'If detected_gender is "male" (boy/man): You MUST ONLY pick items tagged [MEN] or [UNISEX]. Under NO circumstances pick [WOMEN] items (no dresses, skirts, ladies handbags, heels, women sandals, earrings, pearl studs, hair scarves, purses, women jewelry).\n' +
        'If detected_gender is "female" (girl/woman): You MUST ONLY pick items tagged [WOMEN] or [UNISEX]. Under NO circumstances pick [MEN] items (no men polo shirts, check shirts, linen shirts, men wallets).';
    }

    const promptText =
      'You are an expert personal fashion stylist. Analyze the provided photo (selfie, portrait, or outfit). ' +
      'If the photo shows a human face, outfit, or personal style, set valid: true. ' +
      `${genderPromptInstructions}\n\n` +
      'Return ONLY valid JSON: ' +
      '{"valid": true, ' +
      '"detected_gender": "male|female", ' +
      '"skin_tone": "fair|light|medium|olive|tan|deep|neutral", ' +
      '"undertone": "warm|cool|neutral", ' +
      '"face_shape": "oval|round|square|heart|long|versatile", ' +
      '"hair": "short description in English", ' +
      '"best_colors": ["4 to 6 simple English color names like Navy, Emerald, Olive, Burgundy, Beige, Soft Pink"], ' +
      '"avoid_colors": ["2 to 3 colors"], ' +
      '"jewelry_metal": "gold|silver|rose gold", ' +
      '"style_tips": ["3 to 4 short actionable styling tips in simple English"], ' +
      '"picks": [{"id": "product ID number", "why": "one short sentence explaining why it suits their palette or aesthetic"}]}. ' +
      'In picks, select 8 to 14 products from the list below that best match this person\'s gender, ' +
      'tones, and aesthetic. ' +
      'Choose at least one item from each category: shoes, clothing, jewelry, watches, and accessories (bags, sunglasses, belts). ' +
      'Use the exact product id from the list (only the ID number). ' +
      'Only return valid: false if the image contains no human, face, outfit, or fashion item at all (e.g. a blank page or unrelated abstract object).\n\n' +
      `Products (ID | [Gender] Category | Name | Description):\n${catalog}`;

    const look = await askJSON([imagePart(req.file), { text: promptText }]);

    if (look.valid === false) {
      return res.status(422).json({
        error: 'Please upload a photo of yourself, a portrait, or an outfit to get personalized styling advice.',
      });
    }

    // Determine final target gender
    let targetGender = userGender;
    const detected = String(look.detected_gender || look.gender || '').toLowerCase();
    if (isAutoGender) {
      targetGender = /female|woman|girl/i.test(detected) ? 'women' : 'men';
    }

    look.target_gender = targetGender;
    look.detected_gender = /female|woman|girl/i.test(detected) ? 'female' : 'male';
    look.gender_label = targetGender === 'men' ? '👨 Men / Boys' : '👩 Women / Girls';

    const byId = new Map(allProducts.map((p) => [String(p.id), p]));
    const picks = (Array.isArray(look.picks) ? look.picks : [])
      .map((x) => ({ p: byId.get(String(x && x.id)), why: String((x && x.why) || '').slice(0, 160) }))
      .filter((x) => x.p && isProductAllowedForGender(x.p, targetGender));
    delete look.picks;

    const best = (look.best_colors || []).map((c) => String(c).toLowerCase());
    const avoid = (look.avoid_colors || []).map((c) => String(c).toLowerCase());
    const metal = String(look.jewelry_metal || '').toLowerCase();

    const used = new Set();
    const recommendations = {};
    for (const [group, belongs] of Object.entries(GROUPS)) {
      let chosen = picks
        .filter((x) => belongs(x.p) && isProductAllowedForGender(x.p, targetGender) && !used.has(x.p.id))
        .slice(0, 4)
        .map((x) => ({ ...x.p, why: x.why || 'Complements your skin tone and recommended palette.' }));

      if (!chosen.length) {
        // Fallback ranking strictly filtered by gender
        const ranked = allProducts
          .filter((p) => belongs(p) && isProductAllowedForGender(p, targetGender) && !used.has(p.id))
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
