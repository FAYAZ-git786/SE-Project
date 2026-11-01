/* Demo-only auth. Everything lives in this browser's localStorage. Not secure. */
const Auth = {
  ADMIN: { name: "Admin", email: "admin@aurafit.com", password: "Admin@123", admin: true },
  users() { return Store.get("af_users", []); },
  current() { return Store.get("af_session", null); },
  isAdmin() { const s = this.current(); return !!(s && s.admin); },
  register(name, email, password) {
    email = email.trim().toLowerCase();
    if (email === this.ADMIN.email || this.users().some(u => u.email === email))
      return { ok: false, error: "An account with this email already exists." };
    const users = this.users();
    users.push({ name: name.trim(), email, password, joined: new Date().toISOString() });
    Store.set("af_users", users);
    Store.set("af_session", { name: name.trim(), email, admin: false });
    return { ok: true };
  },
  login(email, password) {
    email = email.trim().toLowerCase();
    if (email === this.ADMIN.email && password === this.ADMIN.password) {
      Store.set("af_session", { name: "Admin", email, admin: true });
      return { ok: true, admin: true };
    }
    const u = this.users().find(x => x.email === email && x.password === password);
    if (!u) return { ok: false, error: "Email or password is incorrect." };
    Store.set("af_session", { name: u.name, email: u.email, admin: false });
    return { ok: true, admin: false };
  },
  logout() { Store.remove("af_session"); }
};
