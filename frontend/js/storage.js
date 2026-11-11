/* Safe localStorage wrapper */
const Store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (e) { }
  }
};

/* Smart API Base: detects if page is opened via VS Code Live Server or custom port and directs to backend */
const API_BASE = (function () {
  if (typeof window !== 'undefined' && window.location) {
    const port = window.location.port;
    if ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && port && port !== '3000') {
      return 'http://localhost:3000/api';
    }
  }
  return '/api';
})();
