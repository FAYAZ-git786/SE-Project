/* Simple text + category search over the demo catalog */
const Search = {
  query(text) {
    const words = String(text || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return PRODUCTS.slice();
    return PRODUCTS.filter(p => {
      const hay = (p.name + " " + p.cat).toLowerCase();
      return words.every(w => hay.includes(w));
    });
  },
  param(name) { return new URLSearchParams(location.search).get(name) || ""; }
};
