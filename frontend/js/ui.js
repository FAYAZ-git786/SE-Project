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
        <a class="brand" href="${BASE}index.html"><img class="logo" src="${BASE}assets/logo-icon.png" alt="" width="40" height="40"><span>Aura<em>Fit</em></span></a>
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
      </div>`;
    UI.badge();
  },

  badge() {
    const b = document.getElementById("cartBadge");
    if (b) b.textContent = Cart.count();
  },

  footer() {
    const el = document.getElementById("site-footer");
    if (!el) return;
    el.innerHTML = `<div class="wrap"><div class="fgrid">
      <div><a href="${BASE}index.html" aria-label="AuraFit home"><img class="flogo" src="${BASE}assets/logo.png" alt="AuraFit Online Shopping" width="150" height="150"></a><p>Thoughtful essentials and little luxuries for your everyday style.</p></div>
      <div><h4>Shop</h4><a href="${BASE}shop.html">All products</a>${CATS.map(c => `<a href="${BASE}${c.file}">${c.name}</a>`).join("")}</div>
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
if (!window.AuraAI) {
  document.body.appendChild(Object.assign(document.createElement('script'), { src: BASE + 'ai-client.js' }));
}