// frontend/ai-client.js
// Har page mein </body> se pehle add karein:  <script src="ai-client.js"></script>
// (Image search aur stylist ke liye sirf apne wale page par bhi kaafi hai; chat widget har page par chalta hai.)

(function () {
  // Smart API Base: detects if page is opened via VS Code Live Server or custom port and directs to backend
  const API_BASE = (function () {
    if (typeof window !== 'undefined' && window.location) {
      const port = window.location.port;
      if ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && port && port !== '3000') {
        return 'http://localhost:3000/api/ai';
      }
    }
    return '/api/ai';
  })();

  async function request(path, options) {
    const res = await fetch(API_BASE + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Kuch masla aa gaya, dobara try karein.');
    return data;
  }

  function sendImage(path, file) {
    const form = new FormData();
    form.append('image', file);
    return request(path, { method: 'POST', body: form });
  }

  // Products ko page par cards ki shakal mein dikhata hai (textContent use hota hai, safe hai)
  function renderProducts(products, container) {
    container.replaceChildren();
    if (!products.length) {
      container.textContent = 'Koi matching product nahi mila.';
      return;
    }
    products.forEach((p) => {
      const card = document.createElement('div');
      card.style.cssText = 'display:inline-block;width:160px;margin:8px;vertical-align:top;font:14px system-ui,sans-serif';
      if (p.image) {
        const img = document.createElement('img');
        img.src = p.image;
        img.alt = p.name;
        img.style.cssText = 'width:100%;height:160px;object-fit:cover;border-radius:6px';
        card.appendChild(img);
      }
      const name = document.createElement('div');
      name.textContent = p.name;
      name.style.fontWeight = '600';
      const price = document.createElement('div');
      price.textContent = 'Rs ' + p.price;
      card.append(name, price);
      container.appendChild(card);
    });
  }

  window.AuraAI = {
    chat: (message, history) =>
      request('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      }),
    imageSearch: (file) => sendImage('/image-search', file),
    stylist: (file) => sendImage('/stylist', file),
    renderProducts,
  };

  // ------------------------------------------------------------------
  // Chat widget (neeche right corner mein)
  // ------------------------------------------------------------------
  const ACCENT = '#1f3a5f'; // apne brand color se badal lein

  const style = document.createElement('style');
  style.textContent = `
    #aura-chat-btn{position:fixed;right:20px;bottom:20px;z-index:9999;border:0;border-radius:24px;
      padding:12px 18px;background:${ACCENT};color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer}
    #aura-chat{position:fixed;right:20px;bottom:76px;z-index:9999;width:340px;max-width:calc(100vw - 40px);
      height:460px;max-height:calc(100vh - 110px);display:none;flex-direction:column;background:#fff;
      border:1px solid #d8d8d8;border-radius:12px;overflow:hidden;font:14px/1.45 system-ui,sans-serif;color:#222}
    #aura-chat.open{display:flex}
    #aura-chat header{padding:12px 14px;background:${ACCENT};color:#fff;font-weight:600}
    #aura-msgs{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
    .aura-m{max-width:85%;padding:8px 11px;border-radius:10px;white-space:pre-wrap;word-wrap:break-word}
    .aura-m.user{align-self:flex-end;background:${ACCENT};color:#fff}
    .aura-m.bot{align-self:flex-start;background:#f0f0f0}
    #aura-form{display:flex;gap:6px;padding:10px;border-top:1px solid #e4e4e4}
    #aura-input{flex:1;padding:9px 10px;border:1px solid #ccc;border-radius:8px;font:inherit}
    #aura-send{border:0;border-radius:8px;padding:0 14px;background:${ACCENT};color:#fff;font:inherit;cursor:pointer}
    #aura-send:disabled{opacity:.5;cursor:default}
    #aura-input:focus-visible,#aura-send:focus-visible,#aura-chat-btn:focus-visible{outline:2px solid #e0a030;outline-offset:2px}
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'aura-chat-btn';
  btn.textContent = 'AuraFit Assistant';

  const box = document.createElement('div');
  box.id = 'aura-chat';
  box.innerHTML =
    '<header>AuraFit Assistant</header><div id="aura-msgs"></div>' +
    '<div id="aura-form"><input id="aura-input" maxlength="500" placeholder="Apna sawal likhein..." />' +
    '<button id="aura-send">Send</button></div>';

  document.body.append(box, btn);

  const msgs = box.querySelector('#aura-msgs');
  const input = box.querySelector('#aura-input');
  const send = box.querySelector('#aura-send');
  const history = [];

  function addMsg(who, text) {
    const el = document.createElement('div');
    el.className = 'aura-m ' + who;
    el.textContent = text;
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  addMsg('bot', 'Assalam o Alaikum! Main AuraFit ka assistant hoon. Products ya order ke baare mein poochein.');

  btn.addEventListener('click', () => {
    box.classList.toggle('open');
    if (box.classList.contains('open')) input.focus();
  });

  async function submit() {
    const message = input.value.trim();
    if (!message || send.disabled) return;
    input.value = '';
    addMsg('user', message);
    const waiting = addMsg('bot', '...');
    send.disabled = true;
    try {
      const { reply } = await window.AuraAI.chat(message, history);
      waiting.textContent = reply;
      history.push({ role: 'user', text: message }, { role: 'model', text: reply });
    } catch (err) {
      waiting.textContent = err.message;
    } finally {
      send.disabled = false;
      input.focus();
    }
  }

  send.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
})();
