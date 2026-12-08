(function () {
  const form = document.getElementById("checkoutForm"), box = document.getElementById("summary");
  const s = Auth.current();
  const token = Auth.token();
  const isLoggedIn = !!(s && token);

  const authNotice = document.createElement("div");
  if (!isLoggedIn) {
    authNotice.style.cssText = "background:var(--primary-soft);border:1px solid var(--border-accent);padding:16px;border-radius:12px;margin-bottom:20px";
    authNotice.innerHTML = `
      <div style="font-weight:700;color:var(--primary-light);font-size:15px;margin-bottom:6px">🔒 Login / Registration Required</div>
      <p style="font-size:13.5px;margin:0 0 12px;color:var(--text)">Order place karne ke liye pehle apna account login ya register karein. Aapki cart safe rahegi!</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn small" href="login.html?redirect=checkout.html">Log In</a>
        <a class="btn small secondary" href="register.html?redirect=checkout.html">Create New Account</a>
      </div>`;
    form.insertBefore(authNotice, form.firstChild.nextSibling);
  }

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

    if (!Auth.current() || !Auth.token()) {
      UI.toast("Order place karne ke liye pehle login ya register karein 🔒");
      setTimeout(() => location.href = "login.html?redirect=checkout.html", 1000);
      return;
    }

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
    const apiBase = typeof API_BASE !== 'undefined' ? API_BASE : '/api';
    try {
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + Auth.token()
      };

      const res = await fetch(apiBase + '/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        serverOrder = data;
      } else if (res.status === 401) {
        UI.toast(data.error || "Pehle login ya register karein 🔒");
        setTimeout(() => location.href = "login.html?redirect=checkout.html", 1000);
        return;
      }
    } catch (err) {
      console.warn("Backend order sync error:", err);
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
