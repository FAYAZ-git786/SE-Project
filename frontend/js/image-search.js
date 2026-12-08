/* Search by photo: upload -> /api/ai/image-search -> matching products.
   Uses the page elements #drop, #photo, #preview and #results from image-search.html. */
(function () {
  const drop = document.getElementById('drop');
  const input = document.getElementById('photo');
  const preview = document.getElementById('preview');
  const results = document.getElementById('results');
  if (!drop || !input || !preview || !results) return;

  const isLoggedIn = typeof Auth !== 'undefined' && Auth.current() && Auth.token();
  if (!isLoggedIn) {
    const lockBanner = document.createElement('div');
    lockBanner.style.cssText = 'background:var(--primary-soft);border:1px solid var(--border-accent);border-radius:12px;padding:16px 20px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap';
    lockBanner.innerHTML = `
      <div>
        <div style="font-weight:700;color:var(--primary-light);font-size:15px;margin-bottom:4px">🔒 Account Required for Photo Search</div>
        <p style="font-size:13.5px;color:var(--text);margin:0">AI features use karne ke liye pehle Login ya Register karein.</p>
      </div>
      <div style="display:flex;gap:10px">
        <a class="btn small" href="login.html?redirect=image-search.html">Log In</a>
        <a class="btn small secondary" href="register.html?redirect=image-search.html">Register</a>
      </div>`;
    drop.parentNode.insertBefore(lockBanner, drop);
  }

  const MAX_BYTES = 4 * 1024 * 1024;
  let previewUrl = null;

  const price = (v) => (typeof money === 'function' ? money(v) : 'Rs ' + v);
  const imgUrl = (v) => (typeof imgSrc === 'function' ? imgSrc(v) : v);

  function getApiEndpoint() {
    if (typeof window !== 'undefined' && window.location) {
      const port = window.location.port;
      if ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && port && port !== '3000') {
        return 'http://localhost:3000/api/ai/image-search';
      }
    }
    return '/api/ai/image-search';
  }

  function say(text, isError) {
    results.hidden = false;
    const p = document.createElement('p');
    p.className = isError ? 'muted' : 'muted';
    if (isError) p.style.color = 'var(--error-text, #EF4444)';
    p.setAttribute('role', 'status');
    p.textContent = text;
    results.replaceChildren(p);
  }

  function card(p) {
    // Try to match with local catalog item for cart and category links
    const catalogItem = typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS)
      ? PRODUCTS.find((x) => x.name.toLowerCase() === String(p.name || '').toLowerCase() || String(x.id) === String(p.id))
      : null;

    const targetId = catalogItem ? catalogItem.id : p.id;
    const targetUrl = catalogItem && catalogItem.url
      ? catalogItem.url
      : (p.category ? p.category.toLowerCase() + '.html' : 'shop.html');
    const imageSrc = imgUrl(p.image || (catalogItem ? catalogItem.image : ''));
    const categoryName = p.category || (catalogItem ? catalogItem.cat : '');

    const el = document.createElement('article');
    el.className = 'card';

    const media = document.createElement('a');
    media.className = 'cimg';
    media.href = targetUrl;
    media.setAttribute('aria-label', p.name);

    if (imageSrc) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.src = imageSrc;
      img.alt = p.name;
      media.appendChild(img);
    }
    if (categoryName) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = categoryName;
      media.appendChild(tag);
    }

    const body = document.createElement('div');
    body.className = 'cbody';

    const title = document.createElement('h3');
    const titleLink = document.createElement('a');
    titleLink.href = targetUrl;
    titleLink.textContent = p.name;
    title.appendChild(titleLink);

    const row = document.createElement('div');
    row.className = 'prow';
    const cost = document.createElement('b');
    cost.className = 'price';
    cost.textContent = price(p.price);
    row.appendChild(cost);

    const btns = document.createElement('div');
    btns.className = 'cbtns';
    btns.innerHTML = `<button class="add" type="button" data-add="${targetId}">Add to cart</button>` +
      `<button class="buy" type="button" data-buy="${targetId}">Buy now</button>`;

    body.append(title, row, btns);
    el.append(media, body);
    return el;
  }

  function show(data) {
    const found = data.detected || {};
    const seen = [found.category, found.color].filter(Boolean).join(', ');
    const products = data.products || [];

    const head = document.createElement('p');
    head.className = 'muted';
    head.setAttribute('role', 'status');
    head.textContent = products.length
      ? (seen ? 'We spotted: ' + seen + '. ' : '') + 'Here are the closest matches in our store:'
      : 'No close match found' + (seen ? ' for ' + seen : '') + '. Try a clearer photo of a single item.';

    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.marginTop = '18px';
    products.forEach((p) => grid.appendChild(card(p)));

    results.hidden = false;
    results.replaceChildren(head, grid);
  }

  async function searchPhoto(file) {
    if (window.AuraAI && typeof window.AuraAI.imageSearch === 'function') {
      return await window.AuraAI.imageSearch(file);
    }
    // Direct fetch fallback
    const form = new FormData();
    form.append('image', file);
    const headers = {};
    const token = typeof Auth !== 'undefined' ? Auth.token() : '';
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const res = await fetch(getApiEndpoint(), { method: 'POST', headers, body: form });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Failed to search photo.');
    return json;
  }

  async function handle(file) {
    if (!file) return;
    if (!isLoggedIn) {
      say('Photo Search use karne ke liye pehle login ya register karein 🔒', true);
      setTimeout(() => location.href = 'login.html?redirect=image-search.html', 1200);
      return;
    }
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      say('Please choose a JPG, PNG or WebP photo.', true);
      return;
    }
    if (file.size > MAX_BYTES) {
      say('That photo is over 4 MB. Please choose a smaller one.', true);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    preview.hidden = false;

    say('Scanning photo and searching catalog...');
    try {
      const data = await searchPhoto(file);
      show(data);
    } catch (err) {
      say(err.message || 'Something went wrong while contacting AI.', true);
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
    const dt = e.dataTransfer;
    const file = dt && dt.files && dt.files[0];
    if (file) handle(file);
  });
})();
