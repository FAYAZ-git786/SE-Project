// AuraFit Admin Dashboard — Live Server & SQLite Database Connected
(async function () {
  const root = document.getElementById("adminContent");
  if (!root) return;

  const apiBase = typeof API_BASE !== 'undefined' ? API_BASE : '/api';

  function getHeaders() {
    return {
      'Authorization': 'Bearer ' + Auth.token(),
      'x-admin-email': 'admin@aurafit.com',
      'Content-Type': 'application/json'
    };
  }

  function renderLoginPrompt() {
    root.innerHTML = `
      <div class="empty panel" style="max-width:440px;margin:40px auto;text-align:center;padding:32px 24px">
        <img src="assets/logo-icon.png" alt="AuraFit logo" width="48" height="48" style="height:48px;width:auto;margin:0 auto 14px;border-radius:12px;object-fit:contain">
        <h2 style="margin-bottom:8px">Admin Portal</h2>
        <p class="muted" style="margin-bottom:20px">Sign in with an admin account to view live store metrics, customer registrations, and orders.</p>
        <form id="adminQuickLogin" style="display:flex;flex-direction:column;gap:12px;text-align:left">
          <label style="font-size:13px;color:var(--text-muted)">Admin Email</label>
          <input id="admEmail" type="email" value="admin@aurafit.com" required />
          <label style="font-size:13px;color:var(--text-muted)">Password</label>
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

  // Sync any previous localStorage users/orders into the live SQLite database once
  async function syncLocalToDb() {
    const localUsers = Store.get("af_users", []);
    const localOrders = Store.get("af_orders", []);
    if ((localUsers && localUsers.length) || (localOrders && localOrders.length)) {
      try {
        await fetch(apiBase + '/admin/sync-local', {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ users: localUsers, orders: localOrders })
        });
      } catch (e) {
        console.warn("Local sync notice:", e.message);
      }
    }
  }

  await syncLocalToDb();

  let state = {
    stats: null,
    orders: [],
    users: [],
    userFilter: '',
    orderStatusFilter: 'all',
    lastSyncTime: new Date()
  };

  async function loadData() {
    try {
      const [resStats, resOrders, resUsers] = await Promise.all([
        fetch(apiBase + '/admin/stats', { headers: getHeaders() }).then(r => r.ok ? r.json() : null),
        fetch(apiBase + '/admin/orders', { headers: getHeaders() }).then(r => r.ok ? r.json() : []),
        fetch(apiBase + '/admin/users', { headers: getHeaders() }).then(r => r.ok ? r.json() : [])
      ]);
      state.stats = resStats;
      state.orders = Array.isArray(resOrders) ? resOrders : [];
      state.users = Array.isArray(resUsers) ? resUsers : [];
      state.lastSyncTime = new Date();
    } catch (err) {
      console.warn("Admin data load error:", err);
    }
  }

  function render() {
    const stats = state.stats || {};
    const totalUsers = stats.users !== undefined ? stats.users : state.users.length;
    const totalRevenue = stats.revenue !== undefined ? stats.revenue : state.orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const totalOrders = stats.orders !== undefined ? stats.orders : state.orders.length;
    const totalProducts = stats.products !== undefined ? stats.products : (typeof PRODUCTS !== 'undefined' ? PRODUCTS.length : 160);

    const pendingOrdersCount = stats.pendingOrders !== undefined
      ? stats.pendingOrders
      : state.orders.filter(o => (o.status || '').toLowerCase() === 'pending').length;

    // Filter users
    const filteredUsers = state.users.filter(u => {
      if (!state.userFilter) return true;
      const q = state.userFilter.toLowerCase();
      return (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q);
    });

    // Filter orders
    const filteredOrders = state.orders.filter(o => {
      if (state.orderStatusFilter === 'all') return true;
      return (o.status || '').toLowerCase() === state.orderStatusFilter.toLowerCase();
    });

    // Sales by Category calculation
    const byCat = {};
    state.orders.forEach(o => {
      if ((o.status || '').toLowerCase() === 'cancelled') return;
      (o.items || []).forEach(it => {
        const catName = it.cat || it.category || 'General';
        byCat[catName] = (byCat[catName] || 0) + (Number(it.price) || 0) * (Number(it.quantity || it.qty) || 1);
      });
    });
    const maxCat = Math.max(1, ...Object.values(byCat));

    // Users Table Rows
    const userRows = filteredUsers.map(u => {
      const userId = '#' + u.id;
      const roleTag = u.role === 'admin'
        ? `<span style="background:var(--primary-soft);color:var(--primary-light);border:1px solid var(--border-accent);padding:3px 9px;border-radius:6px;font-size:11px;font-weight:700">Admin</span>`
        : `<span style="background:var(--surface-tint);color:var(--text-muted);padding:3px 9px;border-radius:6px;font-size:11px">Customer</span>`;
      const dateStr = u.created_at ? new Date(u.created_at).toLocaleString() : 'Recent';
      const orderCount = u.orders_count || 0;
      const spent = u.total_spent ? money(u.total_spent) : 'Rs 0';

      return `
        <tr>
          <td><b style="color:var(--primary-light)">${UI.esc(userId)}</b></td>
          <td><b>${UI.esc(u.name || 'User')}</b></td>
          <td>${UI.esc(u.email)}</td>
          <td>${roleTag}</td>
          <td>${orderCount} order${orderCount === 1 ? '' : 's'} (${spent})</td>
          <td><small class="muted">${dateStr}</small></td>
        </tr>`;
    }).join("");

    // Orders Table Rows
    const orderRows = filteredOrders.map(o => {
      const orderCode = 'AF' + String(o.id).padStart(5, '0');
      const customerName = o.full_name || 'Customer';
      const customerEmail = o.email || '';
      const phone = o.phone ? ` · ${o.phone}` : '';
      const dest = `${o.city ? o.city + ' — ' : ''}${o.address || ''}`;
      const items = (o.items || []).map(it => `${UI.esc(it.name || 'Product')} × ${it.quantity || it.qty || 1}`).join(', ') || 'No items';
      const totalAmount = Number(o.total) || 0;
      const currentStatus = (o.status || 'pending').toLowerCase();
      const dateStr = o.created_at ? new Date(o.created_at).toLocaleString() : 'Recent';

      return `
        <tr>
          <td><b style="color:var(--primary-light)">${UI.esc(orderCode)}</b></td>
          <td>
            <div><b>${UI.esc(customerName)}</b></div>
            <small class="muted">${UI.esc(customerEmail)}${UI.esc(phone)}</small>
          </td>
          <td><small>${UI.esc(dest)}</small></td>
          <td style="max-width:200px;font-size:13px" class="muted">${items}</td>
          <td><b>${money(totalAmount)}</b></td>
          <td><small class="muted" style="text-transform:uppercase">${UI.esc(o.payment_method || 'cod')}</small></td>
          <td>
            <select class="status-sel" data-order-id="${o.id}" style="padding:6px 10px;font-size:12px;width:auto;border-radius:8px;background:var(--bg);color:var(--text);border:1px solid var(--border)">
              <option value="pending" ${currentStatus === 'pending' ? 'selected' : ''}>⏳ Pending</option>
              <option value="confirmed" ${currentStatus === 'confirmed' ? 'selected' : ''}>✓ Confirmed</option>
              <option value="shipped" ${currentStatus === 'shipped' ? 'selected' : ''}>🚚 Shipped</option>
              <option value="delivered" ${currentStatus === 'delivered' ? 'selected' : ''}>★ Delivered</option>
              <option value="cancelled" ${currentStatus === 'cancelled' ? 'selected' : ''}>✕ Cancelled</option>
            </select>
          </td>
        </tr>`;
    }).join("");

    const timeStr = state.lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    root.innerHTML = `
      <!-- Live Status & Controls Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;flex-wrap:wrap;gap:14px">
        <div style="display:flex;align-items:center;gap:10px">
          <img src="assets/logo-icon.png" alt="AuraFit logo" width="28" height="28" style="height:28px;width:auto;border-radius:7px;object-fit:contain">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--success);box-shadow:0 0 10px var(--success)"></span>
          <span style="font-size:14px;font-weight:600;color:var(--success-text)">Live Database Connected (SQLite)</span>
          <span class="muted" style="font-size:13px">· Last updated: ${timeStr}</span>
        </div>
        <button id="refreshBtn" class="btn small secondary" type="button" style="display:inline-flex;align-items:center;gap:6px">
          <span>🔄</span> Refresh Live Data
        </button>
      </div>

      <!-- 4 Main Live Stats Cards -->
      <div class="stats" style="margin-bottom:28px">
        <div class="stat" style="border:1px solid var(--border-accent)">
          <span>Live Registered Users</span>
          <b style="color:var(--primary-light)">${totalUsers}</b>
          <small class="muted" style="margin-top:4px">${stats.customers !== undefined ? stats.customers : totalUsers} customers registered</small>
        </div>
        <div class="stat" style="border:1px solid var(--success-border)">
          <span>Total Sales Revenue</span>
          <b style="color:var(--success-text)">${money(totalRevenue)}</b>
          <small class="muted" style="margin-top:4px">From confirmed customer orders</small>
        </div>
        <div class="stat">
          <span>Total Store Orders</span>
          <b>${totalOrders}</b>
          <small class="muted" style="margin-top:4px">${pendingOrdersCount} order${pendingOrdersCount === 1 ? '' : 's'} pending review</small>
        </div>
        <div class="stat">
          <span>Catalog Products</span>
          <b>${totalProducts}</b>
          <small class="muted" style="margin-top:4px">Active products in database</small>
        </div>
      </div>

      <!-- Live Registered Accounts Section -->
      <section class="panel" style="margin-bottom:28px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:12px">
          <div>
            <h2>Registered Customer Accounts (${state.users.length})</h2>
            <p class="muted" style="font-size:13px;margin:0">Live database of every customer who created an account or registered on AuraFit.</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:100%">
            <input id="userSearchInput" type="search" placeholder="Search by name or email..." value="${UI.esc(state.userFilter)}"
              style="padding:8px 14px;border-radius:10px;font-size:13px;width:min(240px,100%);background:var(--bg);border:1px solid var(--border);color:var(--text)" />
            <span class="pill" style="font-size:12px">${filteredUsers.length} shown</span>
          </div>
        </div>
        ${filteredUsers.length ? `
          <div class="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Customer Name</th>
                  <th>Email Address</th>
                  <th>Role</th>
                  <th>Order History</th>
                  <th>Registration Date</th>
                </tr>
              </thead>
              <tbody>${userRows}</tbody>
            </table>
          </div>` : `
          <div class="empty">
            <p class="muted">${state.userFilter ? 'No users matching your search.' : 'No customer accounts registered yet. As customers register on the website, they appear here live.'}</p>
          </div>`}
      </section>

      <!-- Live Orders & Category Sales Section -->
      <div class="cols admin-cols">
        <section class="panel">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
            <div>
              <h2>Live Store Orders (${state.orders.length})</h2>
              <p class="muted" style="font-size:13px;margin:0">Orders placed by customers on website.</p>
            </div>
            <div id="orderFilterPills" style="display:inline-flex;gap:6px;flex-wrap:wrap">
              ${['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].map(st => `
                <button type="button" class="pill ${state.orderStatusFilter === st ? 'act' : ''}" data-status="${st}" style="font-size:11px;padding:4px 10px;text-transform:capitalize">
                  ${st}
                </button>`).join("")}
            </div>
          </div>
          ${filteredOrders.length ? `
            <div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Customer</th>
                    <th>Delivery City</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Method</th>
                    <th>Update Status</th>
                  </tr>
                </thead>
                <tbody>${orderRows}</tbody>
              </table>
            </div>` : `
            <div class="empty">
              <p class="muted">No orders matching the selected filter.</p>
            </div>`}
        </section>

        <!-- Category Sales Breakdown -->
        <aside class="panel">
          <h2 style="margin-bottom:14px">Sales by Category</h2>
          ${Object.keys(byCat).length ? Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `
            <div class="line" style="padding-bottom:2px">
              <span style="text-transform:capitalize">${UI.esc(c)}</span>
              <b>${money(v)}</b>
            </div>
            <div class="bar" style="margin-bottom:12px">
              <i style="width:${Math.round(v / maxCat * 100)}%;background:var(--grad-hero)"></i>
            </div>`).join("") : `
            <div class="empty" style="padding:20px 0">
              <p class="muted">No category sales recorded yet. Once orders are placed, live breakdown appears here.</p>
            </div>`}
        </aside>
      </div>`;

    bindEvents();
  }

  function bindEvents() {
    const refreshBtn = document.getElementById("refreshBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = "<span>⏳</span> Updating...";
        await loadData();
        render();
        UI.toast("Live data refreshed ✦");
      });
    }

    const searchInput = document.getElementById("userSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.userFilter = e.target.value.trim();
        render();
        const reInput = document.getElementById("userSearchInput");
        if (reInput) {
          reInput.focus();
          reInput.setSelectionRange(reInput.value.length, reInput.value.length);
        }
      });
    }

    const orderFilterPills = document.getElementById("orderFilterPills");
    if (orderFilterPills) {
      orderFilterPills.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-status]");
        if (!btn) return;
        state.orderStatusFilter = btn.dataset.status;
        render();
      });
    }

    // Status change listener
    root.querySelectorAll(".status-sel").forEach(sel => {
      sel.addEventListener("change", async (e) => {
        const orderId = e.target.dataset.orderId;
        const newStatus = e.target.value;
        try {
          const res = await fetch(`${apiBase}/admin/orders/${orderId}/status`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify({ status: newStatus })
          });
          if (res.ok) {
            UI.toast(`Order #AF${String(orderId).padStart(5, '0')} status updated to ${newStatus} ✦`);
            await loadData();
            render();
          } else {
            UI.toast("Status update failed");
          }
        } catch (err) {
          console.warn("Status update error:", err);
          UI.toast("Connection error during status update");
        }
      });
    });
  }

  root.innerHTML = `<div class="empty"><p class="muted">Connecting to live store database...</p></div>`;
  await loadData();
  render();

  // Background auto-refresh every 12 seconds so dashboard remains live
  setInterval(async () => {
    // Only refresh if user is not actively typing in the search box
    const searchInput = document.getElementById("userSearchInput");
    if (searchInput && document.activeElement === searchInput) return;
    await loadData();
    render();
  }, 12000);
})();
