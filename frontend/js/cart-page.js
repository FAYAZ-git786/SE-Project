(function () {
  const root = document.getElementById("content");

  function draw() {
    const lines = Cart.lines();
    if (!lines.length) {
      root.style.gridTemplateColumns = "1fr";
      root.innerHTML = `<div class="empty"><h2>Your cart is empty</h2><p>Add a few things you love and they will show up here.</p><a class="btn" href="shop.html">Start shopping ↗</a></div>`;
      return;
    }
    root.style.gridTemplateColumns = "";
    const t = Cart.totals();
    const left = lines.map(l => `<div class="row">
        <a href="${l.product.url}"><img src="${UI.esc(imgSrc(l.product.image))}" data-fb="${l.product.fallback}" alt="${UI.esc(l.product.name)}"></a>
        <div><h3><a href="${l.product.url}">${UI.esc(l.product.name)}</a></h3><small>${l.product.cat} · ${money(l.product.price)}</small>
          <div class="qty"><button data-dec="${l.id}" aria-label="Decrease">−</button><span>${l.qty}</span><button data-inc="${l.id}" aria-label="Increase">+</button></div></div>
        <div class="rt"><b class="price">${money(l.product.price * l.qty)}</b><button class="rm" data-rm="${l.id}">Remove</button></div>
      </div>`).join("");
    const need = Cart.FREE_SHIP_OVER - t.subtotal;
    root.innerHTML = `<section class="panel"><h2>${Cart.count()} item${Cart.count() === 1 ? "" : "s"}</h2>${left}</section>
      <aside class="panel summary-box"><h2>Summary</h2>
        <div class="line"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
        <div class="line"><span>Shipping</span><span>${t.shipping ? money(t.shipping) : "Free"}</span></div>
        <div class="line total"><span>Total</span><b>${money(t.total)}</b></div>
        ${need > 0 ? `<p class="note" style="margin:12px 0">Add ${money(need)} more for free shipping.</p>` : `<p class="note" style="margin:12px 0">You unlocked free shipping ✦</p>`}
        <a class="btn full" href="checkout.html">Checkout ↗</a>
        <button class="btn secondary full small" style="margin-top:10px" id="clr" type="button">Clear cart</button>
      </aside>`;
  }

  root.addEventListener("click", e => {
    const q = id => (Cart.items().find(i => i.id === id) || {}).qty || 0;
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]"), rm = e.target.closest("[data-rm]");
    if (inc) Cart.setQty(inc.dataset.inc, q(inc.dataset.inc) + 1);
    else if (dec) Cart.setQty(dec.dataset.dec, q(dec.dataset.dec) - 1);
    else if (rm) Cart.remove(rm.dataset.rm);
    else if (e.target.id === "clr") Cart.clear();
    else return;
    draw();
  });
  draw();
})();
