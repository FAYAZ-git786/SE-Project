/* Builds PRODUCTS, the list used by the home page, shop, cart, stylist and photo search.

   Where the data comes from (per category):
   1. The category page itself (electronics.html ...). Whenever you open one of those pages it saves what
      it reads from its own <article> blocks into this browser (localStorage), so your edits show up
      everywhere on this computer straight away.
   2. js/products.js, a snapshot made by update-products.html / build-products.js. This is what
      visitors see once the site is on a host, so refresh it before you upload.
   The newer of the two wins. */
function decorate(p) {
  const c = CATS.find(c => c.name === p.cat) || CATS[0];
  return { ...p, url: c.file + "#" + p.id, fallback: "assets/products/" + p.id + ".svg" };
}

let PRODUCTS = [];

function buildCatalog() {
  const out = [];
  CATS.forEach(c => {
    const saved = Store.get("af_cat_" + c.name, null);
    const useSaved = saved && Array.isArray(saved.products) && saved.savedAt > SNAPSHOT_BUILT;
    (useSaved ? saved.products : SNAPSHOT.filter(p => p.cat === c.name)).forEach(p => out.push(decorate(p)));
  });
  PRODUCTS = out;
}

buildCatalog();
