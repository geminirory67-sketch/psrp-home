(async function () {
  try {
    var d = await PSRPDocs.get("law", { cache: true, timeout: 3000 });
    if (d && d.source) {
      var r = PSRPMd.renderBook(d.source, "t");
      document.getElementById("book-law").innerHTML = r.html;
      document.querySelector('.nav[data-for="law"]').innerHTML = PSRPMd.navHtml(r.nav);
      var j = document.querySelector('.jump[data-for="law"]');
      j.innerHTML = '<option value="">跳至章節 Jump to…</option>' + PSRPMd.navOpts(r.nav);
    }
  } catch (e) { console.warn("使用內建版本", e); }
  window.__initBook();
})();
