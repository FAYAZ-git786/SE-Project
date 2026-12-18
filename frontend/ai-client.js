// frontend/ai-client.js
// AuraFit AI Client: Voice Assistant (Male & Female voices + full shopping/order execution),
// Chatbot widget, Image Search, and AI Stylist helpers.

(function () {
  if (window.AuraAI) return;

  const BASE_PATH = (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset.base) || '';

  const ROOT_API = (function () {
    if (typeof window !== 'undefined' && window.location) {
      const port = window.location.port;
      if ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && port && port !== '3000') {
        return 'http://localhost:3000/api';
      }
    }
    return '/api';
  })();
  const API_BASE = ROOT_API + '/ai';

  async function request(path, options = {}, base = API_BASE) {
    const token = typeof Auth !== 'undefined' ? Auth.token() : '';
    const headers = Object.assign({}, options.headers);
    if (token) headers['Authorization'] = 'Bearer ' + token;
    options.headers = headers;

    const res = await fetch(base + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error(data.error || 'Please log in or register first to use AI features.');
      }
      throw new Error(data.error || 'Something went wrong. Please try again.');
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

  function renderProducts(products, container) {
    container.replaceChildren();
    if (!products.length) {
      container.textContent = 'No matching products found.';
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

  // ------------------------------------------------------------------
  // Voice Preferences & Dual-Voice Speech Synthesis (Female / Male)
  // ------------------------------------------------------------------
  const VOICE_GENDER_KEY = 'af_voice_gender';
  const VOICE_TTS_KEY = 'af_voice_tts';
  const VOICE_AUTO_KEY = 'af_voice_handsfree';
  const SESSION_STATE_KEY = 'af_voice_session';

  let voiceGender = localStorage.getItem(VOICE_GENDER_KEY) === 'male' ? 'male' : 'female';
  let ttsEnabled = localStorage.getItem(VOICE_TTS_KEY) !== 'false';
  let handsFree = localStorage.getItem(VOICE_AUTO_KEY) !== 'false';
  let cachedVoices = [];
  let isListening = false;
  let isSpeaking = false;
  let recognition = null;
  let lastInputWasVoice = false;

  const FEMALE_HINTS = [
    'zira', 'aria', 'jenny', 'sonia', 'libby', 'natasha', 'samantha', 'victoria',
    'karen', 'moira', 'tessa', 'fiona', 'hazel', 'susan', 'helena', 'catherine',
    'female', 'woman', 'google us english', 'google uk english female', 'ava', 'emma', 'allison',
  ];
  const MALE_HINTS = [
    'david', 'mark', 'guy', 'ryan', 'christopher', 'eric', 'steffan', 'andrew',
    'brian', 'george', 'daniel', 'alex', 'fred', 'arthur', 'oliver', 'thomas',
    'male', 'man', 'google uk english male', 'rishi', 'james',
  ];

  function loadVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    cachedVoices = window.speechSynthesis.getVoices() || [];
    return cachedVoices;
  }
  loadVoices();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  function pickVoice(gender) {
    const voices = cachedVoices.length ? cachedVoices : loadVoices();
    if (!voices.length) return null;

    const enVoices = voices.filter((v) => /^en/i.test(v.lang || ''));
    const pool = enVoices.length ? enVoices : voices;
    const hints = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;

    for (const h of hints) {
      const found = pool.find((v) => (v.name || '').toLowerCase().includes(h));
      if (found) return found;
    }

    // Fallback: pick two different voices if available so Male and Female differ
    if (pool.length >= 2) {
      return gender === 'male' ? pool[pool.length - 1] : pool[0];
    }
    return pool[0];
  }

  function stopSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    isSpeaking = false;
  }

  function speakText(text, onDone) {
    const clean = String(text || '').replace(/[*_`#✦🔒✓✕]/g, '').trim();
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onDone) onDone();
      return;
    }
    stopSpeaking();
    const utter = new SpeechSynthesisUtterance(clean);
    const chosen = pickVoice(voiceGender);
    if (chosen) utter.voice = chosen;
    utter.lang = (chosen && chosen.lang) || 'en-US';
    // Distinct pitch/rate so Male and Female always sound unmistakably different
    utter.pitch = voiceGender === 'male' ? 0.80 : 1.08;
    utter.rate = voiceGender === 'male' ? 0.97 : 1.02;

    isSpeaking = true;
    updateVoiceStatus('speaking', `${voiceGender === 'male' ? 'Male' : 'Female'} voice speaking...`);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      isSpeaking = false;
      updateVoiceStatus('idle');
      if (onDone) onDone();
    };
    utter.onend = finish;
    utter.onerror = finish;
    try {
      window.speechSynthesis.speak(utter);
    } catch (_) {
      finish();
    }
  }

  window.AuraAI = {
    chat: (message, history) =>
      request('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      }),
    voice: (payload) =>
      request('/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    imageSearch: (file) => sendImage('/image-search', file),
    stylist: (file, gender) => sendImage('/stylist', file, gender ? { gender } : {}),
    renderProducts,
    speak: speakText,
    stopSpeaking,
    setVoiceGender: (g) => {
      voiceGender = g === 'male' ? 'male' : 'female';
      localStorage.setItem(VOICE_GENDER_KEY, voiceGender);
    },
  };

  // ------------------------------------------------------------------
  // Chat + AI Voice Assistant UI (AuraFit Navy/Blue/Teal Theme)
  // ------------------------------------------------------------------
  const PRIMARY = 'var(--primary, #3B82F6)';
  const PRIMARY_HOVER = 'var(--primary-hover, #2563EB)';
  const PRIMARY_LIGHT = 'var(--primary-light, #60A5FA)';
  const ACCENT = 'var(--accent, #14B8A6)';
  const ACCENT_LIGHT = 'var(--accent-light, #5EEAD4)';
  const BG_PAGE = 'var(--bg, #0F172A)';
  const BG_SURFACE = 'var(--surface, #1E293B)';
  const BG_SURFACE2 = 'var(--surface2, #263349)';
  const BORDER = 'var(--border, #334155)';
  const BORDER_ACCENT = 'var(--border-accent, rgba(59,130,246,.42))';
  const TEXT_MAIN = 'var(--text, #F1F5F9)';
  const TEXT_MUTED = 'var(--text-muted, #94A3B8)';
  const SUCCESS_TEXT = 'var(--success-text, #86EFAC)';
  const SUCCESS_SOFT = 'var(--success-soft, rgba(34,197,94,.14))';
  const SUCCESS_BORDER = 'var(--success-border, rgba(34,197,94,.42))';

  const style = document.createElement('style');
  style.textContent = `
    .aura-fab-wrap{position:fixed;right:20px;bottom:20px;z-index:9999;display:flex;align-items:center;gap:10px}
    #aura-voice-fab{border:1px solid var(--accent-border, rgba(20,184,166,.45));border-radius:999px;
      padding:12px 16px;background:${BG_SURFACE};color:${ACCENT_LIGHT};font:700 13.5px 'Manrope',system-ui,sans-serif;
      cursor:pointer;box-shadow:0 12px 32px rgba(2,6,23,.65);transition:transform .15s,box-shadow .15s,background .15s;
      display:flex;align-items:center;gap:7px}
    #aura-voice-fab:hover{transform:translateY(-2px);background:${BG_SURFACE2};border-color:${ACCENT}}
    #aura-voice-fab.listening{background:var(--error, #EF4444);color:#FFFFFF;border-color:transparent;animation:auraPulse 1.2s infinite}
    #aura-chat-btn{border:0;border-radius:999px;padding:12px 18px;background:linear-gradient(135deg,${PRIMARY},${PRIMARY_HOVER});
      color:#FFFFFF;font:700 13.5px 'Manrope',system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 35px rgba(2,6,23,.65);
      transition:transform .15s,box-shadow .15s,background .15s;display:flex;align-items:center;gap:8px}
    #aura-chat-btn:hover{transform:translateY(-2px);background:${PRIMARY_HOVER};box-shadow:0 16px 40px var(--primary-glow, rgba(59,130,246,.42))}
    #aura-chat{position:fixed;right:20px;bottom:78px;z-index:9999;width:390px;max-width:calc(100vw - 28px);
      height:545px;max-height:calc(100vh - 104px);display:none;flex-direction:column;
      background:${BG_SURFACE};border:1px solid ${BORDER_ACCENT};border-radius:18px;
      overflow:hidden;font:14px/1.5 'Manrope',system-ui,sans-serif;color:${TEXT_MAIN};box-shadow:0 25px 60px rgba(2,6,23,.78)}
    #aura-chat.open{display:flex}
    #aura-chat header{padding:12px 14px;background:${BG_PAGE};color:${TEXT_MAIN};font-weight:700;font-size:14.5px;
      display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid ${BORDER}}
    .aura-head-brand{display:flex;align-items:center;gap:9px}
    .aura-head-logo{height:26px;width:auto;object-fit:contain;border-radius:6px}
    .aura-head-title{color:${PRIMARY_LIGHT};font-weight:800}
    .aura-head-sub{display:block;font-size:11px;font-weight:600;color:${ACCENT_LIGHT};line-height:1.1}
    #aura-chat-close{background:none;border:0;color:${TEXT_MUTED};font-size:18px;cursor:pointer;padding:2px 6px;line-height:1}
    #aura-chat-close:hover{color:${TEXT_MAIN}}
    .aura-voice-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;
      background:rgba(15,23,42,.65);border-bottom:1px solid ${BORDER};flex-wrap:wrap}
    .aura-vseg{display:inline-flex;background:${BG_SURFACE2};border:1px solid ${BORDER};border-radius:999px;padding:2px;gap:2px}
    .aura-vseg button{border:0;background:transparent;color:${TEXT_MUTED};font-size:11.5px;font-weight:700;
      padding:4px 10px;border-radius:999px;cursor:pointer;transition:.15s}
    .aura-vseg button.on{background:${PRIMARY_HOVER};color:#FFFFFF}
    .aura-vtools{display:flex;align-items:center;gap:6px}
    .aura-vicon{border:1px solid ${BORDER};background:${BG_SURFACE2};color:${TEXT_MUTED};font-size:11.5px;font-weight:700;
      padding:4px 9px;border-radius:999px;cursor:pointer;transition:.15s}
    .aura-vicon.on{border-color:${ACCENT};color:${ACCENT_LIGHT};background:var(--accent-soft, rgba(20,184,166,.16))}
    .aura-status-pill{display:none;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;
      background:var(--primary-soft, rgba(59,130,246,.14));border-bottom:1px solid ${BORDER_ACCENT};font-size:12px;font-weight:600;color:${TEXT_MAIN}}
    .aura-status-pill.show{display:flex}
    .aura-status-dot{width:8px;height:8px;border-radius:50%;background:${ACCENT};display:inline-block;margin-right:6px;animation:auraPulse 1s infinite}
    .aura-stop-btn{border:1px solid ${BORDER};background:${BG_SURFACE2};color:${TEXT_MAIN};font-size:11px;font-weight:700;
      padding:3px 9px;border-radius:999px;cursor:pointer}
    #aura-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
    .aura-m{max-width:86%;padding:10px 14px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:13.5px;position:relative}
    .aura-m.user{align-self:flex-end;background:${PRIMARY_HOVER};color:#FFFFFF;font-weight:600;border-bottom-right-radius:2px}
    .aura-m.bot{align-self:flex-start;background:${BG_SURFACE2};color:${TEXT_MAIN};border:1px solid ${BORDER};border-bottom-left-radius:2px}
    .aura-m-speak{margin-left:8px;background:none;border:0;color:${ACCENT_LIGHT};cursor:pointer;font-size:12px;opacity:.85;vertical-align:middle}
    .aura-m-speak:hover{opacity:1}
    .aura-act-badge{align-self:flex-start;max-width:92%;padding:8px 12px;border-radius:12px;font-size:12.5px;font-weight:600;
      background:${SUCCESS_SOFT};border:1px solid ${SUCCESS_BORDER};color:${SUCCESS_TEXT}}
    #aura-form{display:flex;gap:6px;padding:10px 12px;background:${BG_PAGE};border-top:1px solid ${BORDER};align-items:center}
    #aura-mic-btn{flex:none;width:40px;height:40px;border-radius:10px;border:1px solid ${BORDER};background:${BG_SURFACE2};
      color:${ACCENT_LIGHT};font-size:16px;cursor:pointer;display:grid;place-items:center;transition:.15s}
    #aura-mic-btn:hover{border-color:${ACCENT};background:var(--accent-soft, rgba(20,184,166,.16))}
    #aura-mic-btn.listening{background:var(--error, #EF4444);color:#FFFFFF;border-color:transparent;animation:auraPulse 1.1s infinite}
    #aura-mic-btn:disabled{opacity:.45;cursor:default}
    #aura-input{flex:1 !important;width:auto !important;min-width:0;background:${BG_SURFACE} !important;color:${TEXT_MAIN} !important;
      border:1px solid ${BORDER} !important;border-radius:10px !important;padding:10px 12px !important;
      font-size:13.5px !important;line-height:1.4 !important;outline:none !important;box-shadow:none !important;caret-color:${ACCENT} !important}
    #aura-input::placeholder{color:${TEXT_MUTED} !important;opacity:1 !important}
    #aura-input:focus{border-color:${PRIMARY} !important;box-shadow:0 0 0 3px var(--primary-ring, rgba(59,130,246,.28)) !important}
    #aura-send{border:0 !important;border-radius:10px !important;padding:10px 14px !important;background:${PRIMARY} !important;
      color:#FFFFFF !important;font-weight:700 !important;font-size:13.5px !important;cursor:pointer !important;transition:.15s !important;white-space:nowrap}
    #aura-send:hover{background:${PRIMARY_HOVER} !important}
    #aura-send:disabled{opacity:.5 !important;cursor:default !important}
    @keyframes auraPulse{0%,100%{box-shadow:0 0 0 0 rgba(20,184,166,.55)}50%{box-shadow:0 0 0 8px rgba(20,184,166,0)}}
    @media (max-width:520px){
      .aura-fab-wrap{right:12px;bottom:14px;gap:8px}
      #aura-voice-fab span.aura-fab-txt{display:none}
      #aura-chat{right:12px;bottom:72px;width:calc(100vw - 24px)}
    }
  `;
  document.head.appendChild(style);

  const fabWrap = document.createElement('div');
  fabWrap.className = 'aura-fab-wrap';

  const voiceFab = document.createElement('button');
  voiceFab.id = 'aura-voice-fab';
  voiceFab.type = 'button';
  voiceFab.setAttribute('aria-label', 'Talk to AuraFit AI Voice Assistant');
  voiceFab.innerHTML = '<span>🎙️</span><span class="aura-fab-txt">Voice Order</span>';

  const btn = document.createElement('button');
  btn.id = 'aura-chat-btn';
  btn.type = 'button';
  btn.innerHTML = '<span>✦</span> AuraFit AI';

  fabWrap.append(voiceFab, btn);

  const box = document.createElement('div');
  box.id = 'aura-chat';
  box.innerHTML =
    `<header>` +
      `<span class="aura-head-brand">` +
        `<img class="aura-head-logo" src="${BASE_PATH}assets/logo-icon.png" alt="AuraFit logo" width="26" height="26">` +
        `<span><span class="aura-head-title">AuraFit Voice AI</span><span class="aura-head-sub">Speak to search, cart &amp; order</span></span>` +
      `</span>` +
      `<button id="aura-chat-close" type="button" aria-label="Close chat">✕</button>` +
    `</header>` +
    `<div class="aura-voice-bar">` +
      `<div class="aura-vseg" role="group" aria-label="Assistant voice">` +
        `<button type="button" id="aura-v-female" class="${voiceGender === 'female' ? 'on' : ''}">👩 Female</button>` +
        `<button type="button" id="aura-v-male" class="${voiceGender === 'male' ? 'on' : ''}">👨 Male</button>` +
      `</div>` +
      `<div class="aura-vtools">` +
        `<button type="button" id="aura-tts-toggle" class="aura-vicon ${ttsEnabled ? 'on' : ''}" title="Toggle voice replies">🔊 Voice ${ttsEnabled ? 'On' : 'Off'}</button>` +
        `<button type="button" id="aura-hf-toggle" class="aura-vicon ${handsFree ? 'on' : ''}" title="Auto-listen after reply">🎙️ Auto</button>` +
      `</div>` +
    `</div>` +
    `<div id="aura-vstatus" class="aura-status-pill">` +
      `<span><span class="aura-status-dot"></span><span id="aura-vstatus-txt">Ready</span></span>` +
      `<button type="button" id="aura-vstop" class="aura-stop-btn">Stop</button>` +
    `</div>` +
    `<div id="aura-msgs"></div>` +
    `<div id="aura-form">` +
      `<button id="aura-mic-btn" type="button" title="Speak your request" aria-label="Start voice input">🎙️</button>` +
      `<input id="aura-input" maxlength="800" placeholder="Speak or type (e.g. Order sneakers)..." autocomplete="off" />` +
      `<button id="aura-send" type="button">Send</button>` +
    `</div>`;

  document.body.append(box, fabWrap);

  const msgs = box.querySelector('#aura-msgs');
  const input = box.querySelector('#aura-input');
  const send = box.querySelector('#aura-send');
  const micBtn = box.querySelector('#aura-mic-btn');
  const closeBtn = box.querySelector('#aura-chat-close');
  const femaleBtn = box.querySelector('#aura-v-female');
  const maleBtn = box.querySelector('#aura-v-male');
  const ttsToggleBtn = box.querySelector('#aura-tts-toggle');
  const hfToggleBtn = box.querySelector('#aura-hf-toggle');
  const vStatusBar = box.querySelector('#aura-vstatus');
  const vStatusTxt = box.querySelector('#aura-vstatus-txt');
  const vStopBtn = box.querySelector('#aura-vstop');

  function updateVoiceStatus(mode, text) {
    if (!vStatusBar || !vStatusTxt) return;
    if (mode === 'idle') {
      vStatusBar.classList.remove('show');
      micBtn.classList.remove('listening');
      voiceFab.classList.remove('listening');
    } else {
      vStatusTxt.textContent = text || mode;
      vStatusBar.classList.add('show');
      const listening = mode === 'listening';
      micBtn.classList.toggle('listening', listening);
      voiceFab.classList.toggle('listening', listening);
    }
  }

  let history = [];

  function saveSessionState(extra) {
    try {
      const prev = JSON.parse(sessionStorage.getItem(SESSION_STATE_KEY) || '{}');
      sessionStorage.setItem(SESSION_STATE_KEY, JSON.stringify(Object.assign(prev, {
        open: box.classList.contains('open'),
        history: history.slice(-10),
      }, extra || {})));
    } catch (_) {}
  }

  function addMsg(who, text, withSpeakBtn) {
    const el = document.createElement('div');
    el.className = 'aura-m ' + who;
    el.appendChild(document.createTextNode(text));
    if (who === 'bot' && withSpeakBtn) {
      const sp = document.createElement('button');
      sp.type = 'button';
      sp.className = 'aura-m-speak';
      sp.title = 'Listen to this reply';
      sp.textContent = '🔊';
      sp.addEventListener('click', () => speakText(text));
      el.appendChild(sp);
    }
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  }

  function addActionBadge(text) {
    const el = document.createElement('div');
    el.className = 'aura-act-badge';
    el.textContent = text;
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function checkAuth() {
    return typeof Auth !== 'undefined' && Auth.current() && Auth.token();
  }

  function initChat(restoreHistory) {
    msgs.replaceChildren();
    if (checkAuth()) {
      if (restoreHistory && history.length) {
        history.forEach((h) => addMsg(h.role === 'user' ? 'user' : 'bot', h.text, h.role !== 'user'));
      } else {
        addMsg(
          'bot',
          'Hello! I am your AuraFit Voice Assistant. Tap the mic and ask me to find products, manage your cart, or place your order.',
          true
        );
      }
      input.disabled = false;
      micBtn.disabled = false;
      input.placeholder = 'Speak or type (e.g. Order sneakers)...';
      send.disabled = false;
    } else {
      const lockMsg = addMsg(
        'bot',
        '✦ AuraFit AI Voice Assistant is available for registered members only.\n\nPlease Log In or Register to talk with the assistant and place voice orders:',
        false
      );
      const authBtns = document.createElement('div');
      authBtns.style.cssText = 'display:flex;gap:8px;margin-top:10px';
      authBtns.innerHTML = `
        <a href="${BASE_PATH}login.html" style="background:${PRIMARY_HOVER};color:#FFFFFF;font-weight:700;padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Log In</a>
        <a href="${BASE_PATH}register.html" style="background:${BG_SURFACE2};color:${TEXT_MAIN};border:1px solid ${BORDER};padding:6px 14px;border-radius:8px;text-decoration:none;font-size:12px">Register</a>`;
      lockMsg.appendChild(authBtns);
      input.disabled = true;
      micBtn.disabled = true;
      input.placeholder = 'Please log in or register first 🔒';
      send.disabled = true;
    }
  }

  // Restore conversation across page navigations
  (function restoreOnLoad() {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(SESSION_STATE_KEY) || 'null'); } catch (_) {}
    if (saved && Array.isArray(saved.history) && saved.history.length) {
      history = saved.history;
    }
    initChat(Boolean(saved && saved.history && saved.history.length));
    if (saved && saved.open) {
      box.classList.add('open');
    }
    if (saved && saved.pendingSpeak) {
      const toSay = saved.pendingSpeak;
      saveSessionState({ pendingSpeak: '' });
      if (ttsEnabled) {
        setTimeout(() => speakText(toSay), 300);
      }
    }
  })();

  // Voice gender switching (Male / Female)
  function selectVoiceGender(g) {
    voiceGender = g === 'male' ? 'male' : 'female';
    localStorage.setItem(VOICE_GENDER_KEY, voiceGender);
    femaleBtn.classList.toggle('on', voiceGender === 'female');
    maleBtn.classList.toggle('on', voiceGender === 'male');
    if (ttsEnabled) {
      speakText(voiceGender === 'male' ? 'Male voice active. How can I help with your order?' : 'Female voice active. How can I help with your order?');
    }
  }
  femaleBtn.addEventListener('click', () => selectVoiceGender('female'));
  maleBtn.addEventListener('click', () => selectVoiceGender('male'));

  ttsToggleBtn.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    localStorage.setItem(VOICE_TTS_KEY, String(ttsEnabled));
    ttsToggleBtn.classList.toggle('on', ttsEnabled);
    ttsToggleBtn.textContent = `🔊 Voice ${ttsEnabled ? 'On' : 'Off'}`;
    if (!ttsEnabled) stopSpeaking();
  });

  hfToggleBtn.addEventListener('click', () => {
    handsFree = !handsFree;
    localStorage.setItem(VOICE_AUTO_KEY, String(handsFree));
    hfToggleBtn.classList.toggle('on', handsFree);
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      box.classList.remove('open');
      stopListening();
      stopSpeaking();
      saveSessionState();
    });
  }

  btn.addEventListener('click', () => {
    if (!checkAuth()) initChat(false);
    box.classList.toggle('open');
    saveSessionState();
    if (box.classList.contains('open') && checkAuth()) input.focus();
  });

  // ------------------------------------------------------------------
  // Product Resolver & Store / Order Action Execution
  // ------------------------------------------------------------------
  function findFrontendProduct(action) {
    if (typeof PRODUCTS === 'undefined' || !Array.isArray(PRODUCTS)) return null;
    if (action.productId) {
      const exactId = PRODUCTS.find((p) => String(p.id).toLowerCase() === String(action.productId).toLowerCase());
      if (exactId) return exactId;
    }
    const targetName = String(action.productName || '').trim().toLowerCase();
    if (!targetName) return null;
    return (
      PRODUCTS.find((p) => p.name.toLowerCase() === targetName) ||
      PRODUCTS.find((p) => p.name.toLowerCase().includes(targetName) || targetName.includes(p.name.toLowerCase()))
    );
  }

  function fillCheckoutFieldsIfPresent(act) {
    const map = {
      name: act.fullName,
      address: act.address,
      city: act.city,
      postal: act.phone,
      payment: act.paymentMethod,
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el && val) el.value = val;
    });
  }

  async function placeVoiceOrder(act) {
    if (typeof Cart === 'undefined' || !checkAuth()) {
      return { ok: false, msg: 'Please log in first to complete your order.' };
    }
    const lines = Cart.lines();
    if (!lines.length) {
      return { ok: false, msg: 'Your cart is empty. Please add a product first.' };
    }
    const user = Auth.current();
    const payload = {
      fullName: act.fullName || (user && user.name) || 'Customer',
      email: ((user && user.email) || '').toLowerCase(),
      phone: act.phone || '',
      address: act.address,
      city: act.city,
      paymentMethod: act.paymentMethod || 'Cash on Delivery',
      items: lines.map((l) => ({
        id: l.id,
        name: l.product.name,
        price: l.product.price,
        qty: l.qty,
        cat: l.product.cat,
      })),
    };

    fillCheckoutFieldsIfPresent(act);

    const res = await fetch(ROOT_API + '/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + Auth.token(),
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, msg: data.error || 'Could not place order. Please verify your delivery details.' };
    }

    const totals = Cart.totals();
    const orderCode = 'AF' + String(data.id).padStart(5, '0');
    const localOrder = {
      id: orderCode,
      date: new Date().toISOString(),
      account: payload.email,
      customer: {
        name: payload.fullName,
        email: payload.email,
        address: payload.address,
        city: payload.city,
        postal: payload.phone,
      },
      items: payload.items,
      payment: payload.paymentMethod,
      totals,
      status: 'Confirmed',
    };
    if (typeof Store !== 'undefined') {
      Store.set('af_orders', [localOrder, ...Store.get('af_orders', [])]);
    }
    Cart.clear();
    return { ok: true, orderCode, total: totals.total, city: payload.city };
  }

  async function executeActions(actions, spokenReply) {
    if (!Array.isArray(actions) || !actions.length) {
      return { navigated: false, overrideSpeech: '' };
    }
    let pendingNav = '';
    let overrideSpeech = '';
    const pageNow = (location.pathname.split('/').pop() || 'index.html').toLowerCase();

    for (const act of actions) {
      if (act.type === 'add_to_cart' && typeof Cart !== 'undefined') {
        const prod = findFrontendProduct(act);
        if (prod) {
          const ok = Cart.add(prod.id, act.qty || 1);
          if (ok) {
            addActionBadge(`✓ Added ${act.qty || 1} × ${prod.name} (Rs ${Math.round(prod.price).toLocaleString('en-PK')}) to cart`);
            if (typeof UI !== 'undefined' && UI.toast) UI.toast(`Added ${prod.name} to cart ✦`);
          } else {
            addActionBadge(`✕ ${prod.name} is currently out of stock`);
          }
        }
      } else if (act.type === 'remove_from_cart' && typeof Cart !== 'undefined') {
        const prod = findFrontendProduct(act);
        if (prod) {
          Cart.remove(prod.id);
          addActionBadge(`✓ Removed ${prod.name} from cart`);
        }
      } else if (act.type === 'set_qty' && typeof Cart !== 'undefined') {
        const prod = findFrontendProduct(act);
        if (prod) {
          Cart.setQty(prod.id, act.qty || 1);
          addActionBadge(`✓ Updated ${prod.name} quantity to ${act.qty || 1}`);
        }
      } else if (act.type === 'clear_cart' && typeof Cart !== 'undefined') {
        Cart.clear();
        addActionBadge('✓ Cleared your cart');
      } else if (act.type === 'search') {
        const params = new URLSearchParams();
        if (act.query) params.set('q', act.query);
        if (act.category) params.set('cat', act.category);
        pendingNav = `${BASE_PATH}shop.html` + (params.toString() ? `?${params.toString()}` : '');
      } else if (act.type === 'navigate' && act.page) {
        if (act.page.toLowerCase() !== pageNow) {
          pendingNav = `${BASE_PATH}${act.page}`;
        }
      } else if (act.type === 'place_order') {
        try {
          const res = await placeVoiceOrder(act);
          if (res.ok) {
            const msg = `✓ Order ${res.orderCode} confirmed! Total Rs ${Math.round(res.total).toLocaleString('en-PK')} delivering to ${res.city}.`;
            addActionBadge(msg);
            overrideSpeech = `Your order ${res.orderCode} for ${Math.round(res.total)} rupees has been placed and confirmed for delivery to ${res.city}.`;
            pendingNav = `${BASE_PATH}orders.html`;
          } else {
            addActionBadge(`✕ ${res.msg}`);
            overrideSpeech = res.msg;
          }
        } catch (err) {
          addActionBadge(`✕ ${err.message || 'Order could not be placed.'}`);
          overrideSpeech = err.message || 'Sorry, I could not place the order.';
        }
      }
    }

    // If on cart.html or checkout.html and cart mutated without navigating elsewhere, reload to reflect DOM
    const cartMutated = actions.some((a) => ['add_to_cart', 'remove_from_cart', 'set_qty', 'clear_cart'].includes(a.type));
    if (!pendingNav && cartMutated && (pageNow === 'cart.html' || pageNow === 'checkout.html')) {
      pendingNav = location.href;
    }

    if (pendingNav) {
      const speechForNext = overrideSpeech || spokenReply || '';
      saveSessionState({ pendingSpeak: speechForNext });
      setTimeout(() => { location.href = pendingNav; }, 650);
      return { navigated: true, overrideSpeech };
    }

    return { navigated: false, overrideSpeech };
  }

  // ------------------------------------------------------------------
  // Submit Voice or Text Command
  // ------------------------------------------------------------------
  function getCurrentCartSnapshot() {
    if (typeof Cart === 'undefined') return [];
    return Cart.lines().map((l) => ({
      id: l.id,
      name: l.product.name,
      price: l.product.price,
      qty: l.qty,
      cat: l.product.cat,
    }));
  }

  async function submitCommand(forcedText, fromVoice) {
    if (!checkAuth()) {
      addMsg('bot', 'Please log in or register first to use the AI Assistant.', false);
      return;
    }
    const message = String(forcedText !== undefined ? forcedText : input.value).trim();
    if (!message || send.disabled) return;
    lastInputWasVoice = Boolean(fromVoice);

    input.value = '';
    addMsg('user', message, false);
    const waiting = addMsg('bot', '...', false);
    send.disabled = true;
    micBtn.disabled = true;
    updateVoiceStatus('thinking', 'Processing your request...');

    try {
      const user = Auth.current();
      const pageNow = location.pathname.split('/').pop() || 'index.html';
      const data = await window.AuraAI.voice({
        transcript: message,
        history: history.slice(-10),
        cart: getCurrentCartSnapshot(),
        currentPage: pageNow,
        user: user ? { name: user.name, email: user.email } : {},
      });

      const replyText = data.reply || 'Done.';
      waiting.replaceChildren(document.createTextNode(replyText));
      const sp = document.createElement('button');
      sp.type = 'button';
      sp.className = 'aura-m-speak';
      sp.title = 'Listen to this reply';
      sp.textContent = '🔊';
      sp.addEventListener('click', () => speakText(replyText));
      waiting.appendChild(sp);

      history.push({ role: 'user', text: message }, { role: 'model', text: replyText });
      history = history.slice(-12);
      saveSessionState();

      const execRes = await executeActions(data.actions, replyText);
      if (execRes.overrideSpeech) {
        addMsg('bot', execRes.overrideSpeech, true);
      }

      if (!execRes.navigated) {
        const toSpeak = execRes.overrideSpeech || replyText;
        if (ttsEnabled) {
          speakText(toSpeak, () => {
            if (lastInputWasVoice && handsFree && box.classList.contains('open')) {
              startListening();
            }
          });
        } else {
          updateVoiceStatus('idle');
        }
      }
    } catch (err) {
      waiting.textContent = err.message;
      updateVoiceStatus('idle');
      if (ttsEnabled && lastInputWasVoice) speakText(err.message);
    } finally {
      send.disabled = false;
      micBtn.disabled = false;
      if (box.classList.contains('open')) input.focus();
    }
  }

  send.addEventListener('click', () => submitCommand(undefined, false));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitCommand(undefined, false);
  });

  // ------------------------------------------------------------------
  // Web Speech API Recognition (Microphone Input)
  // ------------------------------------------------------------------
  const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  function stopListening() {
    isListening = false;
    if (recognition) {
      try { recognition.abort(); } catch (_) {}
      recognition = null;
    }
    updateVoiceStatus('idle');
  }

  function startListening() {
    if (!checkAuth()) {
      box.classList.add('open');
      saveSessionState();
      if (ttsEnabled) speakText('Please log in or register first to use the AI Voice Assistant.');
      return;
    }
    if (!SpeechRec) {
      box.classList.add('open');
      saveSessionState();
      const fallbackMsg = 'Voice microphone input is not supported in this browser. Please use Chrome or Edge, or type your order below.';
      addMsg('bot', fallbackMsg, true);
      if (ttsEnabled) speakText(fallbackMsg);
      return;
    }
    if (isListening) {
      stopListening();
      return;
    }

    stopSpeaking();
    box.classList.add('open');
    saveSessionState();

    const rec = new SpeechRec();
    recognition = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalTranscript = '';
    isListening = true;
    updateVoiceStatus('listening', 'Listening... speak your order');

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const txt = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += txt + ' ';
        else interim += txt;
      }
      input.value = (finalTranscript + interim).trim();
    };

    rec.onerror = (event) => {
      isListening = false;
      recognition = null;
      updateVoiceStatus('idle');
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        addMsg('bot', 'Microphone permission was denied. Please allow microphone access in your browser to use voice commands.', true);
      }
    };

    rec.onend = () => {
      isListening = false;
      recognition = null;
      const spoken = (finalTranscript || input.value).trim();
      if (spoken) {
        submitCommand(spoken, true);
      } else {
        updateVoiceStatus('idle');
      }
    };

    try {
      rec.start();
    } catch (_) {
      isListening = false;
      recognition = null;
      updateVoiceStatus('idle');
    }
  }

  micBtn.addEventListener('click', startListening);
  voiceFab.addEventListener('click', startListening);
  vStopBtn.addEventListener('click', () => {
    stopListening();
    stopSpeaking();
  });
})();
