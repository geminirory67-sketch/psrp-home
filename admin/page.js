(function () {
  var el = function (t, a, x) { return PSRP.el(t, a, x); };
  var me = null, isAdmin = false, people = {}, apps = [];
  var gate = document.getElementById("gate"), panel = document.getElementById("panel");

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    me = await PSRP.profile();
    if (!me) { panel.hidden = true; PSRP.mountAuthForm(gate, start, "管理團隊請先登入。"); return; }
    if (!PSRP.hasRole(me, "reviewer")) {
      panel.hidden = true; gate.innerHTML = "";
      var g = el("div", { class: "gate-msg" });
      g.appendChild(el("h2", null, "沒有權限"));
      g.appendChild(el("p", { class: "note" }, "這個帳號沒有「招募審核」或「管理團隊」身分組。如需權限，請聯繫管理團隊。"));
      gate.appendChild(g); return;
    }
    isAdmin = PSRP.hasRole(me, "admin");
    gate.innerHTML = ""; panel.hidden = false;
    [].slice.call(document.querySelectorAll(".admin-only")).forEach(function (b) { b.hidden = !isAdmin; });
    loadApps();
    if (isAdmin) loadFormState();
  }

  /* ---------- 申請表開放狀態 ---------- */
  var FORM_LIST = [["whitelist", "白名單"], ["lapd", "LAPD"], ["lafd", "LAFD"], ["ems", "EMS"]];
  async function loadFormState() {
    var box = document.getElementById("formstate"), fm = document.getElementById("formstate-msg");
    var schemas = await Promise.all(FORM_LIST.map(function (f) { return PSRPForm.load(f[0]); }));
    box.innerHTML = "";
    FORM_LIST.forEach(function (f, i) {
      var sc = schemas[i], open = PSRPForm.isOpen(sc);
      var card = el("div", { style: "display:flex;gap:10px;align-items:center;padding:8px 12px;border:1px solid var(--line, rgba(255,255,255,.12));border-radius:10px" });
      card.appendChild(el("b", null, f[1]));
      card.appendChild(el("span", { class: "status " + (open ? "st-approved" : "st-rejected") }, !sc ? "讀取失敗" : open ? "開放中" : "暫停受理"));
      var b = el("button", { type: "button", class: open ? "btn-sec" : "btn-primary" }, open ? "暫停受理" : "開放申請");
      if (!sc) b.disabled = true;
      b.addEventListener("click", async function () {
        b.disabled = true; fm.className = "form-msg"; fm.textContent = "更新中…";
        var r = await PSRPForm.setOpen(f[0], !open, me.id);
        if (!r.ok) { fm.className = "form-msg err"; fm.textContent = f[1] + " 更新失敗：" + r.error; b.disabled = false; return; }
        fm.className = "form-msg ok"; fm.textContent = "✓ " + f[1] + (open ? " 已暫停受理" : " 已開放申請");
        loadFormState();
      });
      card.appendChild(b);
      box.appendChild(card);
    });
  }

  /* ---------- 分頁 ---------- */
  document.querySelector(".admtabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-tab]"); if (!b) return;
    [].slice.call(document.querySelectorAll(".admtabs button")).forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
    ["apps", "members", "docs", "discord", "logs"].forEach(function (t) { document.getElementById("tab-" + t).hidden = t !== b.dataset.tab; });
    if (b.dataset.tab === "members") loadMembers();
    if (b.dataset.tab === "docs") loadDocs();
    if (b.dataset.tab === "discord") loadDiscord();
    if (b.dataset.tab === "logs" && !logs.loaded) loadLogs(true);
  });

  /* ---------- 社群紀錄 ---------- */
  var logs = { rows: [], page: 0, loaded: false };
  var KIND = { forum_post: "論壇回覆", forum_thread: "論壇主題", chat: "聊天室", roles: "身分組" };
  var ACT = { delete: "刪除", edit: "編輯", purge: "隨版面／頻道移除", restore: "還原" };
  function fmtT(d) { return new Date(d).toLocaleString("zh-TW"); }
  async function loadLogs(reset) {
    if (reset) { logs.rows = []; logs.page = 0; }
    var from = logs.page * 300;
    var r = await PSRP.client.from("content_audit").select("*").order("created_at", { ascending: false }).range(from, from + 299);
    if (r.error) { document.getElementById("lg-list").innerHTML = ""; document.getElementById("lg-list").appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    logs.rows = logs.rows.concat(r.data); logs.page++; logs.loaded = true;
    document.getElementById("lg-more").hidden = r.data.length < 300;
    renderLogs();
  }
  function renderLogs() {
    var k = document.getElementById("lg-kind").value, a = document.getElementById("lg-act").value, q = document.getElementById("lg-q").value.trim().toLowerCase();
    var box = document.getElementById("lg-list"); box.innerHTML = "";
    var list = logs.rows.filter(function (x) {
      if (k === "forum" && x.kind.indexOf("forum") !== 0) return false;
      if (k === "chat" && x.kind !== "chat") return false;
      if (k === "roles" && x.kind !== "roles") return false;
      if (a && x.action !== a) return false;
      if (q && [x.old_body, x.new_body, x.author_name, x.author_email, x.place, x.actor_name].join("\n").toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (!list.length) { box.appendChild(el("p", { class: "note" }, logs.rows.length ? "沒有符合的紀錄。" : "目前還沒有任何刪除或編輯紀錄。")); return; }
    list.forEach(function (x) {
      var it = el("div", { class: "lgi " + x.action }), h = el("div", { class: "h" });
      h.appendChild(el("span", { class: "tg" }, (KIND[x.kind] || x.kind) + "・" + (ACT[x.action] || x.action)));
      h.appendChild(el("span", null, fmtT(x.created_at)));
      if (x.place && x.kind !== "roles") h.appendChild(el("span", null, (x.kind === "chat" ? "#" : "📄 ") + x.place));
      var au = el("span"); au.appendChild(document.createTextNode(x.kind === "roles" ? "對象 " : "作者 ")); au.appendChild(el("b", null, x.author_name || "—")); if (x.author_email) au.appendChild(document.createTextNode("（" + x.author_email + "）")); h.appendChild(au);
      h.appendChild(el("span", null, "操作者：" + (x.actor_name || "系統")));
      it.appendChild(h);
      var o = el("div", { class: "tx" }); o.appendChild(el("small", null, x.kind === "forum_thread" ? "原本內容" : x.kind === "roles" ? "原本身分組" : "原文")); o.appendChild(document.createTextNode(x.old_body || "（空白）")); it.appendChild(o);
      if (x.action === "edit" && x.new_body != null) { var n = el("div", { class: "tx new" }); n.appendChild(el("small", null, "改成")); n.appendChild(document.createTextNode(x.new_body)); it.appendChild(n); }
      box.appendChild(it);
    });
  }
  ["lg-kind", "lg-act"].forEach(function (id) { document.getElementById(id).addEventListener("change", renderLogs); });
  document.getElementById("lg-q").addEventListener("input", renderLogs);
  document.getElementById("lg-more").addEventListener("click", function () { loadLogs(false); });

  async function findPlayer() {
    var q = document.getElementById("pq").value.trim(), out = document.getElementById("pq-out");
    out.innerHTML = ""; if (q.length < 2) { out.appendChild(el("p", { class: "note" }, "請輸入至少 2 個字。")); return; }
    var r = await PSRP.client.rpc("staff_find_user", { q: q });
    if (r.error) { out.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    if (!r.data.length) { out.appendChild(el("p", { class: "note" }, "找不到符合的玩家。")); return; }
    for (var i = 0; i < r.data.length; i++) {
      var u = r.data[i], card = el("div", { class: "who-card" }), h = el("div", { class: "h" });
      h.appendChild(el("b", null, u.display_name || "（未設定名稱）"));
      h.appendChild(el("span", null, u.email));
      if (u.discord) h.appendChild(el("span", { class: "note" }, "Discord：" + u.discord + (u.discord_id ? "（已綁定）" : "")));
      h.appendChild(el("span", { class: "note" }, "註冊於 " + fmtT(u.created_at)));
      card.appendChild(h);
      var res = await Promise.all([
        PSRP.client.from("forum_posts").select("id, thread_id, body, created_at, deleted, author_name").eq("author_id", u.id).order("id", { ascending: false }).limit(50),
        PSRP.client.from("chat_messages").select("id, channel, body, created_at, deleted, author_name").eq("user_id", u.id).order("id", { ascending: false }).limit(100),
        PSRP.client.from("content_audit").select("kind, action, old_body, place, created_at").eq("author_id", u.id).in("action", ["delete", "purge", "edit"]).order("created_at", { ascending: false }).limit(100)
      ]);
      var rows = el("div", { class: "rows" }), items = [];
      (res[0].data || []).forEach(function (p) { items.push([p.created_at, "論壇 #" + p.thread_id + (p.deleted ? "（已刪除）" : "") + " · 當時名稱 " + p.author_name, p.body]); });
      (res[1].data || []).forEach(function (m) { items.push([m.created_at, "聊天 #" + m.channel + (m.deleted ? "（已刪除）" : "") + " · 當時名稱 " + m.author_name, m.body]); });
      (res[2].data || []).forEach(function (a) { items.push([a.created_at, "原文紀錄・" + (KIND[a.kind] || a.kind) + (ACT[a.action] || a.action) + (a.place ? " · " + a.place : ""), a.old_body]); });
      items.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
      if (!items.length) rows.appendChild(el("div", { class: "note" }, "這位玩家還沒有任何論壇或聊天發言。"));
      items.forEach(function (x) { var d = el("div"); d.appendChild(el("span", null, fmtT(x[0]) + " · " + x[1])); d.appendChild(document.createTextNode(String(x[2] || "").slice(0, 400))); rows.appendChild(d); });
      card.appendChild(el("b", { style: "font-size:13px;color:var(--muted)" }, "發言紀錄（最新在上）")); card.appendChild(rows);
      out.appendChild(card);
    }
  }
  document.getElementById("pq-go").addEventListener("click", findPlayer);
  document.getElementById("pq").addEventListener("keydown", function (e) { if (e.key === "Enter") findPlayer(); });

  /* ---------- 申請審核 ---------- */
  async function loadPeople(ids) {
    var need = ids.filter(function (i) { return i && !people[i]; });
    if (!need.length) return;
    var r = await PSRP.client.from("profiles").select("id, display_name, discord, roles").in("id", need);
    (r.data || []).forEach(function (p) { people[p.id] = p; });
  }
  function who(id) { var p = people[id]; return p ? (p.display_name || "（未命名）") + (p.discord ? "  ·  Discord: " + p.discord : "") : "未知帳號"; }

  async function loadApps() {
    var box = document.getElementById("apps"); box.innerHTML = ""; box.hidden = false;
    document.getElementById("detail").hidden = true;
    box.appendChild(el("p", { class: "note" }, "讀取中…"));
    var st = document.getElementById("flt-status").value, dp = document.getElementById("flt-dept").value;
    var q = PSRP.client.from("applications").select("*").order("created_at", { ascending: false }).limit(200);
    if (st === "open") q = q.in("status", ["pending", "interview"]); else if (st !== "all") q = q.eq("status", st);
    if (dp !== "all") q = q.eq("department", dp);
    var r = await q;
    box.innerHTML = "";
    if (r.error) { box.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    apps = r.data;
    await loadPeople(apps.map(function (a) { return a.user_id; }).concat(apps.map(function (a) { return a.reviewer_id; })));
    if (!apps.length) { box.appendChild(el("p", { class: "note" }, "沒有符合條件的申請。")); return; }
    apps.forEach(function (a) {
      var it = el("div", { class: "appitem clickable", tabindex: "0", role: "button" });
      var row = el("div", { class: "row" });
      row.appendChild(el("span", { class: "status st-" + a.status }, PSRP.STATUS_NAMES[a.status]));
      row.appendChild(el("b", null, (a.answers && a.answers.character_name) || "（未填角色名）"));
      row.appendChild(el("span", { class: "note" }, PSRP.DEPT_NAMES[a.department]));
      it.appendChild(row);
      it.appendChild(el("span", { class: "note" }, "#" + a.id + "  ·  " + who(a.user_id) + "  ·  " + new Date(a.created_at).toLocaleString("zh-TW")));
      var open = function () { showDetail(a); };
      it.addEventListener("click", open);
      it.addEventListener("keydown", function (e) { if (e.key === "Enter") open(); });
      box.appendChild(it);
    });
  }
  document.getElementById("reload").addEventListener("click", loadApps);
  document.getElementById("flt-status").addEventListener("change", loadApps);
  document.getElementById("flt-dept").addEventListener("change", loadApps);

  function showDetail(a) {
    document.getElementById("apps").hidden = true;
    var d = document.getElementById("detail"); d.innerHTML = ""; d.hidden = false;
    var back = el("button", { type: "button", class: "btn-sec" }, "← 返回列表");
    back.addEventListener("click", function () { d.hidden = true; document.getElementById("apps").hidden = false; });
    d.appendChild(back);
    d.appendChild(el("h2", { class: "section-title" }, "#" + a.id + "  " + PSRP.DEPT_NAMES[a.department]));
    var head = el("div", { class: "row", style: "display:flex;gap:10px;flex-wrap:wrap;align-items:center" });
    head.appendChild(el("span", { class: "status st-" + a.status }, PSRP.STATUS_NAMES[a.status]));
    head.appendChild(el("span", { class: "note" }, "申請帳號：" + who(a.user_id)));
    head.appendChild(el("span", { class: "note" }, "送出：" + new Date(a.created_at).toLocaleString("zh-TW")));
    if (a.reviewer_id) head.appendChild(el("span", { class: "note" }, "最後審核：" + (people[a.reviewer_id] ? people[a.reviewer_id].display_name : "") + "（" + new Date(a.updated_at).toLocaleString("zh-TW") + "）"));
    d.appendChild(head);

    var ans = a.answers || {}, labels = ans._questions || {};
    var dl = el("dl", { class: "qa" });
    Object.keys(ans).forEach(function (k) {
      if (k === "_questions") return;
      var v = ans[k];
      var wrap = el("div");
      wrap.appendChild(el("dt", null, labels[k] || k));
      wrap.appendChild(el("dd", null, typeof v === "boolean" ? (v ? "✔ 已勾選" : "✘ 未勾選") : (String(v) || "（空白）")));
      dl.appendChild(wrap);
    });
    d.appendChild(dl);

    var box = el("div", { class: "review-box" });
    var lab = el("label", { class: "fld", for: "rv-note" });
    lab.appendChild(el("span", null, "審核備註（申請者會看到）"));
    var note = el("textarea", { id: "rv-note", placeholder: "例如：請於週六晚上 9 點到 Discord 面試頻道報到。" });
    note.value = a.reviewer_note || "";
    lab.appendChild(note); box.appendChild(lab);
    var msg = el("p", { class: "form-msg", role: "status" });
    var acts = el("div", { class: "review-actions" });
    [["interview", "安排面試", ""], ["approved", a.department === "whitelist" ? "通過白名單" : "錄取並給予身分組", "btn-ok"], ["rejected", "不錄取", "btn-bad"], ["pending", "退回審核中", ""]].forEach(function (s) {
      var b = el("button", { type: "button", class: "btn-sec " + s[2] }, s[1]);
      b.addEventListener("click", async function () {
        if (s[0] === "approved" && !confirm(a.department === "whitelist"
              ? "確定通過白名單？系統會給予網站 Member、CIV 身分組；玩家若已連結 Discord，Bot 也會自動在 Discord 給予 Member、CIV 身分組並私訊通知。"
              : "確定錄取？系統會自動給予此帳號 " + PSRP.ROLE_NAMES[{ lapd: "police", lafd: "fire", ems: "ems" }[a.department]] + " 身分組（Discord 身分組也會同步，需玩家已連結 Discord）。")) return;
        b.disabled = true; msg.className = "form-msg"; msg.textContent = "";
        var r = await PSRP.client.rpc("review_application", { app_id: a.id, new_status: s[0], note: note.value.trim() });
        b.disabled = false;
        if (r.error) { msg.className = "form-msg err"; msg.textContent = PSRP.errText(r.error); return; }
        msg.className = "form-msg ok"; msg.textContent = "已更新為「" + PSRP.STATUS_NAMES[s[0]] + "」。";
        delete people[a.user_id];
        setTimeout(loadApps, 700);
      });
      acts.appendChild(b);
    });
    box.appendChild(msg); box.appendChild(acts);
    d.appendChild(box);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- 成員管理 ---------- */
  var allMembers = [];
  async function loadMembers() {
    var box = document.getElementById("members"); box.innerHTML = "";
    box.appendChild(el("p", { class: "note" }, "讀取中…"));
    var r = await PSRP.client.from("profiles").select("id, display_name, discord, roles, created_at").order("created_at", { ascending: false }).limit(1000);
    if (r.error) { box.innerHTML = ""; box.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    allMembers = r.data; renderMembers();
  }
  function renderMembers() {
    var box = document.getElementById("members"); box.innerHTML = "";
    var q = document.getElementById("msearch").value.trim().toLowerCase();
    var list = allMembers.filter(function (m) { return !q || (m.display_name || "").toLowerCase().indexOf(q) !== -1 || (m.discord || "").toLowerCase().indexOf(q) !== -1; });
    if (!list.length) { box.appendChild(el("p", { class: "note" }, "沒有符合的成員。")); return; }
    list.forEach(function (m) {
      var it = el("div", { class: "appitem member" });
      var left = el("div");
      left.appendChild(el("b", null, m.display_name || "（未命名）"));
      left.appendChild(el("div", { class: "note" }, "Discord: " + (m.discord || "—") + "  ·  註冊於 " + new Date(m.created_at).toLocaleDateString("zh-TW")));
      var tog = el("div", { class: "roletog" });
      ["admin", "reviewer", "support", "member", "civ", "police", "fire", "ems", "police_cmd", "fire_cmd", "ems_cmd"].forEach(function (r) {
        var l = el("label"); var c = el("input", { type: "checkbox", value: r });
        c.checked = (m.roles || []).indexOf(r) !== -1;
        if (m.id === me.id && r === "admin") c.disabled = true;
        l.appendChild(c); l.appendChild(document.createTextNode(PSRP.ROLE_NAMES[r])); tog.appendChild(l);
      });
      left.appendChild(tog);
      var msg = el("span", { class: "form-msg", role: "status" });
      left.appendChild(msg);
      var save = el("button", { type: "button", class: "btn-sec" }, "儲存");
      save.addEventListener("click", async function () {
        var roles = [].slice.call(tog.querySelectorAll("input:checked")).map(function (c) { return c.value; });
        save.disabled = true;
        var r = await PSRP.client.rpc("set_roles", { target: m.id, new_roles: roles });
        save.disabled = false;
        if (r.error) { msg.className = "form-msg err"; msg.textContent = PSRP.errText(r.error); return; }
        m.roles = roles; msg.className = "form-msg ok"; msg.textContent = "已儲存";
      });
      it.appendChild(left); it.appendChild(save);
      box.appendChild(it);
    });
  }
  document.getElementById("msearch").addEventListener("input", renderMembers);

  /* ---------- 文件管理 ---------- */
  async function loadDocs() {
    var box = document.getElementById("docs"); box.innerHTML = "";
    var r = await PSRP.client.from("documents").select("slug, title, required_role, editor_role, updated_at").order("slug");
    if (r.error) { box.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    if (!r.data.length) { box.appendChild(el("p", { class: "note" }, "資料庫裡還沒有任何文件。")); return; }
    r.data.forEach(function (d) {
      var it = el("div", { class: "appitem member" });
      var left = el("div");
      left.appendChild(el("b", null, d.title));
      left.appendChild(el("div", { class: "note" }, "代號 " + d.slug + "  ·  閱讀：" + (d.required_role === "public" ? "所有人" : (PSRP.ROLE_NAMES[d.required_role] || d.required_role)) + "  ·  編輯：" + (PSRP.ROLE_NAMES[d.editor_role] || d.editor_role) + "  ·  更新於 " + new Date(d.updated_at).toLocaleString("zh-TW")));
      it.appendChild(left);
      it.appendChild(el("a", { class: "btn-sec", href: (d.slug.indexOf("form-") === 0 ? "/formedit/?doc=" : "/editor/?doc=") + d.slug, style: "text-decoration:none" }, d.slug.indexOf("form-") === 0 ? "✎ 編輯題目" : "✎ 線上編輯"));
      box.appendChild(it);
    });
  }
  document.getElementById("docup").addEventListener("click", async function () {
    var list = document.getElementById("docfile").files, msg = document.getElementById("docmsg"), done = [];
    msg.className = "form-msg"; msg.textContent = "";
    if (!list.length) { msg.className = "form-msg err"; msg.textContent = "請先選擇檔案。"; return; }
    for (var i = 0; i < list.length; i++) {
      var doc;
      try { doc = JSON.parse(await list[i].text()); } catch (e) { msg.className = "form-msg err"; msg.textContent = list[i].name + " 不是有效的 JSON。"; return; }
      if (!doc.slug || !doc.title || !doc.required_role || !(doc.body || doc.source)) { msg.className = "form-msg err"; msg.textContent = list[i].name + " 缺少 slug、title、required_role 或內容。"; return; }
      var r = await PSRP.client.from("documents").upsert({ slug: doc.slug, title: doc.title, required_role: doc.required_role, editor_role: doc.editor_role || "admin", source: doc.source || "", body: doc.body || "", nav: doc.nav || "" });
      if (r.error) { msg.className = "form-msg err"; msg.textContent = list[i].name + "：" + PSRP.errText(r.error); return; }
      done.push(doc.title);
    }
    msg.className = "form-msg ok"; msg.textContent = "已匯入：" + done.join("、");
    loadDocs();
  });

  /* ---------- Discord 設定 ---------- */
  var DC_DEPTS = [["whitelist", "📝 白名單申請通知（Staff 頻道，有新的白名單申請時標記下方身分組）"], ["recruit", "📝 公職申請通知（LAPD／LAFD／EMS 新申請，Staff 頻道）"], ["tickets", "工單通知（Staff 頻道，開新工單時標記下方身分組）"], ["all", "伺服器（全部）"], ["lapd", "洛杉磯警察局 LAPD"], ["lafd", "洛杉磯消防局 LAFD"], ["ems", "緊急醫療 EMS"], ["lapd_internal", "🔒 LAPD 內部公告（只發「僅限部門內部」的公告，請設成只有 LAPD 看得到的頻道）"], ["lafd_internal", "🔒 LAFD 內部公告"], ["ems_internal", "🔒 EMS 內部公告"]];
  var CFG_FIELDS = [["guild_id", "Discord 伺服器 ID"], ["role_member", "Member 身分組 ID"], ["role_civ", "CIV 身分組 ID"], ["role_police", "LAPD 身分組 ID"], ["role_fire", "LAFD 身分組 ID"], ["role_ems", "EMS 身分組 ID"]];
  async function loadConfig() {
    var box = document.getElementById("dcfg"); box.innerHTML = "";
    var r = await PSRP.client.from("discord_config").select("*");
    var cur = {}; (r.data || []).forEach(function (x) { cur[x.key] = x.value; });
    CFG_FIELDS.forEach(function (f) {
      var l = el("label", { class: "fld" }); l.appendChild(el("span", null, f[1]));
      var i = el("input", { inputmode: "numeric", "data-k": f[0], placeholder: "15～22 位數字" }); i.value = cur[f[0]] || ""; l.appendChild(i); box.appendChild(l);
    });
  }
  document.getElementById("dcfg-save").addEventListener("click", async function () {
    var msg = document.getElementById("dcfg-msg"), rows = [];
    var bad = [].filter.call(document.querySelectorAll("#dcfg input"), function (i) { return i.value.trim() && !/^\d{15,22}$/.test(i.value.trim()); });
    if (bad.length) { msg.className = "form-msg err"; msg.textContent = "ID 應該是 15～22 位數字。"; bad[0].focus(); return; }
    [].forEach.call(document.querySelectorAll("#dcfg input"), function (i) { rows.push({ key: i.dataset.k, value: i.value.trim(), updated_at: new Date().toISOString() }); });
    var r = await PSRP.client.from("discord_config").upsert(rows);
    msg.className = r.error ? "form-msg err" : "form-msg ok"; msg.textContent = r.error ? PSRP.errText(r.error) : "已儲存";
  });
  document.getElementById("dcfg-register").addEventListener("click", async function () {
    var msg = document.getElementById("dcfg-msg"), b = this; b.disabled = true; msg.className = "form-msg"; msg.textContent = "註冊中…";
    var t = await PSRP.client.functions.invoke("discord-notify", { body: { type: "register" } });
    b.disabled = false;
    if (t.error) { var txt = t.error.message; try { txt = await t.error.context.text(); } catch (e) {} msg.className = "form-msg err"; msg.textContent = txt; }
    else { msg.className = "form-msg ok"; msg.textContent = typeof t.data === "string" ? t.data : "已註冊"; }
  });
  async function loadDiscord() {
    loadConfig();
    var box = document.getElementById("dclist"); box.innerHTML = "";
    var r = await PSRP.client.from("discord_channels").select("*");
    if (r.error) { box.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    var cur = {}; (r.data || []).forEach(function (d) { cur[d.department] = d; });
    DC_DEPTS.forEach(function (d) {
      var row = cur[d[0]] || { channel_id: "", mention_role_id: "" };
      var it = el("div", { class: "appitem" });
      it.appendChild(el("b", null, d[1]));
      var g = el("div", { class: "grid2" });
      var l1 = el("label", { class: "fld" }); l1.appendChild(el("span", null, "頻道 ID"));
      var ch = el("input", { inputmode: "numeric", placeholder: "例如 1234567890123456789" }); ch.value = row.channel_id; l1.appendChild(ch);
      var l2 = el("label", { class: "fld" }); l2.appendChild(el("span", null, "標記身分組（可留空）"));
      var mr = el("input", { placeholder: "身分組 ID、everyone 或 here" }); mr.value = row.mention_role_id; l2.appendChild(mr);
      g.appendChild(l1); g.appendChild(l2); it.appendChild(g);
      var msg = el("p", { class: "form-msg", role: "status" });
      var acts = el("div", { class: "review-actions" });
      var sv = el("button", { type: "button", class: "btn-primary" }, "儲存");
      var ts = el("button", { type: "button", class: "btn-sec" }, "測試發送");
      sv.addEventListener("click", async function () {
        var c = ch.value.trim(), m = mr.value.trim();
        if (c && !/^\d{15,22}$/.test(c)) { msg.className = "form-msg err"; msg.textContent = "頻道 ID 應該是 15～22 位數字。"; return; }
        if (m && !/^(\d{15,22}|everyone|here)$/i.test(m)) { msg.className = "form-msg err"; msg.textContent = "標記請填身分組 ID、everyone 或 here。"; return; }
        sv.disabled = true;
        var u = await PSRP.client.from("discord_channels").upsert({ department: d[0], channel_id: c, mention_role_id: m.toLowerCase() === "everyone" || m.toLowerCase() === "here" ? m.toLowerCase() : m, updated_at: new Date().toISOString() });
        sv.disabled = false;
        msg.className = u.error ? "form-msg err" : "form-msg ok"; msg.textContent = u.error ? PSRP.errText(u.error) : "已儲存";
      });
      ts.addEventListener("click", async function () {
        ts.disabled = true; msg.className = "form-msg"; msg.textContent = "發送中…";
        var t = await PSRP.client.functions.invoke("discord-notify", { body: { type: "test", department: d[0] } });
        ts.disabled = false;
        if (t.error) {
          var txt = t.error.message;
          try { txt = await t.error.context.text(); } catch (e) {}
          msg.className = "form-msg err"; msg.textContent = txt;
        } else { msg.className = "form-msg ok"; msg.textContent = (typeof t.data === "string" ? t.data : "已發送測試訊息") + "，請到 Discord 頻道確認。"; }
      });
      acts.appendChild(sv); acts.appendChild(ts); it.appendChild(msg); it.appendChild(acts);
      box.appendChild(it);
    });
  }

  if (PSRP.client) PSRP.client.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_IN" && !me) start(); });
  start();
})();
