(function () {
  var DEPT = "lafd", ROLE = "fire", CMD = "fire_cmd", BASE = "/fd/", SHORT = "LAFD";
  var el = PSRP.el;
  function tile(href, title, sub, cls) { var a = el(href ? "a" : "div", { class: "tile" + (cls ? " " + cls : ""), href: href || null }); if (!href) a.removeAttribute("href"); a.appendChild(el("b", null, title)); a.appendChild(el("small", null, sub)); return a; }
  function fmt(d) { var x = new Date(d); return x.getFullYear() + "/" + String(x.getMonth() + 1).padStart(2, "0") + "/" + String(x.getDate()).padStart(2, "0"); }
  async function bulletins() {
    var box = document.getElementById("bul");
    var r = await PSRP.client.from("announcements").select("id, title, summary, body, category, ref_no, created_at, visibility, pinned").eq("department", DEPT).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(6);
    box.innerHTML = "";
    if (r.error || !r.data.length) { box.appendChild(el("p", { class: "note" }, r.error ? "公告暫時無法讀取。" : "目前還沒有 " + SHORT + " 公告。")); return; }
    r.data.forEach(function (a) {
      var c = el("a", { class: "bc" + (a.visibility === "internal" ? " int" : ""), href: BASE + "news/#n" + a.id });
      var m = el("div", { class: "m" });
      if (a.pinned) m.appendChild(el("span", null, "📌 置頂"));
      if (a.visibility === "internal") m.appendChild(el("span", { class: "i" }, "🔒 內部"));
      m.appendChild(el("span", null, a.category)); m.appendChild(el("span", null, a.ref_no || "")); m.appendChild(el("span", null, fmt(a.created_at)));
      c.appendChild(m); c.appendChild(el("h3", null, a.title));
      c.appendChild(el("p", null, a.summary || String(a.body || "").replace(/[#>*_`|\-]/g, " ").replace(/\s+/g, " ").slice(0, 120)));
      box.appendChild(c);
    });
  }
  function memberArea(me) {
    var box = document.getElementById("mem"); box.innerHTML = "";
    if (!me) {
      var lb = el("div", { class: "loginbox" });
      lb.appendChild(el("div", null, SHORT + " 成員登入後可以查看內部公告與部門工具。"));
      lb.appendChild(el("a", { class: "chip-login", href: "/apply/?next=" + encodeURIComponent(BASE) }, "登入 / 註冊"));
      box.appendChild(lb); return;
    }
    if (!PSRP.hasRole(me, ROLE)) {
      var nb = el("div", { class: "loginbox" });
      nb.appendChild(el("div", null, "你目前不是 " + SHORT + " 成員。通過招募與訓練後，就會開通成員專區。"));
      nb.appendChild(el("a", { class: "chip-login", href: "/apply/?dept=" + DEPT }, "申請加入 " + SHORT));
      box.appendChild(nb); return;
    }
    var t = el("div", { class: "tiles" });
    t.appendChild(tile(BASE + "news/", "部門公告", "包含僅限內部的公告"));
    t.appendChild(tile(BASE + "#ranks", "階級制度", "晉升與職責"));
    t.appendChild(tile("/law/", "加州法典", "罪名、條號與刑度"));
    t.appendChild(tile(null, "勤務表（即將推出）", "之後會和 LAPD 一樣用 Discord 指令上線", "soon"));
    if (PSRP.hasRole(me, CMD)) t.appendChild(tile(BASE + "news/", "發布公告", "對外公開或僅限內部", "cmd"));
    box.appendChild(t);
  }
  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    if (!PSRP.client) { document.getElementById("mem").textContent = "系統暫時無法使用。"; return; }
    var me = await PSRP.profile();
    memberArea(me); bulletins();
  }
  start();
})();
