window.__initBook = function () {
  var ALIAS = {
    "搶劫": ["強盜", "robbery", "劫", "211"], "搶": ["強盜", "robbery", "搶"], "打劫": ["強盜", "robbery"],
    "偷": ["竊", "theft", "偷"], "偷車": ["車輛", "10851", "劫車", "auto"], "小偷": ["竊", "theft"],
    "殺人": ["謀殺", "殺人", "murder", "manslaughter", "187"], "殺": ["殺", "murder"],
    "酒駕": ["酒駕", "dui", "23152", "酒醉", "酒後", "酒精"], "毒駕": ["毒駕", "藥駕", "dui"], "喝酒": ["酒", "alcohol"],
    "毒": ["毒", "drug", "h&s", "管制物質", "narcotic"], "吸毒": ["毒", "施用", "under the influence"],
    "槍": ["槍", "firearm", "gun"], "刀": ["刀", "knife", "dagger", "blade"],
    "超速": ["速", "speed", "mph"], "飆車": ["競速", "23109", "炫技", "racing"], "甩尾": ["炫技", "sideshow", "23109"],
    "闖紅燈": ["紅燈", "21453"], "逃逸": ["逃逸", "逃避", "hit and run", "evad"], "逃避警察": ["逃避", "evad", "2800"],
    "襲警": ["警察", "officer"], "拒捕": ["抗拒", "resist", "148", "69"], "打人": ["暴行", "攻擊", "battery", "assault"],
    "打架": ["打鬥", "暴行", "battery", "415"], "綁票": ["綁架", "kidnap"], "人質": ["人質", "hostage"],
    "炸彈": ["爆裂", "destructive", "bomb", "explos"], "賄賂": ["賄", "brib"], "貪污": ["賄", "侵占", "corrupt", "brib"],
    "賭": ["賭", "gambl", "簽賭"], "嫖": ["賣淫", "prostitut"], "妓": ["賣淫", "妓", "prostitut"],
    "幫派": ["幫派", "gang", "186.22"], "黑道": ["幫派", "gang"], "大麻": ["大麻", "cannabis"],
    "無照": ["無照", "unlicensed", "without a license", "license"], "駕照": ["駕照", "license"],
    "假證件": ["偽造", "false", "forged", "假"], "詐騙": ["詐", "fraud"], "洗錢": ["洗錢", "launder"],
    "恐嚇": ["恐嚇", "threat", "extortion"], "勒索": ["恐嚇取財", "extortion", "勒"], "保護費": ["恐嚇取財", "extortion"],
    "冒充警察": ["冒充", "impersonat"], "蒙面": ["蒙面", "mask"], "米蘭達": ["米蘭達", "miranda"],
    "搜身": ["搜索", "拍身", "search", "terry", "pat"], "搜索": ["搜索", "search", "warrant"], "保釋": ["保釋", "bail"],
    "越獄": ["脫逃", "escape"], "監獄": ["監", "prison", "jail"], "家暴": ["家庭", "家暴", "domestic", "273"],
    "罰單": ["違規", "infraction", "罰金", "citation"], "停車": ["停車", "parking"], "手機": ["手機", "phone"],
    "安全帶": ["安全帶", "seatbelt"], "酒吧": ["酒類", "abc", "alcohol"], "釣魚": ["釣魚", "fishing"], "打獵": ["狩獵", "hunt"],
    "選舉": ["選", "elect", "vot"], "租屋": ["租", "tenant", "landlord"], "房東": ["房東", "landlord"],
    "離婚": ["離婚", "divorce"], "工資": ["工資", "wage", "薪"], "遺囑": ["遺囑", "will"],
    "追車": ["追緝", "pursuit", "逃避", "evad"], "追緝": ["追緝", "pursuit", "逃避", "evad"], "追逐": ["追緝", "追逐", "pursuit"], "開槍": ["開槍", "射擊", "deadly", "ois", "致命武力"],
    "代碼": ["code", "代碼"], "暗號": ["code", "代碼"], "10-code": ["10-"], "10碼": ["10-"],
    "升遷": ["晉升", "promotion"], "升職": ["晉升", "promotion"], "薪水": ["薪資", "salary", "pay"],
    "處分": ["懲戒", "處分", "discipline"], "請假": ["請假", "loa", "leave"], "臂章": ["臂章", "stripe"],
    "支援": ["支援", "backup", "code 2", "11-99"], "警察受傷": ["officer down", "11-99", "受傷"],
    "報告": ["報告", "report"], "證物": ["證物", "evidence"], "密錄器": ["密錄", "bwv", "body"],
    "swat": ["swat"], "特警": ["swat", "metro"], "直升機": ["空中", "air"], "警犬": ["k9", "警犬"]
  };
  var main = document.getElementById("main");
  var q = document.getElementById("q");
  var clearBtn = document.getElementById("clear");
  var statusEl = document.getElementById("status");
  var emptyEl = document.getElementById("empty");
  var otherEl = document.getElementById("other");
  var cfRow = document.getElementById("cf");
  var cfLbl = document.getElementById("cf-lbl");
  var active = { F: true, W: true, M: true, I: true };
  var book = "law";
  var NAMES = { law: "加州法典", lapd: "LAPD 部門手冊" };

  function norm(s) { return (s || "").toLowerCase().replace(/[§\s]/g, "").replace(/（/g, "(").replace(/）/g, ")"); }
  function each(sel, fn, root) { [].slice.call((root || document).querySelectorAll(sel)).forEach(fn); }

  var books = {};
  var records = [];
  each(".content", function (cont) {
    var b = cont.getAttribute("data-book");
    var parts = [].slice.call(cont.querySelectorAll("section.part"));
    books[b] = { el: cont, parts: parts, rows: cont.querySelectorAll("tbody tr td.sec").length };
    parts.forEach(function (sec) {
      var partTitle = sec.querySelector(".part-head").textContent;
      var grp = null;
      [].slice.call(sec.children).forEach(function (el) {
        if (el.classList.contains("part-head")) return;
        if (el.tagName === "H3") { grp = document.createElement("div"); grp.className = "grp"; sec.insertBefore(grp, el); grp.appendChild(el); return; }
        if (grp) grp.appendChild(el);
      });
      each("tbody tr, li, pre, :scope > p, .grp > p", function (el) {
        var g = el.closest(".grp"); var h = g ? g.querySelector("h3").textContent : "";
        records.push({ el: el, book: b, sec: sec, text: norm(el.textContent), ctx: norm(h + " " + partTitle), html: el.innerHTML,
          cls: el.tagName === "TR" ? (el.getAttribute("data-cls") || "") : "" });
      }, sec);
    });
  });
  // copy buttons on statute cells
  function bindCopy(td) {
    var tr = td.parentNode; var name = tr.children[1] ? tr.children[1].textContent.trim() : "";
    var b = td.querySelector("button.copy");
    if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "copy"; b.textContent = "複製引用"; td.appendChild(b); }
    else { var nb = b.cloneNode(true); b.replaceWith(nb); b = nb; }
    b.addEventListener("click", function () {
      var cite = td.firstChild.textContent.trim() + " " + name;
      try { navigator.clipboard.writeText(cite).then(function () { toast("已複製：" + cite); }, function () { fallback(cite); }); } catch (e) { fallback(cite); }
    });
  }
  if (window.__lawTools) window.__lawTools.decorate();
  each("td.sec", bindCopy);
  records.forEach(function (r) { if (r.el.tagName === "TR") r.html = r.el.innerHTML; });
  function fallback(t) { var s = document.createElement("span"); s.textContent = t; document.body.appendChild(s); var r = document.createRange(); r.selectNodeContents(s); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast("請按 Ctrl+C 複製"); setTimeout(function () { s.remove(); }, 4000); }
  var tt; function toast(m) { var el = document.getElementById("toast"); el.textContent = m; el.classList.add("on"); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove("on"); }, 1800); }

  function expand(tok) { var alts = [norm(tok)]; (ALIAS[tok.toLowerCase()] || ALIAS[tok] || []).forEach(function (a) { alts.push(norm(a)); }); return alts; }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function highlight(el, words) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    var re = new RegExp("(" + words.map(esc).join("|") + ")", "gi");
    nodes.forEach(function (n) {
      if (n.parentNode.closest && n.parentNode.closest("button")) return;
      re.lastIndex = 0; if (!re.test(n.nodeValue)) return; re.lastIndex = 0;
      var frag = document.createDocumentFragment(), last = 0, m, v = n.nodeValue;
      while ((m = re.exec(v))) {
        if (m.index > last) frag.appendChild(document.createTextNode(v.slice(last, m.index)));
        var mk = document.createElement("mark"); mk.textContent = m[0]; frag.appendChild(mk);
        last = m.index + m[0].length; if (!m[0].length) re.lastIndex++;
      }
      if (last < v.length) frag.appendChild(document.createTextNode(v.slice(last)));
      n.parentNode.replaceChild(frag, n);
    });
  }

  function setBook(b, keepScroll) {
    book = b;
    each(".book-tab", function (t) { t.setAttribute("aria-selected", String(t.getAttribute("data-book") === b)); });
    each("[data-for]", function (el) { el.hidden = el.getAttribute("data-for") !== b; });
    each(".content", function (c) { c.hidden = c.getAttribute("data-book") !== b; });
    var law = b === "law";
    cfRow.hidden = !law; cfLbl.hidden = !law;
    q.placeholder = law ? "搜尋罪名、條號或英文，例如：搶劫、酒駕、245、evading" : "搜尋手冊，例如：10-codes、追緝、武力、Code 3、薪資";
    run();
    if (!keepScroll) window.scrollTo({ top: 0 });
  }

  var dirty = [];
  function run() {
    var raw = q.value.trim();
    clearBtn.hidden = !raw;
    dirty.forEach(function (r) { r.el.innerHTML = r.html; var td = r.el.querySelector && r.el.querySelector("td.sec"); if (td) bindCopy(td); }); dirty = [];
    var filterOn = book === "law" && !(active.F && active.W && active.M && active.I);
    var toks = raw ? raw.split(/\s+/).filter(Boolean) : [];
    var cont = books[book].el;
    each("[data-count]", function (el) { el.textContent = ""; });
    otherEl.hidden = true;
    if (!toks.length && !filterOn) {
      main.classList.remove("searching");
      each(".hide", function (e) { e.classList.remove("hide"); });
      emptyEl.style.display = "none";
      statusEl.textContent = book === "law" ? "共 " + books.law.rows + " 條法條 · " + books.law.parts.length + " 編" : "共 " + books.lapd.parts.length + " 章";
      updateNav(null); return;
    }
    main.classList.add("searching");
    var groups = toks.map(expand);
    var words = []; groups.forEach(function (g) { g.forEach(function (a) { if (a) words.push(a); }); });
    toks.forEach(function (t) { words.push(t); });
    var hits = { law: 0, lapd: 0 }, perPart = {};
    records.forEach(function (r) {
      var hay = r.text + "|" + r.ctx;
      var ok = toks.length ? groups.every(function (alts) { return alts.some(function (a) { return a && hay.indexOf(a) !== -1; }); }) : true;
      if (ok && toks.length) {
        ok = groups.some(function (alts) { return alts.some(function (a) { return r.text.indexOf(a) !== -1; }); }) ||
             groups.every(function (alts) { return alts.some(function (a) { return r.ctx.indexOf(a) !== -1; }); });
      }
      if (ok && filterOn && r.book === "law") ok = r.el.tagName === "TR" && r.cls.split("").some(function (c) { return active[c]; });
      if (ok) hits[r.book]++;
      if (r.book !== book) return;
      r.el.classList.toggle("hide", !ok);
      if (ok) { perPart[r.sec.id] = (perPart[r.sec.id] || 0) + 1; if (toks.length) { highlight(r.el, words); dirty.push(r); } }
    });
    each(".tw", function (tw) { tw.classList.toggle("hide", !tw.querySelector("tbody tr:not(.hide)")); }, cont);
    each("ul, ol", function (l) { l.classList.toggle("hide", !l.querySelector("li:not(.hide)")); }, cont);
    each(".grp", function (g) {
      var vis = g.querySelector("tbody tr:not(.hide), li:not(.hide), pre:not(.hide), :scope > p:not(.hide)");
      g.classList.toggle("hide", !vis);
    }, cont);
    books[book].parts.forEach(function (s) { s.classList.toggle("hide", !perPart[s.id]); });
    if (toks.length) {
      each("[data-count]", function (el) { var n = hits[el.getAttribute("data-count")]; el.textContent = n ? n + " 筆" : "0"; });
    }
    var here = hits[book];
    var otherB = book === "law" ? "lapd" : "law";
    statusEl.textContent = here ? "找到 " + here + " 筆結果" : "沒有結果";
    if (toks.length && hits[otherB]) {
      otherEl.hidden = false; otherEl.innerHTML = "";
      var s = document.createElement("span"); s.textContent = NAMES[otherB] + "中另有 " + hits[otherB] + " 筆符合";
      var btn = document.createElement("button"); btn.type = "button"; btn.textContent = "查看" + NAMES[otherB] + " →";
      btn.addEventListener("click", function () { setBook(otherB); });
      otherEl.appendChild(s); otherEl.appendChild(btn);
    }
    if (!here) {
      emptyEl.style.display = "block"; emptyEl.innerHTML = "";
      var p1 = document.createElement("p"); p1.innerHTML = "在" + NAMES[book] + "中找不到符合「<b></b>」的內容。"; p1.querySelector("b").textContent = raw || "所選等級";
      var p2 = document.createElement("p"); p2.textContent = "試試較短的關鍵字、英文，或直接輸入條號或代碼（例如 245、10-80）。";
      emptyEl.appendChild(p1); emptyEl.appendChild(p2);
    } else emptyEl.style.display = "none";
    updateNav(perPart);
  }
  function updateNav(perPart) {
    each(".nav a", function (a) {
      var id = a.getAttribute("data-nav"); var c = a.querySelector(".cnt");
      if (!perPart) { a.classList.remove("dim"); if (c) c.remove(); return; }
      var n = perPart[id] || 0; a.classList.toggle("dim", !n);
      if (!c) { c = document.createElement("span"); c.className = "cnt"; a.appendChild(c); }
      c.textContent = n ? n + " 筆" : "";
    });
  }

  var timer; q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 120); });
  clearBtn.addEventListener("click", function () { q.value = ""; run(); q.focus(); });
  each(".chips", function (c) { c.addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (!b) return; q.value = b.textContent; run(); window.scrollTo({ top: 0 }); }); });
  each(".book-tab", function (t) { t.addEventListener("click", function () { if (t.getAttribute("data-book") !== book) setBook(t.getAttribute("data-book")); }); });
  cfRow.addEventListener("click", function (e) {
    var b = e.target.closest(".cf"); if (!b) return; var c = b.getAttribute("data-c");
    active[c] = !active[c]; b.setAttribute("aria-pressed", String(active[c]));
    if (!active.F && !active.W && !active.M && !active.I) { active = { F: true, W: true, M: true, I: true }; each(".cf", function (x) { x.setAttribute("aria-pressed", "true"); }); }
    run();
  });
  each(".jump", function (sel) { sel.addEventListener("change", function (e) { var id = e.target.value; if (!id) return; var el = document.getElementById(id); if (el) el.scrollIntoView(); e.target.value = ""; }); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); }
    if (e.key === "Escape" && document.activeElement === q) { q.value = ""; run(); }
  });
  function fromHash() {
    var h = (location.hash || "").slice(1); if (!h) return;
    if (h === "lapd" && !books.lapd) { location.replace("https://psrp2.com/lapd/"); return; } if (h === "lapd" || h === "law") return;
    var el = document.getElementById(h); if (!el) return;
    var c = el.closest(".content"); if (c && c.getAttribute("data-book") !== book) setBook(c.getAttribute("data-book"), true);
    if (el.tagName === "TR") {
      if (el.classList.contains("hide") || el.closest(".hide")) { q.value = ""; run(); }
      el.scrollIntoView({ block: "center" });
      el.classList.remove("lt-flash"); void el.offsetWidth; el.classList.add("lt-flash");
      return;
    }
    el.scrollIntoView();
  }
  window.addEventListener("hashchange", fromHash);
  setBook(book, true);
  if (window.__lawTools) window.__lawTools.init({ toast: toast });
  fromHash();
};
