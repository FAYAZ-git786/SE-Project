/* AI Stylist: photo -> /api/ai/stylist -> colours, shoes and accessories that suit you.
   Uses #drop, #photo and #results from stylist.html. window.AuraAI comes from ai-client.js. */
(function () {
  const drop = document.getElementById('drop');
  const input = document.getElementById('photo');
  const results = document.getElementById('results');
  if (!drop || !input || !results) return;

  const MAX_BYTES = 4 * 1024 * 1024;
  const GROUPS = [
    ['shoes', 'Shoes'],
    ['accessories', 'Accessories'],
    ['jewelry', 'Jewelry'],
    ['watches', 'Watches'],
    ['clothes', 'Clothing']
  ];
  const CHIP = 'display:inline-flex;align-items:center;gap:8px;margin:0 8px 8px 0;padding:6px 12px;' +
    'border:1px solid rgba(255,255,255,.18);border-radius:999px;font-size:14px';

  const price = (v) => (typeof money === 'function' ? money(v) : 'Rs ' + v);
  const imgUrl = (v) => (typeof imgSrc === 'function' ? imgSrc(v) : v);
  let photoUrl = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function say(text) {
    results.hidden = false;
    const p = el('p', 'muted', text);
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

  // Colour ka naam CSS samajhta ho to gol rang ka nishan bhi dikhata hai
  function colourChip(name) {
    const c = el('span');
    c.style.cssText = CHIP;
    const dot = el('span');
    dot.style.cssText = 'width:18px;height:18px;border-radius:50%;border:1px solid rgba(255,255,255,.45)';
    const ok = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('color', name);
    dot.style.background = ok ? name : 'transparent';
    c.append(dot, document.createTextNode(name));
    return c;
  }

  function card(p) {
    const a = el('article', 'card');
    const media = el('div', 'cimg');
    if (p.image) {
      const img = el('img');
      img.loading = 'lazy';
      img.src = imgUrl(p.image);
      img.alt = p.name;
      media.appendChild(img);
    }
    const body = el('div', 'cbody');
    const row = el('div', 'prow');
    row.appendChild(el('b', 'price', price(p.price)));
    body.append(el('h3', null, p.name), row);
    if (p.why) body.appendChild(el('p', 'muted', p.why));
    a.append(media, body);
    return a;
  }

  function show(data, photo) {
    const a = data.analysis || {};
    const recs = data.recommendations || {};
    const box = el('div');

    // Upar: aapki photo aur face analysis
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
    info.append(el('h3', null, 'Your look'), facts);

    if ((a.best_colors || []).length) {
      info.appendChild(heading('Colours that suit you'));
      a.best_colors.forEach((c) => info.appendChild(colourChip(String(c))));
    }
    if ((a.avoid_colors || []).length) {
      info.appendChild(heading('Colours to go easy on'));
      a.avoid_colors.forEach((c) => info.appendChild(colourChip(String(c))));
    }
    if (a.jewelry_metal) {
      info.appendChild(heading('Best jewelry metal'));
      info.appendChild(chip(String(a.jewelry_metal)));
    }
    if ((a.style_tips || []).length) {
      info.appendChild(heading('Style tips'));
      const ul = el('ul');
      a.style_tips.forEach((t) => ul.appendChild(el('li', null, String(t))));
      info.appendChild(ul);
    }
    top.append(img, info);
    box.appendChild(top);

    // Neeche: aapke liye chune gaye products
    GROUPS.forEach(([key, label]) => {
      const list = recs[key] || [];
      if (!list.length) return;
      box.appendChild(heading(label + ' for you'));
      const grid = el('div', 'grid');
      list.forEach((p) => grid.appendChild(card(p)));
      box.appendChild(grid);
    });

    results.hidden = false;
    results.replaceChildren(box);
  }

  async function handle(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return say('Please choose a JPG, PNG or WebP photo.');
    if (file.size > MAX_BYTES) return say('That photo is over 4 MB. Please choose a smaller one.');
    if (!window.AuraAI) return say('The stylist is still loading. Please try again in a moment.');

    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(file);

    say('Analysing your photo...');
    try {
      show(await window.AuraAI.stylist(file), photoUrl);
    } catch (err) {
      say(err.message);
    }
  }

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    input.value = ''; // same photo dobara choose karne par bhi chale
    handle(file);
  });
  drop.addEventListener('dragover', (e) => e.preventDefault());
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    handle(e.dataTransfer && e.dataTransfer.files[0]);
  });
})();