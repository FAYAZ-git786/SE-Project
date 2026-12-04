/* Category page (electronics.html, clothing.html ...).
   The products are the <article class="product"> blocks inside <section id="products">: this script reads
   them, saves them for the rest of the site, and draws the product cards. */
(function () {
  const section = document.getElementById("products");
  const nav = document.getElementById("catnav");
  const cat = CATS.find(c => c.name === document.body.dataset.category) || CATS[0];

  const clean = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.]/g, "")); return isFinite(n) ? n : NaN; };

  /* 1. read the articles (keep this logic identical to build-products.js) */
  const articles = [...section.querySelectorAll("article.product")];
  const items = [], errors = [], seen = {};
  const otherIds = new Set(PRODUCTS.filter(p => p.cat !== cat.name).map(p => p.id));

  articles.forEach((a, i) => {
    const id = clean(a.id);
    const label = "Product " + (i + 1) + (id ? ' (id "' + id + '")' : "");
    const img = a.querySelector("img"), h3 = a.querySelector("h3"), desc = a.querySelector("p");
    const name = clean(h3 && h3.textContent), image = clean(img && img.getAttribute("src"));
    const price = num(a.dataset.price), old = num(a.dataset.oldPrice);
    const problems = [];
    if (!id) problems.push('it has no id="..."');
    else if (seen[id]) problems.push("this id is already used by another product on this page");
    else if (otherIds.has(id)) problems.push("this id is already used in another category");
    if (!name) problems.push("it has no <h3> name");
    if (!image) problems.push('it has no <img src="..."> image');
    if (!isFinite(price)) problems.push("data-price must be a number, e.g. data-price=\"15000\"");
    if (problems.length) { errors.push(label + ": " + problems.join("; ") + "."); return; }
    seen[id] = 1;
    items.push({
      id, cat: cat.name, name, price, oldPrice: isFinite(old) && old > price ? old : 0,
      image, desc: clean(desc && desc.textContent),
      featured: a.dataset.featured === "true", inStock: a.dataset.inStock !== "false"
    });
  });

  /* 2. share with the rest of the site (home, shop, cart ...) */
  if (items.length || !errors.length) Store.set("af_cat_" + cat.name, { savedAt: Date.now(), products: items });
  buildCatalog();

  /* 3. layout & sidebar */
  let layout = document.querySelector(".catalog-layout");
  if (!layout && nav && section) {
    layout = document.createElement("div");
    layout.className = "catalog-layout";
    nav.parentNode.insertBefore(layout, nav);

    const sidebarMount = document.createElement("div");
    sidebarMount.id = "sidebar-mount";
    layout.appendChild(sidebarMount);

    const mainWrap = document.createElement("div");
    mainWrap.className = "catalog-main";
    layout.appendChild(mainWrap);

    const mobileMount = document.createElement("div");
    mobileMount.id = "mobile-bar-mount";
    mainWrap.appendChild(mobileMount);

    mainWrap.appendChild(nav);
    mainWrap.appendChild(section);
  }

  UI.sidebar({
    active: cat.name,
    container: document.getElementById("sidebar-mount"),
    mobileContainer: document.getElementById("mobile-bar-mount")
  });

  /* 4. draw category controls and products */
  nav.innerHTML =
    (errors.length ? `<div class="alert err"><b>Please fix this in ${UI.esc(cat.file)}:</b><br>${errors.map(UI.esc).join("<br>")}</div>` : "") +
    `<div class="tools">
      <div class="chips">
        ${CATS.map(c => `<a class="chip ${c.name === cat.name ? "on" : ""}" href="${c.file}"><span class="chip-icon">${c.icon}</span> <span>${c.name}</span></a>`).join("")}
      </div>
      <select id="sort" class="sort" aria-label="Sort products">
        <option value="featured">Featured first</option>
        <option value="low">Price: low to high</option>
        <option value="high">Price: high to low</option>
      </select>
    </div>
    <p id="sub" class="muted"></p>`;

  const sort = document.getElementById("sort"), sub = document.getElementById("sub");
  function draw() {
    const list = PRODUCTS.filter(p => p.cat === cat.name);
    if (sort.value === "low") list.sort((a, b) => a.price - b.price);
    else if (sort.value === "high") list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Number(b.featured) - Number(a.featured));
    sub.textContent = list.length + " product" + (list.length === 1 ? "" : "s") + " in " + cat.name;
    section.innerHTML = list.length
      ? list.map(p => UI.card(p, { link: false, anchor: true })).join("")
      : `<div class="empty" style="grid-column:1/-1"><h2>No products yet</h2><p>Add an &lt;article class="product"&gt; block to ${UI.esc(cat.file)}.</p></div>`;
  }
  sort.addEventListener("change", draw);
  draw();

  /* link from the shop / cart: electronics.html#p3 highlights that product */
  const hit = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (hit) { hit.classList.add("hit"); setTimeout(() => hit.scrollIntoView({ block: "center" }), 150); }
})();
