(function () {
  var STATUS = {
    avail: ["10-8 AVAILABLE", "#1f8a5c"], enroute: ["CODE 2 EN ROUTE", "#2f6fe0"], code3: ["CODE 3 EMERGENCY", "#d8402f"],
    onscene: ["10-97 ON SCENE", "#b8862a"], code6: ["CODE 6 INVESTIGATING", "#b8862a"], stop: ["TRAFFIC STOP", "#d8742a"],
    pursuit: ["PURSUIT", "#d8402f"], custody: ["10-15 IN CUSTODY", "#7a4fc0"], station: ["10-19 TO STATION", "#6b7086"],
    code7: ["CODE 7 MEAL", "#6b7086"], oos: ["10-7 OUT OF SERVICE", "#3a4060"], help: ["11-99 OFFICER NEEDS HELP", "#ff0000"]
  };
  var ABBR = { "Chief of Police": "COP", "Assistant Chief": "AC", "Deputy Chief": "DC", "Commander": "CMDR", "Captain": "CAPT", "Lieutenant": "LT", "Sergeant II": "SGT II", "Sergeant I": "SGT", "Detective": "DET", "Police Officer III": "PO III", "Police Officer II": "PO II", "Police Officer I": "PO I" };
  var RANKS = Object.keys(ABBR);
  var DEF_HEADER = { t1: "LOS ANGELES POLICE DEPARTMENT · OPERATIONS-CENTRAL BUREAU", t2: "DAILY FIELD DEPLOYMENT — CENTRAL AREA (01)", t3: "每日勤務部署表 · 由 Discord 指令即時更新", form: "LAPD Form 15.48.00（RP）" };
  var DEF_EQ = [["spike", "釘刺", "Spike Strip"], ["rifle", "巡邏步槍", "Patrol Rifle"], ["shotgun", "霰彈槍", "Shotgun"], ["beanbag", "布袋彈槍", "Beanbag Shotgun"], ["40mm", "40mm 發射器", "40mm Less-Lethal"], ["taser", "電擊槍", "TASER"], ["bwc", "密錄器", "Body-Worn Camera"], ["shield", "防彈盾", "Ballistic Shield"], ["ram", "破門槌", "Breaching Ram"], ["ifak", "急救包", "IFAK / Tourniquet"], ["aed", "AED", "Defibrillator"], ["narcan", "納洛酮", "Narcan"], ["flares", "照明彈／三角錐", "Flares & Cones"], ["ext", "滅火器", "Fire Extinguisher"], ["lidar", "測速槍", "LIDAR"], ["pas", "酒測器", "PAS Breathalyzer"], ["evid", "蒐證包", "Evidence Kit"], ["riot", "鎮暴裝備", "Riot Gear"]].map(function (x) { return { id: x[0], name: x[1], en: x[2] }; });
  var el = PSRP.el, db = null, me = null, cmd = false, editing = false;
  var units = [], sessions = [], S = { header: DEF_HEADER, columns: [], sections: [], notes: [], equipment: DEF_EQ };

  function hhmm(d) { var x = new Date(d); return String(x.getHours()).padStart(2, "0") + String(x.getMinutes()).padStart(2, "0"); }
  function watch() {
    var h = new Date().getHours() + new Date().getMinutes() / 60;
    if (h >= 22.75 || h < 6.75) return "WATCH 1 · 2245–0645";
    if (h < 14.75) return "WATCH 2 · 0645–1545";
    return "WATCH 3 · 1445–2345";
  }
  function secLabel(s) { return String(s).replace(/^\d+\s+/, ""); }
  function flash(node) { var t = el("span", { class: "saved-tick" }, "✓ 已儲存"); node.after(t); setTimeout(function () { t.remove(); }, 1400); }
  function fail(err) { alert("儲存失敗：" + PSRP.errText(err)); }
  function crewEq(crew) { var set = {}; crew.forEach(function (s) { (s.equipment || []).forEach(function (e) { set[e] = 1; }); }); return Object.keys(set); }
  function eqName(id) { var e = S.equipment.filter(function (x) { return x.id === id; })[0]; return e || { id: id, name: id, en: "" }; }
  (function () {
    var lg = document.getElementById("legend");
    Object.keys(STATUS).forEach(function (k) { lg.appendChild(el("span", { class: "st", style: "background:" + STATUS[k][1] }, STATUS[k][0])); });
  })();

  /* ---------- 讀取 ---------- */
  async function load(force) {
    if (editing && !force) return;
    if (document.querySelector(".dlg") && !force) return;
    var r = await Promise.all([db.from("dep_units").select("*").order("sort"), db.from("dep_sessions").select("*").is("ended_at", null).order("started_at"), db.from("dep_settings").select("key, value")]);
    if (r[0].error || r[1].error) { document.getElementById("updated").textContent = "讀取失敗"; return; }
    units = r[0].data;
    sessions = r[1].data.filter(function (s) { return Date.now() - new Date(s.started_at).getTime() < 14 * 3600e3; });
    (r[2].data || []).forEach(function (x) { S[x.key] = x.value; });
    S.header = Object.assign({}, DEF_HEADER, S.header || {});
    S.columns = S.columns || []; S.sections = S.sections || []; S.notes = S.notes || [];
    if (!Array.isArray(S.equipment) || !S.equipment.length) S.equipment = DEF_EQ;
    render();
  }
  function sectionList() {
    var list = S.sections.slice();
    units.forEach(function (u) { if (list.indexOf(u.section) === -1) list.push(u.section); });
    return list;
  }
  async function saveSetting(key, value) {
    S[key] = value;
    var r = await db.from("dep_settings").upsert({ key: key, value: value, updated_at: new Date().toISOString() });
    if (r.error) fail(r.error);
    return !r.error;
  }

  /* ---------- 畫面 ---------- */
  function render() {
    document.getElementById("sheet").classList.toggle("editing", editing);
    document.getElementById("live").classList.toggle("paused", editing);
    document.getElementById("live-b").textContent = editing ? "PAUSED" : "LIVE";
    ["t1", "t2", "t3", "form"].forEach(function (k) {
      var n = document.getElementById("h-" + k);
      if (document.activeElement !== n) n.textContent = S.header[k] || "";
      if (editing) n.setAttribute("contenteditable", "plaintext-only"); else n.removeAttribute("contenteditable");
    });
    var only = document.getElementById("only-active").checked && !editing;
    var by = {}; sessions.forEach(function (s) { (by[s.callsign] = by[s.callsign] || []).push(s); });
    var now = new Date();
    document.getElementById("f-date").textContent = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    document.getElementById("f-watch").textContent = watch();
    document.getElementById("f-units").textContent = Object.keys(by).length + " / " + units.length;
    document.getElementById("f-off").textContent = sessions.length;
    var wcu = units.filter(function (u) { return /watch commander/i.test(u.assignment) && by[u.callsign]; })[0];
    var wc = wcu ? by[wcu.callsign][0] : null;
    document.getElementById("f-wc").textContent = wc ? (ABBR[wc.rank] || wc.rank) + " " + wc.officer_name : "—";
    document.getElementById("updated").textContent = editing ? "編輯中，暫停更新" : "更新 " + now.toLocaleTimeString("zh-TW");

    var box = document.getElementById("sections"); box.innerHTML = "";
    sectionList().forEach(function (sec, si, all) {
      var list = units.filter(function (u) { return u.section === sec; });
      var shown = list.filter(function (u) { return !only || by[u.callsign]; });
      if (!shown.length && !editing) return;
      var wrap = el("section", { class: "sec" }), title = el("div", { class: "sec-title" });
      if (editing) {
        var ti = el("input", { "aria-label": "區塊名稱", maxlength: "80" }); ti.value = sec;
        ti.addEventListener("change", async function () { var v = ti.value.trim(); if (!v || v === sec) { ti.value = sec; return; } if (await renameSection(sec, v)) render(); });
        ti.addEventListener("keydown", function (e) { if (e.key === "Enter") ti.blur(); });
        title.appendChild(ti);
        title.appendChild(ib("↑", "區塊上移", function () { moveSection(si, -1); }, si === 0));
        title.appendChild(ib("↓", "區塊下移", function () { moveSection(si, 1); }, si === all.length - 1));
        title.appendChild(ib("＋ 新增單位", "在這個區塊新增單位", function () { unitDialog(null, sec); }));
        title.appendChild(ib("刪除區塊", "刪除區塊", function () { deleteSection(sec); }));
      } else title.appendChild(el("h3", null, secLabel(sec)));
      title.appendChild(el("span", { class: "cnt" }, list.filter(function (u) { return by[u.callsign]; }).length + " / " + list.length + " 上線"));
      wrap.appendChild(title);
      if (shown.length) {
        var tw = el("div", { class: "dtw" }), t = el("table", { class: "dep" }), hr = el("tr");
        ["Unit 單位", "Assignment 勤務", "Officer(s) 員警", "Vehicle 車牌", "Equipment 裝備", "Location / Notes 位置"].forEach(function (h) { hr.appendChild(el("th", null, h)); });
        S.columns.forEach(function (c) { hr.appendChild(el("th", null, c.name)); });
        hr.appendChild(el("th", null, "In Svc 上線"));
        if (editing) hr.appendChild(el("th", null, ""));
        var th = el("thead"); th.appendChild(hr); t.appendChild(th);
        var tb = el("tbody");
        shown.forEach(function (u, ui) { tb.appendChild(unitRow(u, by[u.callsign] || [], list)); });
        t.appendChild(tb); tw.appendChild(t); wrap.appendChild(tw);
      } else wrap.appendChild(el("p", { style: "margin:0;padding:14px 30px;color:#8a8576;font-size:13.5px" }, "這個區塊還沒有單位，按上方「＋ 新增單位」。"));
      box.appendChild(wrap);
    });
    if (!box.children.length) box.appendChild(el("p", { style: "padding:24px 30px;color:#6b7086" }, "目前沒有上線單位。"));
    renderNotes();
  }
  function ib(text, title, fn, disabled) { var b = el("button", { type: "button", class: "ib", title: title }, text); if (disabled) b.disabled = true, b.style.opacity = ".3"; b.addEventListener("click", fn); return b; }

  function unitRow(u, crew, list) {
    var lead = crew[0], sd = lead ? (STATUS[lead.status] || STATUS.avail) : null;
    var tr = el("tr", { class: crew.length ? "on" + (lead.status === "help" ? " help" : "") : "empty" });
    if (sd) tr.style.setProperty("--stc", sd[1]);
    var cs = el("td", { class: "cs" }); cs.appendChild(el("b", null, u.callsign));
    if (sd) cs.appendChild(el("span", { class: "st", style: "background:" + sd[1] }, sd[0]));
    tr.appendChild(cs);
    var asg = el("td", { class: "asg", title: u.assignment }); asg.textContent = u.assignment + (u.seats > 1 ? " · " + u.seats + "-officer" : "");
    if (u.notes) asg.appendChild(el("small", null, u.notes));
    tr.appendChild(asg);
    var off = el("td", { class: "off", "data-l": "員警" });
    if (!crew.length) off.textContent = "— NOT DEPLOYED —";
    crew.forEach(function (s) {
      var o = el("div", { class: "o" });
      o.appendChild(el("span", { class: "rk" }, ABBR[s.rank] || s.rank || "—"));
      o.appendChild(el("span", null, s.officer_name));
      if (s.badge) o.appendChild(el("span", { class: "sn" }, "#" + s.badge));
      if (cmd) { var k = el("button", { type: "button", class: "kick", title: "強制下線" }, "下線"); k.addEventListener("click", function () { kick(s); }); o.appendChild(k); }
      off.appendChild(o);
    });
    tr.appendChild(off);
    var plate = (crew.filter(function (s) { return s.plate; })[0] || {}).plate;
    tr.appendChild(el("td", { class: "pl", "data-l": "車牌" }, crew.length ? (plate || "—") : ""));
    var eq = el("td", { class: "eq", "data-l": "裝備" });
    if (crew.length) {
      var ch = el("div", { class: "chips" }), have = crewEq(crew);
      S.equipment.forEach(function (e) { if (have.indexOf(e.id) !== -1) ch.appendChild(el("span", { class: "chip", title: e.en }, e.name)); });
      have.filter(function (id) { return !S.equipment.some(function (e) { return e.id === id; }); }).forEach(function (id) { ch.appendChild(el("span", { class: "chip" }, id)); });
      if (canEquip(crew)) { var b = el("button", { type: "button", class: "eqbtn" }, have.length ? "✎ 裝備" : "＋ 裝備"); b.addEventListener("click", function () { equipDialog(u, crew); }); ch.appendChild(b); }
      else if (!have.length) ch.appendChild(el("span", { style: "color:#a39e8f" }, "未登記"));
      eq.appendChild(ch);
    }
    tr.appendChild(eq);
    tr.appendChild(el("td", { class: "loc", "data-l": "位置" }, lead ? (lead.location || "") : ""));
    S.columns.forEach(function (c) { tr.appendChild(el("td", { class: "cx", "data-l": c.name }, (u.extra || {})[c.id] || "")); });
    tr.appendChild(el("td", { class: "tm", "data-l": "上線" }, lead ? hhmm(lead.started_at) + (lead.status_at && lead.status_at !== lead.started_at ? " / " + hhmm(lead.status_at) : "") : ""));
    if (editing) {
      var ops = el("td", { class: "ops" }), i = list.indexOf(u);
      ops.appendChild(ib("↑", "上移", function () { swapUnits(u, list[i - 1]); }, i === 0));
      ops.appendChild(document.createTextNode(" "));
      ops.appendChild(ib("↓", "下移", function () { swapUnits(u, list[i + 1]); }, i === list.length - 1));
      ops.appendChild(document.createTextNode(" "));
      var eb = el("button", { type: "button", class: "pbtn", style: "padding:4px 12px;font-size:12.5px" }, "編輯");
      eb.addEventListener("click", function () { unitDialog(u, u.section); });
      ops.appendChild(eb);
      tr.appendChild(ops);
    }
    return tr;
  }
  function canEquip(crew) { return cmd || (me.discord_id && crew.some(function (s) { return s.discord_id === me.discord_id; })); }

  function renderNotes() {
    var box = document.getElementById("notes"); box.innerHTML = "";
    S.notes.forEach(function (n, i) {
      if (!editing && !String(n.body || "").trim()) return;
      var b = el("section", { class: "notes-blk" }), h = el("div", { class: "nt" });
      if (editing) {
        var ti = el("input", { class: "e-in", maxlength: "80", "aria-label": "備註欄標題" }); ti.value = n.title;
        ti.addEventListener("change", async function () { n.title = ti.value.trim(); if (await saveSetting("notes", S.notes)) flash(ti); });
        h.appendChild(ti);
        h.appendChild(ib("刪除", "刪除這個備註欄", async function () { if (!confirm("刪除「" + n.title + "」備註欄？")) return; S.notes.splice(i, 1); await saveSetting("notes", S.notes); render(); }));
      } else h.textContent = n.title;
      b.appendChild(h);
      var bd = el("div", { class: "nbd" });
      if (editing) {
        var ta = el("textarea", { class: "e-in", placeholder: "輸入內容，例如勤前教育重點、通緝車輛、特別勤務…", "aria-label": n.title }); ta.value = n.body || "";
        ta.addEventListener("change", async function () { n.body = ta.value; if (await saveSetting("notes", S.notes)) flash(ta); });
        bd.appendChild(ta);
      } else bd.textContent = n.body;
      b.appendChild(bd); box.appendChild(b);
    });
  }

  /* ---------- 彈出視窗 ---------- */
  function dialog(title, wide) {
    var d = el("div", { class: "dlg", role: "dialog", "aria-modal": "true", "aria-label": title }), box = el("div", { class: "box" + (wide ? " wide" : "") });
    var hd = el("header"); hd.appendChild(el("h3", null, title));
    var x = el("button", { type: "button", class: "x", "aria-label": "關閉" }, "×"); hd.appendChild(x);
    var bd = el("div", { class: "bd" }), ft = el("div", { class: "ft" });
    box.appendChild(hd); box.appendChild(bd); box.appendChild(ft); d.appendChild(box); document.body.appendChild(d);
    var close = function () { d.remove(); document.removeEventListener("keydown", esc); };
    var esc = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    x.addEventListener("click", close);
    d.addEventListener("click", function (e) { if (e.target === d) close(); });
    return { bd: bd, ft: ft, close: close };
  }
  function field(label, node) { var l = el("label", { class: "f" }); l.appendChild(document.createTextNode(label)); l.appendChild(node); return l; }
  function input(v, attrs) { var i = el("input", Object.assign({ class: "e-in" }, attrs || {})); i.value = v == null ? "" : v; return i; }

  function equipDialog(u, crew) {
    var d = dialog(u.callsign + " 攜帶裝備", true), have = crewEq(crew);
    d.bd.appendChild(el("p", { style: "margin:0;color:#555b70;font-size:13.5px" }, "勾選這台車／這個單位目前攜帶的裝備。同單位的員警會一起更新。"));
    var g = el("div", { class: "eqgrid" }), boxes = [];
    S.equipment.forEach(function (e) {
      var l = el("label"), c = el("input", { type: "checkbox", value: e.id }); c.checked = have.indexOf(e.id) !== -1;
      var t = el("span"); t.appendChild(document.createTextNode(e.name)); if (e.en) t.appendChild(el("small", null, e.en));
      l.appendChild(c); l.appendChild(t); g.appendChild(l); boxes.push(c);
    });
    d.bd.appendChild(g);
    var msg = el("div", { class: "dmsg" }); d.bd.appendChild(msg);
    var all = el("button", { type: "button", class: "pbtn alt l" }, "全部清除"); all.addEventListener("click", function () { boxes.forEach(function (c) { c.checked = false; }); });
    var cancel = el("button", { type: "button", class: "pbtn alt" }, "取消"); cancel.addEventListener("click", d.close);
    var ok = el("button", { type: "button", class: "pbtn" }, "儲存裝備");
    ok.addEventListener("click", async function () {
      ok.disabled = true;
      var items = boxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
      var r = await db.rpc("dep_set_equipment", { p_callsign: u.callsign, p_items: items });
      ok.disabled = false;
      if (r.error) { msg.textContent = PSRP.errText(r.error); return; }
      sessions.forEach(function (s) { if (s.callsign === u.callsign) s.equipment = items; });
      d.close(); render();
    });
    [all, cancel, ok].forEach(function (b) { d.ft.appendChild(b); });
  }

  function unitDialog(u, sec) {
    var isNew = !u, crew = u ? sessions.filter(function (s) { return s.callsign === u.callsign; }) : [];
    var d = dialog(isNew ? "新增單位" : "編輯單位 " + u.callsign);
    var g1 = el("div", { class: "g2" });
    var cs = input(u ? u.callsign : "", { maxlength: "12", placeholder: "例如 1A21", style: "font-family:'IBM Plex Mono',monospace;font-weight:600;text-transform:uppercase" });
    var seats = el("select", { class: "e-in" }); [1, 2, 3, 4, 5, 6].forEach(function (n) { seats.appendChild(el("option", { value: String(n) }, n + " 人單位")); }); seats.value = String(u ? u.seats : 2);
    g1.appendChild(field("呼號 Callsign", cs)); g1.appendChild(field("可上線人數", seats));
    d.bd.appendChild(g1);
    var asg = input(u ? u.assignment : "", { maxlength: "80", placeholder: "例如 Basic Car 2 — Skid Row / Little Tokyo" });
    d.bd.appendChild(field("勤務 Assignment", asg));
    var notes = input(u ? u.notes : "", { maxlength: "120", placeholder: "可留空，例如巡區、責任區或特別交代" });
    d.bd.appendChild(field("補充說明", notes));
    var secSel = el("select", { class: "e-in" }); sectionList().forEach(function (s) { secSel.appendChild(el("option", { value: s }, secLabel(s))); }); secSel.value = sec;
    d.bd.appendChild(field("所屬區塊", secSel));
    var extras = {};
    if (S.columns.length) {
      d.bd.appendChild(el("h4", null, "自訂欄位"));
      var g2 = el("div", { class: "g2" });
      S.columns.forEach(function (c) { var i = input(((u && u.extra) || {})[c.id] || "", { maxlength: "120" }); extras[c.id] = i; g2.appendChild(field(c.name, i)); });
      d.bd.appendChild(g2);
    }
    var live = null;
    if (crew.length) {
      d.bd.appendChild(el("h4", null, "目前上線中（" + crew.map(function (s) { return s.officer_name; }).join("、") + "）"));
      var g3 = el("div", { class: "g2" });
      var pl = input((crew.filter(function (s) { return s.plate; })[0] || {}).plate || "", { maxlength: "12", style: "font-family:'IBM Plex Mono',monospace;text-transform:uppercase" });
      var st = el("select", { class: "e-in" }); Object.keys(STATUS).forEach(function (k) { st.appendChild(el("option", { value: k }, STATUS[k][0])); }); st.value = crew[0].status in STATUS ? crew[0].status : "avail";
      var loc = input(crew[0].location || "", { maxlength: "60" });
      g3.appendChild(field("車牌", pl)); g3.appendChild(field("狀態", st)); g3.appendChild(field("位置 / 備註", loc));
      d.bd.appendChild(g3);
      live = { pl: pl, st: st, loc: loc };
    }
    var msg = el("div", { class: "dmsg" }); d.bd.appendChild(msg);
    if (!isNew) {
      var del = el("button", { type: "button", class: "pbtn bad l" }, "刪除單位");
      del.addEventListener("click", async function () {
        if (!confirm("確定要刪除 " + u.callsign + "？" + (crew.length ? "\n目前在這個單位上線的員警會被下線。" : ""))) return;
        var r = await db.from("dep_units").delete().eq("callsign", u.callsign);
        if (r.error) { msg.textContent = PSRP.errText(r.error); return; }
        d.close(); load(true);
      });
      d.ft.appendChild(del);
    }
    var cancel = el("button", { type: "button", class: "pbtn alt" }, "取消"); cancel.addEventListener("click", d.close); d.ft.appendChild(cancel);
    var ok = el("button", { type: "button", class: "pbtn" }, isNew ? "新增" : "儲存"); d.ft.appendChild(ok);
    ok.addEventListener("click", async function () {
      msg.textContent = "";
      var c = cs.value.trim().toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9 \-]{0,11}$/.test(c)) { msg.textContent = "呼號只能用英文大寫、數字、空格或 -，最多 12 字。"; cs.focus(); return; }
      if (units.some(function (x) { return x !== u && x.callsign === c; })) { msg.textContent = "已經有 " + c + " 這個呼號了。"; cs.focus(); return; }
      if (!asg.value.trim()) { msg.textContent = "請填寫勤務內容。"; asg.focus(); return; }
      var ex = Object.assign({}, (u && u.extra) || {}); Object.keys(extras).forEach(function (k) { ex[k] = extras[k].value.trim(); });
      var row = { callsign: c, assignment: asg.value.trim(), notes: notes.value.trim(), seats: Number(seats.value), section: secSel.value, extra: ex };
      ok.disabled = true;
      var r;
      if (isNew) {
        var inSec = units.filter(function (x) { return x.section === secSel.value; });
        row.sort = inSec.length ? inSec[inSec.length - 1].sort + 1 : units.reduce(function (m, x) { return Math.max(m, x.sort || 0); }, 0) + 10;
        r = await db.from("dep_units").insert(row);
      } else {
        if (row.section !== u.section) { var dst = units.filter(function (x) { return x.section === row.section; }); row.sort = dst.length ? dst[dst.length - 1].sort + 1 : u.sort; }
        r = await db.from("dep_units").update(row).eq("callsign", u.callsign);
        if (!r.error && live) r = await db.from("dep_sessions").update({ plate: live.pl.value.trim().toUpperCase(), status: live.st.value, location: live.loc.value.trim(), status_at: live.st.value !== crew[0].status ? new Date().toISOString() : crew[0].status_at }).eq("callsign", c).is("ended_at", null);
      }
      ok.disabled = false;
      if (r.error) { msg.textContent = PSRP.errText(r.error); return; }
      d.close(); load(true);
    });
    setTimeout(function () { (isNew ? cs : asg).focus(); }, 30);
  }

  function layoutDialog() {
    var d = dialog("版面設定", true);
    d.bd.appendChild(el("h4", null, "表頭文字"));
    var hd = {}, g = el("div", { class: "g2" });
    [["t1", "第一行（單位名稱）"], ["t2", "大標題"], ["t3", "副標題"], ["form", "右下角表單編號"]].forEach(function (x) { hd[x[0]] = input(S.header[x[0]], { maxlength: "120" }); g.appendChild(field(x[1], hd[x[0]])); });
    d.bd.appendChild(g);

    d.bd.appendChild(el("h4", null, "自訂欄位（顯示在「位置」右邊，內容在每個單位的「編輯」裡填）"));
    var cols = S.columns.map(function (c) { return { id: c.id, name: c.name }; }), colBox = el("div", { class: "lst" });
    function drawCols() {
      colBox.innerHTML = "";
      cols.forEach(function (c, i) {
        var r = el("div", { class: "r one" }), n = input(c.name, { maxlength: "30", placeholder: "欄位名稱" });
        n.addEventListener("input", function () { c.name = n.value; });
        r.appendChild(n); r.appendChild(ib("刪除", "刪除欄位", function () { cols.splice(i, 1); drawCols(); }));
        colBox.appendChild(r);
      });
      var a = el("button", { type: "button", class: "pbtn alt", style: "justify-self:start" }, "＋ 新增欄位");
      a.addEventListener("click", function () { cols.push({ id: "c" + Date.now().toString(36), name: "" }); drawCols(); var ins = colBox.querySelectorAll("input"); ins[ins.length - 1].focus(); });
      colBox.appendChild(a);
    }
    drawCols(); d.bd.appendChild(colBox);

    d.bd.appendChild(el("h4", null, "裝備清單（員警勾選時會看到這些項目）"));
    var eqs = S.equipment.map(function (e) { return { id: e.id, name: e.name, en: e.en || "" }; }), eqBox = el("div", { class: "lst" });
    function drawEq() {
      eqBox.innerHTML = "";
      eqs.forEach(function (e, i) {
        var r = el("div", { class: "r" }), n = input(e.name, { maxlength: "20", placeholder: "中文名稱" }), en = input(e.en, { maxlength: "40", placeholder: "英文（可留空）" });
        n.addEventListener("input", function () { e.name = n.value; }); en.addEventListener("input", function () { e.en = en.value; });
        var ops = el("span", { style: "display:flex;gap:4px" });
        ops.appendChild(ib("↑", "上移", function () { eqs.splice(i - 1, 0, eqs.splice(i, 1)[0]); drawEq(); }, i === 0));
        ops.appendChild(ib("刪除", "刪除裝備", function () { eqs.splice(i, 1); drawEq(); }));
        r.appendChild(n); r.appendChild(en); r.appendChild(ops); eqBox.appendChild(r);
      });
      var a = el("button", { type: "button", class: "pbtn alt", style: "justify-self:start" }, "＋ 新增裝備");
      a.addEventListener("click", function () { eqs.push({ id: "e" + Date.now().toString(36), name: "", en: "" }); drawEq(); var ins = eqBox.querySelectorAll(".r input:first-child"); ins[ins.length - 1].focus(); });
      eqBox.appendChild(a);
    }
    drawEq(); d.bd.appendChild(eqBox);

    var msg = el("div", { class: "dmsg" }); d.bd.appendChild(msg);
    var cancel = el("button", { type: "button", class: "pbtn alt" }, "取消"); cancel.addEventListener("click", d.close);
    var ok = el("button", { type: "button", class: "pbtn" }, "儲存設定");
    ok.addEventListener("click", async function () {
      var h = Object.assign({}, S.header); Object.keys(hd).forEach(function (k) { h[k] = hd[k].value.trim(); });
      var c2 = cols.filter(function (c) { return c.name.trim(); }).map(function (c) { return { id: c.id, name: c.name.trim() }; });
      var e2 = eqs.filter(function (e) { return e.name.trim(); }).map(function (e) { return { id: e.id, name: e.name.trim(), en: e.en.trim() }; });
      if (!e2.length) { msg.textContent = "裝備清單至少要有一項。"; return; }
      ok.disabled = true;
      var a = await saveSetting("header", h), b = await saveSetting("columns", c2), c = await saveSetting("equipment", e2);
      ok.disabled = false;
      if (a && b && c) { d.close(); render(); }
    });
    d.ft.appendChild(cancel); d.ft.appendChild(ok);
  }

  /* ---------- 編輯動作 ---------- */
  async function swapUnits(a, b) {
    if (!a || !b) return;
    var sa = a.sort, sb = b.sort; if (sa === sb) sb = sa + 1;
    var r1 = await db.from("dep_units").update({ sort: sb }).eq("callsign", a.callsign);
    var r2 = await db.from("dep_units").update({ sort: sa }).eq("callsign", b.callsign);
    if (r1.error || r2.error) fail(r1.error || r2.error);
    await load(true);
  }
  async function renameSection(old, v) {
    if (sectionList().indexOf(v) !== -1) { alert("已經有同名的區塊。"); return false; }
    var r = await db.from("dep_units").update({ section: v }).eq("section", old);
    if (r.error) { fail(r.error); return false; }
    var list = sectionList().map(function (s) { return s === old ? v : s; });
    units.forEach(function (u) { if (u.section === old) u.section = v; });
    return saveSetting("sections", list);
  }
  async function moveSection(i, d) {
    var list = sectionList(), j = i + d; if (j < 0 || j >= list.length) return;
    var t = list[i]; list[i] = list[j]; list[j] = t;
    await saveSetting("sections", list); render();
  }
  async function deleteSection(sec) {
    var n = units.filter(function (u) { return u.section === sec; }).length;
    if (!confirm(n ? "「" + secLabel(sec) + "」裡還有 " + n + " 個單位，會一起刪除。確定？" : "刪除「" + secLabel(sec) + "」區塊？")) return;
    if (n) { var r = await db.from("dep_units").delete().eq("section", sec); if (r.error) return fail(r.error); }
    await saveSetting("sections", sectionList().filter(function (s) { return s !== sec; }));
    await load(true);
  }
  document.getElementById("e-layout").addEventListener("click", layoutDialog);
  document.getElementById("e-addsec").addEventListener("click", async function () {
    var n = 1, name; do { name = "新區塊 NEW SECTION" + (n > 1 ? " " + n : ""); n++; } while (sectionList().indexOf(name) !== -1);
    await saveSetting("sections", sectionList().concat([name])); render();
    var ins = document.querySelectorAll(".sec-title input"); if (ins.length) { var x = ins[ins.length - 1]; x.focus(); x.select(); x.scrollIntoView({ block: "center" }); }
  });
  document.getElementById("e-addnote").addEventListener("click", async function () {
    await saveSetting("notes", S.notes.concat([{ title: "新備註欄 NOTES", body: "" }])); render();
    var ta = document.querySelectorAll("#notes textarea"); if (ta.length) { ta[ta.length - 1].focus(); ta[ta.length - 1].scrollIntoView({ block: "center" }); }
  });
  document.getElementById("e-done").addEventListener("click", function () { setEditing(false); });
  ["t1", "t2", "t3", "form"].forEach(function (k) {
    var n = document.getElementById("h-" + k);
    n.addEventListener("blur", async function () {
      if (!editing) return;
      var v = n.textContent.replace(/\s+/g, " ").trim();
      if (v === (S.header[k] || "")) return;
      var h = Object.assign({}, S.header); h[k] = v;
      if (await saveSetting("header", h)) flash(n);
    });
    n.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); n.blur(); } });
  });
  function setEditing(on) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    editing = on;
    var b = document.getElementById("edit-toggle"); if (b) b.textContent = on ? "完成編輯" : "✏️ 編輯勤務表";
    if (on) { history.replaceState(null, "", "#edit"); render(); } else { history.replaceState(null, "", location.pathname); load(true); }
  }
  document.getElementById("only-active").addEventListener("change", render);

  async function kick(s) {
    if (!confirm("確定要讓 " + s.officer_name + " 從 " + s.callsign + " 下線？")) return;
    var r = await db.from("dep_sessions").update({ ended_at: new Date().toISOString() }).eq("id", s.id);
    if (r.error) alert(PSRP.errText(r.error)); load(true);
  }
  async function loadRoster() {
    var r = await db.from("police_roster").select("*").order("updated_at", { ascending: false });
    var tb = document.getElementById("roster-body"); tb.innerHTML = "";
    (r.data || []).forEach(function (p) {
      var tr = el("tr");
      tr.appendChild(el("td", { style: "font-family:monospace;font-size:12px" }, p.discord_id));
      var n = el("input"); n.value = p.name; var td1 = el("td"); td1.appendChild(n); tr.appendChild(td1);
      var rk = el("select"); RANKS.forEach(function (x) { rk.appendChild(el("option", { value: x }, x)); }); rk.value = p.rank; var td2 = el("td"); td2.appendChild(rk); tr.appendChild(td2);
      var bd = el("input", { inputmode: "numeric" }); bd.value = p.badge; var td3 = el("td"); td3.appendChild(bd); tr.appendChild(td3);
      var sv = el("button", { type: "button", class: "btn-sec" }, "儲存"), td4 = el("td"); td4.appendChild(sv); tr.appendChild(td4);
      sv.addEventListener("click", async function () {
        var u = await db.from("police_roster").update({ name: n.value.trim(), rank: rk.value, badge: bd.value.trim(), updated_at: new Date().toISOString() }).eq("discord_id", p.discord_id);
        if (!u.error) await db.from("dep_sessions").update({ officer_name: n.value.trim(), rank: rk.value, badge: bd.value.trim() }).eq("discord_id", p.discord_id).is("ended_at", null);
        sv.textContent = u.error ? "失敗" : "已儲存"; setTimeout(function () { sv.textContent = "儲存"; }, 1500); load(true);
      });
      tb.appendChild(tr);
    });
    if (!(r.data || []).length) tb.appendChild(el("tr")).appendChild(el("td", { colspan: "5", class: "note" }, "還沒有人使用過 /duty 指令。"));
  }

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    var gate = document.getElementById("gate");
    if (!PSRP.client) { gate.appendChild(el("div", { class: "notice warn" }, "系統暫時無法使用。")); return; }
    db = PSRP.client;
    me = await PSRP.profile();
    if (!me) { PSRP.mountAuthForm(gate, function () { location.reload(); }, "LAPD 勤務表僅限 LAPD 成員，請先登入。"); return; }
    if (!PSRP.hasRole(me, "police")) { var g = gate.appendChild(el("div", { class: "gate-msg" })); g.appendChild(el("h2", null, "需要 LAPD 身分組")); g.appendChild(el("p", null, "勤務表只開放給 LAPD 成員。")); return; }
    cmd = PSRP.hasRole(me, "police_cmd");
    document.getElementById("app").hidden = false;
    if (cmd) {
      document.getElementById("roster").hidden = false;
      var tools = document.getElementById("cmd-tools");
      var eb = el("button", { type: "button", class: "pbtn", id: "edit-toggle" }, "✏️ 編輯勤務表");
      eb.addEventListener("click", function () { setEditing(!editing); });
      tools.appendChild(eb);
      loadRoster();
    }
    await load(true);
    if (cmd && location.hash === "#edit") setEditing(true);
    setInterval(function () { if (!document.hidden) load(); }, 10000);
  }
  start();
})();
