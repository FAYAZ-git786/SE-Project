(function () {
  const root = document.getElementById("orders");
  const s = Auth.current();
  const all = Store.get("af_orders", []);
  const mine = all.filter(o => s ? o.account === s.email : o.account === null);

  if (!mine.length) {
    root.innerHTML = `<div class="empty"><h2>No orders yet</h2><p>${s ? "Place a demo order and it will appear here." : "Orders placed as a guest in this browser appear here. Log in to see your account orders."}</p><a class="btn" href="shop.html">Start shopping ↗</a></div>`;
    return;
  }
  root.innerHTML = mine.map(o => `<article class="order">
      <header><div><b>Order ${o.id}</b><div class="note">${new Date(o.date).toLocaleString()}</div></div><span class="status">${UI.esc(o.status)}</span></header>
      ${o.items.map(i => `<div class="line"><span>${UI.esc(i.name)} × ${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join("")}
      <div class="line"><span>Shipping</span><span>${o.totals.shipping ? money(o.totals.shipping) : "Free"}</span></div>
      <div class="line total"><span>Total</span><b>${money(o.totals.total)}</b></div>
      <p class="note" style="margin-top:10px">Payment: ${UI.esc(o.payment || "Cash on Delivery")} · Deliver to ${UI.esc(o.customer.name)}, ${UI.esc(o.customer.address)}, ${UI.esc(o.customer.city)} ${UI.esc(o.customer.postal)}</p>
    </article>`).join("");
})();
