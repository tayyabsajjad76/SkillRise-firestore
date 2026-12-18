"use strict";
// Click the sidebar avatar to upload a profile photo
(() => {
  const el = document.getElementById("sbAvatar");
  if (!el) return;

  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  el.style.cursor = "pointer";
  el.title = "Change photo";
  el.addEventListener("click", () => input.click());

  function show(url) {
    if (!url) return;
    el.style.background = `url("${encodeURI(url)}") center / cover`;
    el.style.color = "transparent";
    const user = JSON.parse(localStorage.getItem("sr_current_user") || "null");
    if (user) localStorage.setItem("sr_current_user", JSON.stringify({ ...user, avatarUrl: url }));
  }

  input.addEventListener("change", () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return alert("Image must be under 2 MB");

    const reader = new FileReader();
    reader.onload = async () => {
      el.style.opacity = "0.5";
      try {
        const res = await apiFetch(`${API}/api/avatar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: reader.result })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message);
        show(data.avatarUrl);
      } catch (err) {
        alert("Upload failed: " + err.message);
      } finally {
        el.style.opacity = "";
        input.value = "";
      }
    };
    reader.readAsDataURL(file);
  });

  apiFetch(`${API}/api/getProfile`)
    .then(res => res.json())
    .then(data => show(data.avatarUrl))
    .catch(() => {});
})();