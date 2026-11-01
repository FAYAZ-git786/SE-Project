/* Cart stored in localStorage as [{id, qty}] */
const Cart = {
  FREE_SHIP_OVER: 15000,
  SHIPPING: 250,
  items() { return Store.get("af_cart", []).filter(i => byId(i.id)); },
  save(items) {
    Store.set("af_cart", items);
    document.dispatchEvent(new CustomEvent("cart:change"));
  },
  add(id, qty = 1) {
    const p = byId(id);
    if (!p || p.inStock === false) return false;
    const items = this.items();
    const it = items.find(i => i.id === id);
    if (it) it.qty = Math.min(it.qty + qty, 20); else items.push({ id, qty: Math.min(qty, 20) });
    this.save(items);
    return true;
  },
  setQty(id, qty) {
    let items = this.items();
    if (qty <= 0) items = items.filter(i => i.id !== id);
    else items.forEach(i => { if (i.id === id) i.qty = Math.min(qty, 20); });
    this.save(items);
  },
  remove(id) { this.save(this.items().filter(i => i.id !== id)); },
  clear() { this.save([]); },
  count() { return this.items().reduce((n, i) => n + i.qty, 0); },
  lines() { return this.items().map(i => ({ ...i, product: byId(i.id) })); },
  totals() {
    const subtotal = this.lines().reduce((s, l) => s + l.product.price * l.qty, 0);
    const shipping = subtotal === 0 || subtotal >= this.FREE_SHIP_OVER ? 0 : this.SHIPPING;
    return { subtotal, shipping, total: subtotal + shipping };
  }
};
