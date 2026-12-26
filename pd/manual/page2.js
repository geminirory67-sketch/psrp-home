(async function () {
  document.body.classList.add("is-locked");
  var box = document.getElementById("locked");
  function lock(title, text, link, linkText) {
    box.innerHTML = "";
    box.appendChild(PSRP.el("h2", null, title));
    box.appendChild(PSRP.el("p", null, text));
    if (link) box.appendChild(PSRP.el("a", { class: "btn", href: link }, linkText));
  }
  if (!PSRP.client) { lock("手冊暫時無法開啟", "帳號系統尚未啟用，請稍後再來。"); return; }
  var me = await PSRP.profile();
  if (!me) { lock("僅限 LAPD 成員", "部門手冊只開放給 LAPD 成員。請先登入你的帳號。", "/apply/?next=/lapd/", "登入／註冊"); return; }
  if (!PSRP.hasRole(me, "police")) { lock("需要 LAPD 身分組", "你的帳號（" + (me.display_name || me.email) + "）目前沒有 LAPD 身分組。通過招募審核後，管理團隊會開通權限。", "/apply/", "前往公職招募"); return; }
  var d;
  try { d = await PSRPDocs.get("lapd", { cache: false, timeout: 6000 }); } catch (e) { lock("讀取失敗", PSRP.errText(e)); return; }
  if (!d) { lock("找不到手冊", "管理團隊尚未上傳手冊內容。"); return; }
  var html, navH, optH;
  if (d.source) { var r = PSRPMd.renderBook(d.source, "d"); html = r.html; navH = PSRPMd.navHtml(r.nav); optH = PSRPMd.navOpts(r.nav); }
  else { var parts = (d.nav || "").split("<!--OPTS-->"); html = d.body; navH = parts[0] || ""; optH = parts[1] || ""; }
  document.querySelector('.nav[data-for="lapd"]').innerHTML = navH;
  document.querySelector('.jump[data-for="lapd"]').insertAdjacentHTML("beforeend", optH);
  document.getElementById("book-lapd").innerHTML = html;
  document.body.classList.remove("is-locked");
  window.__initBook();
  PSRPDocs.editButton(document.getElementById("editslot"), "lapd", d.editor_role || "police_cmd");
})();
