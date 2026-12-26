PSRP.mountAccountChip(document.getElementById("account"));
(async function () {
  try {
    var d = await PSRPDocs.get("rules", { cache: true, timeout: 3000 });
    if (d && d.source) {
      var r = PSRPMd.renderRules(d.source);
      document.getElementById("rules-body").innerHTML = r.html;
      document.getElementById("rules-toc").innerHTML = r.toc.map(function (t) { return '<li><a href="#' + t[0] + '">' + PSRPMd.esc(t[1]) + "</a></li>"; }).join("");
      if (location.hash) { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
    }
  } catch (e) { console.warn("使用內建版本", e); }
  PSRPDocs.editButton(document.getElementById("editslot"), "rules", "admin");
})();
