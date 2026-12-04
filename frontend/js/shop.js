(function () {
  const grid = document.getElementById("grid"), chips = document.getElementById("chips"),
    sort = document.getElementById("sort"), sub = document.getElementById("sub");
  const state = { cat: Search.param("cat") || "", q: Search.param("q") || "", sort: "featured" };
  if (state.cat && !CATS.some(c => c.name === state.cat)) state.cat = "";

  function updateCategory(newCat) {
    state.cat = newCat || "";
    try {
      const url = new URL(location);
      if (state.cat) url.searchParams.set("cat", state.cat);
      else url.searchParams.delete("cat");
      history.replaceState(null, "", url);
    } catch (_) {}
    draw();
  }

  function draw() {
    // 1. Render responsive Category Sidebar & Mobile bar
    UI.sidebar({
      active: state.cat,
      container: document.getElementById("sidebar-mount"),
      mobileContainer: document.getElementById("mobile-bar-mount"),
      onSelect: updateCategory
    });

    // 2. Render quick category chips with icons
    if (chips) {
      chips.innerHTML = [{ name: "All", icon: "🛍️" }, ...CATS].map(c => {
        const isAll = c.name === "All";
        const on = (isAll && !state.cat) || c.name === state.cat;
        const catVal = isAll ? "" : c.name;
        return `<button class="chip ${on ? "on" : ""}" data-cat="${catVal}" type="button"><span class="chip-icon">${c.icon}</span> <span>${c.name}</span></button>`;
      }).join("");
    }

    // 3. Filter products
    let list = Search.query(state.q).filter(p => !state.cat || p.cat === state.cat);
    if (state.sort === "low") list.sort((a, b) => a.price - b.price);
    else if (state.sort === "high") list.sort((a, b) => b.price - a.price);
    else list.sort((a, b) => Number(b.featured) - Number(a.featured));

    // 4. Update count info
    if (sub) {
      sub.textContent = `${list.length} product${list.length === 1 ? "" : "s"}` +
        (state.cat ? ` in ${state.cat}` : "") + (state.q ? ` for “${state.q}”` : "");
    }

    // 5. Render product grid
    if (grid) {
      grid.innerHTML = list.length ? list.map(UI.card).join("")
        : `<div class="empty" style="grid-column:1/-1"><h2>Nothing found</h2><p>Try a different word or browse every category.</p><button class="btn" type="button" id="resetCatBtn">See all products</button></div>`;

      const resetBtn = document.getElementById("resetCatBtn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => updateCategory(""));
      }
    }
  }

  if (chips) {
    chips.addEventListener("click", e => {
      const b = e.target.closest(".chip"); if (!b) return;
      updateCategory(b.dataset.cat);
    });
  }

  if (sort) {
    sort.addEventListener("change", () => { state.sort = sort.value; draw(); });
  }

  window.addEventListener("popstate", () => {
    state.cat = Search.param("cat") || "";
    draw();
  });

  draw();
})();
