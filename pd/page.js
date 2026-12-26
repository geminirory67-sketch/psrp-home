(function () {
  var el = PSRP.el, ABBR = { "Chief of Police": "COP", "Assistant Chief": "AC", "Deputy Chief": "DC", "Commander": "CMDR", "Captain": "CAPT", "Lieutenant": "LT", "Sergeant II": "SGT II", "Sergeant I": "SGT", "Detective": "DET", "Police Officer III": "PO III", "Police Officer II": "PO II", "Police Officer I": "PO I" };
  var PH = "Adam Boy Charles David Edward Frank George Henry Ida John King Lincoln Mary Nora Ocean Paul Queen Robert Sam Tom Union Victor William X-ray Young Zebra".split(" ");
  var ph = document.getElementById("phon");
  PH.forEach(function (w) { var s = el("span"); s.appendChild(el("b", null, w[0])); s.appendChild(document.createTextNode(w)); ph.appendChild(s); });

  function tile(href, title, sub, cls) { var a = el("a", { class: "tile" + (cls ? " " + cls : ""), href: href }); a.appendChild(el("b", null, title)); a.appendChild(el("small", null, sub)); return a; }
  function fmt(d) { var x = new Date(d); return x.getFullYear() + "/" + String(x.getMonth() + 1).padStart(2, "0") + "/" + String(x.getDate()).padStart(2, "0"); }

  async function bulletins() {
    var box = document.getElementById("bul");
    var r = await PSRP.client.from("announcements").select("id, title, summary, body, category, ref_no, created_at, visibility, pinned").eq("department", "lapd").order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(6);
    box.innerHTML = "";
    if (r.error || !r.data.length) { box.appendChild(el("p", { class: "note" }, r.error ? "公告暫時無法讀取。" : "目前還沒有 LAPD 公告。")); return; }
    r.data.forEach(function (a) {
      var c = el("a", { class: "bc" + (a.visibility === "internal" ? " int" : ""), href: "/pd/news/#n" + a.id });
      var m = el("div", { class: "m" });
      if (a.pinned) m.appendChild(el("span", null, "📌 置頂"));
      if (a.visibility === "internal") m.appendChild(el("span", { class: "i" }, "🔒 內部"));
      m.appendChild(el("span", null, a.category)); m.appendChild(el("span", null, a.ref_no || "")); m.appendChild(el("span", null, fmt(a.created_at)));
      c.appendChild(m); c.appendChild(el("h3", null, a.title));
      c.appendChild(el("p", null, a.summary || String(a.body || "").replace(/[#>*_`|\-]/g, " ").replace(/\s+/g, " ").slice(0, 120)));
      box.appendChild(c);
    });
  }

  async function memberArea(me) {
    var box = document.getElementById("mem"); box.innerHTML = "";
    if (!me) {
      var lb = el("div", { class: "loginbox" });
      lb.appendChild(el("div", null, "LAPD 成員登入後可以看到即時勤務概況、內部公告與部門手冊。"));
      var a = el("a", { class: "chip-login", href: "/apply/?next=" + encodeURIComponent("/pd/") }, "登入 / 註冊");
      lb.appendChild(a); box.appendChild(lb); return;
    }
    if (!PSRP.hasRole(me, "police")) {
      var nb = el("div", { class: "loginbox" });
      nb.appendChild(el("div", null, "你目前不是 LAPD 成員。通過招募與學院訓練後，就會開通員警專區。"));
      nb.appendChild(el("a", { class: "chip-login", href: "/apply/?dept=lapd" }, "申請加入 LAPD"));
      box.appendChild(nb); return;
    }
    var cmd = PSRP.hasRole(me, "police_cmd");
    document.getElementById("ctas").insertBefore(el("a", { class: "pri", href: "/pd/deployment/" }, "勤務表 Deployment"), document.getElementById("ctas").firstChild);
    var st = el("div", { class: "stats" });
    function stat(id, label, live) { var d = el("div", { class: "stat" }); if (live) d.appendChild(el("span", { class: "lv" }, "LIVE")); d.appendChild(el("b", { id: id }, "—")); d.appendChild(el("small", null, label)); st.appendChild(d); }
    stat("s-units", "上線單位 Units", true); stat("s-off", "值勤員警 Officers"); stat("s-wc", "值勤指揮官 Watch Cmdr"); stat("s-help", "11-99 求援");
    box.appendChild(st);
    var t = el("div", { class: "tiles" });
    t.appendChild(tile("/pd/deployment/", "勤務表 Deployment", "即時上線單位、車牌與狀態"));
    t.appendChild(tile("/pd/news/", "部門公告", "包含僅限內部的公告"));
    t.appendChild(tile("/pd/manual/", "部門手冊", "SOP、武力使用、攔停規範"));
    t.appendChild(tile("/pd/#codes", "無線電代碼", "Code、10 代碼與通訊字母"));
    t.appendChild(tile("/law/", "加州法典", "罪名、條號與刑度查詢"));
    if (cmd) {
      t.appendChild(tile("/pd/news/", "發布公告", "對外公開或僅限內部", "cmd"));
      t.appendChild(tile("/pd/deployment/#edit", "編輯勤務表", "新增單位、欄位與勤前備註", "cmd"));
      t.appendChild(tile("/editor/?doc=lapd", "編輯部門手冊", "線上修改章節與內容", "cmd"));
    }
    box.appendChild(t);
    var r = await Promise.all([PSRP.client.from("dep_sessions").select("callsign, rank, officer_name, status, started_at").is("ended_at", null), PSRP.client.from("dep_units").select("callsign, assignment")]);
    if (r[0].error) return;
    var ss = r[0].data.filter(function (s) { return Date.now() - new Date(s.started_at).getTime() < 14 * 3600e3; });
    var cs = {}; ss.forEach(function (s) { cs[s.callsign] = 1; });
    document.getElementById("s-units").textContent = Object.keys(cs).length;
    document.getElementById("s-off").textContent = ss.length;
    var wcu = (r[1].data || []).filter(function (u) { return /watch commander/i.test(u.assignment) && cs[u.callsign]; })[0];
    var wc = wcu && ss.filter(function (s) { return s.callsign === wcu.callsign; })[0];
    document.getElementById("s-wc").textContent = wc ? (ABBR[wc.rank] || wc.rank) + " " + wc.officer_name : "—";
    document.getElementById("s-wc").style.fontSize = "17px";
    var help = ss.filter(function (s) { return s.status === "help"; });
    var hb = document.getElementById("s-help"); hb.textContent = help.length ? help.map(function (s) { return s.callsign; }).join(" ") : "0";
    if (help.length) hb.style.color = "#ff5c6c";
  }

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    if (!PSRP.client) { document.getElementById("mem").textContent = "系統暫時無法使用。"; return; }
    var me = await PSRP.profile();
    memberArea(me); bulletins();
  }
  start();
})();
