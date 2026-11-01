/* Preview only — no AI recognition. Suggestions are a stable pick seeded by the file. */
(function () {
  const drop = document.getElementById("drop"), input = document.getElementById("photo"),
    preview = document.getElementById("preview"), results = document.getElementById("results");

  function seedFrom(file) {
    let h = 0; const s = file.name + file.size;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }

  function handle(file) {
    if (!file || !file.type.startsWith("image/")) { UI.toast("Please choose an image file"); return; }
    if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
    const url = URL.createObjectURL(file);
    preview.dataset.url = url; preview.src = url; preview.hidden = false;

    const start = seedFrom(file) % PRODUCTS.length;
    const picks = Array.from({ length: 8 }, (_, i) => PRODUCTS[(start + i * 9) % PRODUCTS.length]);
    results.hidden = false;
    results.innerHTML = `<div class="sectionhead"><div><span class="eyebrow">Inspired by your photo</span><h2>You might like</h2></div></div><div class="grid">${picks.map(UI.card).join("")}</div>`;
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  input.addEventListener("change", () => handle(input.files[0]));
  ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => handle(e.dataTransfer.files[0]));
})();
