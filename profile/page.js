(function () {
  var el = PSRP.el, db = PSRP.client, me = null;
  var ROLES = {
    admin: ["管理團隊", "伺服器最高管理權限", "#e8b85a"],
    reviewer: ["招募審核", "可以審核白名單與公職申請", "#e8b85a"],
    support: ["工單客服", "處理工單，管理論壇與聊天室", "#3ccf8e"],
    member: ["白名單成員", "已通過白名單，可以進入城市", "#b98cff"],
    civ: ["市民 CIV", "城市市民身分", "#b98cff"],
    police: ["LAPD 員警", "洛杉磯警察局成員，可使用勤務表與部門手冊", "#4a86ff"],
    police_cmd: ["LAPD 高層", "可發布 LAPD 公告、編輯手冊與勤務表", "#4a86ff"],
    fire: ["LAFD 消防員", "洛杉磯消防局成員", "#ff4b3a"],
    fire_cmd: ["LAFD 高層", "可發布 LAFD 公告", "#ff4b3a"],
    ems: ["EMS 救護員", "緊急醫療服務成員", "#2fd0a6"],
    ems_cmd: ["EMS 高層", "可發布 EMS 公告", "#2fd0a6"]
  };
  var COLORS = ["#4a86ff", "#e8b85a", "#3ccf8e", "#ff8a3d", "#b98cff", "#ff5c6c", "#2fd0a6", "#5865f2"];
  function color(name) { var h = 0; String(name).split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return COLORS[h % COLORS.length]; }
  function day(d) { var x = new Date(d); return x.getFullYear() + "/" + (x.getMonth() + 1) + "/" + x.getDate(); }

  function renderMe() {
    var n = me.display_name || "（未設定名稱）";
    var av = document.getElementById("av"); av.textContent = n.trim().charAt(0).toUpperCase(); av.style.background = color(n);
    document.getElementById("nm").textContent = n;
    document.getElementById("em").textContent = me.email || "";
    document.getElementById("since").textContent = me.created_at ? day(me.created_at) + " 加入" : "";
    var cd = document.getElementById("cd"), b = document.getElementById("b-name");
    var next = me.name_changed_at ? new Date(new Date(me.name_changed_at).getTime() + 30 * 86400e3) : null;
    var locked = next && next > new Date() && !PSRP.hasRole(me, "admin") ;
    b.disabled = !!locked;
    cd.textContent = locked ? "每 30 天可修改一次，下次可修改：" + next.toLocaleString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "每 30 天可修改一次名稱";
  }
  function renderRoles() {
    var box = document.getElementById("roles"); box.innerHTML = "";
    var list = (me.roles || []).filter(function (r) { return ROLES[r]; });
    if (!list.length) {
      var d = el("div", { class: "empty-role" });
      d.appendChild(document.createTextNode("你目前是一般玩家，還沒有任何身分組。通過白名單後會自動拿到「白名單成員」與「市民 CIV」。"));
      d.appendChild(el("br"));
      d.appendChild(el("a", { href: "/whitelist/", style: "color:var(--gold)" }, "前往白名單申請 →"));
      if ((me.lockedRoles || []).length) { lockedNote(box); return; }
      box.appendChild(d); return;
    }
    list.forEach(function (r) { var c = el("div", { class: "role", style: "--c:" + ROLES[r][2] }); c.appendChild(el("b", null, ROLES[r][0])); c.appendChild(el("span", null, ROLES[r][1])); box.appendChild(c); });
    lockedNote(box);
  }
  function lockedNote(box) {
    var lk = (me.lockedRoles || []).filter(function (r) { return ROLES[r]; });
    if (!lk.length) return;
    var d = el("p", { class: "mfa-lock" });
    d.textContent = "🔒 " + lk.map(function (r) { return ROLES[r][0]; }).join("、") + "：需要啟用兩步驟驗證，並在登入時輸入驗證碼，這些權限才會生效。";
    box.appendChild(d);
  }

  /* 兩步驟驗證（驗證 App） */
  async function renderMfa() {
    var box = document.getElementById("mfa-box"); box.innerHTML = "";
    var f = await db.auth.mfa.listFactors();
    var all = (f.data && f.data.all) || [], totp = all.filter(function (x) { return x.factor_type === "totp" && x.status === "verified"; })[0];
    var MR = PSRP.MFA_ROLES || ["admin", "support", "reviewer"];
    var need = (me.lockedRoles || []).length > 0 || (me.roles || []).some(function (r) { return MR.indexOf(r) !== -1; });
    if (totp) {
      box.appendChild(el("p", { class: "mfa-ok" }, "✓ 已啟用。登入時除了密碼，還要輸入驗證 App 上的 6 位數驗證碼。"));
      var off = el("button", { type: "button", class: "btn-sec" }, "停用兩步驟驗證");
      off.addEventListener("click", async function () {
        if (need && !confirm("停用後，你的管理權限會立即失效，直到重新啟用為止。確定要停用嗎？")) return;
        if (!need && !confirm("確定要停用兩步驟驗證嗎？")) return;
        off.disabled = true;
        var r = await db.auth.mfa.unenroll({ factorId: totp.id });
        if (r.error) { off.disabled = false; alert("停用失敗：" + PSRP.errText(r.error)); return; }
        await db.auth.refreshSession(); location.reload();
      });
      box.appendChild(off);
      return;
    }
    box.appendChild(el("p", { class: "mfa-intro" }, need
      ? "你的帳號有管理權限，必須啟用兩步驟驗證才能使用。啟用後就算密碼外洩，別人沒有你的手機也登入不了。"
      : "建議啟用。啟用後就算密碼外洩，別人沒有你的手機也登入不了。"));
    var go = el("button", { type: "button", class: "btn-primary" }, "啟用兩步驟驗證");
    box.appendChild(go);
    go.addEventListener("click", async function () {
      go.disabled = true;
      /* 清掉之前沒完成的設定 */
      for (var i = 0; i < all.length; i++) if (all[i].status !== "verified") await db.auth.mfa.unenroll({ factorId: all[i].id });
      var r = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Palm State " + new Date().toISOString().slice(0, 16) });
      if (r.error) { go.disabled = false; alert("無法啟用：" + PSRP.errText(r.error)); return; }
      var d = r.data;
      box.innerHTML = "";
      box.appendChild(el("p", { class: "mfa-intro" }, "1. 在手機安裝驗證 App（Google Authenticator、Microsoft Authenticator 或 Authy）。"));
      box.appendChild(el("p", { class: "mfa-intro" }, "2. 用 App 掃描下面的 QR Code。無法掃描的話，手動輸入下面的金鑰。"));
      var qr = el("img", { src: d.totp.qr_code, alt: "兩步驟驗證 QR Code", width: "180", height: "180", class: "mfa-qr" });
      box.appendChild(qr);
      box.appendChild(el("code", { class: "mfa-secret" }, d.totp.secret));
      box.appendChild(el("p", { class: "mfa-intro" }, "3. 輸入 App 顯示的 6 位數驗證碼完成啟用。"));
      var inp = PSRP.codeInput(), msg = el("p", { class: "form-msg", role: "status" });
      var ok = el("button", { type: "button", class: "btn-primary" }, "確認並啟用");
      var cancel = el("button", { type: "button", class: "btn-sec" }, "取消");
      var row = el("div", { class: "row", style: "display:flex;gap:8px;margin-top:8px" }); row.appendChild(ok); row.appendChild(cancel);
      [inp, msg, row].forEach(function (x) { box.appendChild(x); });
      inp.focus();
      cancel.addEventListener("click", async function () { await db.auth.mfa.unenroll({ factorId: d.id }); renderMfa(); });
      async function confirmCode() {
        var code = inp.value.replace(/\D/g, "");
        if (code.length !== 6) { msg.className = "form-msg err"; msg.textContent = "請輸入 6 位數驗證碼。"; return; }
        ok.disabled = true; msg.className = "form-msg"; msg.textContent = "";
        try {
          await PSRP.verifyTotp(d.id, code);
          msg.className = "form-msg ok"; msg.textContent = "✓ 兩步驟驗證已啟用！";
          setTimeout(function () { location.reload(); }, 1200);
        } catch (err) { ok.disabled = false; msg.className = "form-msg err"; msg.textContent = PSRP.mfaErr(err); inp.select(); }
      }
      ok.addEventListener("click", confirmCode);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); confirmCode(); } });
    });
  }
  function renderDiscord() {
    var box = document.getElementById("dc"); box.innerHTML = ""; box.classList.toggle("ok", !!me.discord_id);
    var s = el("div", { class: "s" }), ic = el("div", { class: "ic", "aria-hidden": "true" }, me.discord_id ? "✓" : "D"), t = el("div");
    t.appendChild(el("b", null, me.discord_id ? "已綁定 Discord" : "尚未綁定 Discord"));
    t.appendChild(el("small", null, me.discord_id ? (me.discord || "") + " · 審核結果與工單回覆會由 Bot 私訊你" : "綁定後才能收到審核通知，通過時自動給身分組"));
    s.appendChild(ic); s.appendChild(t); box.appendChild(s);
    if (!me.discord_id) {
      var b = el("button", { type: "button", class: "btn-dc" }, "綁定 Discord");
      b.addEventListener("click", async function () { b.disabled = true; var r = await db.auth.linkIdentity({ provider: "discord", options: { redirectTo: location.origin + "/profile/" } }); if (r.error) { b.disabled = false; alert(PSRP.errText(r.error)); } });
      box.appendChild(b);
    }
  }
  async function renderStats() {
    var r = await Promise.all([
      db.rpc("forum_authors", { ids: [me.id] }),
      db.from("tickets").select("id", { count: "exact", head: true }).eq("user_id", me.id),
      db.from("chat_messages").select("id", { count: "exact", head: true }).eq("user_id", me.id),
      db.from("applications").select("id, department, status, created_at").eq("user_id", me.id).order("created_at", { ascending: false })
    ]);
    var box = document.getElementById("stats"); box.innerHTML = "";
    function stat(n, label, href) { var a = el(href ? "a" : "div", { class: "stat" }); if (href) a.setAttribute("href", href); a.appendChild(el("b", null, String(n))); a.appendChild(el("small", null, label)); box.appendChild(a); }
    stat(((r[0].data || [])[0] || {}).posts || 0, "論壇文章", "/forums/");
    stat(r[2].count || 0, "聊天訊息", "/chat/");
    stat(r[1].count || 0, "我的工單", "/support/");
    stat((r[3].data || []).length, "申請紀錄", "#apps");
    var ab = document.getElementById("apps"); ab.innerHTML = "";
    if (!(r[3].data || []).length) { ab.appendChild(el("p", { class: "note", style: "margin:0" }, "還沒有送出任何申請。")); return; }
    r[3].data.forEach(function (a) {
      var row = el("div", { class: "r" });
      row.appendChild(el("b", null, (PSRP.DEPT_NAMES[a.department] || a.department) + " #" + a.id));
      row.appendChild(el("span", { class: "status st-" + a.status }, PSRP.STATUS_NAMES[a.status] || a.status));
      row.appendChild(el("span", { class: "note" }, day(a.created_at)));
      ab.appendChild(row);
    });
  }

  document.getElementById("b-name").addEventListener("click", function () { PSRP.editName(me, function () { renderMe(); PSRP.mountAccountChip(document.getElementById("account")); }); });
  document.getElementById("b-out").addEventListener("click", function () { PSRP.signOut(); });
  var pwCaptcha = null;
  document.getElementById("b-pw").addEventListener("click", async function () {
    var m = document.getElementById("pw-msg"); m.className = "form-msg";
    if (!pwCaptcha) pwCaptcha = PSRP.mountCaptcha(document.getElementById("pw-cf"));
    m.textContent = "寄送中…";
    var ct = await pwCaptcha.get();
    var r = await db.auth.resetPasswordForEmail(me.email, { redirectTo: location.origin + "/apply/", captchaToken: ct || undefined });
    pwCaptcha.reset();
    if (r.error) { m.className = "form-msg err"; m.textContent = PSRP.errText(r.error); return; }
    m.className = "form-msg ok"; m.textContent = "已寄出變更密碼的信到 " + me.email + "，請到信箱點連結設定新密碼。";
  });

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    var gate = document.getElementById("gate");
    if (!db) { gate.appendChild(el("div", { class: "notice warn" }, "系統暫時無法使用。")); return; }
    me = await PSRP.profile();
    if (!me) { PSRP.mountAuthForm(gate, function () { location.reload(); }, "請先登入查看你的帳號。"); return; }
    document.getElementById("app").hidden = false;
    renderMe(); renderRoles(); renderDiscord(); renderStats();
    renderMfa().catch(function (e) {
      var box = document.getElementById("mfa-box");
      box.innerHTML = "";
      box.appendChild(el("p", { class: "mfa-intro" }, "兩步驟驗證暫時無法載入，請按 Ctrl + F5 重新整理頁面。（" + (e && e.message || e) + "）"));
    });
    if (location.hash === "#mfa") setTimeout(function () { document.getElementById("mfa").scrollIntoView({ block: "center" }); }, 200);
  }
  start();
})();
