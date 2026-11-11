// AuraFit Admin Dashboard — Live Server & SQLite Database Connected
(async function () {
  const root = document.getElementById("adminContent");
  if (!root) return;

  function renderLoginPrompt() {
    root.innerHTML = `
      <div class="empty panel" style="max-width:440px;margin:40px auto;text-align:center;padding:32px 24px">
        <h2 style="margin-bottom:8px">Admin Portal</h2>
        <p class="muted" style="margin-bottom:20px">Sign in with an admin account to view store metrics, registered users, and live orders.</p>
        <form id="adminQuickLogin" style="display:flex;flex-direction:column;gap:12px;text-align:left">
          <label style="font-size:13px;color:var(--muted)">Admin Email</label>
          <input id="admEmail" type="email" value="admin@aurafit.com" required />
          <label style="font-size:13px;color:var(--muted)">Password</label>
          <input id="admPass" type="password" value="Admin@123" required />
          <div id="admErr" class="alert err" hidden style="margin-top:4px"></div>
          <button class="btn" type="submit" style="margin-top:10px">Log in to Admin Dashboard ✦</button>
        </form>
      </div>`;

    const form = document.getElementById("adminQuickLogin");
    const errBox = document.getElementById("admErr");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        errBox.hidden = true;
        const email = document.getElementById("admEmail").value;
        const pass = document.getElementById("admPass").value;
        const r = await Auth.login(email, pass);
        if (!r.ok || !r.admin) {
          errBox.textContent = r.error || "Admin privileges required.";
          errBox.hidden = false;
          return;
        }
        location.reload();
      });
    }
  }

  if (!Auth.isAdmin()) {
    renderLoginPrompt();
    return;
  }

  root.innerHTML = `<div class="empty"><p class="muted">Loading store data from database...</p></div>`;

  const headers = {
    'Authorization': 'Bearer ' + Auth.token(),
    'x-admin-email': 'admin@aurafit.com'
  };

  let stats = null;
  let serverOrders = [];
  let serverUsers = [];

  try {
    const [resStats, resOrders, resUsers] = await Promise.all([
      fetch('/api/admin/stats', { headers }).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/orders', { headers }).then(r => r.ok ? r.json() : []).catch(() => []),
      fetch('/api/admin/users', { headers }).then(r => r.ok ? r.json() : []).catch(() => [])
    ]);
    stats = resStats;
    serverOrders = Array.isArray(resOrders) ? resOrders : [];
    serverUsers = Array.isArray(resUsers) ? resUsers : [];
  } catch (e) {
    console.warn("Server admin fetch error:", e);
  }

  // Fallbacks if server is offline or empty
  const localOrders = Store.get("af_orders", []);
  const localUsers = Auth.users();

  const totalOrders = (stats && stats.orders !== undefined) ? stats.orders : (serverOrders.length || localOrders.length);
  const totalRevenue = (stats && stats.revenue !== undefined)
    ? stats.revenue
    : (serverOrders.reduce((s, o) => s + (Number(o.total) || 0), 0) || localOrders.reduce((s, o) => s + (o.totals ? o.totals.total : 0), 0));
  const totalUsersCount = (stats && stats.users !== undefined) ? stats.users : (serverUsers.length || localUsers.length);
  const totalProducts = (stats && stats.products !== undefined) ? stats.products : (typeof PRODUCTS !== 'undefined' ? PRODUCTS.length : 160);

  // Sales by category calculation
  const byCat = {};
  const ordersForCat = serverOrders.length ? serverOrders : localOrders;
  ordersForCat.forEach(o => {
    const items = o.items || [];
    items.forEach(i => {
      const catName = i.cat || i.category || 'General';
      byCat[catName] = (byCat[catName] || 0) + (Number(i.price) || 0) * (Number(i.quantity || i.qty) || 1);
    });
  });
  const max = Math.max(1, ...Object.values(byCat));

  // Orders Table Rows
  const displayOrders = serverOrders.length ? serverOrders : localOrders;
  const orderRows = displayOrders.slice(0, 20).map(o => {
    const orderId = o.id ? (String(o.id).startsWith('AF') ? o.id : 'AF' + String(o.id).padStart(5, '0')) : 'AF00000';
    const customerName = o.full_name || (o.customer ? o.customer.name : 'Customer');
    const customerEmail = o.email || (o.customer ? o.customer.email : '');
    const dateStr = o.created_at ? new Date(o.created_at).toLocaleDateString() : (o.date ? new Date(o.date).toLocaleDateString() : 'Recent');
    const items = o.items || [];
    const itemsCount = items.reduce((n, i) => n + (Number(i.quantity || i.qty) || 1), 0);
    const totalAmount = Number(o.total || (o.totals ? o.totals.total : 0)) || 0;
    const currentStatus = (o.status || 'pending').toLowerCase();

    return `
      <tr>
        <td><b>${UI.esc(orderId)}</b></td>
        <td>
          <div>${UI.esc(customerName)}</div>
          <small class="muted">${UI.esc(customerEmail)}</small>
        </td>
        <td>${dateStr}</td>
        <td>${itemsCount} item${itemsCount === 1 ? '' : 's'}</td>
        <td><b>${money(totalAmount)}</b></td>
        <td>
          <select class="status-sel" data-order-id="${o.id}" style="padding:6px 10px;font-size:12px;width:auto;border-radius:8px">
            <option value="pending" ${currentStatus === 'pending' ? 'selected' : ''}>Pending</option>
            <option value="confirmed" ${currentStatus === 'confirmed' ? 'selected' : ''}>Confirmed</option>
            <option value="shipped" ${currentStatus === 'shipped' ? 'selected' : ''}>Shipped</option>
            <option value="delivered" ${currentStatus === 'delivered' ? 'selected' : ''}>Delivered</option>
            <option value="cancelled" ${currentStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </td>
      </tr>`;
  }).join("");

  // Users Table Rows (Accounts registered on website)
  const displayUsers = serverUsers.length ? serverUsers : localUsers;
  const userRows = displayUsers.map(u => {
    const userId = u.id ? '#' + u.id : '—';
    const roleTag = u.role === 'admin'
      ? `<span style="background:rgba(232,194,122,.2);color:#e8c27a;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700">Admin</span>`
      : `<span style="background:rgba(255,255,255,.08);color:#a8a4b8;padding:3px 8px;border-radius:6px;font-size:11px">Customer</span>`;
    const joined = u.created_at
      ? new Date(u.created_at).toLocaleDateString()
      : (u.joined ? new Date(u.joined).toLocaleDateString() : 'Recent');

    return `
      <tr>
        <td>${UI.esc(userId)}</td>
        <td><b>${UI.esc(u.name || 'User')}</b></td>
        <td>${UI.esc(u.email)}</td>
        <td>${roleTag}</td>
        <td>${joined}</td>
      </tr>`;
  }).join("");

  root.innerHTML = `
    <div class="stats" style="margin-bottom:28px">
      <div class="stat"><span>Total Orders</span><b>${totalOrders}</b></div>
      <div class="stat"><span>Total Revenue</span><b>${money(totalRevenue)}</b></div>
      <div class="stat"><span>Registered Customers</span><b>${totalUsersCount}</b></div>
      <div class="stat"><span>Catalog Products</span><b>${totalProducts}</b></div>
    </div>

    <!-- Registered Accounts Section -->
    <section class="panel" style="margin-bottom:28px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <div>
          <h2>Connected & Registered Accounts</h2>
          <p class="muted" style="font-size:13px">Users registered with your store database.</p>
        </div>
        <span class="pill" style="font-size:12px">${displayUsers.length} Account${displayUsers.length === 1 ? '' : 's'}</span>
      </div>
      ${displayUsers.length ? `
        <div class="tablewrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email Address</th>
                <th>Role</th>
                <th>Date Joined</th>
              </tr>
            </thead>
            <tbody>${userRows}</tbody>
          </table>
        </div>` : `
        <div class="empty">
          <p class="muted">No customer accounts registered yet. When a user creates an account or checks out, they will appear here.</p>
        </div>`}
    </section>

    <!-- Orders & Category Sales Section -->
    <div class="cols" style="grid-template-columns:1.6fr 1fr;gap:24px">
      <section class="panel">
        <h2 style="margin-bottom:14px">Recent Store Orders</h2>
        ${displayOrders.length ? `
          <div class="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>${orderRows}</tbody>
            </table>
          </div>` : `
          <div class="empty">
            <p class="muted">No orders placed yet. When a customer checks out, the live order will appear here.</p>
          </div>`}
      </section>

      <aside class="panel">
        <h2 style="margin-bottom:14px">Sales by Category</h2>
        ${Object.keys(byCat).length ? Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `
          <div class="line" style="padding-bottom:2px">
            <span>${UI.esc(c)}</span>
            <b>${money(v)}</b>
          </div>
          <div class="bar" style="margin-bottom:12px">
            <i style="width:${Math.round(v / max * 100)}%"></i>
          </div>`).join("") : `
          <p class="muted">No category sales data yet.</p>`}
      </aside>
    </div>`;

  // Status change handler
  root.querySelectorAll(".status-sel").forEach(sel => {
    sel.addEventListener("change", async (e) => {
      const orderId = e.target.dataset.orderId;
      const newStatus = e.target.value;
      try {
        const res = await fetch(`/api/admin/orders/${orderId}/status`, {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ status: newStatus })
        });
        if (res.ok) {
          UI.toast("Order status updated ✦");
        }
      } catch (err) {
        console.warn("Status update error:", err);
      }
    });
  });
})();
