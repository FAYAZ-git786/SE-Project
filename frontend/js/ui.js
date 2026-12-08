/* Shared UI: header, footer, product cards, toast.
   BASE is "" on normal pages and "../" on pages inside /products (set via <html data-base="../">). */
const BASE = document.documentElement.dataset.base || "";

const UI = {
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); },

  /* opts.link === false: no links (used on the category page itself); opts.anchor: give the card id="<product id>" */
  card(p, opts) {
    const link = !(opts && opts.link === false), anchor = opts && opts.anchor;
    const href = BASE + p.url, out = p.inStock === false;
    const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const img = `<img loading="lazy" src="${UI.esc(imgSrc(p.image))}" alt="${UI.esc(p.name)}" data-fb="${p.fallback}">
        <span class="tag">${UI.esc(p.cat)}</span>
        ${off ? `<span class="off-tag">-${off}%</span>` : ""}${out ? '<span class="sold">Out of stock</span>' : ""}`;
    return `<article class="card${out ? " out" : ""}"${anchor ? ` id="${UI.esc(p.id)}"` : ""}>
      ${link ? `<a class="cimg" href="${href}" aria-label="${UI.esc(p.name)}">${img}</a>` : `<div class="cimg">${img}</div>`}
      <div class="cbody">
        <h3>${link ? `<a href="${href}">${UI.esc(p.name)}</a>` : UI.esc(p.name)}</h3>
        <div class="prow"><b class="price">${money(p.price)}</b>${p.oldPrice > p.price ? `<s class="was">${money(p.oldPrice)}</s>` : ""}</div>
        <div class="cbtns">${out
        ? '<button class="add" type="button" disabled>Out of stock</button>'
        : `<button class="add" type="button" data-add="${p.id}">Add to cart</button>
          <button class="buy" type="button" data-buy="${p.id}">Buy now</button>`}
        </div>
      </div></article>`;
  },

  toast(msg) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(UI._t); UI._t = setTimeout(() => t.classList.remove("show"), 2200);
  },

  header() {
    const el = document.getElementById("site-header");
    if (!el) return;
    const page = BASE ? "shop.html" : (location.pathname.split("/").pop() || "index.html");
    const s = Auth.current();
    const links = [["index.html", "Home"], ["shop.html", "Shop"], ["stylist.html", "AI Stylist"], ["image-search.html", "Photo Search"]];
    const nav = links.map(([h, t]) => `<a href="${BASE}${h}" class="${page === h ? "on" : ""}">${t}</a>`).join("");
    const acc = s
      ? `<a class="pill acc" href="${BASE}orders.html">Orders</a>${s.admin ? `<a class="pill acc" href="${BASE}admin.html">Admin</a>` : ""}<button class="pill acc" id="logoutBtn" type="button">Hi, ${UI.esc(s.name.split(" ")[0])} · Log out</button>`
      : `<a class="pill acc" href="${BASE}login.html">Log in</a><a class="pill gold acc" href="${BASE}register.html">Join</a>`;
    const dacc = s
      ? `<a class="dl" href="${BASE}orders.html">Orders</a>${s.admin ? `<a class="dl" href="${BASE}admin.html">Admin</a>` : ""}<a class="dl" href="#" id="logoutBtn2">Log out (${UI.esc(s.name.split(" ")[0])})</a>`
      : `<a class="dl" href="${BASE}login.html">Log in</a><a class="dl" href="${BASE}register.html">Create account</a>`;
    el.innerHTML = `<div class="topbar wrap">
        <a class="brand" href="${BASE}index.html"><img class="logo" src="${BASE}assets/logo-icon.png" alt="AuraFit logo" width="40" height="40"><span>Aura<em>Fit</em></span></a>
        <nav class="nav" aria-label="Main">${nav}</nav>
        <div class="actions">
          <form class="hsearch" data-search role="search"><input type="search" placeholder="Search products" aria-label="Search products"><button aria-label="Search">⌕</button></form>
          ${acc}
          <a class="pill" href="${BASE}cart.html" aria-label="Open cart">Cart<span class="badge" id="cartBadge">0</span></a>
          <button class="burger" id="burger" type="button" aria-label="Menu" aria-expanded="false">☰</button>
        </div>
      </div>
      <div class="drawer" id="drawer">
        <form class="dsearch" data-search role="search"><input type="search" placeholder="Search products" aria-label="Search products"><button aria-label="Search">⌕</button></form>
        ${links.map(([h, t]) => `<a class="dl" href="${BASE}${h}">${t}</a>`).join("")}${dacc}
        <div class="drawer-divider"></div>
        <div class="drawer-cat-header"><span>Categories</span></div>
        <div class="drawer-cat-list">
          <a class="drawer-cat-item ${page === 'shop.html' ? 'on' : ''}" href="${BASE}shop.html">
            <span class="drawer-cat-icon">🛍️</span>
            <span>All Products</span>
          </a>
          ${CATS.map(c => `
            <a class="drawer-cat-item ${page === c.file ? 'on' : ''}" href="${BASE}${c.file}">
              <span class="drawer-cat-icon">${c.icon}</span>
              <span>${c.name}</span>
            </a>
          `).join("")}
        </div>
      </div>`;
    UI.badge();
  },

  sidebar(opts = {}) {
    const active = opts.active || "";
    const container = opts.container || document.getElementById("sidebar-mount");
    const mobileContainer = opts.mobileContainer || document.getElementById("mobile-bar-mount");
    if (!container) return;

    const catalog = typeof PRODUCTS !== "undefined" ? PRODUCTS : (window.PRODUCTS || []);
    const getCount = (name) => {
      if (!catalog.length) return 0;
      if (!name || name === "All") return catalog.length;
      return catalog.filter(p => p.cat === name).length;
    };

    const isAll = !active || active === "All";
    const currentCatObj = CATS.find(c => c.name === active);
    const activeIcon = isAll ? "🛍️" : (currentCatObj ? currentCatObj.icon : "✦");
    const activeName = isAll ? "All Products" : (currentCatObj ? currentCatObj.name : active);

    // 1. Mobile toggle bar
    if (mobileContainer) {
      mobileContainer.innerHTML = `
        <div class="mobile-cat-bar">
          <button class="mobile-cat-btn" id="sidebarToggleBtn" type="button" aria-expanded="false" aria-controls="categorySidebar">
            <div class="mobile-cat-left">
              <span class="mobile-cat-icon">${activeIcon}</span>
              <div class="mobile-cat-text">
                <span class="mobile-cat-label">Current Category</span>
                <strong class="mobile-cat-name">${UI.esc(activeName)}</strong>
              </div>
            </div>
            <div class="mobile-cat-action">
              <span>Categories (${CATS.length})</span>
              <span class="mobile-cat-arrow">☰</span>
            </div>
          </button>
        </div>`;
    }

    // 2. Categories List HTML
    const allCount = getCount("All");
    const categoriesHtml = CATS.map(c => {
      const on = c.name === active;
      const count = getCount(c.name);
      return `
        <li>
          <div class="cat-item-wrap">
            <a class="cat-link ${on ? "active" : ""}" 
               href="${BASE}${c.file}" 
               data-cat="${UI.esc(c.name)}" 
               title="${UI.esc(c.name)} — ${UI.esc(c.blurb || "")}">
              <span class="cat-link-left">
                <span class="cat-icon" aria-hidden="true">${c.icon}</span>
                <span class="cat-info">
                  <span class="cat-name">${UI.esc(c.name)}</span>
                  ${c.blurb ? `<span class="cat-blurb">${UI.esc(c.blurb)}</span>` : ""}
                </span>
              </span>
              <span class="cat-badge">${count}</span>
            </a>
            ${opts.onSelect ? `<a class="cat-open-page-btn" href="${BASE}${c.file}" title="Open ${UI.esc(c.name)} page" aria-label="Open ${UI.esc(c.name)} page">↗</a>` : ""}
          </div>
        </li>`;
    }).join("");

    container.innerHTML = `
      <aside class="category-sidebar" id="categorySidebar" aria-label="Product categories">
        <div class="sidebar-header">
          <div class="sidebar-brand-row">
            <span class="sidebar-sparkle">✦</span>
            <div class="sidebar-heading-group">
              <span class="sidebar-kicker">Collection</span>
              <h3 class="sidebar-title">Categories</h3>
            </div>
          </div>
          <button class="sidebar-close-btn" id="sidebarCloseBtn" type="button" aria-label="Close categories sidebar">✕</button>
        </div>

        <div class="sidebar-scroll">
          <div class="sidebar-section">
            <span class="sidebar-section-label">All Collections</span>
            <ul class="cat-list" role="list">
              <li>
                <div class="cat-item-wrap">
                  <a class="cat-link ${isAll ? "active" : ""}" href="${BASE}shop.html" data-cat="" title="View all products">
                    <span class="cat-link-left">
                      <span class="cat-icon" aria-hidden="true">🛍️</span>
                      <span class="cat-info">
                        <span class="cat-name">All Products</span>
                        <span class="cat-blurb">Everyday essentials & luxury</span>
                      </span>
                    </span>
                    <span class="cat-badge">${allCount}</span>
                  </a>
                  ${opts.onSelect ? `<a class="cat-open-page-btn" href="${BASE}shop.html" title="Reset all products" aria-label="All products">↗</a>` : ""}
                </div>
              </li>
            </ul>
          </div>

          <div class="sidebar-section">
            <span class="sidebar-section-label">Categories (${CATS.length})</span>
            <ul class="cat-list" role="list">
              ${categoriesHtml}
            </ul>
          </div>

          <div class="sidebar-footer-card">
            <div class="sidebar-ai-box">
              <div class="sidebar-ai-top">
                <span class="sidebar-ai-icon">✨</span>
                <div class="sidebar-ai-info">
                  <b>AI Stylist</b>
                  <p>Personalized style recommendations</p>
                </div>
              </div>
              <a href="${BASE}stylist.html" class="sidebar-ai-btn">Try Stylist ↗</a>
            </div>
          </div>
        </div>
      </aside>
      <div class="sidebar-backdrop" id="sidebarBackdrop" aria-hidden="true"></div>`;

    // 3. Attach interactive events
    const sidebarEl = document.getElementById("categorySidebar");
    const backdropEl = document.getElementById("sidebarBackdrop");
    const toggleBtn = document.getElementById("sidebarToggleBtn");
    const closeBtn = document.getElementById("sidebarCloseBtn");

    function openMobileSidebar() {
      if (sidebarEl) sidebarEl.classList.add("open");
      if (backdropEl) backdropEl.classList.add("open");
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("sidebar-modal-open");
    }

    function closeMobileSidebar() {
      if (sidebarEl) sidebarEl.classList.remove("open");
      if (backdropEl) backdropEl.classList.remove("open");
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("sidebar-modal-open");
    }

    if (toggleBtn) toggleBtn.onclick = (e) => { e.preventDefault(); openMobileSidebar(); };
    if (closeBtn) closeBtn.onclick = (e) => { e.preventDefault(); closeMobileSidebar(); };
    if (backdropEl) backdropEl.onclick = closeMobileSidebar;

    if (!UI._sidebarEscBound) {
      UI._sidebarEscBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          const s = document.getElementById("categorySidebar");
          if (s && s.classList.contains("open")) {
            closeMobileSidebar();
          }
        }
      });
    }

    // Handle clicks inside sidebar
    if (sidebarEl) {
      sidebarEl.onclick = (e) => {
        const link = e.target.closest(".cat-link");
        if (!link) return;
        if (typeof opts.onSelect === "function" && !e.target.closest(".cat-open-page-btn")) {
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            const chosen = link.dataset.cat || "";
            closeMobileSidebar();
            opts.onSelect(chosen);
          }
        } else {
          closeMobileSidebar();
        }
      };
    }
  },

  badge() {
    const b = document.getElementById("cartBadge");
    if (b) b.textContent = Cart.count();
  },

  footer() {
    const el = document.getElementById("site-footer");
    if (!el) return;
    el.innerHTML = `<div class="wrap"><div class="fgrid">
      <div><a href="${BASE}index.html" aria-label="AuraFit home"><img class="flogo" src="${BASE}assets/logo.png" alt="AuraFit logo" width="150" height="150"></a><p>Thoughtful essentials and little luxuries for your everyday style.</p></div>
      <div><h4>Shop</h4><a href="${BASE}shop.html">🛍️ All products</a>${CATS.map(c => `<a href="${BASE}${c.file}">${c.icon} ${c.name}</a>`).join("")}</div>
      <div><h4>Discover</h4><a href="${BASE}stylist.html">AI Stylist</a><a href="${BASE}image-search.html">Photo Search</a><a href="${BASE}cart.html">Your cart</a></div>
      <div><h4>Account</h4><a href="${BASE}login.html">Log in</a><a href="${BASE}register.html">Register</a><a href="${BASE}orders.html">Orders</a></div>
    </div><div class="copy">© ${new Date().getFullYear()} AuraFit — a frontend demo. No real payments are taken.</div></div>`;
  },

  bind() {
    document.addEventListener("click", e => {
      const buy = e.target.closest("[data-buy]");
      if (buy) {
        Cart.add(buy.dataset.buy);
        location.href = BASE + "checkout.html";
        return;
      }
      const add = e.target.closest("[data-add]");
      if (add) {
        if (Cart.add(add.dataset.add)) UI.toast("Added to your cart ✦");
        else UI.toast("Sorry, this product is not available");
        return;
      }
      if (e.target.closest("#burger")) {
        const d = document.getElementById("drawer"), b = document.getElementById("burger");
        const open = d.classList.toggle("open");
        b.setAttribute("aria-expanded", open); b.textContent = open ? "✕" : "☰";
        return;
      }
      if (e.target.closest("#logoutBtn,#logoutBtn2")) {
        e.preventDefault(); Auth.logout(); location.href = BASE + "index.html";
      }
    });
    document.addEventListener("submit", e => {
      const f = e.target.closest("form[data-search]");
      if (!f) return;
      e.preventDefault();
      const q = f.querySelector("input").value.trim();
      location.href = BASE + "shop.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    });
    document.addEventListener("cart:change", UI.badge);
    // image fallback (capture phase because error does not bubble)
    document.addEventListener("error", e => {
      const i = e.target;
      if (i.tagName === "IMG" && i.dataset.fb && i.src !== i.dataset.fb) i.src = i.dataset.fb;
    }, true);
  }
};

UI.header();
UI.footer();
UI.bind();
if (!window.AuraAI && !document.querySelector('script[src*="ai-client.js"]')) {
  document.body.appendChild(Object.assign(document.createElement('script'), { src: BASE + 'ai-client.js' }));
}