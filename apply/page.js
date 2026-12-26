(function () {
  var ctl = null, schemas = {};
  var gate = document.getElementById("gate"), portal = document.getElementById("portal");
  var form = document.getElementById("appform"), msg = document.getElementById("formmsg");
  var current = null, me = null;

  async function start() {
    PSRP.mountAccountChip(document.getElementById("account"));
    me = await PSRP.profile();
    if (!me) {
      portal.hidden = true;
      PSRP.mountAuthForm(gate, start, "申請公職前，請先登入或註冊帳號。註冊時請填寫你的 Discord 使用者名稱，方便管理團隊聯繫你。");
      return;
    }
    var next = new URLSearchParams(location.search).get("next");
    if (next && /^\/[a-z]/.test(next)) { location.replace(next); return; }
    gate.innerHTML = ""; portal.hidden = false;
    loadMine();
    renderDiscord();
    markDepts();
    var pre = new URLSearchParams(location.search).get("dept");
    var pb = pre && document.querySelector('.deptpick[data-dept="' + pre.replace(/[^a-z]/g, "") + '"]');
    if (pb) pb.click();
  }

  /* 依各部門申請表的開放狀態，在選擇按鈕上標示「暫停受理」 */
  async function markDepts() {
    var btns = [].slice.call(document.querySelectorAll(".deptpick"));
    await Promise.all(btns.map(async function (b) {
      var d = b.getAttribute("data-dept");
      var sc = schemas[d] || (schemas[d] = await PSRPForm.load(d));
      var old = b.querySelector(".pf-closed"); if (old) old.remove();
      if (sc && !PSRPForm.isOpen(sc)) {
        b.appendChild(PSRP.el("i", { class: "pf-closed", style: "display:inline-block;margin-top:8px;padding:2px 8px;border-radius:999px;font-style:normal;font-size:12px;font-weight:700;background:rgba(255,255,255,.08);color:var(--muted)" }, "暫停受理"));
      }
    }));
  }

  function renderDiscord() {
    var box = document.getElementById("dcbox"); box.innerHTML = "";
    var n = PSRP.el("div", { class: "notice" + (me.discord_id ? " ok" : ""), style: "display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap" });
    if (me.discord_id) {
      n.appendChild(PSRP.el("span", null, "✓ 已連結 Discord" + (me.discord ? "（" + me.discord + "）" : "") + "。審核結果會由伺服器 Bot 私訊通知你，請確認你在 Palm State RolePlay 的 Discord 伺服器內，並允許伺服器成員私訊。"));
    } else {
      n.appendChild(PSRP.el("span", null, "連結你的 Discord 帳號，申請狀態更新時（收到申請、安排面試、錄取結果）會由 Bot 私訊通知你。"));
      var b = PSRP.el("button", { type: "button", class: "btn-primary", style: "background:#5865f2;border-color:#5865f2;color:#fff" }, "連結 Discord");
      b.addEventListener("click", async function () {
        b.disabled = true;
        var r = await PSRP.client.auth.linkIdentity({ provider: "discord", options: { redirectTo: location.origin + "/apply/" } });
        if (r.error) { b.disabled = false; alert(PSRP.errText(r.error)); }
      });
      n.appendChild(b);
    }
    box.appendChild(n);
  }

  async function loadMine() {
    var box = document.getElementById("mine");
    var r = await PSRP.client.from("applications").select("id, department, status, reviewer_note, created_at, updated_at").eq("user_id", me.id).order("created_at", { ascending: false });
    box.innerHTML = "";
    if (r.error) { box.appendChild(PSRP.el("p", { class: "form-msg err" }, PSRP.errText(r.error))); return; }
    if (!r.data.length) { box.appendChild(PSRP.el("p", { class: "note" }, "你還沒有送出任何申請。")); return; }
    r.data.forEach(function (a) {
      var it = PSRP.el("div", { class: "appitem" });
      var row = PSRP.el("div", { class: "row" });
      row.appendChild(PSRP.el("b", null, PSRP.DEPT_NAMES[a.department]));
      row.appendChild(PSRP.el("span", { class: "status st-" + a.status }, PSRP.STATUS_NAMES[a.status]));
      row.appendChild(PSRP.el("span", { class: "note" }, "送出於 " + new Date(a.created_at).toLocaleString("zh-TW")));
      it.appendChild(row);
      if (a.reviewer_note) it.appendChild(PSRP.el("p", { class: "note" }, "審核備註：" + a.reviewer_note));
      if (a.status === "approved") it.appendChild(PSRP.el("p", { class: "note" }, "恭喜錄取！請留意 Discord 通知，參加學院訓練。"));
      box.appendChild(it);
    });
  }

  document.getElementById("picker").addEventListener("click", async function (e) {
    var b = e.target.closest(".deptpick"); if (!b) return;
    current = b.getAttribute("data-dept");
    [].slice.call(document.querySelectorAll(".deptpick")).forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    document.getElementById("formtitle").textContent = PSRP.DEPT_NAMES[current] + " 申請表";
    var body = document.getElementById("formbody");
    body.innerHTML = '<p class="note">讀取申請表…</p>'; form.hidden = false; msg.textContent = ""; msg.className = "form-msg";
    var dept = current, sc = schemas[dept] || (schemas[dept] = await PSRPForm.load(dept));
    if (dept !== current) return;
    if (!sc) { body.innerHTML = '<div class="notice warn">申請表讀取失敗，請重新整理頁面再試。</div>'; ctl = null; return; }
    var sbtn = document.getElementById("submitbtn");
    if (!PSRPForm.isOpen(sc)) {
      body.innerHTML = ""; body.appendChild(PSRPForm.closedNotice(sc)); ctl = null; sbtn.hidden = true;
      form.scrollIntoView({ behavior: "smooth" });
      return;
    }
    sbtn.hidden = false;
    ctl = PSRPForm.render(body, sc, { prefill: { discord: (me && me.discord) || "" } });
    sbtn.textContent = sc.submit || "送出申請";
    form.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("cancelbtn").addEventListener("click", function () {
    form.hidden = true; form.reset(); current = null;
    [].slice.call(document.querySelectorAll(".deptpick")).forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    msg.className = "form-msg"; msg.textContent = "";
    if (!ctl) return;
    var res = ctl.collect();
    if (!res.ok) { msg.className = "form-msg err"; msg.textContent = res.error; return; }
    var answers = res.answers;
    var btn = document.getElementById("submitbtn"); btn.disabled = true;
    var fresh = await PSRPForm.load(current);
    if (fresh && !PSRPForm.isOpen(fresh)) {
      btn.disabled = false; schemas[current] = fresh; markDepts();
      msg.className = "form-msg err"; msg.textContent = "這份申請表剛剛暫停受理，無法送出。" + PSRPForm.closedMsg(fresh);
      return;
    }
    var r = await PSRP.client.from("applications").insert({ department: current, answers: answers });
    btn.disabled = false;
    if (r.error) { msg.className = "form-msg err"; msg.textContent = PSRP.errText(r.error); return; }
    form.hidden = true; form.reset(); current = null;
    [].slice.call(document.querySelectorAll(".deptpick")).forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
    var f = document.getElementById("flash"); f.innerHTML = "";
    f.appendChild(PSRP.el("div", { class: "notice ok" }, "申請已送出。管理團隊審核後，結果會顯示在下方「我的申請」，並會透過 Discord 聯繫你。"));
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadMine();
  });

  if (PSRP.client) PSRP.client.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_IN" && !me) start(); });
  start();
})();
