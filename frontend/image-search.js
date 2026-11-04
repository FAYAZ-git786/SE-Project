/* Search by photo: upload -> /api/ai/image-search -> matching products.
   Uses the page elements #drop, #photo, #preview and #results from image-search.html.
   window.AuraAI comes from ai-client.js (loaded by ui.js). */
(function () {
  const drop = document.getElementById('drop');
  const input = document.getElementById('photo');
  const preview = document.getElementById('preview');
  const results = document.getElementById('results');
  if (!drop || !input || !preview || !results) return;

  const MAX_BYTES = 4 * 1024 * 1024;
  let previewUrl = null;

  // Site ke apne helpers use karta hai agar maujood hon
  const price = (v) => (typeof money === 'function' ? money(v) : 'Rs ' + v);
  const imgUrl = (v) => (typeof imgSrc === 'function' ? imgSrc(v) : v);

  function say(text) {
    results.hidden = false;
    const p = document.createElement('p');
    p.className = 'muted';
    p.setAttribute('role', 'status');
    p.textContent = text;
    results.replaceChildren(p);
  }

  function card(p) {
    const el = document.createElement('article');
    el.className = 'card';

    const media = document.createElement('div');
    media.className = 'cimg';
    if (p.image) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.src = imgUrl(p.image);
      img.alt = p.name;
      media.appendChild(img);
    }
    if (p.category) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = p.category;
      media.appendChild(tag);
    }

    const body = document.createElement('div');
    body.className = 'cbody';
    const title = document.createElement('h3');
    title.textContent = p.name;
    const row = document.createElement('div');
    row.className = 'prow';
    const cost = document.createElement('b');
    cost.className = 'price';
    cost.textContent = price(p.price);
    row.appendChild(cost);

    body.append(title, row);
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
      ? (seen ? 'We spotted: ' + seen + '. ' : '') + 'Here are the closest matches.'
      : 'No close match found' + (seen ? ' for ' + seen : '') + '. Try a clearer photo of a single item.';

    const grid = document.createElement('div');
    grid.className = 'grid';
    grid.style.marginTop = '18px';
    products.forEach((p) => grid.appendChild(card(p)));

    results.hidden = false;
    results.replaceChildren(head, grid);
  }

  async function handle(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      say('Please choose a JPG, PNG or WebP photo.');
      return;
    }
    if (file.size > MAX_BYTES) {
      say('That photo is over 4 MB. Please choose a smaller one.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    preview.hidden = false;

    say('Looking for similar products...');

    const formData = new FormData();
    formData.append('image', file);

    try {
      const res = await fetch('/api/ai/image-search', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to search photo.');
      show(data);
    } catch (err) {
      say(err.message || 'Something went wrong while contacting AI.');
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
    const files = dt && dt.files;
    if (files && files.length > 0) {
      handle(files[0]);
    }
  });
})();