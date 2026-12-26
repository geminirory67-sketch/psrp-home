/* 法典工具：開單計算機、單條連結、常用罪名收藏 */
window.__lawTools = (function () {
  var DATA = {}, LS_CART = "psrp-law-cart", LS_FAV = "psrp-law-fav";
  var CAP_T = 90, CAP_F = 60000, api = { toast: function () {}, reveal: function () {} };
  var cart = load(LS_CART, []), favs = load(LS_FAV, []);

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return Array.isArray(v) ? v : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function num(s) { return parseInt(String(s || "").replace(/,/g, ""), 10) || 0; }
  function money(n) { return "$" + n.toLocaleString("en-US"); }

  /* 解析一個版本的刑度文字，例如「罰金 $3,000（$2,000–4,000）；刑期 5 分（3–8）；沒收」 */
  function parseVer(txt) {
    var v = { fine: null, time: null, extras: [] };
    txt.split("；").forEach(function (seg) {
      seg = seg.trim(); if (!seg) return; var m;
      if ((m = seg.match(/^\+?(?:罰金|行政罰鍰)\s*\$([\d,]+)(?:（\$([\d,]+)–\$?([\d,]+)）)?/))) {
        v.fine = [num(m[1]), num(m[2] || m[1]), num(m[3] || m[1])]; return;
      }
      if ((m = seg.match(/^\+?刑期\s*(\d+)\s*分(?:（(\d+)–(\d+)）)?/))) {
        v.time = [+m[1], +(m[2] || m[1]), +(m[3] || m[1])]; return;
      }
      v.extras.push(seg);
    });
    return v;
  }
  function parsePen(td) {
    var lines = td.innerHTML.split(/<br\s*\/?>/i).map(function (h) { var d = document.createElement("div"); d.innerHTML = h; return d.textContent.trim(); }).filter(Boolean);
    var m = null, f = null, extra = [], std = null;
    lines.forEach(function (l) {
      if (/^輕罪：/.test(l)) m = parseVer(l.slice(3));
      else if (/^重罪：/.test(l)) f = parseVer(l.slice(3));
      else if (/^附加處分：/.test(l)) extra = l.slice(5).split("；").filter(Boolean);
      else if (!std) std = parseVer(l);
    });
    if (m && f) { m.extras = m.extras.concat(extra); f.extras = f.extras.concat(extra); return { m: m, f: f }; }
    return std ? { std: std } : null;
  }

  function decorate() {
    [].forEach.call(document.querySelectorAll("#book-law td.sec"), function (td) {
      var code = td.querySelector("code"); if (!code) return;
      var c = code.textContent.trim(); if (!/^[A-Z]{2}-\d{3}$/.test(c)) return;
      var tr = td.parentNode, cells = tr.children;
      var grade = cells[3] ? cells[3].textContent.trim() : "";
      var pen = cells[4] ? parsePen(cells[4]) : null;
      var ok = !!pen && /^(F|W|M|I|加重|行政)$/.test(grade) &&
        (!!pen.m || !!pen.std.fine || !!pen.std.time || (grade === "行政" && pen.std.extras.length > 0));
      tr.id = c;
      DATA[c] = { code: c, sec: td.firstChild.textContent.trim(), name: cells[1] ? cells[1].textContent.trim() : "", grade: grade, pen: ok ? pen : null };
      var bar = document.createElement("span"); bar.className = "lt";
      bar.innerHTML = (ok ? '<button type="button" class="lt-add" data-act="add" data-code="' + c + '" title="加入開單計算機">＋開單</button>' : "") +
        '<button type="button" class="lt-fav" data-act="fav" data-code="' + c + '" title="加入／移除常用罪名" aria-label="常用罪名"></button>' +
        '<button type="button" class="lt-link" data-act="link" data-code="' + c + '" title="複製這條的連結" aria-label="複製連結">🔗</button>';
      td.appendChild(bar);
    });
    favs = favs.filter(function (c) { return DATA[c]; });
    cart = cart.filter(function (it) { return DATA[it.code] && DATA[it.code].pen; });
    syncFavMarks();
  }

  /* ---------- 開單計算機 ---------- */
  function verOf(it) { var p = DATA[it.code].pen; return p.std || p[it.ver] || p.m; }
  function lineOf(it) {
    var v = verOf(it), q = it.qty || 1, k = it.max ? 2 : 0;
    return { fine: (v.fine ? v.fine[k] : 0) * q, time: (v.time ? v.time[k] : 0) * q, extras: v.extras };
  }
  function totals() {
    var f = 0, t = 0, ex = [];
    cart.forEach(function (it) { var l = lineOf(it); f += l.fine; t += l.time; l.extras.forEach(function (e) { if (ex.indexOf(e) < 0) ex.push(e); }); });
    return { fine: Math.min(f, CAP_F), time: Math.min(t, CAP_T), rawFine: f, rawTime: t, extras: ex };
  }
  function add(code) {
    var d = DATA[code]; if (!d || !d.pen) return;
    var it = cart.filter(function (x) { return x.code === code; })[0];
    if (it) it.qty = Math.min(9, (it.qty || 1) + 1);
    else cart.push({ code: code, ver: d.pen.std ? "std" : "m", max: false, qty: 1 });
    save(LS_CART, cart); renderCart();
    api.toast("已加入開單：" + code + " " + d.name);
    fab.classList.remove("bump"); void fab.offsetWidth; fab.classList.add("bump");
  }
  function copyText() {
    var t = totals(), out = ["【PSRP 開單】"];
    cart.forEach(function (it, i) {
      var d = DATA[it.code], l = lineOf(it), tag = [];
      if (it.ver === "m") tag.push("輕罪版"); if (it.ver === "f") tag.push("重罪版"); if (it.max) tag.push("以上限計");
      out.push((i + 1) + ". " + d.code + " " + d.sec + " " + d.name + (tag.length ? "（" + tag.join("、") + "）" : "") + (it.qty > 1 ? " ×" + it.qty : "") +
        "｜罰金 " + money(l.fine) + "｜刑期 " + l.time + " 分");
    });
    out.push("合計：罰金 " + money(t.fine) + "｜刑期 " + t.time + " 分" +
      (t.rawTime > CAP_T || t.rawFine > CAP_F ? "（已套用單次逮捕上限，原計 " + money(t.rawFine) + "／" + t.rawTime + " 分）" : ""));
    if (t.extras.length) out.push("附加處分：" + t.extras.join("；"));
    return out.join("\n");
  }
  function copy(text, msg) {
    function done() { api.toast(msg); }
    try { navigator.clipboard.writeText(text).then(done, function () { prompt("請複製以下內容：", text); }); }
    catch (e) { prompt("請複製以下內容：", text); }
  }

  var fab, panel, listEl, totEl;
  function buildCart() {
    fab = document.createElement("button"); fab.type = "button"; fab.id = "lt-fab"; fab.setAttribute("aria-controls", "lt-cart");
    fab.addEventListener("click", function () { panel.hidden = !panel.hidden; fab.setAttribute("aria-expanded", String(!panel.hidden)); });
    panel = document.createElement("aside"); panel.id = "lt-cart"; panel.hidden = true; panel.setAttribute("aria-label", "開單計算機");
    panel.innerHTML = '<div class="lt-h"><b>🧾 開單計算機</b><button type="button" class="lt-x" aria-label="關閉">✕</button></div>' +
      '<div class="lt-list"></div><div class="lt-tot"></div>' +
      '<p class="lt-note">同一行為觸犯數條只開最重的一條；加重事由請另外加入。單次逮捕上限 90 分鐘、$60,000。</p>' +
      '<div class="lt-acts"><button type="button" class="lt-copy">複製開單內容</button><button type="button" class="lt-clear">清空</button></div>';
    listEl = panel.querySelector(".lt-list"); totEl = panel.querySelector(".lt-tot");
    panel.querySelector(".lt-x").addEventListener("click", function () { panel.hidden = true; });
    panel.querySelector(".lt-copy").addEventListener("click", function () { if (cart.length) copy(copyText(), "已複製開單內容"); });
    panel.querySelector(".lt-clear").addEventListener("click", function () { if (!cart.length || confirm("清空開單計算機？")) { cart = []; save(LS_CART, cart); renderCart(); } });
    listEl.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var i = +b.getAttribute("data-i"), it = cart[i]; if (!it) return;
      var a = b.getAttribute("data-a");
      if (a === "rm") cart.splice(i, 1);
      else if (a === "ver") it.ver = b.getAttribute("data-v");
      else if (a === "max") it.max = !it.max;
      else if (a === "minus") it.qty = Math.max(1, (it.qty || 1) - 1);
      else if (a === "plus") it.qty = Math.min(9, (it.qty || 1) + 1);
      else if (a === "go") { location.hash = "#" + it.code; return; }
      save(LS_CART, cart); renderCart();
    });
    document.body.appendChild(panel); document.body.appendChild(fab);
  }
  function renderCart() {
    fab.innerHTML = "🧾 開單 <b>" + cart.length + "</b>";
    fab.classList.toggle("has", cart.length > 0);
    if (!cart.length) { listEl.innerHTML = '<p class="lt-empty">還沒有罪名。在條號下按「＋開單」加入。</p>'; totEl.innerHTML = ""; return; }
    listEl.innerHTML = cart.map(function (it, i) {
      var d = DATA[it.code], l = lineOf(it), w = !d.pen.std;
      return '<div class="lt-item"><div class="lt-t"><button type="button" class="lt-go" data-a="go" data-i="' + i + '">' + esc(d.code) + "</button> " + esc(d.name) +
        '<button type="button" class="lt-rm" data-a="rm" data-i="' + i + '" aria-label="移除">✕</button></div>' +
        '<div class="lt-ctl">' +
        (w ? '<span class="lt-seg"><button type="button" data-a="ver" data-v="m" data-i="' + i + '" aria-pressed="' + (it.ver === "m") + '">輕罪版</button><button type="button" data-a="ver" data-v="f" data-i="' + i + '" aria-pressed="' + (it.ver === "f") + '">重罪版</button></span>' : "") +
        '<button type="button" class="lt-tg" data-a="max" data-i="' + i + '" aria-pressed="' + !!it.max + '">以上限計</button>' +
        '<span class="lt-q"><button type="button" data-a="minus" data-i="' + i + '" aria-label="減少">−</button><b>×' + (it.qty || 1) + '</b><button type="button" data-a="plus" data-i="' + i + '" aria-label="增加">＋</button></span>' +
        '</div><div class="lt-v">罰金 ' + money(l.fine) + "　刑期 " + l.time + " 分</div></div>";
    }).join("");
    var t = totals(), capped = t.rawTime > CAP_T || t.rawFine > CAP_F;
    totEl.innerHTML = '<div class="lt-sum"><span>合計</span><b>' + money(t.fine) + "</b><b>" + t.time + " 分</b></div>" +
      (capped ? '<p class="lt-cap">已套用單次逮捕上限（原計 ' + money(t.rawFine) + "／" + t.rawTime + " 分）</p>" : "") +
      (t.extras.length ? '<p class="lt-ex">附加處分：' + esc(t.extras.join("；")) + "</p>" : "");
  }

  /* ---------- 常用罪名 ---------- */
  var favBox;
  function syncFavMarks() {
    [].forEach.call(document.querySelectorAll("#book-law tr[id]"), function (tr) { tr.classList.toggle("is-fav", favs.indexOf(tr.id) >= 0); });
  }
  function toggleFav(code) {
    var i = favs.indexOf(code);
    if (i >= 0) favs.splice(i, 1); else favs.push(code);
    save(LS_FAV, favs); syncFavMarks(); renderFavs();
    api.toast(i >= 0 ? "已從常用移除" : "已加入常用罪名");
  }
  function renderFavs() {
    if (!favBox) return;
    favBox.hidden = !favs.length;
    favBox.querySelector(".lt-favs").innerHTML = favs.map(function (c) {
      var d = DATA[c];
      return '<span class="lt-fc"><a href="#' + c + '"><b>' + c + "</b> " + esc(d.name.split(" ")[0]) + "</a>" +
        (d.pen ? '<button type="button" data-act="add" data-code="' + c + '" title="加入開單">＋</button>' : "") +
        '<button type="button" data-act="fav" data-code="' + c + '" title="移除" aria-label="移除">✕</button></span>';
    }).join("");
  }

  /* 開單計算機只給警察（LAPD、LAPD 高層、管理團隊）：法典網站要另外登入一次 */
  function modal(node) {
    var m = document.createElement("div"); m.className = "lt-modal";
    var box = document.createElement("div"); box.className = "lt-mbox";
    var x = document.createElement("button"); x.type = "button"; x.className = "lt-mx"; x.textContent = "✕"; x.setAttribute("aria-label", "關閉");
    x.addEventListener("click", function () { m.remove(); });
    m.addEventListener("click", function (e) { if (e.target === m) m.remove(); });
    box.appendChild(x); box.appendChild(node); m.appendChild(box); document.body.appendChild(m);
  }
  async function gate() {
    var slot = document.getElementById("law-acct");
    if (!window.PSRP || !PSRP.client || !slot) return;
    var me = null;
    try { me = await PSRP.profile(); } catch (e) { me = null; }
    slot.innerHTML = "";
    if (me) {
      if (PSRP.hasRole(me, "police")) document.body.classList.add("can-ticket");
      var n = document.createElement("span"); n.className = "la-name"; n.textContent = me.display_name || me.email || "已登入";
      var o = document.createElement("button"); o.type = "button"; o.textContent = "登出";
      o.addEventListener("click", function () { PSRP.signOut ? PSRP.signOut() : location.reload(); });
      slot.appendChild(n); slot.appendChild(o);
    } else {
      var b = document.createElement("a"); b.href = "/apply/"; b.textContent = "登入";
      b.title = "LAPD 成員登入後可以使用開單計算機";
      slot.appendChild(b);
    }
  }

  function init(a) {
    api = a || api;
    gate();
    buildCart(); renderCart();
    var book = document.getElementById("book-law");
    favBox = document.createElement("div"); favBox.id = "lt-favbox"; favBox.hidden = true;
    favBox.innerHTML = '<h4>★ 常用罪名</h4><div class="lt-favs"></div>';
    book.parentNode.insertBefore(favBox, book);
    renderFavs();
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b) return;
      var c = b.getAttribute("data-code"), act = b.getAttribute("data-act");
      if (act === "add") add(c);
      else if (act === "fav") toggleFav(c);
      else if (act === "link") copy(location.href.split("#")[0] + "#" + c, "已複製連結：" + c);
    });
  }
  return { decorate: decorate, init: init, data: DATA };
})();
