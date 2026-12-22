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

  function tableFor(list) {
    var penal = list.some(function (r) { return PENAL[r.grade]; }), out;
    if (penal) {
      out = ["| 條號 § | 罪名 Offense | 構成要件 Elements | 等級 | 刑度 Penalty |", "| --- | --- | --- | --- | --- |"];
      list.forEach(function (r) {
        var sec = md(r.sec) + (r.mdt ? "<br><code>" + md(r.mdt) + "</code>" : "");
        var pt = r.penalty, tail = "";
        /* 可重可輕：附加處分兩版都適用，獨立成一行，不要黏在重罪那行後面 */
        if (r.extra && pt.indexOf("｜") >= 0 && pt.slice(-(r.extra.length + 1)) === "；" + r.extra) {
          pt = pt.slice(0, -(r.extra.length + 1)); tail = "<br>附加處分：" + md(r.extra);
        }
        var pen = (md(pt).replace(/｜/g, "<br>") + tail) || "—";
        out.push("| " + [sec, md(join(r.zh, r.en)), md(join(r.elZh, r.elEn)), md(r.grade), pen].join(" | ") + " |");
      });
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
  function merge(source, text) {
    var chapters = buildChapters(text);
    var lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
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
    var csvNos = {}; chapters.forEach(function (c) { csvNos[c.no] = 1; });
    scan().forEach(function (h) { if (h.lv === 3 && h.no && !csvNos[h.no]) report.untouched.push(h.text); });
    var outText = lines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "") + "\n";
    return { source: outText, report: report, chapters: chapters };
  }

  var api = { parseCSV: parseCSV, buildChapters: buildChapters, merge: merge };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PSRPLawCsv = api;
})(this);
