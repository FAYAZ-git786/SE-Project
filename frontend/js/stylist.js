/* AI Stylist: photo -> /api/ai/stylist -> colours, shoes and accessories that suit you.
   Uses #drop, #photo and #results from stylist.html. */
(function () {
  const drop = document.getElementById('drop');
  const input = document.getElementById('photo');
  const results = document.getElementById('results');
  if (!drop || !input || !results) return;

  const MAX_BYTES = 4 * 1024 * 1024;
  const GROUPS = [
    ['shoes', 'Shoes'],
    ['clothes', 'Clothing'],
    ['accessories', 'Accessories & Bags'],
    ['jewelry', 'Jewelry'],
    ['watches', 'Watches & Tech']
  ];
  const CHIP = 'display:inline-flex;align-items:center;gap:8px;margin:0 8px 8px 0;padding:6px 12px;' +
    'border:1px solid rgba(255,255,255,.18);border-radius:999px;font-size:14px';

  const price = (v) => (typeof money === 'function' ? money(v) : 'Rs ' + v);
  const imgUrl = (v) => (typeof imgSrc === 'function' ? imgSrc(v) : v);
  let photoUrl = null;

  function getApiEndpoint() {
    if (typeof window !== 'undefined' && window.location) {
      const port = window.location.port;
      if ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && port && port !== '3000') {
        return 'http://localhost:3000/api/ai/stylist';
      }
    }
    return '/api/ai/stylist';
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function say(text, isError) {
    results.hidden = false;
    const p = el('p', 'muted', text);
    if (isError) p.style.color = '#ff6b6b';
    p.setAttribute('role', 'status');
    results.replaceChildren(p);
  }

  function heading(text) {
    const h = el('h3', null, text);
    h.style.margin = '28px 0 12px';
    return h;
  }

  function chip(text) {
    const c = el('span', null, text);
    c.style.cssText = CHIP;
    return c;
  }

  function colourChip(name) {
    const c = el('span');
    c.style.cssText = CHIP;
    const dot = el('span');
    dot.style.cssText = 'width:18px;height:18px;border-radius:50%;border:1px solid rgba(255,255,255,.45);flex-shrink:0';
    const ok = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('color', name);
    dot.style.background = ok ? name : 'transparent';
    c.append(dot, document.createTextNode(name));
    return c;
  }

  function card(p) {
    const catalogItem = typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS)
      ? PRODUCTS.find((x) => x.name.toLowerCase() === String(p.name || '').toLowerCase() || String(x.id) === String(p.id))
      : null;

    const targetId = catalogItem ? catalogItem.id : p.id;
    const targetUrl = catalogItem && catalogItem.url
      ? catalogItem.url
      : (p.category ? p.category.toLowerCase() + '.html' : 'shop.html');
    const imageSrc = imgUrl(p.image || (catalogItem ? catalogItem.image : ''));
    const categoryName = p.category || (catalogItem ? catalogItem.cat : '');

    const a = el('article', 'card');

    const media = el('a', 'cimg');
    media.href = targetUrl;
    media.setAttribute('aria-label', p.name);

    if (imageSrc) {
      const img = el('img');
      img.loading = 'lazy';
      img.src = imageSrc;
      img.alt = p.name;
      media.appendChild(img);
    }
    if (categoryName) {
      const tag = el('span', 'tag', categoryName);
      media.appendChild(tag);
    }

    const body = el('div', 'cbody');
    const title = el('h3');
    const titleLink = el('a', null, p.name);
    titleLink.href = targetUrl;
    title.appendChild(titleLink);

    const row = el('div', 'prow');
    row.appendChild(el('b', 'price', price(p.price)));
    body.append(title, row);

    if (p.why) {
      const whyP = el('p', 'muted', p.why);
      whyP.style.fontSize = '13px';
      whyP.style.margin = '4px 0 10px';
      body.appendChild(whyP);
    }

    const btns = el('div', 'cbtns');
    btns.innerHTML = `<button class="add" type="button" data-add="${targetId}">Add to cart</button>` +
      `<button class="buy" type="button" data-buy="${targetId}">Buy now</button>`;
    body.appendChild(btns);

    a.append(media, body);
    return a;
  }

  function show(data, photo) {
    const a = data.analysis || {};
    const recs = data.recommendations || {};
    const box = el('div');

    // Upar: photo aur look analysis
    const top = el('div');
    top.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px;align-items:start';
    const img = el('img');
    img.src = photo;
    img.alt = 'Your photo';
    img.style.cssText = 'width:100%;max-height:380px;object-fit:cover;border-radius:14px';

    const info = el('div');
    const facts = el('div');
    [['Skin tone', a.skin_tone], ['Undertone', a.undertone], ['Face shape', a.face_shape], ['Hair', a.hair]]
      .filter((f) => f[1])
      .forEach((f) => facts.appendChild(chip(f[0] + ': ' + f[1])));
    info.append(el('h3', null, 'Your Look Analysis'), facts);

    if ((a.best_colors || []).length) {
      info.appendChild(heading('Colours That Suit You'));
      a.best_colors.forEach((c) => info.appendChild(colourChip(String(c))));
    }
    if ((a.avoid_colors || []).length) {
      info.appendChild(heading('Colours to Go Easy On'));
      a.avoid_colors.forEach((c) => info.appendChild(colourChip(String(c))));
    }
    if (a.jewelry_metal) {
      info.appendChild(heading('Best Jewelry Metal'));
      info.appendChild(chip(String(a.jewelry_metal).toUpperCase()));
    }
    if ((a.style_tips || []).length) {
      info.appendChild(heading('Stylist Tips for You'));
      const ul = el('ul');
      ul.style.paddingLeft = '20px';
      ul.style.lineHeight = '1.6';
      a.style_tips.forEach((t) => ul.appendChild(el('li', null, String(t))));
      info.appendChild(ul);
    }
    top.append(img, info);
    box.appendChild(top);

    // Neeche: Recommended products
    GROUPS.forEach(([key, label]) => {
      const list = recs[key] || [];
      if (!list.length) return;
      box.appendChild(heading(label + ' Picked for You'));
      const grid = el('div', 'grid');
      list.forEach((p) => grid.appendChild(card(p)));
      box.appendChild(grid);
    });

    results.hidden = false;
    results.replaceChildren(box);
  }

  async function callStylist(file) {
    if (window.AuraAI && typeof window.AuraAI.stylist === 'function') {
      return await window.AuraAI.stylist(file);
    }
    const form = new FormData();
    form.append('image', file);
    const res = await fetch(getApiEndpoint(), { method: 'POST', body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Failed to analyze styling.');
    return json;
  }

  async function handle(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      return say('Please choose a JPG, PNG or WebP photo.', true);
    }
    if (file.size > MAX_BYTES) {
      return say('That photo is over 4 MB. Please choose a smaller one.', true);
    }

    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(file);

    say('Analysing your style and matching products...');
    try {
      const data = await callStylist(file);
      show(data, photoUrl);
    } catch (err) {
      say(err.message || 'Could not complete style analysis.', true);
    }
  }

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    input.value = '';
    handle(file);
  });

  ['dragenter', 'dragover'].forEach((eventName) => {
    drop.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.add('over');
    });
  });

  ['dragleave', 'drop'].forEach((eventName) => {
    drop.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      drop.classList.remove('over');
    });
  });

  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    const dt = e.dataTransfer;
    const file = dt && dt.files && dt.files[0];
    if (file) handle(file);
  });
})();
