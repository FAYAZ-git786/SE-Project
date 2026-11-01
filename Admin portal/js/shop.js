(function () {
  const grid = document.getElementById("grid"), chips = document.getElementById("chips"),
    sort = document.getElementById("sort"), sub = document.getElementById("sub");
  const state = { cat: Search.param("cat"), q: Search.param("q"), sort: "featured" };
  if (state.cat && !CATS.some(c => c.name === state.cat)) state.cat = "";

  function draw() {
    chips.innerHTML = ["All", ...CATS.map(c => c.name)].map(n => {
      const on = (n === "All" && !state.cat) || n === state.cat;
      return `<button class="chip ${on ? "on" : ""}" data-cat="${n === "All" ? "" : n}" type="button">${n}</button>`;
    }).join("");

    let list = Search.query(state.q).filter(p => !state.cat || p.cat === state.cat);
    if (state.sort === "low") list.sort((a, b) => a.price - b.price);
    else if (state.sort === "high") list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Number(b.featured) - Number(a.featured));

    sub.textContent = `${list.length} product${list.length === 1 ? "" : "s"}` +
      (state.cat ? ` in ${state.cat}` : "") + (state.q ? ` for “${state.q}”` : "");
    grid.innerHTML = list.length ? list.map(UI.card).join("")
      : `<div class="empty" style="grid-column:1/-1"><h2>Nothing found</h2><p>Try a different word or browse every category.</p><a class="btn" href="shop.html">See all products</a></div>`;
  }

  chips.addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    state.cat = b.dataset.cat; draw();
  });
  sort.addEventListener("change", () => { state.sort = sort.value; draw(); });
  draw();
})();
