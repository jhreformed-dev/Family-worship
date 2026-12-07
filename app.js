/* Heritage PCA app.
   Family Worship guides live in weeks.json and bulletins in bulletins.json, newest first.
   Settings live in config.json. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  const sel = $("#week"), guide = $("#guide");
  const DATA = { w: [], b: [], songs: {}, ev: { events: [] } };
  const idx = { w: 0, b: 0 };
  let view = "w", drill = store.get("hfw-drill") === "1", shown = {};

  /* ---------- Song words ---------- */
  const NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18.5a3 3 0 1 1-2-2.83V5.5l12-2.5v12.5a3 3 0 1 1-2-2.83V7.1l-8 1.67z"/></svg>';
  const songBtn = (title, no, cls) => no
    ? `<button type="button" class="sg-b${cls ? " " + cls : ""}" data-no="${esc(no)}" data-title="${esc(title)}" aria-haspopup="dialog">${esc(title)}${NOTE}</button>`
    : `<span class="${cls || ""}">${esc(title)}</span>`;

  const sheet = $("#sheet");
  let lastFocus = null;
  const showSheet = (title, sub, bodyHTML) => {
    $("#sheet-title").textContent = title;
    $("#sheet-no").textContent = sub;
    $("#sheet-body").innerHTML = bodyHTML;
    if (sheet.hidden) lastFocus = document.activeElement;
    sheet.hidden = false;
    document.body.style.overflow = "hidden";
    $("#sheet-body").scrollTop = 0;
    sheet.querySelector(".x").focus();
  };
  const openSheet = (no, title) => {
    const s = DATA.songs[no];
    const hymnal = `Sing from <i>A Treasury of Psalms and Hymns</i>, No. ${esc(no)}.`;
    showSheet(s ? s.title : title, "No. " + no, s && Array.isArray(s.verses) && s.verses.length
      ? `<ol class="vs${s.verses.length === 1 ? " one" : ""}">${s.verses.map(v => `<li>${esc(v)}</li>`).join("")}</ol>${s.credit ? `<p class="cred">${esc(s.credit)}</p>` : ""}`
      : s && s.copyright
        ? `<p class="nowords">These words are under copyright, so they can't be posted here. ${hymnal}</p>${s.credit ? `<p class="cred">${esc(s.credit)}</p>` : ""}`
        : `<p class="nowords">The words for this one aren't in the app yet. ${hymnal}</p>`);
  };
  const closeSheet = () => {
    if (sheet.hidden) return;
    sheet.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) try { lastFocus.focus(); } catch (e) {}
  };
  sheet.addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

  /* ---------- Scripture (KJV) ---------- */
  const BOOKS = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation"];
  const ALIAS = { "psalm": "Psalms", "song of songs": "Song of Solomon", "revelations": "Revelation" };
  const bookNo = name => {
    const n = name.trim().replace(/\s+/g, " ").toLowerCase();
    const real = ALIAS[n] || BOOKS.find(b => b.toLowerCase() === n);
    return real ? BOOKS.indexOf(real) + 1 : 0;
  };
  const RE = /^((?:[1-3]\s)?[A-Za-z][A-Za-z ]*?)\s+(\d+)(?::(\d+))?(?:\s*[–—-]\s*(?:(\d+):)?(\d+))?$/;
  const parseOne = str => {
    const m = RE.exec(str.trim());
    if (!m) return null;
    const no = bookNo(m[1]);
    if (!no) return null;
    const c1 = +m[2], v1 = m[3] ? +m[3] : 0;
    let c2, v2;
    if (!m[5]) { c2 = c1; v2 = v1; }
    else if (!v1) { c2 = +m[5]; v2 = 0; }
    else { c2 = m[4] ? +m[4] : c1; v2 = +m[5]; }
    return { no, book: BOOKS[no - 1], c1, v1, c2, v2, label: str.trim() };
  };
  const BOOKICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3.5 4.8v13c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7v-13C17 4.5 14 5 12 6.5z" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const refBtns = text => esc(text).split(/(\s+and\s+|;\s*)/).map(part =>
    parseOne(part.replace(/&amp;/g, "&")) ? `<button type="button" class="rf-b" data-ref="${part}" aria-haspopup="dialog">${part}${BOOKICON}</button>` : part
  ).join("");

  const kjvCache = {};
  const kjvBook = no => kjvCache[no] || (kjvCache[no] = fetch(`kjv/${String(no).padStart(2, "0")}.json`).then(r => {
    if (!r.ok) throw new Error("kjv"); return r.json();
  }).catch(e => { delete kjvCache[no]; throw e; }));

  const openScripture = async ref => {
    const p = parseOne(ref);
    if (!p) return;
    showSheet(p.label, "King James Version", `<p class="nowords">Loading…</p>`);
    try {
      const chs = await kjvBook(p.no);
      const out = [];
      for (let c = p.c1; c <= p.c2 && c <= chs.length; c++) {
        const vs = chs[c - 1];
        const from = c === p.c1 && p.v1 ? p.v1 : 1;
        const to = c === p.c2 && p.v2 ? Math.min(p.v2, vs.length) : vs.length;
        let html = p.c2 > p.c1 ? `<span class="chn">${p.book === "Psalms" ? "Psalm" : "Chapter"} ${c}</span> ` : "";
        for (let v = from; v <= to; v++) html += `<sup>${v}</sup>${esc(vs[v - 1])} `;
        out.push(`<p>${html.trim()}</p>`);
      }
      if ($("#sheet-title").textContent === p.label) $("#sheet-body").innerHTML = `<div class="psg">${out.join("")}</div>`;
    } catch (e) {
      $("#sheet-body").innerHTML = `<p class="nowords">This passage needs an internet connection the first time it's opened.</p>`;
    }
  };

  /* ---------- Family Worship ---------- */
  const catBlock = (key, name, c) => {
    const ans = (!drill || shown[key])
      ? `<p class="a"><span>A.</span> ${esc(c.answer)}</p>`
      : `<button class="reveal" type="button" data-k="${key}">Show the answer</button>`;
    return `<div class="cat"><p class="src">${name}</p><p class="q">Q. ${esc(c.number)}. ${esc(c.question)}</p>${ans}</div>`;
  };

  const renderWorship = w => {
    const plural = w.read.includes(" and ") ? "passages" : "passage";
    const qs = (w.questions || []).length ? `<ol class="qs">${w.questions.map(q => `<li>${esc(q)}</li>`).join("")}</ol>` : "";
    const s = [].concat(w.prayer.supplication || []);
    const sup = s.length > 1 ? `<ul>${s.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : esc(s[0] || "");
    return `
    <section class="sec"><h2><b>I.</b> Read</h2>
      <p class="ref">${refBtns(w.read)}</p>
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
      <p class="t">${songBtn(w.song.title, w.song.number)}<b>No. ${esc(w.song.number)}</b></p>
    </section>
    <section class="sec"><h2><b>IV.</b> Pray</h2>
      <dl class="acts">
        <dt>Adoration</dt><dd>${esc(w.prayer.adoration)}</dd>
        <dt>Confession</dt><dd>${esc(w.prayer.confession)}</dd>
        <dt>Thanksgiving</dt><dd>${esc(w.prayer.thanksgiving)}</dd>
        <dt>Supplication</dt><dd>${sup}</dd>
      </dl>
    </section>`;
  };

  /* ---------- Bulletin ---------- */
  const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

  const item = it => {
    const dg = it.stand ? `<span class="dg${it.song ? " s" : ""}">&dagger;</span>` : "";
    let line;
    if (it.song) {
      line = `${dg}${it.text ? `<span class="sg">${esc(it.song)}</span>` : songBtn(it.song, it.number, "sg")}${it.number ? `<span class="no">No. ${esc(it.number)}</span>` : ""}`;
    } else {
      line = `${dg}<span class="lab">${esc(it.label)}</span>${it.ref ? `<span class="ref">${it.text ? esc(it.ref) : refBtns(it.ref)}</span>` : ""}`;
      if (it.title) line += `<br><span class="ttl">“${esc(it.title)}”</span>`;
    }
    const text = it.text ? `<p class="tx">${esc(it.text)}</p>` : "";
    const qa = (it.qa || []).length
      ? `<div class="qa">${it.qa.map(x => `<p class="q">${esc(x.q)}</p><p class="a">${esc(x.a)}</p>`).join("")}</div>` : "";
    return `<div class="it"><p class="ln">${line}</p>${text}${qa}</div>`;
  };

  const renderBulletin = b => {
    const secs = b.sections.map((s, i) => `
      ${i === 1 ? '<hr class="dots">' : ""}
      <section class="sec"><h2><b>${ROMAN[i] || i + 1}.</b> ${esc(s.heading)}</h2>
        ${s.items.map(item).join("")}
      </section>`).join("");
    const ann = (b.announcements || []).length
      ? `<section class="sec"><h2>Announcements</h2><ol class="ann">${b.announcements.map(a => `<li>${esc(a)}</li>`).join("")}</ol></section>` : "";
    const about = b.about
      ? `<section class="sec"><h2>What Is Heritage Presbyterian Church</h2><p class="about">${esc(b.about)}</p></section>` : "";
    const pr = (b.prayers || []).length
      ? `<section class="sec"><h2>Prayers for the Week</h2><ul class="pl">${b.prayers.map(p => `<li>${esc(p)}</li>`).join("")}</ul></section>` : "";
    return `
      <p class="bl-t">${esc(b.title || "The Lord's Day Service of Worship")}</p>
      <p class="legend">&dagger; The congregation stands.</p>
      ${secs}
      ${ann || about || pr ? '<hr class="thick">' : ""}
      ${ann}${about}${pr}`;
  };

  /* ---------- Sermons ---------- */
  let sermonsLoaded = false;
  const loadSermons = () => {
    if (sermonsLoaded) return;
    const box = $("#spot");
    if (!navigator.onLine) { box.innerHTML = '<p class="msg">Sermons need an internet connection.</p>'; return; }
    sermonsLoaded = true;
    box.innerHTML = '<iframe title="Heritage Presbyterian Church sermons on Spotify" src="https://open.spotify.com/embed/show/6Qp8WWxBXv9WDnNvBvIEVT?utm_source=generator" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>';
  };
  window.addEventListener("online", () => { if (view === "m") loadSermons(); });

  /* ---------- Events ---------- */
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const renderEvents = () => {
    const { events = [] } = DATA.ev;
    const now = new Date(); const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const up = events.map(x => {
      const [y, m, d] = String(x.date).split("-").map(Number);
      return Object.assign({}, x, { dt: new Date(y, m - 1, d) });
    }).filter(x => !isNaN(x.dt) && x.dt >= today).sort((a, b) => a.dt - b.dt);
    $("#ev-list").innerHTML = up.length ? up.map(x => `
      <div class="ev">
        <div class="d"><span class="dw">${DOW[x.dt.getDay()]}</span><span class="dn">${x.dt.getDate()}</span><span class="dm">${MON[x.dt.getMonth()]}</span></div>
        <div><h4>${esc(x.title)}</h4>${x.time ? `<p class="tm">${esc(x.time)}</p>` : ""}${x.note ? `<p class="nt">${esc(x.note)}</p>` : ""}</div>
      </div>`).join("") : `<p class="none">Nothing else is on the calendar yet.</p>`;
  };

  /* ---------- Views ---------- */
  const VIEWS = {
    w: { title: "Family Worship", label: "Week of", hash: "family", render: renderWorship,
         now: i => i === 0 ? "This week’s guide" : "An earlier week", empty: "This week's guide isn't posted yet." },
    s: { title: "Settings" },
    m: { title: "Sermons" },
    g: { title: "Give" },
    e: { title: "Upcoming Events" },
    b: { title: "Order of Worship", label: "The Lord’s Day", hash: "bulletin", render: renderBulletin,
         now: i => i === 0 ? "This Lord’s Day" : "An earlier Lord’s Day", empty: "This week's bulletin isn't posted yet." }
  };

  const paint = () => {
    const V = VIEWS[view], list = DATA[view] || [], i = idx[view] || 0;
    $("#title").textContent = V.title;
    document.body.dataset.view = view;
    document.querySelectorAll(".tabs button").forEach(b => {
      if (b.dataset.v === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    const isPage = view === "s" || view === "m" || view === "g" || view === "e";
    $("#events").hidden = view !== "e";
    if (view === "e") renderEvents();
    $("#settings").hidden = view !== "s";
    $("#give").hidden = view !== "g";
    $("#sermons").hidden = view !== "m";
    guide.hidden = isPage;
    $("#now").hidden = isPage;
    if (view === "m") loadSermons();
    if (isPage) { $(".wk").hidden = true; return; }
    $("#navlabel").textContent = V.label;
    $(".wk").hidden = !list.length;
    if (!list.length) { $("#now").textContent = ""; guide.innerHTML = `<p class="msg">${V.empty}</p>`; return; }
    sel.innerHTML = list.map((x, n) => `<option value="${n}">${esc(x.date)}</option>`).join("");
    sel.value = String(i);
    $("#prev").disabled = i >= list.length - 1;
    $("#next").disabled = i <= 0;
    $("#now").textContent = V.now(i);
    guide.innerHTML = V.render(list[i]);
  };

  const setHash = () => {
    const PAGES = { s: "settings", m: "sermons", g: "give", e: "events" };
    if (PAGES[view]) { try { history.replaceState(null, "", "#" + PAGES[view]); } catch (e) {} return; }
    const list = DATA[view], i = idx[view];
    const h = i === 0 || !list[i] ? VIEWS[view].hash : list[i].id;
    try { history.replaceState(null, "", "#" + h); } catch (e) {}
  };

  const go = (i, push) => {
    if (VIEWS[view].label === undefined || i < 0 || i >= DATA[view].length) return;
    idx[view] = i; shown = {};
    guide.classList.add("fade");
    setTimeout(() => { paint(); guide.classList.remove("fade"); }, 120);
    if (push) setHash();
  };

  const switchTo = (v, push) => {
    if (v === view) { window.scrollTo(0, 0); return; }
    view = v; shown = {};
    paint();
    window.scrollTo(0, 0);
    if (push) setHash();
  };

  const route = () => {
    const h = location.hash.slice(1);
    const find = (v, id) => Math.max(0, DATA[v].findIndex(x => x.id === id));
    if (/^w\d{8}$/.test(h)) { view = "w"; idx.w = find("w", h); }
    else if (/^b\d{8}$/.test(h)) { view = "b"; idx.b = find("b", h); }
    else if (h === "bulletin") { view = "b"; idx.b = 0; }
    else if (h === "family") { view = "w"; idx.w = 0; }
    else if (h === "settings") { view = "s"; }
    else if (h === "sermons") { view = "m"; }
    else if (h === "give") { view = "g"; }
    else if (h === "events") { view = "e"; }
    else { view = DATA.b.length ? "b" : "w"; }
  };

  $("#prev").addEventListener("click", () => go(idx[view] + 1, true));
  $("#next").addEventListener("click", () => go(idx[view] - 1, true));
  sel.addEventListener("change", () => go(Number(sel.value), true));
  document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => switchTo(b.dataset.v, true)));
  $("#gear").addEventListener("click", () => switchTo("s", true));
  window.addEventListener("hashchange", () => { route(); paint(); });
  guide.addEventListener("click", e => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.no) { openSheet(t.dataset.no, t.dataset.title || ""); return; }
    if (t.dataset.ref) { openScripture(t.dataset.ref); return; }
    if (t.id === "drill") {
      drill = !drill; shown = {}; store.set("hfw-drill", drill ? "1" : "0"); paint(); $("#drill").focus();
    } else if (t.dataset.k) {
      shown[t.dataset.k] = true; paint();
    }
  });

  /* ---------- Appearance ---------- */
  const themeBtns = document.querySelectorAll(".seg button");
  const applyTheme = t => {
    if (t === "light" || t === "dark") { document.documentElement.setAttribute("data-theme", t); store.set("hfw-theme", t); }
    else { document.documentElement.removeAttribute("data-theme"); store.set("hfw-theme", "auto"); t = "auto"; }
    themeBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === t)));
  };
  themeBtns.forEach(b => b.addEventListener("click", () => applyTheme(b.dataset.t)));
  applyTheme(store.get("hfw-theme") || "auto");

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
    showInstall("In Safari, tap Share, then Add to Home Screen. Open Heritage PCA from your Home Screen to turn on weekly reminders.");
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
    $("#rem-text").textContent = blocked ? "Blocked in this phone's settings." : (on ? "On. Your phone is notified when each week's guide is posted." : "Off.");
    $("#rem-btn").hidden = blocked;
    $("#rem-btn").className = on ? "btn ghost" : "btn";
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
    const [w, b, sg, ev] = await Promise.allSettled([getJSON("weeks.json"), getJSON("bulletins.json"), getJSON("songs.json"), getJSON("events.json")]);
    if (ev.status === "fulfilled" && ev.value) DATA.ev = ev.value;
    DATA.songs = sg.status === "fulfilled" && sg.value && typeof sg.value === "object" ? sg.value : {};
    DATA.w = w.status === "fulfilled" && Array.isArray(w.value) ? w.value : [];
    DATA.b = b.status === "fulfilled" && Array.isArray(b.value) ? b.value : [];
    if (!DATA.w.length && !DATA.b.length) {
      guide.innerHTML = `<p class="msg">Nothing loaded. Check your connection and open the app again.</p>`;
    } else {
      route();
      paint();
    }
    try {
      const cfg = await getJSON("config.json");
      if (pushPossible(cfg.oneSignalAppId)) startPush(cfg.oneSignalAppId);
      else $("#rem-text").textContent = isIOS && !standalone
        ? "Add Heritage PCA to your Home Screen, then open it from there to turn on reminders."
        : "This browser can't show reminders.";
    } catch (e) { $("#rem-text").textContent = "Reminders are unavailable offline."; }
  })();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  }
})();
