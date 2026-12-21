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
