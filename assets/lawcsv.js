/* Palm State RolePlay — 把法典 CSV（PSRP-Law 格式）轉成法典 Markdown，並合併進現有內容
   只替換 CSV 裡有的小節（### 1.4 這類）的條文表格；章節說明、附錄、CSV 沒有的小節都保留。 */
(function (root) {
  /* CSV 欄位（依表頭名稱找，欄位順序變了也能用） */
  var COLS = {
    part: "編 Title", chapter: "章節 Chapter", sec: "條號 Section", zh: "名稱（中文）", en: "Name (English)",
    elZh: "構成要件／內容（中文）", elEn: "Elements / Content (English)", mdt: "MDT 代碼", grade: "PSRP 等級", penalty: "PSRP 刑度"
  };
  var PENAL = { F: 1, W: 1, M: 1, I: 1, "加重": 1, "行政": 1, "參照": 1 };

  function parseCSV(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var rows = [], row = [], cell = "", q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function md(s) {
    return String(s || "").trim().replace(/\s*\n\s*/g, " ")
      .replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/([*_`~\[\]])/g, "\\$1");
  }
  function join(a, b) { a = String(a || "").trim(); b = String(b || "").trim(); return a && b ? a + " " + b : a || b; }
  function chapNo(s) { var m = String(s || "").trim().match(/^(\d+\.\d+)\s/); return m ? m[1] : null; }
  function partNo(s) { var m = String(s || "").trim().match(/^(第.+?編)/); return m ? m[1] : null; }
  /* 「—」或「—（…）」只是重述內容，不另外顯示 */
  function extraNote(p) { p = String(p || "").trim(); return p && p.charAt(0) !== "—" ? p : ""; }

  function readRows(text) {
    var all = parseCSV(text);
    if (!all.length) throw new Error("CSV 是空的");
    var head = all[0].map(function (h) { return h.trim(); }), idx = {};
    Object.keys(COLS).forEach(function (k) { idx[k] = head.indexOf(COLS[k]); });
    idx.extra = head.indexOf("附加處分"); /* 選用欄位 */
    var miss = Object.keys(COLS).filter(function (k) { return idx[k] < 0; }).map(function (k) { return COLS[k]; });
    if (miss.length) throw new Error("CSV 缺少欄位：" + miss.join("、"));
    return all.slice(1).map(function (r) {
      var o = {}; Object.keys(idx).forEach(function (k) { o[k] = idx[k] < 0 ? "" : (r[idx[k]] || "").trim(); }); return o;
    }).filter(function (o) { return o.chapter && chapNo(o.chapter); });
  }

  function penCells(r) {
    var sec = md(r.sec) + (r.mdt ? "<br><code>" + md(r.mdt) + "</code>" : "");
    var pt = r.penalty, tail = "";
    /* 可重可輕：附加處分兩版都適用，獨立成一行，不要黏在重罪那行後面 */
    if (r.extra && pt.indexOf("｜") >= 0 && pt.slice(-(r.extra.length + 1)) === "；" + r.extra) {
      pt = pt.slice(0, -(r.extra.length + 1)); tail = "<br>附加處分：" + md(r.extra);
    }
    var pen = (md(pt).replace(/｜/g, "<br>") + tail) || "—";
    return [sec, md(join(r.zh, r.en)), md(join(r.elZh, r.elEn)), md(r.grade), pen];
  }
  function tableFor(list) {
    var penal = list.some(function (r) { return PENAL[r.grade]; }), out;
    list.penal = penal;
    if (penal) {
      out = ["| 條號 § | 罪名 Offense | 構成要件 Elements | 等級 | 刑度 Penalty |", "| --- | --- | --- | --- | --- |"];
      list.forEach(function (r) { r.cells = penCells(r); out.push("| " + r.cells.join(" | ") + " |"); });
    } else {
      out = ["| 條號 § | 規定 Provision | 內容 Content |", "| --- | --- | --- |"];
      list.forEach(function (r) {
        var body = md(join(r.elZh, r.elEn)), note = extraNote(r.penalty);
        if (note) body = body ? body + "<br><strong>伺服器規定：</strong>" + md(note) : md(note);
        out.push("| " + [md(r.sec), md(join(r.zh, r.en)), body || "—"].join(" | ") + " |");
      });
    }
    return out;
  }

  /* CSV → 依小節分組，每組附上 Markdown 表格 */
  function buildChapters(text) {
    var rows = readRows(text), map = {}, order = [];
    rows.forEach(function (r) {
      var no = chapNo(r.chapter);
      if (!map[no]) { map[no] = { no: no, heading: r.chapter, part: r.part, partNo: partNo(r.part), rows: [] }; order.push(no); }
      map[no].rows.push(r);
    });
    return order.map(function (no) { var c = map[no]; c.table = tableFor(c.rows); return c; });
  }

  function cmpNo(a, b) { var x = a.split(".").map(Number), y = b.split(".").map(Number); return x[0] - y[0] || x[1] - y[1]; }

  /* 把 CSV 合併進現有法典 Markdown */
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function merge(source, text, opts) {
    opts = opts || {};
    var chapters = buildChapters(text);
    var lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
    var diff = diffRows(collectOld(lines), chapters);
    var report = { updated: [], added: [], untouched: [], removedTables: [], rows: 0 };
    chapters.forEach(function (c) { report.rows += c.rows.length; });

    function scan() {
      var heads = [], fence = false;
      lines.forEach(function (l, i) {
        if (/^```/.test(l)) fence = !fence;
        if (fence) return;
        var m;
        if ((m = l.match(/^##\s+(.*)$/))) heads.push({ i: i, lv: 2, text: m[1], part: partNo(m[1]) });
        else if ((m = l.match(/^###\s+(.*)$/))) heads.push({ i: i, lv: 3, text: m[1], no: chapNo(m[1]) });
      });
      return heads;
    }
    function sectionEnd(heads, k) {
      for (var j = k + 1; j < heads.length; j++) if (heads[j].lv <= heads[k].lv) return heads[j].i;
      return lines.length;
    }
    function isRow(l) { return /^\s*\|/.test(l); }

    chapters.forEach(function (c) {
      var heads = scan(), k = -1;
      heads.forEach(function (h, j) { if (h.lv === 3 && h.no === c.no) k = j; });
      if (k >= 0) {
        var start = heads[k].i + 1, end = sectionEnd(heads, k), first = true, i = start, out = [];
        /* 小節範圍內：第一個表格換成新的；後面的表格保留，除非是舊的酒駕刑度表（已併進 CSV） */
        var seg = lines.slice(start, end);
        for (i = 0; i < seg.length; i++) {
          if (isRow(seg[i])) {
            var j = i; while (j < seg.length && isRow(seg[j])) j++;
            if (first) { out = out.concat(c.table); first = false; }
            else {
              var p = out.length - 1; while (p >= 0 && !out[p].trim()) p--;
              if (p >= 0 && /^\*\*酒駕刑度表/.test(out[p].trim())) { out.splice(p); report.removedTables.push(c.no + "（舊酒駕刑度表）"); }
              else out = out.concat(seg.slice(i, j));
            }
            i = j - 1;
          } else out.push(seg[i]);
        }
        if (first) {
          while (out.length && !out[out.length - 1].trim()) out.pop();
          out = out.concat([""], c.table, [""]);
        }
        lines.splice.apply(lines, [start, end - start].concat(out));
        report.updated.push(c.no);
      } else {
        /* 找不到這個小節：插到所屬的編裡，依小節編號排序 */
        var block = ["### " + c.heading, ""].concat(c.table, [""]), at = -1, pk = -1;
        heads.forEach(function (h, j) { if (h.lv === 2 && h.part && h.part === c.partNo) pk = j; });
        if (pk >= 0) {
          at = sectionEnd(heads, pk);
          for (var j2 = pk + 1; j2 < heads.length && heads[j2].lv === 3; j2++) {
            if (heads[j2].no && cmpNo(heads[j2].no, c.no) > 0) { at = heads[j2].i; break; }
          }
        } else {
          block = ["## " + c.part, ""].concat(block);
          heads.forEach(function (h) { if (h.lv === 2 && /^附錄/.test(h.text) && at < 0) at = h.i; });
          if (at < 0) at = lines.length;
        }
        lines.splice.apply(lines, [at, 0].concat(block));
        report.added.push(c.no);
      }
    });
    fixHowto(lines, report);
    report.diff = { changed: diff.changed.length, added: diff.added.length, removed: diff.removed.length };
    if (opts.log !== false) report.logged = writeLog(lines, diff, opts.date || today());
    var csvNos = {}; chapters.forEach(function (c) { csvNos[c.no] = 1; });
    scan().forEach(function (h) { if (h.lv === 3 && h.no && !csvNos[h.no]) report.untouched.push(h.text); });
    var outText = lines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "") + "\n";
    return { source: outText, report: report, chapters: chapters };
  }

  /* 使用說明：舊版寫的是加州真實刑度，換成伺服器的刑度讀法（只換一次，之後線上修改不會被覆蓋） */
  var HOWTO = [
    "本法典以加州法典（California Codes）的條號與構成要件為基礎，刑度依 Palm State RolePlay 的經濟與遊戲時間重新訂定，僅適用於本伺服器。This code follows California section numbers and elements; penalties are adjusted for Palm State RolePlay and apply to this server only.",
    "",
    "### 罪行等級 Offense Classes",
    "",
    "| 代號 | 等級 Class | 說明 |",
    "| --- | --- | --- |",
    "| F | 重罪 Felony | 罰金加刑期。 |",
    "| W | 可重可輕 Wobbler | 同時列輕罪版與重罪版，由開單警察或檢察官依情節選擇；法院可改判輕罪版。 |",
    "| M | 輕罪 Misdemeanor | 罰金，可能加短刑期。 |",
    "| I | 違規 Infraction | 只罰錢。 |",
    "| 加重 | 加重事由 Enhancement | 加在本罪的罰金與刑期上，不單獨成罪。 |",
    "| 行政 | 行政處分 | 行政罰鍰、吊照、撤銷執照等。 |",
    "| 參照 | 參照 | 依其他條文處罰，見刑度欄。 |",
    "| 規範 | 規範 | 定義、程序或權利規定，沒有罰則。 |",
    "| 不適用 | 不適用 | 伺服器沒有相關制度，保留條文供參考。 |",
    "",
    "### 刑度讀法 Reading Penalties",
    "",
    "- **罰金 $3,000（$2,000–4,000）**：括號外是預設值，開單一律用預設值；括號內是法院可以判的範圍。",
    "- **刑期 5 分（3–8）**：遊戲內服刑的分鐘數，括號內同樣是法院範圍。",
    "- **以上限計**：符合刑度欄寫的條件時，直接用範圍上限。",
    "- **一行為不二罰**：同一行為觸犯數條只開最重的一條；不同行為可以累加。一次逮捕累加後刑期最多 90 分鐘、罰金最多 $60,000。",
    "- **加重**：加在本罪上。持槍類加重（§12022 系列）擇一取最重；罪名本身以用槍為要件者（如持槍攻擊）不再加。",
    "- **前科一律看 30 天**：再犯、三振、前科加重與禁止持槍身分只計 30 天內的前科，超過 30 天不再計入，紀錄本身保留。",
    "- **三振**：30 天內有一筆重大或暴力重罪前科再犯重罪，刑期加倍；有兩筆且本罪又是重大或暴力重罪，刑期 ×3。仍受 90 分鐘上限限制。",
    "- **未遂**：依本罪罰金與刑期的二分之一。",
    "- **法典沒有給數字的罪名**：違規 $500；輕罪 $2,000＋5 分；重罪 $8,000＋15 分。",
    "- **扣車**：拖到拖吊場，車主付拖吊場取回費領回。**吊照**分短期、中期、長期。",
    "- **MDT 代碼**：條號下方的灰色代碼（例如 `VI-001`），開單時在 MDT 輸入，搜尋框也能直接搜。",
    ""
  ];
  function fixHowto(lines, report) {
    var h = -1, i, end;
    for (i = 0; i < lines.length; i++) if (/^##\s+使用說明/.test(lines[i])) { h = i; break; }
    if (h < 0) return;
    for (end = h + 1; end < lines.length && !/^##\s/.test(lines[end]); end++);
    var sec = lines.slice(h + 1, end).join("\n");
    if (sec.indexOf("加州真實規定") < 0 && sec.indexOf("採加州") < 0) return;
    var keep = end;
    for (i = h + 1; i < end; i++) if (/^###\s+法典縮寫/.test(lines[i])) { keep = i; break; }
    lines.splice.apply(lines, [h + 1, keep - h - 1].concat([""], HOWTO));
    report.howto = true;
  }

  /* ---------- 修法紀錄：比對舊表格與新 CSV ---------- */
  function splitRow(l) {
    var t = l.trim().replace(/^\|/, "").replace(/\|$/, ""), out = [], cur = "", i;
    for (i = 0; i < t.length; i++) {
      if (t[i] === "\\" && i + 1 < t.length) { cur += t[i] + t[i + 1]; i++; }
      else if (t[i] === "|") { out.push(cur.trim()); cur = ""; }
      else cur += t[i];
    }
    out.push(cur.trim()); return out;
  }
  function firstTok(name) { return String(name || "").split(/\s+/)[0]; }
  function secText(cell) { return String(cell || "").replace(/<br>.*$/, "").trim(); }
  function codeOf(cell) { var m = String(cell || "").match(/<code>([^<]+)<\/code>/); return m ? m[1].trim() : ""; }
  /* 收集現有 Markdown 裡的條文表格（有「等級」欄的 5 欄表） */
  function collectOld(lines) {
    var rows = [], no = null, i = 0;
    while (i < lines.length) {
      var l = lines[i], m;
      if ((m = l.match(/^###\s+(.*)$/))) { no = chapNo(m[1]); i++; continue; }
      if (/^##\s/.test(l)) { no = null; i++; continue; }
      if (no && /^\s*\|/.test(l) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
        var head = splitRow(l), j = i + 2, isLaw = head.length === 5 && head.indexOf("等級") >= 0;
        while (j < lines.length && /^\s*\|/.test(lines[j])) {
          if (isLaw) { var c = splitRow(lines[j]); rows.push({ no: no, code: codeOf(c[0]), sec: secText(c[0]), name: c[1] || "", grade: c[3] || "", pen: c[4] || "" }); }
          j++;
        }
        i = j; continue;
      }
      i++;
    }
    return rows;
  }
  function flat(s) { return String(s || "").replace(/<br>/g, "／"); }
  function diffRows(oldRows, chapters) {
    var byCode = {}, byName = {}, used = [], res = { changed: [], added: [], removed: [] }, nos = {};
    chapters.forEach(function (c) { nos[c.no] = 1; });
    oldRows.forEach(function (o, i) {
      if (!nos[o.no]) return;
      if (o.code) byCode[o.code] = i;
      byName[o.sec + "|" + firstTok(o.name)] = i;
    });
    chapters.forEach(function (c) {
      if (!c.rows.penal) return;
      c.rows.forEach(function (r) {
        var k = r.mdt && byCode[r.mdt] !== undefined ? byCode[r.mdt] : byName[secText(r.cells[0]) + "|" + firstTok(r.cells[1])];
        var info = { code: r.mdt, sec: r.cells[0].replace(/<br>.*$/, ""), name: r.cells[1] };
        if (k === undefined || used[k]) { res.added.push(info); return; }
        used[k] = true;
        var o = oldRows[k], d = [];
        if (o.grade !== r.cells[3]) d.push("等級：" + (o.grade || "—") + " → " + r.cells[3]);
        if (o.pen !== r.cells[4]) d.push("舊：" + flat(o.pen) + "<br>新：" + flat(r.cells[4]));
        if (d.length) { info.what = d.join("<br>"); res.changed.push(info); }
      });
    });
    oldRows.forEach(function (o, i) { if (nos[o.no] && !used[i]) res.removed.push({ code: o.code, sec: o.sec, name: o.name }); });
    return res;
  }
  var LOG_MAX = 150;
  function writeLog(lines, diff, date) {
    var n = diff.changed.length + diff.added.length + diff.removed.length;
    if (!n) return false;
    var h = -1, i;
    for (i = 0; i < lines.length; i++) if (/^##\s+修法紀錄/.test(lines[i])) { h = i; break; }
    if (h < 0) {
      var at = lines.length;
      for (i = 0; i < lines.length; i++) if (/^##\s+附錄/.test(lines[i])) { at = i; break; }
      lines.splice(at, 0, "## 修法紀錄 Amendments {#changes}", "", "每次匯入法典 CSV 時自動產生，最新的在最上面。", "");
      h = at;
    }
    var ins = h + 1;
    while (ins < lines.length && !/^#{2,3}\s/.test(lines[ins])) ins++;
    var e = ["### " + date + " 修法 Amendment", "",
      "本次修改 " + diff.changed.length + " 條、新增 " + diff.added.length + " 條、刪除 " + diff.removed.length + " 條。", ""];
    function row(x, what) { return "| " + [x.code || "—", x.sec, x.name, what].join(" | ") + " |"; }
    var list = [];
    if (diff.changed.length <= LOG_MAX) diff.changed.forEach(function (x) { list.push(row(x, x.what)); });
    else e.push("本次為大規模改版，修改的條文太多，不逐條列出。", "");
    diff.added.forEach(function (x) { list.push(row(x, "新增")); });
    diff.removed.forEach(function (x) { list.push(row(x, "刪除")); });
    if (list.length && list.length <= LOG_MAX + diff.added.length + diff.removed.length) {
      e.push("| 代碼 | 條號 § | 罪名 | 變更 |", "| --- | --- | --- | --- |");
      e = e.concat(list, [""]);
    }
    lines.splice.apply(lines, [ins, 0].concat(e));
    return true;
  }

  var api = { parseCSV: parseCSV, buildChapters: buildChapters, merge: merge };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PSRPLawCsv = api;
})(this);
