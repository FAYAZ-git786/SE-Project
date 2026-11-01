(function () {
  const root = document.getElementById("adminContent");
  if (!Auth.isAdmin()) {
    root.innerHTML = `<div class="empty"><h2>Admins only</h2><p>Log in with the demo admin account to see this dashboard.</p><a class="btn" href="login.html">Go to login ↗</a></div>`;
    return;
  }
  const orders = Store.get("af_orders", []), users = Auth.users();
  const revenue = orders.reduce((s, o) => s + o.totals.total, 0);
  const byCat = {};
  orders.forEach(o => o.items.forEach(i => { byCat[i.cat] = (byCat[i.cat] || 0) + i.price * i.qty; }));
  const max = Math.max(1, ...Object.values(byCat));

  const rows = orders.slice(0, 15).map(o => `<tr><td>${o.id}</td><td>${UI.esc(o.customer.name)}</td><td>${new Date(o.date).toLocaleDateString()}</td><td>${o.items.reduce((n, i) => n + i.qty, 0)}</td><td>${money(o.totals.total)}</td><td><span class="status">${UI.esc(o.status)}</span></td></tr>`).join("");

  root.innerHTML = `<div class="stats">
      <div class="stat"><span>Orders</span><b>${orders.length}</b></div>
      <div class="stat"><span>Revenue</span><b>${money(revenue)}</b></div>
      <div class="stat"><span>Customers</span><b>${users.length}</b></div>
      <div class="stat"><span>Products</span><b>${PRODUCTS.length}</b></div></div>
    <div class="cols" style="grid-template-columns:1.6fr 1fr">
      <section><h2 style="margin-bottom:14px">Recent orders</h2>
        ${orders.length ? `<div class="tablewrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty"><p>No orders have been placed in this browser yet.</p></div>`}
      </section>
      <aside class="panel"><h2>Sales by category</h2>
        ${Object.keys(byCat).length ? Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="line" style="padding-bottom:0"><span>${c}</span><span>${money(v)}</span></div><div class="bar"><i style="width:${v / max * 100}%"></i></div>`).join("") : '<p class="muted">Nothing to chart yet.</p>'}
      </aside></div>`;
})();
