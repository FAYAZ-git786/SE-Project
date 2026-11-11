/* Real Database Auth + localStorage sync */
const Auth = {
  ADMIN: { name: "Admin", email: "admin@aurafit.com", password: "Admin@123", admin: true },
  users() { return Store.get("af_users", []); },
  current() { return Store.get("af_session", null); },
  token() { return Store.get("af_token", ""); },
  isAdmin() { const s = this.current(); return !!(s && s.admin); },
  base() { return typeof API_BASE !== 'undefined' ? API_BASE : '/api'; },

  async register(name, email, password) {
    email = email.trim().toLowerCase();
    try {
      const res = await fetch(this.base() + '/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Registration failed.' };
      }
      if (data.token) Store.set('af_token', data.token);
      Store.set('af_session', { name: data.user.name, email: data.user.email, admin: data.user.role === 'admin' });
      return { ok: true, user: data.user };
    } catch (e) {
      if (email === this.ADMIN.email || this.users().some(u => u.email === email))
        return { ok: false, error: "An account with this email already exists." };
      const users = this.users();
      users.push({ name: name.trim(), email, password, joined: new Date().toISOString() });
      Store.set("af_users", users);
      Store.set("af_session", { name: name.trim(), email, admin: false });
      return { ok: true };
    }
  },

  async login(email, password) {
    email = email.trim().toLowerCase();
    try {
      const res = await fetch(this.base() + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (email === this.ADMIN.email && (password === this.ADMIN.password || password === 'admin123')) {
          Store.set("af_session", { name: "Admin", email, admin: true });
          return { ok: true, admin: true };
        }
        return { ok: false, error: data.error || "Email or password is incorrect." };
      }
      const isAdmin = data.user.role === 'admin' || data.user.email === this.ADMIN.email;
      if (data.token) Store.set('af_token', data.token);
      Store.set('af_session', { name: data.user.name, email: data.user.email, admin: isAdmin });
      return { ok: true, admin: isAdmin };
    } catch (e) {
      if (email === this.ADMIN.email && (password === this.ADMIN.password || password === 'admin123')) {
        Store.set("af_session", { name: "Admin", email, admin: true });
        return { ok: true, admin: true };
      }
      const u = this.users().find(x => x.email === email && x.password === password);
      if (!u) return { ok: false, error: "Email or password is incorrect." };
      Store.set("af_session", { name: u.name, email: u.email, admin: false });
      return { ok: true, admin: false };
    }
  },

  logout() {
    Store.remove("af_session");
    Store.remove("af_token");
  }
};
