/* Palm State RolePlay — 共用帳號模組 */
/* 安全：不讓其他網站用 iframe 嵌入本站（防點擊劫持）。被嵌入時先把頁面藏起來，再嘗試跳出框架。 */
(function () {
  try {
    if (window.top !== window.self) {
      document.documentElement.style.visibility = "hidden";
      window.top.location.replace(window.location.href);
    }
  } catch (e) { document.documentElement.style.visibility = "hidden"; }
})();
(function () {
  var cfg = window.PSRP_CONFIG || {};

  /* 登入狀態保存：預設關閉瀏覽器就登出；勾選「保持登入」則保留 7 天 */
  var REMEMBER_KEY = "psrp-remember-until", REMEMBER_DAYS = 7;
  (function enforceSession() {
    try {
      var alive = /(?:^|;\s*)psrp_alive=1/.test(document.cookie);
      var until = parseInt(localStorage.getItem(REMEMBER_KEY) || "0", 10) || 0;
      var expired = until && until < Date.now();
      if ((!alive && !until) || expired) {
        Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); });
        localStorage.removeItem(REMEMBER_KEY);
      }
      document.cookie = "psrp_alive=1; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    } catch (e) { /* 瀏覽器不允許儲存時略過 */ }
  })();
  function setRemember(on) {
    try {
      if (on) localStorage.setItem(REMEMBER_KEY, String(Date.now() + REMEMBER_DAYS * 86400000));
      else localStorage.removeItem(REMEMBER_KEY);
    } catch (e) { /* 略過 */ }
  }
  var ready = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  var client = ready ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  var ROLE_NAMES = { admin: "管理團隊", reviewer: "招募審核", support: "工單客服", member: "Member", civ: "CIV", police: "LAPD", fire: "LAFD", ems: "EMS", police_cmd: "LAPD 高層", fire_cmd: "LAFD 高層", ems_cmd: "EMS 高層" };
  var DEPT_NAMES = { lapd: "洛杉磯警察局 LAPD", lafd: "洛杉磯消防局 LAFD", ems: "緊急醫療 EMS", whitelist: "白名單 Whitelist" };
  var STATUS_NAMES = { pending: "審核中", interview: "待面試", approved: "已錄取", rejected: "未錄取" };

  function errText(e) {
    var m = (e && (e.message || e.error_description)) || String(e || "");
    if (/Invalid login credentials/i.test(m)) return "Email 或密碼不正確。";
    if (/Email not confirmed/i.test(m)) return "請先到信箱點擊確認信中的連結，再登入。";
    if (/User already registered/i.test(m)) return "這個 Email 已經註冊過，請直接登入。";
    if (/manual linking is disabled|provider is not enabled|Unsupported provider/i.test(m)) return "Discord 連結功能尚未開放，請稍後再試。";
    if (/Identity is already linked/i.test(m)) return "這個 Discord 帳號已經連結到其他網站帳號。";
    if (/Password should be at least/i.test(m)) return "密碼至少需要 8 個字元。";
    if (/only request this after|security purposes/i.test(m)) return "請稍等一分鐘再重新寄送。";
    if (/New password should be different/i.test(m)) return "新密碼不能和舊密碼相同。";
    if (/rate limit/i.test(m)) return "操作太頻繁，請稍候幾分鐘再試。";
    if (/captcha/i.test(m)) return "機器人驗證沒有通過，請稍等幾秒再按一次；如果一直失敗，請重新整理頁面。";
    if (/duplicate key|one_open_application/i.test(m)) return "你在這個部門已經有一份審核中的申請。";
    return m || "發生錯誤，請稍後再試。";
  }

  async function session() {
    if (!client) return null;
    var r = await client.auth.getSession();
    return r.data.session;
  }
  /* 兩步驟驗證：管理團隊、招募審核、工單客服的權限，要在這次登入輸入過驗證碼（aal2）才生效。
     資料庫的 has_role() 也用同樣規則，這裡只是讓畫面和資料庫一致。 */
  var MFA_ROLES = ["admin", "support", "reviewer"];
  function aalOf(s) {
    try { return JSON.parse(atob(s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal || "aal1"; }
    catch (e) { return "aal1"; }
  }
  async function profile() {
    var s = await session();
    if (!s) return null;
    var r = await client.from("profiles").select("*").eq("id", s.user.id).single();
    if (r.error) return { id: s.user.id, email: s.user.email, display_name: "", discord: "", roles: [], lockedRoles: [], aal: aalOf(s) };
    var p = r.data;
    p.email = s.user.email; p.aal = aalOf(s); p.lockedRoles = [];
    if (p.aal !== "aal2") {
      p.lockedRoles = (p.roles || []).filter(function (x) { return MFA_ROLES.indexOf(x) !== -1; });
      p.roles = (p.roles || []).filter(function (x) { return MFA_ROLES.indexOf(x) === -1; });
    }
    return p;
  }
  function hasRole(p, role) {
    return !!(p && p.roles && (p.roles.indexOf(role) !== -1 || p.roles.indexOf("admin") !== -1 || p.roles.indexOf(role + "_cmd") !== -1));
  }
  /* 機器人驗證（Cloudflare Turnstile）：登入、註冊、寄送重設密碼信都要附上驗證 token */
  var TURNSTILE_KEY = "0x4AAAAAAHCaWNi1fKfH8VIk", tsLoad = null;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!tsLoad) tsLoad = new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      sc.async = true;
      sc.onload = function () { res(window.turnstile); };
      sc.onerror = function () { tsLoad = null; rej(new Error("機器人驗證載入失敗")); };
      document.head.appendChild(sc);
    });
    return tsLoad;
  }
  function mountCaptcha(box) {
    var wid = null, token = "", waiters = [], failed = false;
    box.className = (box.className ? box.className + " " : "") + "cf-box";
    box.style.minHeight = "0";
    loadTurnstile().then(function (ts) {
      wid = ts.render(box, {
        sitekey: TURNSTILE_KEY, appearance: "interaction-only", theme: "dark", language: "zh-tw",
        callback: function (t) { token = t; waiters.splice(0).forEach(function (w) { w(t); }); },
        "expired-callback": function () { token = ""; },
        "error-callback": function () { token = ""; return false; }
      });
    }).catch(function () { failed = true; waiters.splice(0).forEach(function (w) { w(""); }); /* 載入失敗時不擋表單，由伺服器端決定 */ });
    return {
      get: function () {
        if (token) return Promise.resolve(token);
        if (failed) return Promise.resolve("");
        return new Promise(function (res) {
          waiters.push(res);
          setTimeout(function () { var i = waiters.indexOf(res); if (i >= 0) { waiters.splice(i, 1); res(""); } }, 25000);
        });
      },
      has: function () { return !!token || failed; },
      reset: function () { token = ""; try { if (wid !== null && window.turnstile) window.turnstile.reset(wid); } catch (e) {} }
    };
  }

  async function signIn(email, password, captchaToken) {
    var r = await client.auth.signInWithPassword({ email: email, password: password, options: captchaToken ? { captchaToken: captchaToken } : undefined });
    if (r.error) throw r.error;
    return r.data;
  }
  async function signUp(email, password, displayName, discord, captchaToken) {
    var r = await client.auth.signUp({
      email: email, password: password,
      options: { data: { display_name: displayName, discord: discord }, emailRedirectTo: location.origin + location.pathname, captchaToken: captchaToken || undefined }
    });
    if (r.error) throw r.error;
    return r.data;
  }
  async function signOut() { setRemember(false); if (client) await client.auth.signOut(); location.reload(); }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  /* 登入／註冊表單，掛在 container 上；成功後呼叫 onDone */
  function mountAuthForm(container, onDone, intro) {
    container.innerHTML = "";
    if (!client) {
      container.appendChild(el("div", { class: "notice warn" }, "帳號系統尚未啟用，請稍後再來。"));
      return;
    }
    var mode = "login";
    var box = el("div", { class: "auth-card" });
    var tabs = el("div", { class: "auth-tabs", role: "tablist" });
    var tLogin = el("button", { type: "button", class: "on" }, "登入");
    var tReg = el("button", { type: "button" }, "註冊新帳號");
    tabs.appendChild(tLogin); tabs.appendChild(tReg);
    if (intro) box.appendChild(el("p", { class: "auth-intro" }, intro));
    box.appendChild(tabs);
    var form = el("form", { class: "auth-form", novalidate: "" });
    function field(id, label, type, ph, auto) {
      var w = el("label", { class: "fld", for: id });
      w.appendChild(el("span", null, label));
      var i = el("input", { id: id, type: type, placeholder: ph || "", autocomplete: auto || "off", required: "" });
      w.appendChild(i);
      return { wrap: w, input: i };
    }
    var fName = field("au-name", "遊戲角色或暱稱", "text", "例如：John Carter", "nickname");
    var fDc = field("au-dc", "Discord 使用者名稱", "text", "例如：johncarter", "off");
    var fEmail = field("au-email", "Email", "email", "you@example.com", "email");
    var fPw = field("au-pw", "密碼（至少 8 個字元）", "password", "", "current-password");
    form.appendChild(fName.wrap); form.appendChild(fDc.wrap); form.appendChild(fEmail.wrap); form.appendChild(fPw.wrap);
    var msg = el("p", { class: "form-msg", role: "status" });
    var btn = el("button", { type: "submit", class: "btn-primary" }, "登入");
    var forgot = el("button", { type: "button", class: "auth-forgot" }, "忘記密碼？");
    var remWrap = el("label", { class: "check" });
    var rem = el("input", { type: "checkbox", id: "au-remember" });
    remWrap.appendChild(rem); remWrap.appendChild(el("span", null, "保持登入 7 天（公用電腦請勿勾選）"));
    form.appendChild(remWrap);
    var cfBox = el("div");
    form.appendChild(cfBox);
    var captcha = mountCaptcha(cfBox);
    form.appendChild(msg); form.appendChild(btn); form.appendChild(forgot);
    box.appendChild(form);
    forgot.addEventListener("click", async function () {
      var email = fEmail.input.value.trim();
      msg.className = "form-msg";
      if (!email) { msg.className = "form-msg err"; msg.textContent = "請先在上方輸入你的 Email，再按「忘記密碼？」。"; fEmail.input.focus(); return; }
      forgot.disabled = true;
      var ct = await captcha.get();
      var r = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/apply/", captchaToken: ct || undefined });
      captcha.reset();
      forgot.disabled = false;
      if (r.error) { msg.className = "form-msg err"; msg.textContent = errText(r.error); return; }
      msg.className = "form-msg ok"; msg.textContent = "如果這個 Email 有註冊過，重設密碼的信已寄出，請到信箱查看（也請檢查垃圾郵件）。";
    });
    container.appendChild(box);
    function setMode(m) {
      mode = m;
      forgot.hidden = m !== "login";
      tLogin.className = m === "login" ? "on" : ""; tReg.className = m === "reg" ? "on" : "";
      fName.wrap.hidden = m === "login"; fDc.wrap.hidden = m === "login";
      fPw.input.setAttribute("autocomplete", m === "login" ? "current-password" : "new-password");
      btn.textContent = m === "login" ? "登入" : "建立帳號";
      msg.textContent = ""; msg.className = "form-msg";
    }
    setMode("login");
    tLogin.addEventListener("click", function () { setMode("login"); });
    tReg.addEventListener("click", function () { setMode("reg"); });
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      msg.className = "form-msg"; msg.textContent = "";
      var email = fEmail.input.value.trim(), pw = fPw.input.value;
      if (!email || !pw) { msg.className = "form-msg err"; msg.textContent = "請輸入 Email 和密碼。"; return; }
      if (mode === "reg") {
        if (!fName.input.value.trim() || !fDc.input.value.trim()) { msg.className = "form-msg err"; msg.textContent = "請填寫暱稱與 Discord 使用者名稱。"; return; }
        if (pw.length < 8) { msg.className = "form-msg err"; msg.textContent = "密碼至少需要 8 個字元。"; return; }
      }
      btn.disabled = true;
      try {
        if (!captcha.has()) { msg.className = "form-msg"; msg.textContent = "正在確認你是真人…如果下方出現勾選框，請勾選它。"; }
        var ct = await captcha.get();
        msg.textContent = "";
        if (mode === "login") { try { await signIn(email, pw, ct); } finally { captcha.reset(); } setRemember(rem.checked); onDone && onDone(); }
        else {
          var d; try { d = await signUp(email, pw, fName.input.value.trim(), fDc.input.value.trim(), ct); } finally { captcha.reset(); }
          if (d.session) { setRemember(rem.checked); onDone && onDone(); }
          else { msg.className = "form-msg ok"; msg.textContent = "帳號已建立。請到信箱點擊確認信中的連結，然後回來登入。"; setMode("login"); fEmail.input.value = email; }
        }
      } catch (err) { msg.className = "form-msg err"; msg.textContent = errText(err); }
      btn.disabled = false;
    });
  }

  /* 右上角帳號狀態 */
  async function mountAccountChip(container) {
    if (!container) return;
    var token = (container._chipToken = (container._chipToken || 0) + 1);
    var p = await profile();
    if (token !== container._chipToken) return; /* 只保留最後一次呼叫的結果，避免重複顯示 */
    container.innerHTML = "";
    if (!p) {
      var a = el("a", { href: "/apply/", class: "chip-login" }, "登入／註冊");
      container.appendChild(a); return;
    }
    var name = el("a", { href: "/profile/", class: "chip-name", title: "我的帳號", style: "text-decoration:none;padding:4px 2px" }, p.display_name || p.email);
    container.appendChild(name);
    if (p.lockedRoles && p.lockedRoles.length) container.appendChild(el("a", { href: "/profile/#mfa", class: "chip-link", title: "管理權限需要兩步驟驗證" }, "🔒 啟用驗證"));
    else if (hasRole(p, "reviewer")) container.appendChild(el("a", { href: "/admin/", class: "chip-link" }, "管理後台"));
    else if (hasRole(p, "support")) container.appendChild(el("a", { href: "/support/", class: "chip-link" }, "工單管理"));
    else container.appendChild(el("a", { href: "/support/", class: "chip-link" }, "工單"));
    var out = el("button", { type: "button", class: "chip-out" }, "登出");
    out.addEventListener("click", signOut);
    container.appendChild(out);
  }

  /* 修改自己的顯示名稱（論壇、聊天室與網站上顯示的名字） */
  function editName(p, done) {
    if (document.getElementById("psrp-name")) return;
    var wrap = el("div", { id: "psrp-name", role: "dialog", "aria-modal": "true", "aria-label": "修改顯示名稱", style: "position:fixed;inset:0;z-index:100;background:rgba(5,8,20,.75);display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Noto Sans TC',system-ui,sans-serif" });
    var card = el("form", { novalidate: "", style: "width:100%;max-width:420px;background:#151b36;color:#eef0f7;border:1px solid #2b3460;border-radius:12px;padding:22px;display:grid;gap:12px;box-shadow:0 20px 50px rgba(0,0,0,.5)" });
    card.appendChild(el("h2", { style: "margin:0;font-size:20px" }, "修改顯示名稱"));
    card.appendChild(el("p", { style: "margin:0;color:#a3abc8;font-size:14px;line-height:1.6" }, "這個名字會顯示在網站右上角、論壇與聊天室。之後發的文章和訊息會用新名字，已經發過的不會改變。每 30 天只能修改一次。"));
    var inp = el("input", { maxlength: "24", autocomplete: "nickname", "aria-label": "顯示名稱", style: "width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:#eef0f7;background:#0d1124;border:1px solid #2b3460;border-radius:8px;padding:10px 12px" });
    inp.value = p.display_name || "";
    card.appendChild(inp);
    var msg = el("p", { role: "status", style: "margin:0;min-height:1.2em;font-size:13.5px;color:#ff5c6c" });
    card.appendChild(msg);
    var row = el("div", { style: "display:flex;gap:8px;justify-content:flex-end" });
    var cancel = el("button", { type: "button", style: "font:inherit;background:none;border:1px solid #2b3460;color:#eef0f7;border-radius:8px;padding:8px 16px;cursor:pointer" }, "取消");
    var ok = el("button", { type: "submit", style: "font:inherit;font-weight:700;background:#e8b85a;border:0;color:#1b1405;border-radius:8px;padding:8px 18px;cursor:pointer" }, "儲存");
    row.appendChild(cancel); row.appendChild(ok); card.appendChild(row);
    wrap.appendChild(card); document.body.appendChild(wrap);
    function close() { wrap.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    cancel.addEventListener("click", close);
    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    card.addEventListener("submit", async function (e) {
      e.preventDefault();
      var v = inp.value.replace(/\s+/g, " ").trim();
      if (v.length < 2) { msg.textContent = "名稱至少 2 個字。"; inp.focus(); return; }
      if (v === p.display_name) { close(); return; }
      ok.disabled = true; msg.textContent = "";
      var r = await client.from("profiles").update({ display_name: v }).eq("id", p.id);
      ok.disabled = false;
      if (r.error) { msg.textContent = "儲存失敗：" + errText(r.error); return; }
      p.display_name = v; p.name_changed_at = new Date().toISOString(); close(); if (done) done();
    });
    setTimeout(function () { inp.focus(); inp.select(); }, 30);
  }

  /* 從重設密碼信回來時，顯示設定新密碼的視窗 */
  function showRecovery() {
    if (document.getElementById("psrp-recovery")) return;
    var wrap = el("div", { id: "psrp-recovery", style: "position:fixed;inset:0;z-index:100;background:rgba(5,8,20,.75);display:flex;align-items:center;justify-content:center;padding:16px" });
    var card = el("form", { class: "auth-card", style: "width:100%;max-width:420px;margin:0", novalidate: "" });
    card.appendChild(el("h2", { style: "margin:0 0 6px;font-size:22px" }, "設定新密碼"));
    card.appendChild(el("p", { class: "auth-intro" }, "請輸入你的新密碼（至少 8 個字元）。"));
    var lab = el("label", { class: "fld", for: "rc-pw" }); lab.appendChild(el("span", null, "新密碼"));
    var pw = el("input", { id: "rc-pw", type: "password", autocomplete: "new-password", required: "" }); lab.appendChild(pw);
    var lab2 = el("label", { class: "fld", for: "rc-pw2" }); lab2.appendChild(el("span", null, "再輸入一次"));
    var pw2 = el("input", { id: "rc-pw2", type: "password", autocomplete: "new-password", required: "" }); lab2.appendChild(pw2);
    var m = el("p", { class: "form-msg", role: "status" });
    var b = el("button", { type: "submit", class: "btn-primary" }, "更新密碼");
    [lab, lab2, m, b].forEach(function (x) { card.appendChild(x); });
    wrap.appendChild(card); document.body.appendChild(wrap); pw.focus();
    card.addEventListener("submit", async function (e) {
      e.preventDefault(); m.className = "form-msg";
      if (pw.value.length < 8) { m.className = "form-msg err"; m.textContent = "密碼至少需要 8 個字元。"; return; }
      if (pw.value !== pw2.value) { m.className = "form-msg err"; m.textContent = "兩次輸入的密碼不一樣。"; return; }
      b.disabled = true;
      var r = await client.auth.updateUser({ password: pw.value });
      b.disabled = false;
      if (r.error) { m.className = "form-msg err"; m.textContent = errText(r.error); return; }
      m.className = "form-msg ok"; m.textContent = "密碼已更新！";
      setTimeout(function () { wrap.remove(); location.replace(location.pathname); }, 1200);
    });
  }
  if (client) client.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") showRecovery(); });

  /* 已啟用兩步驟驗證的人，登入後要先輸入驗證 App 上的 6 位數驗證碼 */
  function modalCard(title, intro) {
    var wrap = el("div", { role: "dialog", "aria-modal": "true", "aria-label": title, style: "position:fixed;inset:0;z-index:120;background:rgba(5,8,20,.85);display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Noto Sans TC',system-ui,sans-serif" });
    var card = el("form", { novalidate: "", style: "width:100%;max-width:400px;background:#151b36;color:#eef0f7;border:1px solid #2b3460;border-radius:12px;padding:22px;display:grid;gap:12px;box-shadow:0 20px 50px rgba(0,0,0,.5)" });
    card.appendChild(el("h2", { style: "margin:0;font-size:20px" }, title));
    if (intro) card.appendChild(el("p", { style: "margin:0;color:#a3abc8;font-size:14px;line-height:1.6" }, intro));
    wrap.appendChild(card);
    return { wrap: wrap, card: card };
  }
  function codeInput() {
    return el("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", pattern: "[0-9]*", "aria-label": "6 位數驗證碼", placeholder: "000000",
      style: "width:100%;box-sizing:border-box;font:inherit;font-size:24px;letter-spacing:.3em;text-align:center;color:#eef0f7;background:#0d1124;border:1px solid #2b3460;border-radius:8px;padding:10px 12px" });
  }
  async function verifyTotp(factorId, code) {
    var r = await client.auth.mfa.challengeAndVerify({ factorId: factorId, code: code });
    if (r.error) throw r.error;
    return r.data;
  }
  function mfaErr(e) {
    var m = (e && e.message) || String(e || "");
    if (/invalid|expired|code/i.test(m)) return "驗證碼不正確或已過期，請輸入驗證 App 上最新的 6 位數字。";
    return errText(e);
  }
  async function mfaGate() {
    if (!client || document.getElementById("psrp-mfa-gate")) return;
    var s = await session(); if (!s) return;
    var a = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (a.error || !a.data || a.data.currentLevel !== "aal1" || a.data.nextLevel !== "aal2") return;
    var f = await client.auth.mfa.listFactors();
    var totp = f.data && (f.data.totp || []).filter(function (x) { return x.status === "verified"; })[0];
    if (!totp) return;
    var m = modalCard("輸入兩步驟驗證碼", "你的帳號已啟用兩步驟驗證。請打開驗證 App（Google Authenticator、Microsoft Authenticator 等），輸入 Palm State 的 6 位數驗證碼。");
    m.wrap.id = "psrp-mfa-gate";
    var inp = codeInput(), msg = el("p", { role: "status", style: "margin:0;min-height:1.2em;font-size:13.5px;color:#ff5c6c" });
    var row = el("div", { style: "display:flex;gap:8px;justify-content:space-between;align-items:center" });
    var out = el("button", { type: "button", style: "font:inherit;background:none;border:0;color:#a3abc8;text-decoration:underline;cursor:pointer;padding:0" }, "登出");
    var ok = el("button", { type: "submit", style: "font:inherit;font-weight:700;background:#e8b85a;border:0;color:#1b1405;border-radius:8px;padding:9px 22px;cursor:pointer" }, "驗證");
    row.appendChild(out); row.appendChild(ok);
    [inp, msg, row].forEach(function (x) { m.card.appendChild(x); });
    document.body.appendChild(m.wrap); setTimeout(function () { inp.focus(); }, 30);
    out.addEventListener("click", signOut);
    m.card.addEventListener("submit", async function (e) {
      e.preventDefault();
      var code = inp.value.replace(/\D/g, "");
      if (code.length !== 6) { msg.textContent = "請輸入 6 位數驗證碼。"; return; }
      ok.disabled = true; msg.textContent = "";
      try { await verifyTotp(totp.id, code); location.reload(); }
      catch (err) { ok.disabled = false; msg.textContent = mfaErr(err); inp.select(); }
    });
  }
  if (client) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mfaGate); else mfaGate();
  }

  window.PSRP = {
    client: client, ready: !!client, session: session, profile: profile, hasRole: hasRole,
    signIn: signIn, signUp: signUp, signOut: signOut, errText: errText,
    mountAuthForm: mountAuthForm, mountAccountChip: mountAccountChip, el: el,
    ROLE_NAMES: ROLE_NAMES, DEPT_NAMES: DEPT_NAMES, STATUS_NAMES: STATUS_NAMES, editName: editName,
    mountCaptcha: mountCaptcha, MFA_ROLES: MFA_ROLES, verifyTotp: verifyTotp, mfaErr: mfaErr, codeInput: codeInput
  };
})();
