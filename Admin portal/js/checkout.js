(function () {
  const form = document.getElementById("checkoutForm"), box = document.getElementById("summary");
  const s = Auth.current();
  if (s) { document.getElementById("name").value = s.name; document.getElementById("email").value = s.email; }

  function draw() {
    const lines = Cart.lines(), t = Cart.totals();
    if (!lines.length) {
      box.innerHTML = `<p class="muted">Your cart is empty.</p><a class="btn small" style="margin-top:14px" href="shop.html">Browse products</a>`;
      return;
    }
    box.innerHTML = lines.map(l => `<div class="line"><span>${UI.esc(l.product.name)} × ${l.qty}</span><span>${money(l.product.price * l.qty)}</span></div>`).join("") +
      `<div class="line"><span>Shipping</span><span>${t.shipping ? money(t.shipping) : "Free"}</span></div>
       <div class="line total"><span>Total</span><b>${money(t.total)}</b></div>`;
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const lines = Cart.lines();
    if (!lines.length) { UI.toast("Your cart is empty"); return; }
    const v = id => document.getElementById(id).value.trim();
    const order = {
      id: "AF" + Date.now().toString().slice(-7),
      date: new Date().toISOString(),
      account: s ? s.email : null,
      customer: { name: v("name"), email: v("email").toLowerCase(), address: v("address"), city: v("city"), postal: v("postal") },
      items: lines.map(l => ({ id: l.id, name: l.product.name, price: l.product.price, qty: l.qty, cat: l.product.cat })),
      payment: document.getElementById("payment").value,
      totals: Cart.totals(), status: "Confirmed"
    };
    Store.set("af_orders", [order, ...Store.get("af_orders", [])]);
    Cart.clear();
    location.href = "orders.html";
  });
  draw();
})();
