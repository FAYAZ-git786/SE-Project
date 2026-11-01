/* Rule-based stylist: vibe -> categories, budget -> max price */
(function () {
  const form = document.getElementById("styleForm"), out = document.getElementById("styleResult");
  const VIBES = {
    all: { label: "a bit of everything", cats: CATS.map(c => c.name) },
    minimal: { label: "minimal & everyday", cats: ["Clothing", "Shoes", "Home", "Accessories"] },
    tech: { label: "tech & gadgets", cats: ["Electronics"] },
    glow: { label: "beauty & finishing touches", cats: ["Beauty", "Jewelry", "Accessories"] }
  };

  form.addEventListener("submit", e => {
    e.preventDefault();
    const vibe = VIBES[document.getElementById("vibe").value] || VIBES.all;
    const budget = Number(document.getElementById("budget").value);
    if (!(budget > 0)) { UI.toast("Enter a budget above Rs 0"); return; }

    const pool = PRODUCTS.filter(p => vibe.cats.includes(p.cat) && p.price <= budget)
      .sort((a, b) => Number(b.featured) - Number(a.featured) || b.price - a.price);

    // spread across categories so the edit feels varied
    const picks = [], seen = {};
    pool.forEach(p => { if ((seen[p.cat] = (seen[p.cat] || 0) + 1) <= 3 && picks.length < 8) picks.push(p); });

    out.hidden = false;
    out.innerHTML = picks.length
      ? `<div class="sectionhead"><div><span class="eyebrow">Your edit</span><h2>${picks.length} picks for ${vibe.label}</h2><p>Everything here is ${money(budget)} or less.</p></div></div><div class="grid">${picks.map(UI.card).join("")}</div>`
      : `<div class="empty"><h2>No matches yet</h2><p>Nothing fits ${vibe.label} under ${money(budget)}. Try raising your budget a little.</p></div>`;
    out.scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();
