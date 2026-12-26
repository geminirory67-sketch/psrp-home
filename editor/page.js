(function () {
  var DOCS = {
    law:   { title: "加州法典", view: "/law/", mode: "book", prefix: "t" },
    rules: { title: "伺服器規則", view: "/rules/", mode: "rules" },
    lapd:  { title: "LAPD 部門手冊", view: "/pd/manual/", mode: "book", prefix: "d" }
  };
  var TOOLS = {
    book: [
      ["章（大標題）", "\n## 第X章 章名 Chapter Title\n\n"],
      ["節（小標題）", "\n### 節名 Section Title\n\n"],
      ["法條表格", "\n| 條號 Section | 罪名 Offense | 等級 Class | 刑度 Penalty |\n| --- | --- | --- | --- |\n| PC 000 | 罪名 Offense | M | 郡監獄最高 6 個月 |\n"],
      ["一般表格", "\n| 項目 | 說明 |\n| --- | --- |\n| 內容 | 內容 |\n"],
      ["條列", "\n- 項目一\n- 項目二\n"],
      ["粗體", null]
    ],
    rules: [
      ["章", "\n## 第X章 章名 {#chX}\n\n"],
      ["條文", "\n#### X.X 條文標題 [C]\n\n條文內容。\n"],
      ["提示框", "\n> 提示內容\n"],
      ["表格", "\n| 項目 | 說明 |\n| --- | --- |\n| 內容 | 內容 |\n"],
      ["條列", "\n- 項目一\n- 項目二\n"],
      ["粗體", null]
    ]
  };
  var HELP = {
    book: "<p><code>## 第一章 章名 English</code> 新的一章（左側目錄會自動產生）。<br><code>### 小標題 English</code> 章內的小節。<br>中文寫在前、英文寫在後，系統會自動分開排版。</p><p>表格：用 <code>|</code> 分欄，第二行固定是 <code>| --- | --- |</code>。<br>「等級」欄填 <code>F</code>（重罪）、<code>W</code>（可重可輕）、<code>M</code>（輕罪）、<code>I</code>（違規），會自動變成彩色標籤；第一欄以 PC、VC 等開頭會自動加粗成條號。</p><p><code>**粗體**</code>、<code>- 條列</code>、<code>1. 編號</code>、空一行代表分段。</p>",
    rules: "<p><code>## 第一章 章名 {#英文代號}</code> 新的一章；<code>{#...}</code> 是網址錨點，可省略。標題開頭為「附錄」時不計入章數。</p><p><code>#### 1.1 條文標題 [C]</code> 一條規則。最後的 <code>[A]</code>～<code>[D]</code> 是處分等級（A 嚴重、B 重大、C 一般、D 輕微），可省略。條文下方的段落與條列會自動歸入該條。</p><p><code>&gt; 文字</code> 黃色提示框。表格格子內寫 <code>[B]</code> 也會變成等級標籤。</p>"
  };
  var esc = PSRPMd.esc, el = PSRP.el;
  var slug = new URLSearchParams(location.search).get("doc") || "rules";
  if (!DOCS[slug]) slug = "rules";
  var cfg = DOCS[slug], doc = null, chapters = [], cur = 0, dirty = false, me = null;
  var srcEl = document.getElementById("src"), pv = document.getElementById("preview");

  function setStatus(t) { document.getElementById("status").innerHTML = (dirty ? '<span class="dirty-dot"></span>有未儲存的變更 · ' : "") + t; }
  function lastSaved() { return doc ? "上次儲存：" + new Date(doc.updated_at).toLocaleString("zh-TW") : ""; }
  function markDirty() { if (!dirty) { dirty = true; setStatus(lastSaved()); } }
  function render(md) {
    if (cfg.mode === "rules") return PSRPMd.renderRules(md).html;
    return PSRPMd.renderBook(md, cfg.prefix).html;
  }
  var t;
  function refreshPreview() {
    clearTimeout(t);
    t = setTimeout(function () {
      var head = chapters[0] && chapters[0].title === "（開頭）" && cur !== 0 ? "" : "";
      try { pv.innerHTML = render(head + chapters[cur].text); } catch (e) { pv.textContent = "預覽錯誤：" + e.message; }
    }, 180);
  }
  function chTitle(c) { return c.title.replace(/^##\s*/, "") || "（無標題）"; }
  function renderList() {
    var box = document.getElementById("chlist"); box.innerHTML = "";
    var head = chapters[0] && chapters[0].title === "（開頭）" ? 1 : 0;
    chapters.forEach(function (c, i) {
      var b = el("button", { type: "button", class: "ch" + (c.mod ? " mod" : ""), "aria-current": String(i === cur), draggable: i >= head ? "true" : "false", "data-i": i }, chTitle(c));
      b.addEventListener("click", function () { select(i); });
      if (i >= head) {
        b.addEventListener("dragstart", function (e) { e.dataTransfer.setData("text/plain", String(i)); b.classList.add("dragging"); });
        b.addEventListener("dragend", function () { b.classList.remove("dragging"); });
        b.addEventListener("dragover", function (e) { e.preventDefault(); b.classList.add("dropto"); });
        b.addEventListener("dragleave", function () { b.classList.remove("dropto"); });
        b.addEventListener("drop", function (e) { e.preventDefault(); b.classList.remove("dropto"); move(parseInt(e.dataTransfer.getData("text/plain"), 10), i); });
      }
      box.appendChild(b);
      if (i === cur && i >= head) {
        var ctl = el("div", { class: "chctl" });
        var up = el("button", { type: "button", title: "上移" }, "↑ 上移");
        var dn = el("button", { type: "button", title: "下移" }, "↓ 下移");
        var del = el("button", { type: "button", title: "刪除這一章", class: "del" }, "刪除");
        up.disabled = i <= head; dn.disabled = i >= chapters.length - 1;
        up.addEventListener("click", function () { move(i, i - 1); });
        dn.addEventListener("click", function () { move(i, i + 1); });
        del.addEventListener("click", function () {
          if (!confirm("確定要刪除「" + chTitle(c) + "」這一章？儲存前都可以重新整理頁面取消。")) return;
          chapters.splice(i, 1); markDirty(); select(Math.max(head, Math.min(i, chapters.length - 1)));
        });
        ctl.appendChild(up); ctl.appendChild(dn); ctl.appendChild(del); box.appendChild(ctl);
      }
    });
    box.appendChild(el("p", { class: "note", style: "font-size:12px;margin:8px 4px 0" }, "可以直接拖曳章節調整順序。"));
    var add = el("button", { type: "button", class: "btn-sec add" }, "＋ 新增一章");
    add.addEventListener("click", function () {
      var name = prompt(cfg.mode === "rules" ? "新章節名稱（例如：第十四章 活動規範）" : "新章節名稱（例如：第二十章 特殊勤務 Special Operations）");
      if (!name) return;
      chapters.push({ title: name, text: "## " + name + "\n\n", mod: true }); markDirty(); select(chapters.length - 1);
    });
    box.appendChild(add);
  }
  function move(from, to) {
    var head = chapters[0] && chapters[0].title === "（開頭）" ? 1 : 0;
    if (from === to || to < head || to >= chapters.length || from < head) return;
    var c = chapters.splice(from, 1)[0]; chapters.splice(to, 0, c);
    c.mod = true; markDirty(); select(to);
  }
  function select(i) {
    cur = i; srcEl.value = chapters[i].text; renderList(); refreshPreview(); srcEl.focus(); srcEl.setSelectionRange(0, 0); srcEl.scrollTop = 0;
  }
  srcEl.addEventListener("input", function () {
    chapters[cur].text = srcEl.value;
    var m = srcEl.value.match(/^## (.+)$/m);
    var nt = m ? m[1].replace(/\s*\{#[\w-]+\}\s*$/, "") : chapters[cur].title;
    if (!chapters[cur].mod || nt !== chapters[cur].title) { chapters[cur].mod = true; chapters[cur].title = nt; renderList(); }
    markDirty(); refreshPreview();
  });
  srcEl.addEventListener("keydown", function (e) {
    if (e.key === "Tab") { e.preventDefault(); var s = srcEl.selectionStart; srcEl.setRangeText("  ", s, srcEl.selectionEnd, "end"); srcEl.dispatchEvent(new Event("input")); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
  });
  function buildTools() {
    var bar = document.getElementById("tools");
    TOOLS[cfg.mode].forEach(function (x) {
      var b = el("button", { type: "button" }, x[0]);
      b.addEventListener("click", function () {
        var s = srcEl.selectionStart, e2 = srcEl.selectionEnd, ins = x[1] === null ? "**" + (srcEl.value.slice(s, e2) || "粗體文字") + "**" : x[1];
        srcEl.setRangeText(ins, s, e2, "end"); srcEl.focus(); srcEl.dispatchEvent(new Event("input"));
      });
      bar.appendChild(b);
    });
  }
  function fullSource() { return chapters.map(function (c) { return c.text.replace(/\s+$/, ""); }).join("\n\n") + "\n"; }

  async function save() {
    if (!dirty) { setStatus("沒有變更。 " + lastSaved()); return; }
    var btn = document.getElementById("b-save"); btn.disabled = true; setStatus("儲存中…");
    var r = await PSRP.client.from("documents").update({ source: fullSource() }).eq("slug", slug).eq("updated_at", doc.updated_at).select("updated_at").maybeSingle();
    btn.disabled = false;
    if (r.error) { setStatus('<span style="color:#ff8a7a">儲存失敗：' + esc(PSRP.errText(r.error)) + "</span>"); return; }
    if (!r.data) {
      setStatus('<span style="color:#ff8a7a">儲存失敗：其他人剛剛也修改了這份文件。請先複製你的內容，重新整理頁面後再合併。</span>'); return;
    }
    doc.updated_at = r.data.updated_at; dirty = false;
    chapters.forEach(function (c) { c.mod = false; }); renderList();
    try { localStorage.removeItem("psrp-doc-" + slug); } catch (e) {}
    setStatus("✓ 已發布，網站頁面已更新。 " + lastSaved());
  }
  document.getElementById("b-save").addEventListener("click", save);
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  function modal(title, content) {
    var m = el("div", { class: "modal", role: "dialog", "aria-modal": "true" });
    var box = el("div", { class: "box" });
    var h = el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:10px" });
    h.appendChild(el("h3", null, title));
    var x = el("button", { type: "button", class: "btn-sec" }, "關閉"); x.addEventListener("click", function () { m.remove(); });
    h.appendChild(x); box.appendChild(h); box.appendChild(content); m.appendChild(box);
    m.addEventListener("click", function (e) { if (e.target === m) m.remove(); });
    document.body.appendChild(m); return m;
  }
  document.getElementById("b-help").addEventListener("click", function () {
    var c = el("div", { class: "helpbox" }); c.innerHTML = HELP[cfg.mode] + "<p>快捷鍵：<code>Ctrl + S</code> 儲存。每次儲存都會保留上一版，可以在「修訂紀錄」還原。</p>"; modal("格式說明", c);
  });
  document.getElementById("b-hist").addEventListener("click", async function () {
    var c = el("div", { class: "hist" }); c.appendChild(el("p", { class: "note" }, "讀取中…"));
    var m = modal("修訂紀錄（最近 30 版）", c);
    var r = await PSRP.client.from("document_history").select("id, source, edited_by, saved_at").eq("slug", slug).order("saved_at", { ascending: false }).limit(30);
    c.innerHTML = "";
    if (r.error) { c.appendChild(el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    if (!r.data.length) { c.appendChild(el("p", { class: "note" }, "還沒有任何修訂紀錄。第一次儲存後，舊版本會出現在這裡。")); return; }
    var ids = r.data.map(function (h) { return h.edited_by; }).filter(Boolean), names = {};
    if (ids.length) { var n = await PSRP.client.rpc("editor_names", { ids: ids }); (n.data || []).forEach(function (x) { names[x.id] = x.display_name; }); }
    r.data.forEach(function (h) {
      var row = el("div", { class: "row" });
      row.appendChild(el("span", null, new Date(h.saved_at).toLocaleString("zh-TW") + "　" + (names[h.edited_by] ? "（" + names[h.edited_by] + " 編輯的版本）" : "") + "　" + h.source.length.toLocaleString() + " 字"));
      var b = el("button", { type: "button", class: "btn-sec" }, "載入這一版");
      b.addEventListener("click", function () {
        if (!confirm("要把編輯器內容換成這個舊版本嗎？載入後按「儲存並發布」才會生效。")) return;
        chapters = PSRPMd.splitChapters(h.source).map(function (c) { return { title: c.title, text: c.text, mod: true }; });
        markDirty(); m.remove(); select(0);
      });
      row.appendChild(b); c.appendChild(row);
    });
  });

  /* 法典：匯入 PSRP-Law CSV，只更新 CSV 裡有的小節表格 */
  var csvFile = document.getElementById("csv-file");
  document.getElementById("b-csv").addEventListener("click", function () { csvFile.value = ""; csvFile.click(); });
  csvFile.addEventListener("change", function () {
    var f = csvFile.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var res;
      try { res = PSRPLawCsv.merge(fullSource(), String(rd.result)); }
      catch (e) { alert("CSV 讀取失敗：" + e.message); return; }
      var rp = res.report, c = el("div", { class: "helpbox" });
      c.innerHTML = "<p>檔案：<b>" + esc(f.name) + "</b>，共 " + rp.rows + " 條、" + (rp.updated.length + rp.added.length) + " 個小節。</p>" +
        "<p>✓ 更新表格的小節（" + rp.updated.length + "）：" + esc(rp.updated.join("、") || "無") + "</p>" +
        (rp.added.length ? "<p>＋ 新增的小節：" + esc(rp.added.join("、")) + "</p>" : "") +
        (rp.howto ? "<p>✓ 「使用說明」換成伺服器的刑度讀法</p>" : "") +
        (rp.logged ? "<p>✓ 「修法紀錄」新增一筆：修改 " + rp.diff.changed + " 條、新增 " + rp.diff.added + " 條、刪除 " + rp.diff.removed + " 條</p>" : "<p>條文內容和上一版相同，不會新增修法紀錄。</p>") +
        (rp.removedTables.length ? "<p>－ 移除的舊表格：" + esc(rp.removedTables.join("、")) + "</p>" : "") +
        (rp.untouched.length ? "<p>CSV 沒有、維持原樣的小節：" + esc(rp.untouched.join("、")) + "</p>" : "") +
        "<p>章節說明文字、附錄和其他內容都不會動。套用後可以先看右邊預覽，確認沒問題再按「儲存並發布」。</p>";
      var go = el("button", { type: "button", class: "btn-primary", style: "margin-top:6px" }, "套用到編輯器");
      c.appendChild(go);
      var m = modal("匯入法典 CSV", c);
      go.addEventListener("click", function () {
        chapters = PSRPMd.splitChapters(res.source).map(function (x) { return { title: x.title, text: x.text, mod: true }; });
        markDirty(); m.remove(); select(chapters.length > 1 ? 1 : 0);
        setStatus("已套用 CSV，尚未發布。確認後按「儲存並發布」。");
      });
    };
    rd.onerror = function () { alert("無法讀取這個檔案。"); };
    rd.readAsText(f, "utf-8");
  });

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    var gate = document.getElementById("gate");
    if (!PSRP.client) { gate.appendChild(el("div", { class: "notice warn" }, "帳號系統尚未啟用。")); return; }
    me = await PSRP.profile();
    if (!me) { PSRP.mountAuthForm(gate, function () { location.reload(); }, "線上編輯僅限管理團隊與部門高層，請先登入。"); return; }
    var r = await PSRP.client.from("documents").select("slug, title, source, editor_role, updated_at").order("slug");
    var docs = (r.data || []).filter(function (d) { return DOCS[d.slug] && PSRP.hasRole(me, d.editor_role); });
    var pick = document.getElementById("doc-pick");
    docs.forEach(function (d) { pick.appendChild(el("option", { value: d.slug }, "編輯：" + DOCS[d.slug].title)); });
    doc = docs.filter(function (d) { return d.slug === slug; })[0];
    if (!doc) {
      gate.innerHTML = "";
      var g = el("div", { class: "gate-msg" });
      g.appendChild(el("h2", null, "沒有編輯權限"));
      g.appendChild(el("p", { class: "note" }, docs.length ? "你可以編輯：" + docs.map(function (d) { return DOCS[d.slug].title; }).join("、") : "這個帳號沒有任何文件的編輯權限。部門手冊由該部門高層編輯，規則與法典由管理團隊編輯。"));
      if (docs.length) { var a = el("a", { class: "btn-primary", href: "?doc=" + docs[0].slug, style: "text-decoration:none;display:inline-block;margin-top:10px" }, "前往編輯 " + DOCS[docs[0].slug].title); g.appendChild(a); }
      gate.appendChild(g); return;
    }
    if (PSRP.hasRole(me, "admin")) {
      var og = el("optgroup", { label: "申請表（題目編輯器）" });
      [["form-whitelist", "白名單申請表"], ["form-lapd", "LAPD 申請表"], ["form-lafd", "LAFD 申請表"], ["form-ems", "EMS 申請表"]].forEach(function (f) { og.appendChild(el("option", { value: f[0] }, "申請表：" + f[1])); });
      pick.appendChild(og);
    }
    pick.value = slug;
    pick.addEventListener("change", function () {
      if (dirty && !confirm("有未儲存的變更，確定要切換文件？")) { pick.value = slug; return; }
      dirty = false;
      if (pick.value.indexOf("form-") === 0) location.href = "/formedit/?doc=" + pick.value; else location.search = "?doc=" + pick.value;
    });
    document.title = "編輯 " + cfg.title + " · Palm State RolePlay";
    document.getElementById("doc-title").textContent = "編輯：" + cfg.title;
    document.getElementById("b-view").href = cfg.view;
    chapters = PSRPMd.splitChapters(doc.source).map(function (c) { return { title: c.title, text: c.text, mod: false }; });
    if (!chapters.length) chapters = [{ title: "（開頭）", text: "", mod: false }];
    document.getElementById("app").hidden = false;
    document.getElementById("b-csv").hidden = slug !== "law";
    buildTools(); select(chapters.length > 1 ? 1 : 0); setStatus(lastSaved());
  }
  start();
})();
