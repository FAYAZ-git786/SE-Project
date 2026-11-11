(function () {
  const form = document.getElementById("checkoutForm"), box = document.getElementById("summary");
  const s = Auth.current();
  if (s) {
    const nEl = document.getElementById("name"), eEl = document.getElementById("email");
    if (nEl && s.name) nEl.value = s.name;
    if (eEl && s.email) eEl.value = s.email;
  }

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

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const lines = Cart.lines();
    if (!lines.length) { UI.toast("Your cart is empty"); return; }
    const v = id => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : "";
    };

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Placing order...";
    }

    const payload = {
      fullName: v("name"),
      email: v("email").toLowerCase(),
      phone: v("phone") || v("postal"),
      address: v("address"),
      city: v("city"),
      paymentMethod: document.getElementById("payment") ? document.getElementById("payment").value : "cod",
      items: lines.map(l => ({
        id: l.id,
        name: l.product.name,
        price: l.product.price,
        qty: l.qty,
        cat: l.product.cat
      }))
    };

    let serverOrder = null;
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = Auth.token();
      if (token) headers['Authorization'] = 'Bearer ' + token;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        serverOrder = await res.json();
      }
    } catch (err) {
      console.warn("Backend order sync fallback:", err);
    }

    // Local copy for instant receipt on orders.html
    const localOrder = {
      id: serverOrder ? "AF" + String(serverOrder.id).padStart(5, '0') : "AF" + Date.now().toString().slice(-7),
      date: new Date().toISOString(),
      account: s ? s.email : payload.email,
      customer: { name: payload.fullName, email: payload.email, address: payload.address, city: payload.city, postal: payload.phone },
      items: payload.items,
      payment: payload.paymentMethod,
      totals: Cart.totals(),
      status: "Confirmed"
    };

    Store.set("af_orders", [localOrder, ...Store.get("af_orders", [])]);
    Cart.clear();
    location.href = "orders.html";
  });

  draw();
})();
