(function () {
  var LAW_URL = "/law/";
  var MARK = /<!--\s*quiz-roles:\s*([\w,\s-]*)-->/;
  var CLS = { F: "F 重罪", W: "W 可重可輕", M: "M 輕罪", I: "I 違規" };
  var el = PSRP.el, me = null, rows = [], parts = {}, qs = [], cur = 0, right = 0, wrongs = [];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function plain(s) {
    return String(s || "").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/\\([\\|*_`~\[\]])/g, "$1")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
  }
  function num(s) { return parseInt(String(s || "").replace(/,/g, ""), 10) || 0; }
  function money(n) { return "$" + n.toLocaleString("en-US"); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function splitRow(l) {
    var t = l.trim().replace(/^\|/, "").replace(/\|$/, ""), out = [], c = "", i;
    for (i = 0; i < t.length; i++) {
      if (t[i] === "\\" && i + 1 < t.length) { c += t[i] + t[i + 1]; i++; }
      else if (t[i] === "|") { out.push(c.trim()); c = ""; }
      else c += t[i];
    }
    out.push(c.trim()); return out;
  }
  function ver(txt) {
    var v = { fine: 0, time: 0 }, m;
    if ((m = txt.match(/罰金\s*\$([\d,]+)/))) v.fine = num(m[1]);
    if ((m = txt.match(/刑期\s*(\d+)\s*分/))) v.time = +m[1];
    return v;
  }
  /* 從法典 Markdown 取出有 MDT 代碼、有等級的條文 */
  function parseLaw(src) {
    var lines = src.replace(/\r\n?/g, "\n").split("\n"), part = "", out = [], i = 0;
    while (i < lines.length) {
      var l = lines[i], m;
      if ((m = l.match(/^##\s+(第.+?編)\s*(\S+)/))) { part = m[1] + " " + m[2].replace(/\s.*$/, ""); i++; continue; }
      if (/^\s*\|/.test(l) && /^\s*\|[\s:|-]+\|?\s*$/.test(lines[i + 1] || "")) {
        var head = splitRow(l), j = i + 2, law = head.length === 5 && head.indexOf("等級") >= 0;
        while (j < lines.length && /^\s*\|/.test(lines[j])) {
          if (law) {
            var c = splitRow(lines[j]), code = (c[0].match(/<code>([^<]+)<\/code>/) || [])[1], g = plain(c[3]);
            if (code && CLS[g]) {
              var penLines = c[4].split("<br>").map(plain), r = { code: code, sec: plain(c[0].replace(/<br>.*$/, "")), name: plain(c[1]), grade: g, pen: plain(c[4]), part: part, prefix: code.split("-")[0] };
              if (g === "W") {
                penLines.forEach(function (x) { if (/^輕罪：/.test(x)) r.m = ver(x); if (/^重罪：/.test(x)) r.f = ver(x); });
              } else r.v = ver(penLines[0] || "");
              out.push(r);
              if (!parts[r.prefix]) parts[r.prefix] = part;
            }
          }
          j++;
        }
        i = j; continue;
      }
      i++;
    }
    return out;
  }

  function opts4(correct, pool, fmt) {
    var seen = {}, list = [correct]; seen[fmt(correct)] = 1;
    shuffle(pool.slice()).forEach(function (x) { if (list.length < 4 && !seen[fmt(x)]) { seen[fmt(x)] = 1; list.push(x); } });
    return list.length === 4 ? shuffle(list.map(fmt)) : null;
  }
  function make(pool, n) {
    var out = [], tries = 0;
    while (out.length < n && tries < n * 30) {
      tries++;
      var r = pick(pool), t = Math.floor(Math.random() * 4), q = null;
      if (t === 0) q = { text: "「" + r.name + "」屬於哪一級？", hint: r.sec, opts: shuffle(Object.keys(CLS).map(function (k) { return CLS[k]; })), ans: CLS[r.grade] };
      else if (t === 1) {
        var v = r.v || r.f, lab = r.v ? "" : "（重罪版）";
        if (!v || !v.fine) continue;
        var fines = pool.map(function (x) { return (x.v || x.f || {}).fine; }).filter(Boolean);
        var o = opts4(v.fine, fines, money); if (!o) continue;
        q = { text: "「" + r.name + "」" + lab + "的預設罰金是多少？", hint: r.sec, opts: o, ans: money(v.fine) };
      } else if (t === 2) {
        var v2 = r.v || r.f, lab2 = r.v ? "" : "（重罪版）";
        if (!v2 || !v2.time) continue;
        var times = pool.map(function (x) { return (x.v || x.f || {}).time; }).filter(Boolean);
        var o2 = opts4(v2.time, times, function (x) { return x + " 分鐘"; }); if (!o2) continue;
        q = { text: "「" + r.name + "」" + lab2 + "的預設刑期是多少？", hint: r.sec, opts: o2, ans: v2.time + " 分鐘" };
      } else {
        var same = pool.filter(function (x) { return x.prefix === r.prefix && x.code !== r.code; });
        var o3 = opts4(r, same.length >= 3 ? same : pool, function (x) { return x.name; }); if (!o3) continue;
        q = { text: "MDT 代碼 " + r.code + " 是哪一條罪？", hint: "", opts: o3, ans: r.name };
      }
      if (out.some(function (x) { return x.text === q.text; })) continue;
      q.row = r; out.push(q);
    }
    return out;
  }

  var play = document.getElementById("play"), result = document.getElementById("result"), setup = document.getElementById("setup");
  function start() {
    var sc = document.getElementById("scope").value, n = +document.getElementById("n").value;
    var pool = rows.filter(function (r) { return !sc || r.prefix === sc; });
    qs = make(pool, n); cur = 0; right = 0; wrongs = [];
    if (!qs.length) { alert("這個範圍的條文不夠出題，請換一個範圍。"); return; }
    setup.hidden = true; result.hidden = true; play.hidden = false; show();
  }
  function show() {
    var q = qs[cur];
    play.innerHTML = '<div class="prog"><span>第 ' + (cur + 1) + " / " + qs.length + ' 題</span><span>答對 ' + right + '</span></div><div class="bar"><i style="width:' + (cur / qs.length * 100) + '%"></i></div>' +
      '<p class="qtext">' + esc(q.text) + (q.hint ? "<small>" + esc(q.hint) + "</small>" : "") + '</p><div class="opts"></div>';
    var box = play.querySelector(".opts");
    q.opts.forEach(function (o) {
      var b = el("button", { type: "button" }, o);
      b.addEventListener("click", function () { answer(b, o); });
      box.appendChild(b);
    });
  }
  function answer(btn, o) {
    var q = qs[cur], ok = o === q.ans;
    if (ok) right++; else wrongs.push({ q: q, pick: o });
    [].forEach.call(play.querySelectorAll(".opts button"), function (b) {
      b.disabled = true;
      if (b.textContent === q.ans) b.classList.add("right");
      else if (b === btn) b.classList.add("wrong");
    });
    var r = q.row, ex = el("div", { class: "explain" });
    ex.innerHTML = (ok ? "✓ 答對了。" : "✗ 正確答案：<b>" + esc(q.ans) + "</b>") + "<br>" + esc(r.code + " " + r.sec + " " + r.name) + "（" + esc(r.grade) + "）<br>" + esc(r.pen).replace(/\n/g, "<br>") +
      '<br><a href="' + LAW_URL + "#" + encodeURIComponent(r.code) + '" target="_blank" rel="noopener">在法典中查看 ↗</a>';
    play.appendChild(ex);
    var nx = el("button", { type: "button", class: "btn-primary next" }, cur + 1 < qs.length ? "下一題" : "看結果");
    nx.addEventListener("click", function () { cur++; if (cur < qs.length) show(); else finish(); });
    play.appendChild(nx); nx.focus();
  }
  function finish() {
    play.hidden = true; result.hidden = false;
    var pct = Math.round(right / qs.length * 100);
    result.innerHTML = "<h3>測驗結果</h3><div class=\"score\">" + right + " / " + qs.length + "</div><p class=\"sub\">正確率 " + pct + "%" + (pct >= 80 ? "，表現很好！" : pct >= 60 ? "，再複習一下錯的題目。" : "，建議先讀一遍法典再試。") + "</p>";
    if (wrongs.length) {
      var rv = el("div", { class: "review" });
      wrongs.forEach(function (w) {
        var it = el("div", { class: "it" }), r = w.q.row;
        it.innerHTML = "<b>" + esc(w.q.text) + "</b>你的答案：" + esc(w.pick) + "　正確：" + esc(w.q.ans) + '<br><a href="' + LAW_URL + "#" + encodeURIComponent(r.code) + '" target="_blank" rel="noopener">' + esc(r.code + " " + r.sec) + " ↗</a>";
        rv.appendChild(it);
      });
      result.appendChild(el("h3", { style: "margin-top:18px" }, "答錯的題目"));
      result.appendChild(rv);
    }
    var again = el("button", { type: "button", class: "btn-primary", style: "margin-top:16px" }, "再測一次");
    again.addEventListener("click", function () { result.hidden = true; setup.hidden = false; });
    result.appendChild(again);
  }
  document.getElementById("start").addEventListener("click", start);

  /* ---------- 權限 ---------- */
  function rolesOf(src) { var m = String(src || "").match(MARK); return m ? m[1].split(",").map(function (x) { return x.trim(); }).filter(Boolean) : ["admin"]; }
  function isAdmin(p) { return !!(p && p.roles && p.roles.indexOf("admin") !== -1); }
  function allowed(p, roles) { return isAdmin(p) || roles.some(function (r) { return r !== "admin" && PSRP.hasRole(p, r); }); }
  function permUI(roles) {
    var box = document.getElementById("perm"), list = document.getElementById("perm-list");
    box.hidden = false; list.innerHTML = "";
    Object.keys(PSRP.ROLE_NAMES).forEach(function (k) {
      if (k === "admin") return;
      var lab = el("label"), cb = el("input", { type: "checkbox", value: k });
      cb.checked = roles.indexOf(k) !== -1;
      lab.appendChild(cb); lab.appendChild(document.createTextNode(PSRP.ROLE_NAMES[k] + "（" + k + "）"));
      list.appendChild(lab);
    });
    document.getElementById("perm-save").addEventListener("click", async function () {
      var msg = document.getElementById("perm-msg"), btn = this;
      var pickd = ["admin"].concat([].filter.call(list.querySelectorAll("input"), function (c) { return c.checked; }).map(function (c) { return c.value; }));
      btn.disabled = true; msg.textContent = "儲存中…";
      var r = await PSRP.client.from("documents").select("source, updated_at").eq("slug", "law").maybeSingle();
      if (r.error || !r.data) { btn.disabled = false; msg.textContent = "讀取法典失敗：" + (r.error ? PSRP.errText(r.error) : "找不到"); return; }
      var line = "<!-- quiz-roles: " + pickd.join(",") + " -->", src = r.data.source;
      src = MARK.test(src) ? src.replace(MARK, line) : line + "\n\n" + src;
      var u = await PSRP.client.from("documents").update({ source: src }).eq("slug", "law").eq("updated_at", r.data.updated_at).select("updated_at").maybeSingle();
      btn.disabled = false;
      if (u.error || !u.data) { msg.textContent = "儲存失敗：" + (u.error ? PSRP.errText(u.error) : "法典剛被其他人修改，請重新整理後再試。"); return; }
      try { localStorage.removeItem("psrp-doc-law"); } catch (e) {}
      msg.textContent = "✓ 已儲存。可使用的身分：" + pickd.map(function (k) { return PSRP.ROLE_NAMES[k] || k; }).join("、");
    });
  }

  async function startApp() {
    PSRP.mountAccountChip(document.getElementById("account"));
    var gate = document.getElementById("gate");
    if (!PSRP.client) { gate.appendChild(el("div", { class: "notice warn" }, "帳號系統尚未啟用。")); return; }
    me = await PSRP.profile();
    if (!me) { PSRP.mountAuthForm(gate, function () { location.reload(); }, "警校測驗需要登入。"); return; }
    gate.appendChild(el("p", { class: "sub" }, "讀取法典中…"));
    var r = await PSRP.client.from("documents").select("source").eq("slug", "law").maybeSingle();
    gate.innerHTML = "";
    if (r.error || !r.data) { gate.appendChild(el("div", { class: "notice warn" }, "讀取法典失敗，請稍後再試。")); return; }
    var roles = rolesOf(r.data.source);
    if (!allowed(me, roles)) { gate.appendChild(el("div", { class: "notice" }, "警校測驗目前沒有開放給你的身分。如需使用，請聯絡管理團隊。")); return; }
    rows = parseLaw(r.data.source);
    if (rows.length < 8) { gate.appendChild(el("div", { class: "notice warn" }, "法典裡可以出題的條文太少（需要有 MDT 代碼的新版法典）。")); return; }
    var sel = document.getElementById("scope");
    Object.keys(parts).forEach(function (k) { sel.appendChild(el("option", { value: k }, parts[k] + "（" + k + "）")); });
    document.getElementById("app").hidden = false;
    if (isAdmin(me)) permUI(roles);
  }
  startApp();
})();
