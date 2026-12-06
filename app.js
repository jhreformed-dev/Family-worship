/* Heritage Family Worship app.
   Weekly content lives in weeks.json (newest week first). Settings live in config.json. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  const sel = $("#week"), guide = $("#guide");
  let WEEKS = [], cur = 0, drill = store.get("hfw-drill") === "1", shown = {};

  /* ---------- The guide ---------- */
  const catBlock = (key, name, c) => {
    const ans = (!drill || shown[key])
      ? `<p class="a"><span>A.</span> ${esc(c.answer)}</p>`
      : `<button class="reveal" type="button" data-k="${key}">Show the answer</button>`;
    return `<div class="cat"><p class="src">${name}</p><p class="q">Q. ${esc(c.number)}. ${esc(c.question)}</p>${ans}</div>`;
  };

  const render = () => {
    const w = WEEKS[cur];
    const plural = w.read.includes(" and ") ? "passages" : "passage";
    const qs = (w.questions || []).length ? `<ol class="qs">${w.questions.map(q => `<li>${esc(q)}</li>`).join("")}</ol>` : "";
    const s = [].concat(w.prayer.supplication || []);
    const sup = s.length > 1 ? `<ul>${s.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : esc(s[0] || "");
    guide.innerHTML = `
    <section class="sec"><h2><b>I.</b> Read</h2>
      <p class="ref">${esc(w.read)}</p>
      <p class="how">Read the ${plural} together from your Bible. Then talk about it.</p>
      ${qs}
    </section>
    <hr class="dots">
    <section class="sec"><h2><b>II.</b> Catechism</h2>
      <div class="drill"><p>Ask the question. Let the children answer.</p>
        <button class="tog" id="drill" type="button" aria-pressed="${drill}">${drill ? "Show answers" : "Hide answers"}</button></div>
      ${catBlock("c", "Catechism for Young Children", w.cfyc)}
      ${catBlock("w", "Westminster Shorter Catechism", w.wsc)}
    </section>
    <section class="sec song"><h2><b>III.</b> Sing</h2>
      <p class="src">From A Treasury of Psalms and Hymns</p>
      <p class="t"><span>${esc(w.song.title)}</span><b>No. ${esc(w.song.number)}</b></p>
    </section>
    <section class="sec"><h2><b>IV.</b> Pray</h2>
      <dl class="acts">
        <dt>Adoration</dt><dd>${esc(w.prayer.adoration)}</dd>
        <dt>Confession</dt><dd>${esc(w.prayer.confession)}</dd>
        <dt>Thanksgiving</dt><dd>${esc(w.prayer.thanksgiving)}</dd>
        <dt>Supplication</dt><dd>${sup}</dd>
      </dl>
    </section>`;
    sel.value = String(cur);
    $("#prev").disabled = cur >= WEEKS.length - 1;
    $("#next").disabled = cur <= 0;
    $("#now").textContent = cur === 0 ? "This week’s guide" : "An earlier week";
  };

  const go = (i, push) => {
    if (i < 0 || i >= WEEKS.length) return;
    cur = i; shown = {};
    guide.classList.add("fade");
    setTimeout(() => { render(); guide.classList.remove("fade"); }, 120);
    if (push) {
      const url = i === 0 ? location.pathname + location.search : "#" + WEEKS[i].id;
      try { history.replaceState(null, "", url); } catch (e) {}
    }
  };

  const fromHash = () => Math.max(0, WEEKS.findIndex(w => w.id === location.hash.slice(1)));

  $("#prev").addEventListener("click", () => go(cur + 1, true));
  $("#next").addEventListener("click", () => go(cur - 1, true));
  sel.addEventListener("change", () => go(Number(sel.value), true));
  window.addEventListener("hashchange", () => { const i = fromHash(); if (i !== cur) go(i, false); });
  guide.addEventListener("click", e => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "drill") {
      drill = !drill; shown = {}; store.set("hfw-drill", drill ? "1" : "0"); render(); $("#drill").focus();
    } else if (t.dataset.k) {
      shown[t.dataset.k] = true; render();
    }
  });

  /* ---------- Install ---------- */
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let deferredInstall = null;

  const showInstall = text => {
    if (standalone || store.get("hfw-install-later")) return;
    $("#install-text").textContent = text;
    $("#install").hidden = false;
  };
  if (isIOS && !standalone) {
    showInstall("In Safari, tap Share, then Add to Home Screen. Open Family Worship from your Home Screen to turn on weekly reminders.");
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredInstall = e;
    $("#install-btn").hidden = false;
    showInstall("Install it like any other app. It opens from your Home Screen and works without a signal.");
  });
  $("#install-btn").addEventListener("click", async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null;
    $("#install").hidden = true;
  });
  $("#install-later").addEventListener("click", () => { store.set("hfw-install-later", "1"); $("#install").hidden = true; });
  window.addEventListener("appinstalled", () => { $("#install").hidden = true; });

  /* ---------- Weekly reminders (OneSignal) ---------- */
  const base = new URL("./", location.href).pathname;
  let OS = null;

  const pushPossible = appId => !!appId && "Notification" in window && "serviceWorker" in navigator &&
    "PushManager" in window && (!isIOS || standalone);

  const remUI = () => {
    if (!OS) return;
    const on = !!OS.User.PushSubscription.optedIn;
    const blocked = typeof Notification !== "undefined" && Notification.permission === "denied";
    $("#rem").hidden = false;
    $("#rem-text").textContent = blocked ? "Reminders are blocked in this phone's settings." : (on ? "Weekly reminders are on." : "Weekly reminders are off.");
    $("#rem-btn").hidden = blocked;
    $("#rem-btn").textContent = on ? "Turn off" : "Turn on";
    $("#ask").hidden = on || blocked || !!store.get("hfw-ask-later");
  };

  const turnOn = async () => {
    if (!OS) return;
    try {
      if (Notification.permission !== "granted") await OS.Notifications.requestPermission();
      if (Notification.permission === "granted") await OS.User.PushSubscription.optIn();
    } catch (e) {}
    remUI();
  };

  const startPush = appId => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async OneSignal => {
      try {
        await OneSignal.init({
          appId,
          serviceWorkerPath: base.slice(1) + "push/onesignal/OneSignalSDKWorker.js",
          serviceWorkerParam: { scope: base + "push/onesignal/" }
        });
        OS = OneSignal;
        OneSignal.User.PushSubscription.addEventListener("change", remUI);
        remUI();
      } catch (e) {}
    });
    const s = document.createElement("script");
    s.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    s.defer = true;
    document.head.appendChild(s);
  };

  $("#ask-on").addEventListener("click", turnOn);
  $("#ask-later").addEventListener("click", () => { store.set("hfw-ask-later", "1"); $("#ask").hidden = true; });
  $("#rem-btn").addEventListener("click", async () => {
    if (!OS) return;
    if (OS.User.PushSubscription.optedIn) { try { await OS.User.PushSubscription.optOut(); } catch (e) {} remUI(); }
    else turnOn();
  });

  /* ---------- Start ---------- */
  const getJSON = async name => {
    const res = await fetch(name, { cache: "no-store" });
    if (!res.ok) throw new Error(name + " " + res.status);
    return res.json();
  };

  (async () => {
    try {
      WEEKS = await getJSON("weeks.json");
      if (!Array.isArray(WEEKS) || !WEEKS.length) throw new Error("no weeks");
      sel.innerHTML = WEEKS.map((w, i) => `<option value="${i}">${esc(w.date)}</option>`).join("");
      cur = fromHash();
      render();
    } catch (e) {
      guide.innerHTML = `<p class="msg">The guide didn't load. Check your connection and open the app again.</p>`;
    }
    try {
      const cfg = await getJSON("config.json");
      if (pushPossible(cfg.oneSignalAppId)) startPush(cfg.oneSignalAppId);
    } catch (e) {}
  })();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  }
})();
