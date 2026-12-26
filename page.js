if (window.PSRP) PSRP.mountAccountChip(document.getElementById("account"));
(async function () {
  if (!window.PSRP || !PSRP.client) return;
  var C = { all: ["PSRP", "#e8b85a"], lapd: ["LAPD", "#4a86ff"], lafd: ["LAFD", "#ff4b3a"], ems: ["EMS", "#2fd0a6"] };
  var r = await PSRP.client.from("announcements").select("id, department, category, title, summary, body, created_at, pinned").eq("department", "all").order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(3);
  if (r.error || !r.data.length) return;
  var box = document.getElementById("latest");
  r.data.forEach(function (a) {
    var c = C[a.department] || C.all, d = new Date(a.created_at);
    var card = PSRP.el("a", { class: "lcard", href: "/news/#n" + a.id, style: "--c:" + c[1] });
    var m = PSRP.el("span", { class: "m" });
    m.appendChild(PSRP.el("b", null, c[0])); m.appendChild(PSRP.el("span", null, a.category));
    m.appendChild(PSRP.el("span", null, d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate()));
    if (a.pinned) m.appendChild(PSRP.el("span", null, "📌 置頂"));
    card.appendChild(m); card.appendChild(PSRP.el("h3", null, a.title));
    card.appendChild(PSRP.el("p", null, a.summary || a.body.replace(/[#>*_`|\-]/g, " ").replace(/\s+/g, " ").slice(0, 120)));
    box.appendChild(card);
  });
  document.getElementById("news").hidden = false;
})();
/* 首頁右側：綁定 Discord */
(async function () {
  var card = document.getElementById("hp-dc"), act = document.getElementById("hp-dc-act");
  var t = document.getElementById("hp-dc-t"), sub = document.getElementById("hp-dc-s");
  if (!window.PSRP || !PSRP.client) { card.hidden = true; return; }
  var me = await PSRP.profile();
  if (!me) {
    act.appendChild(PSRP.el("a", { class: "dc-btn", href: "/apply/?next=" + encodeURIComponent("/#discord") }, "登入後綁定"));
    return;
  }
  if (me.discord_id) {
    card.classList.add("ok");
    t.textContent = "✓ 已綁定 Discord";
    sub.textContent = (me.discord ? me.discord + " · " : "") + "審核結果與工單回覆會由 Bot 私訊你。";
    return;
  }
  var b = PSRP.el("button", { type: "button", class: "dc-btn" }, "綁定我的 Discord");
  b.addEventListener("click", async function () {
    b.disabled = true; b.textContent = "前往 Discord…";
    var r = await PSRP.client.auth.linkIdentity({ provider: "discord", options: { redirectTo: location.origin + "/#discord" } });
    if (r.error) { b.disabled = false; b.textContent = "綁定我的 Discord"; alert("綁定失敗：" + PSRP.errText(r.error)); }
  });
  act.appendChild(b);
  if (location.hash === "#discord") card.scrollIntoView({ block: "center" });
})();
/* 首頁右側：最新公告與論壇文章 */
(async function () {
  var box = document.getElementById("hp-feed");
  if (!window.PSRP || !PSRP.client) { box.innerHTML = '<li class="muted">暫時無法讀取。</li>'; return; }
  function ago(d) { var s = (Date.now() - new Date(d).getTime()) / 1000; if (s < 3600) return Math.max(1, Math.floor(s / 60)) + " 分鐘前"; if (s < 86400) return Math.floor(s / 3600) + " 小時前"; if (s < 86400 * 30) return Math.floor(s / 86400) + " 天前"; var x = new Date(d); return x.getFullYear() + "/" + (x.getMonth() + 1) + "/" + x.getDate(); }
  var r = await Promise.all([
    PSRP.client.from("announcements").select("id, title, created_at").eq("department", "all").order("created_at", { ascending: false }).limit(3),
    PSRP.client.from("forum_threads").select("id, title, last_post_at, reply_count").eq("deleted", false).order("last_post_at", { ascending: false }).limit(5)
  ]);
  var items = [];
  (r[0].data || []).forEach(function (a) { items.push({ t: "n", label: "公告", title: a.title, at: a.created_at, href: "/news/#n" + a.id }); });
  (r[1].data || []).forEach(function (f) { items.push({ t: "f", label: "論壇", title: f.title, at: f.last_post_at, href: "/forums/#t/" + f.id + "/last", extra: f.reply_count ? f.reply_count + " 則回覆" : "" }); });
  items.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  box.innerHTML = "";
  if (!items.length) { box.innerHTML = '<li class="muted">還沒有新動態，來<a href="/forums/" style="color:var(--sun);display:inline;padding:0">論壇</a>發第一篇文章吧！</li>'; return; }
  items.slice(0, 5).forEach(function (it) {
    var li = PSRP.el("li"), a = PSRP.el("a", { href: it.href });
    a.appendChild(PSRP.el("span", { class: "tg " + it.t }, it.label));
    a.appendChild(PSRP.el("b", null, it.title));
    a.appendChild(PSRP.el("small", null, ago(it.at) + (it.extra ? " · " + it.extra : "")));
    li.appendChild(a); box.appendChild(li);
  });
})();
(function () {
  var b = document.getElementById("menu"), l = document.getElementById("links");
  b.addEventListener("click", function () { var o = l.classList.toggle("open"); b.setAttribute("aria-expanded", String(o)); });
  l.addEventListener("click", function (e) { if (e.target.closest("a")) { l.classList.remove("open"); b.setAttribute("aria-expanded", "false"); } });
})();
