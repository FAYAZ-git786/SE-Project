(function () {
  const form = document.getElementById("regForm"), msg = document.getElementById("msg"),
    pw = document.getElementById("password"), cf = document.getElementById("confirm"),
    bar = document.getElementById("bar"), toggle = document.getElementById("toggle");

  const score = v => [v.length >= 6, v.length >= 10, /\d/.test(v), /[A-Z]/.test(v) && /[a-z]/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
  pw.addEventListener("input", () => {
    const s = score(pw.value);
    bar.style.width = s * 20 + "%";
    bar.style.background = s <= 2 ? "var(--error)" : s <= 3 ? "var(--warning)" : "var(--success)";
  });
  toggle.addEventListener("click", () => {
    const show = pw.type === "password";
    pw.type = cf.type = show ? "text" : "password"; toggle.textContent = show ? "Hide" : "Show";
  });

  const fail = t => { msg.textContent = t; msg.className = "alert err"; msg.hidden = false; };

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (pw.value.length < 6 || !/\d/.test(pw.value)) return fail("Password needs 6+ characters and at least one number.");
    if (pw.value !== cf.value) return fail("Passwords do not match.");
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const r = await Auth.register(document.getElementById("name").value, document.getElementById("email").value, pw.value);
      if (!r.ok) return fail(r.error);
      msg.textContent = "Account created — welcome to AuraFit ✦"; msg.className = "alert ok"; msg.hidden = false;
      const redirect = new URLSearchParams(location.search).get("redirect");
      setTimeout(() => location.href = redirect || "index.html", 700);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
})();
