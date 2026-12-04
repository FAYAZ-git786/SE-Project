(function () {
  const s = Auth.current();
  document.getElementById("cta").innerHTML =
    `<a class="btn" href="shop.html">Shop the collection ↗</a>` +
    (s ? `<a class="btn secondary" href="stylist.html">Try the AI Stylist</a>` : `<a class="btn secondary" href="register.html">Create account</a>`);

  const pick = (id, i) => byId(id) || PRODUCTS[i % PRODUCTS.length];
  const [a, b, c] = [pick("p2", 1), pick("p203", 60), pick("p31", 30)];
  document.getElementById("stage").innerHTML =
    `<div class="sc a"><img src="${imgSrc(a.image)}" data-fb="${a.fallback}" alt="${UI.esc(a.name)}"></div>
     <div class="sc b"><img src="${imgSrc(b.image)}" data-fb="${b.fallback}" alt="${UI.esc(b.name)}"></div>
     <div class="sc c"><img src="${imgSrc(c.image)}" data-fb="${c.fallback}" alt="${UI.esc(c.name)}"></div>
     <span class="chip-float x">✦ ${PRODUCTS.length} curated finds</span><span class="chip-float y">Free delivery over Rs 15,000</span>`;

  document.getElementById("cats").innerHTML = CATS.map(c => {
    const n = PRODUCTS.filter(p => p.cat === c.name).length;
    return `<a class="cat" href="${c.file}"><img loading="lazy" src="${IMG(c.cover)}" alt="${c.name}"><div><b>${c.icon} ${c.name}</b><span>${n} pieces</span></div></a>`;
  }).join("");

  document.getElementById("featured").innerHTML = PRODUCTS.filter(p => p.featured).slice(0, 8).map(UI.card).join("");

  document.getElementById("features").innerHTML = [
    ["01", "AI Stylist", "Pick a vibe and a budget — get an edit built for you.", "stylist.html", "Build my edit ↗"],
    ["02", "Search by photo", "Drop in an inspiration photo and explore similar finds.", "image-search.html", "Try it ↗"],
    ["03", "Simple cart & checkout", "Save your cart, place an order, track it in one place.", "cart.html", "Open my cart ↗"]
  ].map(([n, t, p, h, l]) => `<article class="feature"><div class="n">${n}</div><h3>${t}</h3><p>${p}</p><a href="${h}">${l}</a></article>`).join("");
})();
