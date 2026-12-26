(function () {
  var DEPTS = {
    all:  { short: "PSRP", name: "Palm State RolePlay 管理團隊", en: "Server Administration", c: "#e8b85a", signer: "Palm State RolePlay 管理團隊", icon: "/logo.jpg", sq: true },
    lapd: { short: "LAPD", name: "洛杉磯警察局", en: "Los Angeles Police Department", c: "#2f6fe0", signer: "洛杉磯警察局 局長室", icon: "/assets/seal-lapd.png" },
    lafd: { short: "LAFD", name: "洛杉磯消防局", en: "Los Angeles Fire Department", c: "#d8402f", signer: "洛杉磯消防局 局長室", icon: "/assets/seal-lafd.png" },
    ems:  { short: "EMS",  name: "緊急醫療服務處", en: "Emergency Medical Services", c: "#1f9e7d", signer: "緊急醫療服務處 處長室" }
  };
  var CATS = ["一般公告", "人事命令", "招募資訊", "勤務通報", "法規異動", "活動通知", "緊急通告"];
  var PAGE = 20;
  var esc = PSRPMd.esc, el = PSRP.el;
  var all = [], me = null, shown = PAGE, filt = { dept: "", cat: "", q: "" }, editing = null, files = [];
  var bucket = PSRP.client ? PSRP.client.storage.from("announcements") : null;
  var ibucket = PSRP.client ? PSRP.client.storage.from("ann-internal") : null;
  var PD = window.PD_DEPT || "", ONLY = PD || "all";
  function bucketFor(a) { return a && a.visibility === "internal" ? ibucket : bucket; }
  function isInt(a) { return a.visibility === "internal"; }

  function fileUrl(path) { return bucket.getPublicUrl(path).data.publicUrl; }
  /* 下載型附件（.asi / .zip / .rar / .7z）：一律以下載方式提供，不在瀏覽器開啟 */
  var DL_EXT = /\.(asi|zip|rar|7z)$/i, MAX_IMG = 10485760, MAX_DL = 52428800;
  function isImg(f) { return /^image\//.test(f.type); }
  function isPdf(f) { return f.type === "application/pdf"; }
  function extTag(name) { var m = String(name || "").match(/\.([a-z0-9]+)$/i); return m ? m[1].toUpperCase() : "檔案"; }
  function dlUrl(f) {
    if (f.url) return /^blob:/.test(f.url) ? f.url : f.url + (f.url.indexOf("?") >= 0 ? "&" : "?") + "download=" + encodeURIComponent(f.name);
    if (f.path) return bucket.getPublicUrl(f.path, { download: f.name }).data.publicUrl;
    return "#";
  }
  function fmtDate(d) { var x = new Date(d); return x.getFullYear() + "/" + String(x.getMonth() + 1).padStart(2, "0") + "/" + String(x.getDate()).padStart(2, "0"); }
  function fmtSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function canManage(d) {
    if (!me) return false;
    if (d === "all") return PSRP.hasRole(me, "admin");
    return PSRP.hasRole(me, { lapd: "police_cmd", lafd: "fire_cmd", ems: "ems_cmd" }[d]);
  }
  function myDepts() { return Object.keys(DEPTS).filter(function (d) { return d === ONLY && canManage(d); }); }

  /* ---------- 讀取 ---------- */
  async function load() {
    var r = await PSRP.client.from("announcements").select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
    if (r.error) { document.getElementById("count").textContent = "讀取失敗：" + PSRP.errText(r.error); return; }
    all = r.data.filter(function (a) { return a.department === ONLY; });
    all.forEach(function (a) { a._hay = [a.title, a.summary, a.body, a.ref_no, a.category, DEPTS[a.department].name, DEPTS[a.department].short, a.signer, isInt(a) ? "內部 internal" : "公開"].join("\n").toLowerCase(); });
    var priv = []; all.forEach(function (a) { if (isInt(a)) (a.attachments || []).forEach(function (f) { if (f.path) priv.push(f); }); });
    if (priv.length) {
      var sg = await ibucket.createSignedUrls(priv.map(function (f) { return f.path; }), 3600);
      (sg.data || []).forEach(function (x, i) { if (x.signedUrl) priv[i].url = x.signedUrl; });
    }
    route();
  }

  /* ---------- 列表 ---------- */
  function catChips() {
    var box = document.getElementById("f-cat"); box.innerHTML = "";
    [""].concat(CATS).forEach(function (c) {
      var b = el("button", { type: "button", "data-v": c, "aria-pressed": String(filt.cat === c) }, c || "全部類別");
      box.appendChild(b);
    });
  }
  function hl(text, terms) {
    var s = esc(text);
    terms.forEach(function (t) { if (!t) return; var re = new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); s = s.replace(re, function (m) { return "<mark>" + m + "</mark>"; }); });
    return s;
  }
  function renderList() {
    var terms = filt.q.toLowerCase().split(/\s+/).filter(Boolean);
    var res = all.filter(function (a) {
      return (!filt.dept || a.department === filt.dept) && (!filt.cat || a.category === filt.cat) && terms.every(function (t) { return a._hay.indexOf(t) !== -1; });
    });
    var list = document.getElementById("list"); list.innerHTML = "";
    document.getElementById("count").textContent = all.length ? "共 " + res.length + " 則公告" + (res.length !== all.length ? "（全部 " + all.length + " 則）" : "") : "";
    if (!res.length) {
      var em = el("div", { class: "empty-news" }, all.length ? "找不到符合的公告，試試其他關鍵字。" : (PD ? "目前還沒有部門公告。" : "目前還沒有伺服器官方公告。"));
      if (!all.length && !PD) {
        var lk = el("div", { style: "margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap" });
        [["/pd/news/", "LAPD 部門公告"], ["/fd/news/", "LAFD 部門公告"], ["/ems/news/", "EMS 部門公告"]].forEach(function (x) { lk.appendChild(el("a", { class: "btn-sec", href: x[0], style: "text-decoration:none" }, x[1] + " →")); });
        em.appendChild(lk);
      }
      list.appendChild(em);
    }
    res.slice(0, shown).forEach(function (a) {
      var d = DEPTS[a.department];
      var card = el("a", { class: "ncard", href: "#n" + a.id, style: "--c:" + d.c });
      card.appendChild(el("span", { class: "bar" }));
      var inn = el("span", { class: "in" });
      var top = el("span", { class: "ntop" });
      top.innerHTML = (a.pinned ? '<span class="pin">📌 置頂</span>' : "") + (d.icon ? '<img class="dicon' + (d.sq ? ' sq' : '') + '" src="' + d.icon + '" alt="">' : '') + '<span class="dtag">' + d.short + '</span>' + (isInt(a) ? '<span class="itag">🔒 內部</span>' : '') + '<span class="ctag">' + esc(a.category) + "</span><span>" + esc(a.ref_no || "") + "</span><span>" + fmtDate(a.created_at) + "</span>" + ((a.attachments || []).length ? '<span class="att">📎 ' + a.attachments.length + "</span>" : "");
      inn.appendChild(top);
      var h = el("h3"); h.innerHTML = hl(a.title, terms); inn.appendChild(h);
      var snippet = a.summary || a.body.replace(/[#>*_`|\-]/g, " ").replace(/\s+/g, " ").slice(0, 160);
      var p = el("p"); p.innerHTML = hl(snippet, terms); inn.appendChild(p);
      card.appendChild(inn); list.appendChild(card);
    });
    document.getElementById("more").hidden = res.length <= shown;
  }
  document.getElementById("q").addEventListener("input", function (e) { filt.q = e.target.value.trim(); shown = PAGE; renderList(); });
  document.getElementById("f-dept").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; filt.dept = b.dataset.v; shown = PAGE;
    [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); renderList();
  });
  document.getElementById("f-cat").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; filt.cat = b.dataset.v; shown = PAGE;
    [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); renderList();
  });
  document.getElementById("more").addEventListener("click", function () { shown += PAGE; renderList(); });

  /* ---------- 公告正式版面 ---------- */
  function noticeHtml(a) {
    var d = DEPTS[a.department], atts = a.attachments || [];
    var imgs = atts.filter(isImg), pdfs = atts.filter(isPdf), dls = atts.filter(function (f) { return !isImg(f) && !isPdf(f); });
    var h = '<article class="ann" style="--c:' + d.c + '"><div class="band"></div>' +
      '<div class="nh">' + (d.icon ? '<img class="seal-img' + (d.sq ? ' sq' : '') + '" src="' + d.icon + '" alt="' + d.short + '">' : '<div class="seal">' + d.short + '</div>') + '<div class="org">' + esc(d.name) + "<small>" + esc(d.en) + '</small></div><div class="kind">公告</div></div>' +
      '<div class="facts"><div><b>字號</b>' + esc(a.ref_no || "（發布後產生）") + "</div><div><b>發布日期</b>" + fmtDate(a.created_at || new Date()) + "</div>" +
      (a.effective_date ? "<div><b>生效日期</b>" + a.effective_date.replace(/-/g, "/") + "</div>" : "") +
      "<div><b>類別</b>" + esc(a.category) + "</div></div>" +
      (isInt(a) ? '<div class="stamp">🔒 INTERNAL · 僅限 ' + esc(d.short) + ' 內部成員閱讀，請勿截圖或外流</div>' : "") +
      '<div class="nb"><h1>' + esc(a.title) + "</h1>" +
      (a.summary ? '<div class="sum"><b>重點摘要</b>' + esc(a.summary).replace(/\n/g, "<br>") + "</div>" : "") +
      '<div class="txt">' + PSRPMd.renderNotice(a.body) + "</div>";
    if (atts.length) {
      h += '<div class="files"><h4>附件</h4>';
      if (imgs.length) h += '<div class="imgs">' + imgs.map(function (f) { var u = f.url || fileUrl(f.path); return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="' + esc(f.name) + '" loading="lazy"></a>'; }).join("") + "</div>";
      pdfs.forEach(function (f, i) {
        var u = f.url || fileUrl(f.path);
        h += '<a class="pdf" href="' + esc(u) + '" target="_blank" rel="noopener"><span class="ic">PDF</span><span>' + esc(f.name) + "</span><small>" + (f.size ? fmtSize(f.size) : "") + " · 開啟</small></a>";
        if (i === 0) h += '<object class="pdfview" data="' + esc(u) + '#view=FitH" type="application/pdf"><a href="' + esc(u) + '" target="_blank" rel="noopener">開啟 PDF</a></object>';
      });
      dls.forEach(function (f) {
        h += '<a class="pdf" href="' + esc(dlUrl(f)) + '" download="' + esc(f.name) + '" rel="noopener"><span class="ic">' + esc(extTag(f.name)) + '</span><span>' + esc(f.name) + "</span><small>" + (f.size ? fmtSize(f.size) + " · " : "") + "下載</small></a>";
      });
      h += "</div>";
    }
    var sg = a.signer || d.signer;
    h += '<div class="sign"><span class="sig" data-raw="' + esc(sg) + '" aria-hidden="true">' + esc(sg) + '</span><span class="printed">' + esc(sg) + "</span><small>謹此公告</small></div></div>" +
      '<div class="nf"><span>Palm State RolePlay · 角色扮演內容</span><span>psrp2.com/' + (PD ? "pd/" : "") + 'news/#n' + (a.id || "") + "</span></div></article>";
    return h;
  }
  function showDetail(id) {
    var a = all.filter(function (x) { return String(x.id) === String(id); })[0];
    var v = document.getElementById("view-detail"); v.innerHTML = "";
    var bar = el("div", { class: "detail-actions" });
    var back = el("a", { class: "btn-sec", href: "#", style: "text-decoration:none" }, "← 返回公告欄"); bar.appendChild(back);
    var right = el("div", { class: "r" });
    if (a) {
      var copy = el("button", { type: "button", class: "btn-sec" }, "複製連結");
      copy.addEventListener("click", function () { navigator.clipboard && navigator.clipboard.writeText(location.href); copy.textContent = "已複製"; });
      right.appendChild(copy);
      if (canManage(a.department)) {
        var ed = el("button", { type: "button", class: "btn-sec" }, "編輯");
        ed.addEventListener("click", function () { openCompose(a); });
        var del = el("button", { type: "button", class: "btn-sec btn-bad" }, "刪除");
        del.addEventListener("click", async function () {
          if (!confirm("確定要刪除「" + a.title + "」？刪除後無法復原。")) return;
          var r = await PSRP.client.from("announcements").delete().eq("id", a.id);
          if (r.error) { alert(PSRP.errText(r.error)); return; }
          var paths = (a.attachments || []).map(function (f) { return f.path; }).filter(Boolean);
          if (paths.length) await bucketFor(a).remove(paths);
          location.hash = ""; load();
        });
        right.appendChild(ed); right.appendChild(del);
        if (a.department !== "all" && !isInt(a) && PSRP.hasRole(me, "admin")) {
          var mv = el("button", { type: "button", class: "btn-sec" }, "移到伺服器公告");
          mv.addEventListener("click", async function () {
            if (!confirm("把「" + a.title + "」改成伺服器官方公告？之後會顯示在官網公告欄，不再出現在部門網站。")) return;
            var r = await PSRP.client.from("announcements").update({ department: "all", signer: a.signer || DEPTS.all.signer }).eq("id", a.id);
            if (r.error) { alert(PSRP.errText(r.error)); return; }
            location.href = "/news/#n" + a.id;
          });
          right.appendChild(mv);
        }
      }
    }
    bar.appendChild(right); v.appendChild(bar);
    if (!a) { v.appendChild(el("div", { class: "empty-news" }, "找不到這則公告，可能已被刪除。")); }
    else { var w = el("div"); w.innerHTML = noticeHtml(a); v.appendChild(w); document.title = a.title + " · Palm State RolePlay 公告"; }
  }

  /* ---------- 路由 ---------- */
  function route() {
    var m = location.hash.match(/^#n(\d+)$/);
    document.getElementById("view-list").hidden = !!m;
    document.getElementById("view-detail").hidden = !m;
    document.getElementById("view-compose").hidden = true;
    document.getElementById("phead").hidden = !!m;
    if (m) { showDetail(m[1]); window.scrollTo(0, 0); }
    else { document.title = "公告 · Palm State RolePlay"; renderList(); }
  }
  window.addEventListener("hashchange", route);

  /* ---------- 發布／編輯 ---------- */
  var f = {
    dept: document.getElementById("c-dept"), cat: document.getElementById("c-cat"), eff: document.getElementById("c-eff"),
    signer: document.getElementById("c-signer"), title: document.getElementById("c-tt"), sum: document.getElementById("c-sum"),
    pin: document.getElementById("c-pin"), body: document.getElementById("c-body"), msg: document.getElementById("c-msg")
  };
  CATS.forEach(function (c) { f.cat.appendChild(el("option", { value: c }, c)); });
  var lastAutoSigner = "";
  function getVis() { var x = document.querySelector('input[name="c-vis"]:checked'); return f.dept.value === "all" ? "public" : (x ? x.value : "public"); }
  function setVis(v, lock) {
    [].forEach.call(document.querySelectorAll('input[name="c-vis"]'), function (x) { x.checked = x.value === v; x.disabled = lock; });
    document.getElementById("c-vis-row").hidden = f.dept.value === "all";
  }
  f.dept.addEventListener("change", function () {
    document.getElementById("c-vis-row").hidden = f.dept.value === "all";
    if (!f.signer.value || f.signer.value === lastAutoSigner) { f.signer.value = lastAutoSigner = DEPTS[f.dept.value].signer; }
  });
  function openCompose(a) {
    editing = a || null; files = a ? (a.attachments || []).map(function (x) { return Object.assign({ existing: true }, x); }) : [];
    f.dept.innerHTML = "";
    myDepts().forEach(function (d) { f.dept.appendChild(el("option", { value: d }, DEPTS[d].short + " · " + DEPTS[d].name)); });
    f.dept.value = a ? a.department : myDepts()[0];
    f.dept.disabled = !!a;
    f.cat.value = a ? a.category : CATS[0];
    f.eff.value = a && a.effective_date ? a.effective_date : "";
    f.title.value = a ? a.title : ""; f.sum.value = a ? a.summary : ""; f.body.value = a ? a.body : "";
    f.pin.checked = a ? a.pinned : false;
    setVis(a ? (a.visibility || "public") : "public", !!a);
    f.signer.value = lastAutoSigner = a ? a.signer : DEPTS[f.dept.value].signer;
    f.msg.textContent = ""; f.msg.className = "form-msg";
    document.getElementById("c-title").textContent = a ? "編輯公告 " + (a.ref_no || "") : "發布公告";
    document.getElementById("c-submit").textContent = a ? "儲存變更" : "發布公告";
    document.getElementById("c-prev").hidden = true;
    renderFiles();
    ["view-list", "view-detail", "phead"].forEach(function (id) { document.getElementById(id).hidden = true; });
    document.getElementById("view-compose").hidden = false;
    window.scrollTo(0, 0);
  }
  document.getElementById("c-back").addEventListener("click", function () {
    if ((f.title.value || f.body.value) && !confirm("尚未發布的內容會遺失，確定要離開？")) return;
    route();
  });
  document.getElementById("c-tools").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var t = f.body, s = t.selectionStart, en = t.selectionEnd, v = t.value, ins;
    if (b.dataset.wrap) { var w = b.dataset.wrap; ins = w + (v.slice(s, en) || "粗體文字") + w; }
    else { ins = (s > 0 && v[s - 1] !== "\n" ? "\n\n" : "") + b.dataset.ins.replace(/\\n/g, "\n"); }
    t.value = v.slice(0, s) + ins + v.slice(en); t.focus(); t.selectionStart = t.selectionEnd = s + ins.length;
  });
  /* 附件 */
  var input = document.getElementById("c-files"), drop = document.getElementById("drop");
  drop.addEventListener("click", function () { input.click(); });
  drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", function () { drop.classList.remove("over"); });
  drop.addEventListener("drop", function (e) {
    e.preventDefault(); drop.classList.remove("over");
    var items = e.dataTransfer.items, loose = [], dirs = [];
    if (items && items.length && items[0].webkitGetAsEntry) {
      [].forEach.call(items, function (it) {
        if (it.kind !== "file") return;
        var en = it.webkitGetAsEntry();
        if (en && en.isDirectory) dirs.push(en); else { var fl = it.getAsFile(); if (fl) loose.push(fl); }
      });
    } else loose = [].slice.call(e.dataTransfer.files);
    if (loose.length) addFiles(loose);
    dirs.forEach(function (d) { var out = []; readEntry(d, "", out).then(function () { addFolder(d.name, out); }); });
  });
  var folderInput = document.getElementById("c-folder");
  document.getElementById("c-folder-btn").addEventListener("click", function () { folderInput.click(); });
  folderInput.addEventListener("change", function () {
    var groups = {};
    [].forEach.call(folderInput.files, function (file) {
      var p = file.webkitRelativePath || file.name, top = p.split("/")[0];
      (groups[top] = groups[top] || []).push({ path: p, file: file });
    });
    folderInput.value = "";
    Object.keys(groups).forEach(function (k) { addFolder(k, groups[k]); });
  });
  function readEntry(entry, prefix, out) {
    return new Promise(function (res) {
      if (entry.isFile) { entry.file(function (fl) { out.push({ path: prefix + fl.name, file: fl }); res(); }, function () { res(); }); return; }
      if (!entry.isDirectory) { res(); return; }
      var rd = entry.createReader(), kids = [];
      (function next() {
        rd.readEntries(function (batch) {
          if (!batch.length) { Promise.all(kids.map(function (k) { return readEntry(k, prefix + entry.name + "/", out); })).then(function () { res(); }); return; }
          kids = kids.concat([].slice.call(batch)); next();
        }, function () { res(); });
      })();
    });
  }
  function loadZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
      sc.integrity = "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"; sc.crossOrigin = "anonymous";
      sc.onload = function () { res(window.JSZip); };
      sc.onerror = function () { rej(new Error("壓縮工具載入失敗，請檢查網路後再試一次")); };
      document.head.appendChild(sc);
    });
  }
  async function addFolder(name, items) {
    if (!items.length) { alert("資料夾「" + name + "」是空的，已略過。"); return; }
    f.msg.className = "form-msg"; f.msg.textContent = "正在把資料夾「" + name + "」壓縮成 .zip…";
    try {
      var JSZip = await loadZip(), z = new JSZip();
      items.forEach(function (x) { z.file(x.path, x.file); });
      var blob = await z.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      f.msg.textContent = "";
      addFiles([new File([blob], name + ".zip", { type: "application/zip" })]);
    } catch (err) {
      f.msg.className = "form-msg err"; f.msg.textContent = "資料夾壓縮失敗：" + (err && err.message || err);
    }
  }
  input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
  function addFiles(list) {
    [].forEach.call(list, function (file) {
      var media = /^image\/(png|jpeg|webp|gif)$|^application\/pdf$/.test(file.type), dl = !media && DL_EXT.test(file.name);
      if (!media && !dl) { alert("「" + file.name + "」不支援這種檔案類型，已略過。\n可上傳：圖片、PDF、.asi、.zip、.rar、.7z；資料夾會自動壓縮成 .zip。"); return; }
      var max = dl ? MAX_DL : MAX_IMG;
      if (file.size > max) { alert("「" + file.name + "」超過 " + (max / 1048576) + " MB，已略過。"); return; }
      files.push({ file: file, name: file.name, type: dl ? "application/octet-stream" : file.type, size: file.size, url: URL.createObjectURL(file) });
    });
    renderFiles();
  }
  function renderFiles() {
    var box = document.getElementById("c-filelist"); box.innerHTML = "";
    files.forEach(function (x, i) {
      var row = el("div", { class: "f" });
      if (/^image\//.test(x.type)) row.appendChild(el("img", { src: x.url || fileUrl(x.path), alt: "" }));
      else row.appendChild(el("b", { style: "color:#ff6b5e;font-size:12px" }, isPdf(x) ? "PDF" : extTag(x.name)));
      row.appendChild(el("span", null, x.name + (x.size ? "（" + fmtSize(x.size) + "）" : "")));
      var rm = el("button", { type: "button", "aria-label": "移除" }, "✕ 移除");
      rm.addEventListener("click", function () { files.splice(i, 1); renderFiles(); });
      row.appendChild(rm); box.appendChild(row);
    });
  }
  function draft() {
    return {
      id: editing && editing.id, ref_no: editing && editing.ref_no, created_at: editing ? editing.created_at : new Date().toISOString(),
      department: f.dept.value, category: f.cat.value, effective_date: f.eff.value || null, signer: f.signer.value.trim(),
      title: f.title.value.trim(), summary: f.sum.value.trim(), body: f.body.value, pinned: f.pin.checked, visibility: editing ? (editing.visibility || "public") : getVis(),
      attachments: files.map(function (x) { return { path: x.path, url: x.url, name: x.name, type: x.type, size: x.size }; })
    };
  }
  document.getElementById("c-preview").addEventListener("click", function () {
    var p = document.getElementById("c-prev"); p.hidden = false;
    p.innerHTML = '<h2 class="section-title">預覽</h2><div class="preview-wrap">' + noticeHtml(draft()) + "</div>";
    p.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("cform").addEventListener("submit", async function (e) {
    e.preventDefault();
    var d = draft(), btn = document.getElementById("c-submit");
    f.msg.className = "form-msg";
    if (!d.title) { f.msg.className = "form-msg err"; f.msg.textContent = "請填寫標題。"; f.title.focus(); return; }
    if (!d.body.trim() && !d.summary && !files.length) { f.msg.className = "form-msg err"; f.msg.textContent = "請填寫內文、摘要或附上檔案。"; return; }
    btn.disabled = true;
    try {
      var uploaded = [];
      for (var i = 0; i < files.length; i++) {
        var x = files[i];
        if (x.existing) { uploaded.push({ path: x.path, name: x.name, type: x.type, size: x.size }); continue; }
        f.msg.textContent = "上傳附件 " + (i + 1) + "/" + files.length + "…";
        var ext = (x.name.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
        var path = d.department + "/" + new Date().toISOString().slice(0, 10) + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ext;
        var up = await bucketFor(d).upload(path, x.file, { contentType: x.type, upsert: false });
        if (up.error) throw up.error;
        x.existing = true; x.path = path; delete x.file;
        uploaded.push({ path: path, name: x.name, type: x.type, size: x.size });
      }
      var row = { category: d.category, effective_date: d.effective_date, signer: d.signer, title: d.title, summary: d.summary, body: d.body, pinned: d.pinned, attachments: uploaded };
      var r;
      if (editing) {
        row.updated_at = new Date().toISOString();
        r = await PSRP.client.from("announcements").update(row).eq("id", editing.id).select().single();
        var removed = (editing.attachments || []).filter(function (o) { return !uploaded.some(function (u) { return u.path === o.path; }); }).map(function (o) { return o.path; });
        if (!r.error && removed.length) await bucketFor(editing).remove(removed);
      } else {
        row.department = d.department; row.visibility = d.visibility;
        r = await PSRP.client.from("announcements").insert(row).select().single();
      }
      if (r.error) throw r.error;
      f.title.value = ""; f.body.value = "";
      await load();
      location.hash = "#n" + r.data.id; route();
    } catch (err) {
      f.msg.className = "form-msg err"; f.msg.textContent = "發布失敗：" + PSRP.errText(err);
    }
    btn.disabled = false;
  });

  /* ---------- 啟動 ---------- */
  async function start() {
    catChips();
    filt.dept = ONLY; document.getElementById("f-dept").hidden = true;
    if (!PSRP.client) { document.getElementById("count").textContent = "公告系統暫時無法使用。"; return; }
    PSRP.mountAccountChip(document.getElementById("account"));
    me = await PSRP.profile();
    if (myDepts().length) {
      var b = el("button", { type: "button", class: "btn-primary" }, "＋ 發布公告");
      b.addEventListener("click", function () { openCompose(null); });
      document.getElementById("post-slot").appendChild(b);
    }
    if (!PD && me && myDepts().length === 0) {
      var home = { police_cmd: ["/pd/news/", "LAPD"], fire_cmd: ["/fd/news/", "LAFD"], ems_cmd: ["/ems/news/", "EMS"] }, links = [];
      Object.keys(home).forEach(function (r) { if (PSRP.hasRole(me, r)) links.push(home[r]); });
      links.forEach(function (x) { var a = el("a", { class: "btn-sec", href: x[0], style: "text-decoration:none" }, "到 " + x[1] + " 部門網站發布公告 →"); document.getElementById("post-slot").appendChild(a); });
    }
    load();
  }
  start();
})();
