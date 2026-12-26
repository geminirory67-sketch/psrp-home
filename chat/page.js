(function () {
  var el = PSRP.el, db = PSRP.client, me = null, staff = false, myName = "";
  var channels = [], cur = null, msgs = {}, unread = {}, lastId = 0, oldest = null, rt = null, live = false;
  var COLORS = ["#4a86ff", "#e8b85a", "#3ccf8e", "#ff8a3d", "#b98cff", "#ff5c6c", "#2fd0a6", "#5865f2"];
  var box = document.getElementById("msgs"), input = document.getElementById("input");

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function color(name) { var h = 0; String(name).split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return COLORS[h % COLORS.length]; }
  function hhmm(d) { var x = new Date(d); return String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); }
  function dayKey(d) { var x = new Date(d); return x.getFullYear() + "/" + (x.getMonth() + 1) + "/" + x.getDate(); }
  function fmt(t) {
    var s = esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>');
    if (myName) { var re = new RegExp("@" + myName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"); s = s.replace(re, '<span class="men">@' + esc(myName) + "</span>"); }
    return s;
  }
  function atBottom() { return box.scrollHeight - box.scrollTop - box.clientHeight < 80; }

  /* ---------- 頻道 ---------- */
  function renderChannels() {
    var l = document.getElementById("chlist"); l.innerHTML = "";
    channels.forEach(function (c) {
      var b = el("button", { type: "button", class: "chb", "aria-current": String(cur && c.slug === cur.slug) });
      b.appendChild(el("span", { class: "hash" }, c.view_role === "any" ? "#" : "🔒"));
      b.appendChild(el("span", null, c.title));
      if (unread[c.slug]) b.appendChild(el("span", { class: "dot" }, unread[c.slug] > 99 ? "99+" : String(unread[c.slug])));
      b.addEventListener("click", function () { open(c.slug); document.getElementById("app").classList.remove("open"); });
      l.appendChild(b);
    });
  }
  async function open(slug) {
    cur = channels.filter(function (c) { return c.slug === slug; })[0] || channels[0];
    try { localStorage.setItem("psrp-chat-ch", cur.slug); } catch (e) { /* 略過 */ }
    unread[cur.slug] = 0; renderChannels();
    document.getElementById("ch-title").textContent = (cur.view_role === "any" ? "# " : "🔒 ") + cur.title;
    document.getElementById("ch-desc").textContent = cur.description;
    input.placeholder = "傳訊息到 " + cur.title + "（Enter 送出、Shift+Enter 換行）";
    box.innerHTML = ""; box.appendChild(el("p", { class: "empty" }, "讀取中…"));
    msgs = {}; lastId = 0; oldest = null;
    var r = await db.from("chat_messages").select("*").eq("channel", cur.slug).order("id", { ascending: false }).limit(80);
    if (r.error) { box.innerHTML = ""; box.appendChild(el("p", { class: "empty" }, "讀取失敗：" + PSRP.errText(r.error))); return; }
    r.data.reverse().forEach(add);
    oldest = r.data.length ? r.data[0].id : null;
    render(true, r.data.length === 80);
    input.focus();
  }
  function add(m) { msgs[m.id] = m; if (m.id > lastId) lastId = m.id; if (staff && m.user_id && !(m.user_id in uinfo)) needInfo(m.user_id); }
  /* Staff：查詢發言者的 Email 與目前名稱 */
  var uinfo = {}, infoQ = [], infoT = null;
  function needInfo(id) {
    uinfo[id] = null; infoQ.push(id);
    clearTimeout(infoT);
    infoT = setTimeout(async function () {
      var ids = infoQ.splice(0); if (!ids.length) return;
      var r = await db.rpc("staff_user_info", { ids: ids });
      (r.data || []).forEach(function (x) { uinfo[x.id] = x; });
      render();
    }, 50);
  }

  /* ---------- 訊息 ---------- */
  function render(scroll, hasOlder) {
    var stick = scroll || atBottom();
    box.innerHTML = "";
    var list = Object.keys(msgs).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return msgs[k]; });
    if (hasOlder || (box._hasOlder && !scroll)) {
      box._hasOlder = true;
      var ob = el("button", { type: "button", class: "btn-sec older" }, "載入更早的訊息");
      ob.addEventListener("click", loadOlder); box.appendChild(ob);
    } else box._hasOlder = false;
    if (!list.length) box.appendChild(el("p", { class: "empty" }, "還沒有訊息，打聲招呼吧！"));
    var prev = null, lastDay = "";
    list.forEach(function (m) {
      var d = dayKey(m.created_at);
      if (d !== lastDay) { box.appendChild(el("div", { class: "day" }, d === dayKey(new Date()) ? "今天" : d)); lastDay = d; prev = null; }
      var cont = prev && prev.user_id === m.user_id && !prev.deleted && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3;
      var mention = myName && m.user_id !== me.id && m.body.indexOf("@" + myName) !== -1;
      var row = el("div", { class: "m" + (cont ? " cont" : "") + (m.deleted ? " del" : "") + (mention ? " me-mention" : ""), "data-id": String(m.id) });
      var av = el("div", { class: "av", style: "background:" + color(m.author_name), "aria-hidden": "true" }, String(m.author_name || "?").trim().charAt(0).toUpperCase());
      row.appendChild(av);
      var right = el("div"), who = el("div", { class: "who" });
      who.appendChild(el("b", { style: "color:" + color(m.author_name) }, m.author_name));
      (m.author_roles || []).filter(function (r) { return r !== "member" && r !== "civ"; }).slice(0, 2).forEach(function (r) { who.appendChild(el("span", { class: "rb " + r }, PSRP.ROLE_NAMES[r] || r)); });
      who.appendChild(el("time", { datetime: m.created_at, title: new Date(m.created_at).toLocaleString("zh-TW") }, hhmm(m.created_at)));
      var ux = staff && uinfo[m.user_id];
      if (ux) who.appendChild(el("span", { class: "sx", title: "只有管理團隊看得到" }, "🛡️ " + ux.email + (ux.display_name && ux.display_name !== m.author_name ? "（目前名稱：" + ux.display_name + "）" : "")));
      right.appendChild(who);
      var t = el("div", { class: "txt", title: cont ? hhmm(m.created_at) : "" }); t.innerHTML = fmt(m.body); right.appendChild(t);
      if (staff && m.deleted) {
        var ob = el("button", { type: "button", class: "orig" }, "🛡️ 查看原文");
        ob.addEventListener("click", async function () {
          var r = await db.from("content_audit").select("old_body, actor_name").eq("kind", "chat").eq("ref_id", m.id).eq("action", "delete").order("id", { ascending: false }).limit(1);
          var x = (r.data || [])[0];
          ob.replaceWith(el("div", { class: "origtx" }, x ? "原文：" + x.old_body + "（由 " + (x.actor_name || "系統") + " 刪除）" : "找不到原文紀錄（在紀錄功能上線前就已刪除）。"));
        });
        right.appendChild(ob);
      }
      row.appendChild(right);
      if (!m.deleted && (m.user_id === me.id || staff)) {
        var x = el("button", { type: "button", class: "x", title: "刪除訊息" }, "刪除");
        x.addEventListener("click", async function () {
          if (!confirm("刪除這則訊息？")) return;
          var r = await db.rpc("chat_delete", { p_id: m.id }); if (r.error) return alert(PSRP.errText(r.error));
          m.deleted = true; m.body = "（訊息已刪除）"; render();
        });
        row.appendChild(x);
      }
      box.appendChild(row); prev = m;
    });
    if (stick) box.scrollTop = box.scrollHeight;
  }
  async function loadOlder() {
    if (!oldest) return;
    var h = box.scrollHeight;
    var r = await db.from("chat_messages").select("*").eq("channel", cur.slug).lt("id", oldest).order("id", { ascending: false }).limit(80);
    if (r.error) return;
    r.data.forEach(add); if (r.data.length) oldest = r.data[r.data.length - 1].id;
    box._hasOlder = r.data.length === 80;
    render(false, box._hasOlder);
    box.scrollTop = box.scrollHeight - h;
  }
  function onIncoming(m) {
    if (!m || !m.channel) return;
    if (cur && m.channel === cur.slug) { var isNew = !msgs[m.id]; add(m); render(m.user_id === me.id); if (isNew && document.hidden) document.title = "（新訊息）聊天室 · Palm State RolePlay"; }
    else if (m.user_id !== me.id && !m.deleted) { unread[m.channel] = (unread[m.channel] || 0) + 1; renderChannels(); }
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) document.title = "聊天室 · Palm State RolePlay"; });

  /* ---------- 即時連線（Realtime），失敗時改用輪詢 ---------- */
  function setLive(on) { live = on; var l = document.getElementById("live"); l.classList.toggle("on", on); l.textContent = on ? "即時連線" : "自動更新"; }
  function connect() {
    try {
      rt = db.channel("psrp-chat", { config: { presence: { key: me.id } } })
        .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, function (p) { onIncoming(p.new); })
        .on("presence", { event: "sync" }, function () { renderOnline(rt.presenceState()); })
        .subscribe(function (status) {
          if (status === "SUBSCRIBED") { setLive(true); rt.track({ name: myName, at: Date.now() }); }
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setLive(false);
        });
    } catch (e) { setLive(false); }
  }
  function renderOnline(state) {
    var names = []; Object.keys(state || {}).forEach(function (k) { var s = state[k][0]; if (s && s.name && names.indexOf(s.name) === -1) names.push(s.name); });
    var o = document.getElementById("online"); o.innerHTML = "";
    o.appendChild(el("b", null, "線上 " + names.length + " 人"));
    var ul = el("ul"); names.slice(0, 50).forEach(function (n) { ul.appendChild(el("li", null, n)); }); o.appendChild(ul);
  }
  setInterval(async function () {
    if (!cur || document.hidden || live) return;
    var r = await db.from("chat_messages").select("*").eq("channel", cur.slug).gt("id", lastId).order("id").limit(100);
    (r.data || []).forEach(onIncoming);
  }, 4000);

  /* ---------- 送出 ---------- */
  function grow() { input.style.height = "auto"; input.style.height = Math.min(160, input.scrollHeight) + "px"; document.getElementById("cnt").textContent = input.value.length + " / 500"; }
  input.addEventListener("input", grow);
  input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById("compose").requestSubmit(); } });
  document.getElementById("compose").addEventListener("submit", async function (e) {
    e.preventDefault();
    var v = input.value.trim(), err = document.getElementById("err"); err.textContent = "";
    if (!v || !cur) return;
    var btn = document.getElementById("send"); btn.disabled = true;
    var r = await db.rpc("chat_send", { p_channel: cur.slug, p_body: v });
    btn.disabled = false;
    if (r.error) { err.textContent = PSRP.errText(r.error); return; }
    input.value = ""; grow(); input.focus();
    if (!live) { var n = await db.from("chat_messages").select("*").eq("channel", cur.slug).gt("id", lastId).order("id"); (n.data || []).forEach(onIncoming); }
  });
  /* ---------- Staff：管理頻道 ---------- */
  var ROLES = [["any", "所有會員"], ["member", "白名單成員"], ["police", "LAPD 成員"], ["fire", "LAFD 成員"], ["ems", "EMS 成員"], ["staff", "管理團隊（Staff）"], ["admin", "僅最高管理"]];
  function manage() {
    var list = channels.map(function (c) { return { slug: c.slug, title: c.title, description: c.description, view_role: c.view_role, orig: true }; });
    var removed = [];
    var d = el("div", { class: "dlg", role: "dialog", "aria-modal": "true", "aria-label": "管理頻道" }), bx = el("div", { class: "box" });
    var hd = el("header"); hd.appendChild(el("h3", null, "管理聊天室頻道"));
    var x = el("button", { type: "button", class: "btn-sec" }, "關閉"); x.addEventListener("click", function () { d.remove(); }); hd.appendChild(x);
    var bd = el("div", { class: "bd" }), ft = el("div", { class: "ft" });
    function draw() {
      bd.innerHTML = "";
      bd.appendChild(el("p", { class: "note", style: "margin:0" }, "修改頻道名稱、說明、誰看得到，並調整順序。刪除頻道會一併刪除裡面所有訊息。"));
      var h = el("div", { class: "chead" }); ["頻道名稱", "說明", "誰可以看與發言", ""].forEach(function (t) { h.appendChild(el("span", null, t)); }); bd.appendChild(h);
      list.forEach(function (c, i) {
        var r = el("div", { class: "crow" });
        var t = el("input", { maxlength: "30", placeholder: "頻道名稱", "aria-label": "頻道名稱" }); t.value = c.title; t.addEventListener("input", function () { c.title = t.value; });
        var ds = el("input", { maxlength: "80", placeholder: "說明（可留空）", "aria-label": "說明" }); ds.value = c.description; ds.addEventListener("input", function () { c.description = ds.value; });
        var rl = el("select", { "aria-label": "權限" }); ROLES.forEach(function (o) { rl.appendChild(el("option", { value: o[0] }, o[1])); }); rl.value = c.view_role; rl.addEventListener("change", function () { c.view_role = rl.value; });
        var ops = el("div", { class: "ops" });
        var up = el("button", { type: "button", title: "上移" }, "↑"), dn = el("button", { type: "button", title: "下移" }, "↓"), del = el("button", { type: "button", class: "del" }, "刪除");
        up.disabled = i === 0; dn.disabled = i === list.length - 1;
        up.addEventListener("click", function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); draw(); });
        dn.addEventListener("click", function () { list.splice(i + 1, 0, list.splice(i, 1)[0]); draw(); });
        del.addEventListener("click", function () { if (c.orig && !confirm("刪除「" + c.title + "」？裡面的所有訊息都會一起刪除，無法復原。")) return; if (c.orig) removed.push(c.slug); list.splice(i, 1); draw(); });
        ops.appendChild(up); ops.appendChild(dn); ops.appendChild(del);
        r.appendChild(t); r.appendChild(ds); r.appendChild(rl); r.appendChild(ops); bd.appendChild(r);
      });
    }
    var add = el("button", { type: "button", class: "btn-sec" }, "＋ 新增頻道");
    add.addEventListener("click", function () { list.push({ slug: "c" + Date.now().toString(36), title: "", description: "", view_role: "any", orig: false }); draw(); var ins = bd.querySelectorAll(".crow input"); ins[ins.length - 2].focus(); });
    var msg = el("span", { class: "form-msg", role: "status" });
    var save = el("button", { type: "button", class: "btn-primary" }, "儲存");
    save.addEventListener("click", async function () {
      msg.className = "form-msg";
      if (list.some(function (c) { return !c.title.trim(); })) { msg.className = "form-msg err"; msg.textContent = "每個頻道都要有名稱。"; return; }
      if (!list.length) { msg.className = "form-msg err"; msg.textContent = "至少要保留一個頻道。"; return; }
      save.disabled = true; msg.textContent = "儲存中…";
      try {
        for (var i = 0; i < removed.length; i++) { var r1 = await db.from("chat_channels").delete().eq("slug", removed[i]); if (r1.error) throw r1.error; }
        var rows = list.map(function (c, i) { return { slug: c.slug, title: c.title.trim(), description: c.description.trim(), view_role: c.view_role, sort: (i + 1) * 10 }; });
        var r2 = await db.from("chat_channels").upsert(rows); if (r2.error) throw r2.error;
        var r3 = await db.from("chat_channels").select("*").order("sort"); channels = r3.data || channels;
        d.remove();
        var still = channels.some(function (c) { return cur && c.slug === cur.slug; });
        if (still) { cur = channels.filter(function (c) { return c.slug === cur.slug; })[0]; renderChannels(); document.getElementById("ch-title").textContent = (cur.view_role === "any" ? "# " : "🔒 ") + cur.title; document.getElementById("ch-desc").textContent = cur.description; }
        else open(channels[0].slug);
      } catch (err) { save.disabled = false; msg.className = "form-msg err"; msg.textContent = PSRP.errText(err); }
    });
    var left = el("div"); left.appendChild(add); ft.appendChild(left);
    var right = el("div", { style: "display:flex;gap:10px;align-items:center" }); right.appendChild(msg); right.appendChild(save); ft.appendChild(right);
    draw(); bx.appendChild(hd); bx.appendChild(bd); bx.appendChild(ft); d.appendChild(bx); document.body.appendChild(d);
  }
  document.getElementById("mgr").addEventListener("click", manage);
  document.getElementById("mb").addEventListener("click", function () { document.getElementById("app").classList.toggle("open"); });

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    var gate = document.getElementById("gate");
    if (!db) { gate.appendChild(el("div", { class: "notice warn" }, "聊天室暫時無法使用。")); return; }
    me = await PSRP.profile();
    if (!me) { gate.style.paddingTop = "20px"; PSRP.mountAuthForm(gate, function () { location.reload(); }, "聊天室僅限網站會員使用，請先登入或註冊帳號。"); return; }
    staff = PSRP.hasRole(me, "admin") || PSRP.hasRole(me, "support");
    myName = me.display_name || "";
    var r = await db.from("chat_channels").select("*").order("sort");
    if (r.error || !r.data.length) { gate.appendChild(el("div", { class: "notice warn" }, "聊天室尚未開放。")); return; }
    channels = r.data;
    document.getElementById("app").hidden = false;
    document.getElementById("mgr").hidden = !staff;
    var saved = null; try { saved = localStorage.getItem("psrp-chat-ch"); } catch (e) { /* 略過 */ }
    var want = location.hash.replace("#", "") || saved;
    await open(channels.some(function (c) { return c.slug === want; }) ? want : channels[0].slug);
    connect();
    if (window.PSRPVoice) window.PSRPVoice.init({ db: db, me: me, staff: staff, el: el, name: myName });
  }
  start();
})();
