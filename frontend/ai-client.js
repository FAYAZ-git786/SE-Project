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
  const BASE_PATH = (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.base) || '';
  const PRIMARY = 'var(--primary, #3B82F6)';
  const PRIMARY_HOVER = 'var(--primary-hover, #2563EB)';
  const PRIMARY_LIGHT = 'var(--primary-light, #60A5FA)';
  const ACCENT = 'var(--accent, #14B8A6)';
  const BG_PAGE = 'var(--bg, #0F172A)';
  const BG_SURFACE = 'var(--surface, #1E293B)';
  const BG_SURFACE2 = 'var(--surface2, #263349)';
  const BORDER = 'var(--border, #334155)';
  const BORDER_ACCENT = 'var(--border-accent, rgba(59,130,246,.42))';
  const TEXT_MAIN = 'var(--text, #F1F5F9)';
  const TEXT_MUTED = 'var(--text-muted, #94A3B8)';

  const style = document.createElement('style');
  style.textContent = `
    #aura-chat-btn{position:fixed;right:22px;bottom:22px;z-index:9999;border:0;border-radius:999px;
      padding:12px 20px;background:linear-gradient(135deg,${PRIMARY},${PRIMARY_HOVER});color:#FFFFFF;font:700 14px 'Manrope',system-ui,sans-serif;
      cursor:pointer;box-shadow:0 12px 35px rgba(2,6,23,.65);transition:transform .15s,box-shadow .15s,background .15s;display:flex;align-items:center;gap:8px}
    #aura-chat-btn:hover{transform:translateY(-2px);background:${PRIMARY_HOVER};box-shadow:0 16px 40px var(--primary-glow, rgba(59,130,246,.42))}
    #aura-chat{position:fixed;right:22px;bottom:80px;z-index:9999;width:360px;max-width:calc(100vw - 32px);
      height:500px;max-height:calc(100vh - 110px);display:none;flex-direction:column;
      background:${BG_SURFACE};border:1px solid ${BORDER_ACCENT};border-radius:18px;
      overflow:hidden;font:14px/1.5 'Manrope',system-ui,sans-serif;color:${TEXT_MAIN};box-shadow:0 25px 60px rgba(2,6,23,.75)}
    #aura-chat.open{display:flex}
    #aura-chat header{padding:14px 16px;background:${BG_PAGE};color:${TEXT_MAIN};font-weight:700;font-size:15px;
      display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid ${BORDER}}
    .aura-head-brand{display:flex;align-items:center;gap:10px}
    .aura-head-logo{height:26px;width:auto;object-fit:contain;border-radius:6px}
    .aura-head-title{color:${PRIMARY_LIGHT}}
    #aura-chat-close{background:none;border:0;color:${TEXT_MUTED};font-size:18px;cursor:pointer;padding:0 4px;line-height:1}
    #aura-chat-close:hover{color:${TEXT_MAIN}}
    #aura-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
    .aura-m{max-width:85%;padding:10px 14px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:13.5px}
    .aura-m.user{align-self:flex-end;background:${PRIMARY_HOVER};color:#FFFFFF;font-weight:600;border-bottom-right-radius:2px}
    .aura-m.bot{align-self:flex-start;background:${BG_SURFACE2};color:${TEXT_MAIN};border:1px solid ${BORDER};border-bottom-left-radius:2px}
    #aura-form{display:flex;gap:8px;padding:12px;background:${BG_PAGE};border-top:1px solid ${BORDER};align-items:center}
    #aura-input{flex:1 !important;width:auto !important;background:${BG_SURFACE} !important;color:${TEXT_MAIN} !important;
      border:1px solid ${BORDER} !important;border-radius:10px !important;padding:11px 14px !important;
      font-size:14px !important;line-height:1.4 !important;outline:none !important;box-shadow:none !important;caret-color:${ACCENT} !important}
    #aura-input::placeholder{color:${TEXT_MUTED} !important;opacity:1 !important}
    #aura-input:focus{border-color:${PRIMARY} !important;box-shadow:0 0 0 3px var(--primary-ring, rgba(59,130,246,.28)) !important}
    #aura-send{border:0 !important;border-radius:10px !important;padding:11px 18px !important;background:${PRIMARY} !important;
      color:#FFFFFF !important;font-weight:700 !important;font-size:14px !important;cursor:pointer !important;transition:.15s !important;white-space:nowrap}
    #aura-send:hover{background:${PRIMARY_HOVER} !important}
    #aura-send:disabled{opacity:.5 !important;cursor:default !important}
  `;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'aura-chat-btn';
  btn.innerHTML = '<span>✦</span> AuraFit Assistant';

  const box = document.createElement('div');
  box.id = 'aura-chat';
  box.innerHTML =
    `<header><span class="aura-head-brand"><img class="aura-head-logo" src="${BASE_PATH}assets/logo-icon.png" alt="AuraFit logo" width="26" height="26"><span class="aura-head-title">AuraFit Assistant</span></span><button id="aura-chat-close" type="button" aria-label="Close chat">✕</button></header>` +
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
        <a href="login.html" style="background:${PRIMARY_HOVER};color:#FFFFFF;font-weight:700;padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Log In</a>
        <a href="register.html" style="background:${BG_SURFACE2};color:${TEXT_MAIN};border:1px solid ${BORDER};padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Register</a>`;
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
