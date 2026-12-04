// frontend/ai-client.js
// Har page mein </body> se pehle add karein:  <script src="ai-client.js"></script>
// (Image search aur stylist ke liye sirf apne wale page par bhi kaafi hai; chat widget har page par chalta hai.)

(function () {
  if (window.AuraAI) return;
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

  async function request(path, options = {}) {
    const token = typeof Auth !== 'undefined' ? Auth.token() : '';
    const headers = Object.assign({}, options.headers);
    if (token) headers['Authorization'] = 'Bearer ' + token;
    options.headers = headers;

    const res = await fetch(API_BASE + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error(data.error || 'AI features use karne ke liye pehle register ya login karein.');
      }
      throw new Error(data.error || 'Kuch masla aa gaya, dobara try karein.');
    }
    return data;
  }

  function sendImage(path, file, extraFields) {
    const form = new FormData();
    form.append('image', file);
    if (extraFields && typeof extraFields === 'object') {
      Object.entries(extraFields).forEach(([k, v]) => {
        if (v !== undefined && v !== null) form.append(k, v);
      });
    }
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
    stylist: (file, gender) => sendImage('/stylist', file, gender ? { gender } : {}),
    renderProducts,
  };

  // ------------------------------------------------------------------
  // Chat widget styling & controls (AuraFit Theme)
  // ------------------------------------------------------------------
  const GOLD = '#e8c27a';
  const BG_SURFACE = '#15131f';
  const BG_INPUT = '#242038';

  const style = document.createElement('style');
  style.textContent = `
    #aura-chat-btn{position:fixed;right:22px;bottom:22px;z-index:9999;border:0;border-radius:999px;
      padding:12px 20px;background:${GOLD};color:#09080e;font:700 14px 'Manrope',system-ui,sans-serif;
      cursor:pointer;box-shadow:0 12px 35px rgba(0,0,0,.6);transition:transform .15s,box-shadow .15s;display:flex;align-items:center;gap:8px}
    #aura-chat-btn:hover{transform:translateY(-2px);box-shadow:0 16px 40px rgba(232,194,122,.35)}
    #aura-chat{position:fixed;right:22px;bottom:80px;z-index:9999;width:360px;max-width:calc(100vw - 32px);
      height:500px;max-height:calc(100vh - 110px);display:none;flex-direction:column;
      background:${BG_SURFACE};border:1px solid rgba(232,194,122,.35);border-radius:18px;
      overflow:hidden;font:14px/1.5 'Manrope',system-ui,sans-serif;color:#f4f1ea;box-shadow:0 25px 60px rgba(0,0,0,.75)}
    #aura-chat.open{display:flex}
    #aura-chat header{padding:14px 16px;background:#1e1a2c;color:${GOLD};font-weight:700;font-size:15px;
      display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.08)}
    #aura-chat-close{background:none;border:0;color:#a8a4b8;font-size:18px;cursor:pointer;padding:0 4px;line-height:1}
    #aura-chat-close:hover{color:#fff}
    #aura-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
    .aura-m{max-width:85%;padding:10px 14px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:13.5px}
    .aura-m.user{align-self:flex-end;background:${GOLD};color:#09080e;font-weight:600;border-bottom-right-radius:2px}
    .aura-m.bot{align-self:flex-start;background:#201c30;color:#f4f1ea;border:1px solid rgba(255,255,255,.08);border-bottom-left-radius:2px}
    #aura-form{display:flex;gap:8px;padding:12px;background:#1a1727;border-top:1px solid rgba(255,255,255,.08);align-items:center}
    #aura-input{flex:1 !important;width:auto !important;background:${BG_INPUT} !important;color:#ffffff !important;
      border:1px solid rgba(255,255,255,.2) !important;border-radius:10px !important;padding:11px 14px !important;
      font-size:14px !important;line-height:1.4 !important;outline:none !important;box-shadow:none !important;caret-color:${GOLD} !important}
    #aura-input::placeholder{color:#9e9ab0 !important;opacity:1 !important}
    #aura-input:focus{border-color:${GOLD} !important;box-shadow:0 0 0 3px rgba(232,194,122,.25) !important}
    #aura-send{border:0 !important;border-radius:10px !important;padding:11px 18px !important;background:${GOLD} !important;
      color:#09080e !important;font-weight:700 !important;font-size:14px !important;cursor:pointer !important;transition:.15s !important;white-space:nowrap}
    #aura-send:hover{background:#f7e3b5 !important}
    #aura-send:disabled{opacity:.4 !important;cursor:default !important}
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'aura-chat-btn';
  btn.innerHTML = '<span>✦</span> AuraFit Assistant';

  const box = document.createElement('div');
  box.id = 'aura-chat';
  box.innerHTML =
    '<header><span>✦ AuraFit Assistant</span><button id="aura-chat-close" type="button" aria-label="Close chat">✕</button></header>' +
    '<div id="aura-msgs"></div>' +
    '<div id="aura-form"><input id="aura-input" maxlength="500" placeholder="Apna sawal likhein..." autocomplete="off" />' +
    '<button id="aura-send" type="button">Send</button></div>';

  document.body.append(box, btn);

  const msgs = box.querySelector('#aura-msgs');
  const input = box.querySelector('#aura-input');
  const send = box.querySelector('#aura-send');
  const closeBtn = box.querySelector('#aura-chat-close');

  if (closeBtn) {
    closeBtn.addEventListener('click', () => box.classList.remove('open'));
  }
  const history = [];

  function addMsg(who, text) {
    const el = document.createElement('div');
    el.className = 'aura-m ' + who;
    el.textContent = text;
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function checkAuth() {
    return typeof Auth !== 'undefined' && Auth.current() && Auth.token();
  }

  function initChat() {
    msgs.replaceChildren();
    if (checkAuth()) {
      addMsg('bot', 'Assalam o Alaikum! Main AuraFit ka assistant hoon. Products ya order ke baare mein poochein.');
      input.disabled = false;
      input.placeholder = 'Apna sawal likhein...';
      send.disabled = false;
    } else {
      const lockMsg = addMsg('bot', '✦ AuraFit Assistant sirf registered members ke liye hai.\n\nAI se mashwara karne ke liye pehle apna account Login ya Register karein:');
      const authBtns = document.createElement('div');
      authBtns.style.cssText = 'display:flex;gap:8px;margin-top:10px';
      authBtns.innerHTML = `
        <a href="login.html" style="background:${GOLD};color:#09080e;font-weight:700;padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Log In</a>
        <a href="register.html" style="background:#2d2842;color:#f4f1ea;border:1px solid rgba(255,255,255,.2);padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Register</a>`;
      lockMsg.appendChild(authBtns);
      input.disabled = true;
      input.placeholder = 'Pehle login ya register karein 🔒';
      send.disabled = true;
    }
  }

  initChat();

  btn.addEventListener('click', () => {
    initChat();
    box.classList.toggle('open');
    if (box.classList.contains('open') && checkAuth()) input.focus();
  });

  async function submit() {
    if (!checkAuth()) {
      addMsg('bot', 'AI Assistant use karne ke liye pehle login ya register karein.');
      return;
    }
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
