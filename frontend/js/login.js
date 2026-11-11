(function () {
  const form = document.getElementById("loginForm"), msg = document.getElementById("msg"),
    pw = document.getElementById("password"), toggle = document.getElementById("toggle");

  toggle.addEventListener("click", () => {
    const show = pw.type === "password";
    pw.type = show ? "text" : "password"; toggle.textContent = show ? "Hide" : "Show";
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      const r = await Auth.login(document.getElementById("email").value, pw.value);
      if (!r.ok) { msg.textContent = r.error; msg.className = "alert err"; msg.hidden = false; return; }
      msg.textContent = "Welcome back ✦"; msg.className = "alert ok"; msg.hidden = false;
      const redirect = new URLSearchParams(location.search).get("redirect");
      setTimeout(() => location.href = redirect || (r.admin ? "admin.html" : "index.html"), 500);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
})();
