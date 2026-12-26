(function () {
  var el = PSRP.el, me = null, form = document.getElementById("form"), msg = document.getElementById("msg");
  var ctl = null;

  function renderDiscord() {
    var box = document.getElementById("dcbox"); box.innerHTML = "";
    var n = el("div", { class: "notice" + (me.discord_id ? " ok" : " warn"), style: "display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap" });
    if (me.discord_id) n.appendChild(el("span", null, "✓ 已連結 Discord" + (me.discord ? "（" + me.discord + "）" : "") + "。通過後 Bot 會自動在 Discord 給你 Member 與 CIV 身分組，並私訊通知你。"));
    else {
      n.appendChild(el("span", null, "請先連結 Discord 帳號：通過白名單後才能自動給你 Discord 身分組，審核進度也會由 Bot 私訊通知你。"));
      var b = el("button", { type: "button", class: "btn-primary", style: "background:#5865f2;border-color:#5865f2;color:#fff" }, "連結 Discord");
      b.addEventListener("click", async function () {
        b.disabled = true;
        var r = await PSRP.client.auth.linkIdentity({ provider: "discord", options: { redirectTo: location.origin + "/whitelist/" } });
        if (r.error) { b.disabled = false; alert(PSRP.errText(r.error)); }
      });
      n.appendChild(b);
    }
    box.appendChild(n);
  }

  async function loadMine() {
    var box = document.getElementById("mine"); box.innerHTML = "";
    var r = await PSRP.client.from("applications").select("id, status, reviewer_note, created_at").eq("user_id", me.id).eq("department", "whitelist").order("created_at", { ascending: false });
    var list = r.data || [];
    var open = list.some(function (a) { return a.status === "pending" || a.status === "interview"; });
    var passed = list.some(function (a) { return a.status === "approved"; }) || PSRP.hasRole(me, "member");
    if (!list.length) box.appendChild(el("p", { class: "note" }, "你還沒有送出白名單申請。"));
    list.forEach(function (a) {
      var it = el("div", { class: "appitem" }), row = el("div", { class: "row" });
      row.appendChild(el("b", null, "白名單申請 #" + a.id));
      row.appendChild(el("span", { class: "status st-" + a.status }, PSRP.STATUS_NAMES[a.status]));
      row.appendChild(el("span", { class: "note" }, "送出於 " + new Date(a.created_at).toLocaleString("zh-TW")));
      it.appendChild(row);
      if (a.reviewer_note) it.appendChild(el("p", { class: "note" }, "審核備註：" + a.reviewer_note));
      if (a.status === "interview") it.appendChild(el("p", { class: "note" }, "書面審核已通過！請依備註時間到 Discord 參加語音面試。"));
      box.appendChild(it);
    });
    form.hidden = open || passed;
    if (passed) box.insertBefore(el("div", { class: "notice ok" }, "🎉 你已經通過白名單，歡迎進入 Palm State RolePlay！想加入警察、消防或醫護，可以到「公職招募」申請。"), box.firstChild);
    else if (open) box.appendChild(el("p", { class: "note" }, "你的申請正在處理中，審核結果出來前無法重複送出。"));
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault(); msg.className = "form-msg";
    if (!ctl) return;
    var res = ctl.collect();
    if (!res.ok) { msg.className = "form-msg err"; msg.textContent = res.error; return; }
    var answers = res.answers;
    var btn = document.getElementById("submit"); btn.disabled = true;
    var fresh = await PSRPForm.load("whitelist");
    if (fresh && !PSRPForm.isOpen(fresh)) {
      btn.disabled = false;
      msg.className = "form-msg err"; msg.textContent = "白名單申請剛剛暫停受理，無法送出。" + PSRPForm.closedMsg(fresh);
      return;
    }
    var r = await PSRP.client.from("applications").insert({ department: "whitelist", answers: answers });
    btn.disabled = false;
    if (r.error) { msg.className = "form-msg err"; msg.textContent = PSRP.errText(r.error); return; }
    form.reset();
    document.getElementById("flash").innerHTML = "";
    document.getElementById("flash").appendChild(el("div", { class: "notice ok" }, "申請已送出！管理團隊審核後會通知你面試時間。"));
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadMine();
  });

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    me = await PSRP.profile();
    var gate = document.getElementById("gate");
    if (!me) { PSRP.mountAuthForm(gate, function () { location.reload(); }, "申請白名單前，請先註冊並登入網站帳號。"); return; }
    document.getElementById("portal").hidden = false;
    renderDiscord(); loadMine();
    var sc = await PSRPForm.load("whitelist"), body = document.getElementById("formbody");
    if (!sc) { body.innerHTML = '<div class="notice warn">申請表讀取失敗，請重新整理頁面再試。</div>'; return; }
    if (!PSRPForm.isOpen(sc)) {
      body.innerHTML = ""; body.appendChild(PSRPForm.closedNotice(sc));
      document.getElementById("submit").hidden = true; ctl = null;
      return;
    }
    ctl = PSRPForm.render(body, sc, { prefill: { discord: me.discord || "" } });
    document.getElementById("submit").textContent = sc.submit || "送出白名單申請";
  }
  start();
})();
