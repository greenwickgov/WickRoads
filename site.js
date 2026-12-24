/* WickRoads shared UI: header, footer, search, toast, checkout modal, icons */
(function () {
  const S = window.WickStore;
  const icon = {};

  icon.arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  icon.user = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>';
  icon.search = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  icon.menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  icon.close = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  icon.warn = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>';
  icon.info = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.1"/></svg>';
  icon.check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  icon.car = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 16v2.5M19 16v2.5M3 15v-3l2-5h14l2 5v3h-2M3 15h18"/><circle cx="7.5" cy="15" r="1.6"/><circle cx="16.5" cy="15" r="1.6"/></svg>';
  icon.card = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 14.5h3"/></svg>';
  icon.doc = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5h8l4 4V21.5H6V2.5Z"/><path d="M14 2.5v4h4M9 12h6M9 16h6"/></svg>';
  icon.fine = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M17 7.5c0-1.7-2.2-2.7-5-2.7s-5 .9-5 2.7 2 2.4 5 3 5 1.3 5 3.2-2.2 2.8-5 2.8-5-1-5-2.8"/></svg>';
  icon.clock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>';
  icon.shield = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 4.5 5.7v5.6c0 4.6 3.1 8.2 7.5 9.9 4.4-1.7 7.5-5.3 7.5-9.9V5.7L12 2.8Z"/><path d="m9 12 2.2 2.2L15.2 10"/></svg>';
  icon.chev = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
  icon.receipt = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14v18l-2.3-1.6L14.4 21l-2.4-1.6L9.6 21l-2.3-1.6L5 21V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>';
  window.WickIcons = icon;

  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ---------- search index ---------- */
  const SEARCH = [
    { group: "Registrations", label: "Check registration status", href: "registrations.html#check", kw: "rego rego check current expired cancelled vehicle" },
    { group: "Registrations", label: "Pay or renew your registration", href: "registrations.html#renew", kw: "renew pay rego registration 3 6 12 months" },
    { group: "Registrations", label: "Register a vehicle online (new registration)", href: "registrations.html#new", kw: "new register vehicle first time form" },
    { group: "Registrations", label: "Transfer a vehicle registration", href: "registrations.html#transfer", kw: "buy sell transfer ownership form" },
    { group: "Registrations", label: "Cancel a registration", href: "registrations.html#cancel", kw: "cancel refund manage registrations form" },
    { group: "Registrations", label: "Registration fees and charges", href: "registrations.html#fees", kw: "fees cost price table charges" },
    { group: "Licences", label: "Check licence status", href: "licences.html#check", kw: "licence driver status check demerit" },
    { group: "Licences", label: "Renew your driver licence", href: "licences.html#renew", kw: "renew driver licence 5 years 10 years" },
    { group: "Licences", label: "Replace your driver licence", href: "licences.html#replace", kw: "replace lost stolen damaged card" },
    { group: "Licences", label: "Learner permit and test", href: "licences.html#learners", kw: "learner permit l plates test online" },
    { group: "Licences", label: "Convert an interstate or overseas licence", href: "licences.html#convert", kw: "convert overseas interstate foreign" },
    { group: "Fines", label: "Pay a fine", href: "fines.html#search", kw: "fine infringement ticket penalty pay notice" },
    { group: "Fines", label: "Search your fines", href: "fines.html#search", kw: "search fines infringement notice number rego" },
    { group: "Fines", label: "Set up a payment plan", href: "fines.html#plans", kw: "payment plan instalments extension" },
    { group: "Fines", label: "Nominate another driver", href: "fines.html#nominate", kw: "nominate driver transfer fine" },
    { group: "Account", label: "Sign in to My WickRoads", href: "login.html", kw: "login sign in my wickroads account" },
    { group: "Account", label: "Create a My WickRoads account", href: "register.html", kw: "register sign up create account" },
    { group: "Pages", label: "Everything you can do online", href: "online-services.html", kw: "online services all transactions" },
    { group: "Pages", label: "Road alerts and traffic", href: "index.html#alerts", kw: "traffic road alerts closures delays roadworks" },
    { group: "Pages", label: "WickRoads Vehicle Report", href: "index.html#report", kw: "vehicle report history odometer write off" },
    { group: "Pages", label: "WickPlates custom plates", href: "index.html#plates", kw: "custom plates personalise number plate" },
    { group: "Pages", label: "Help and contact", href: "help.html", kw: "help contact phone office appointment fax email" }
  ];

  function initials(name) {
    return String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join("");
  }

  function renderHeader() {
    const host = document.getElementById("site-header");
    if (!host) return;
    const page = document.body.dataset.page || "";
    const user = window.Wick.user;
    const nav = [
      ["registrations", "registrations.html", "Registrations"],
      ["licences", "licences.html", "Licences"],
      ["fines", "fines.html", "Fines & infringements"],
      ["services", "online-services.html", "Online services"],
      ["help", "help.html", "Help & contact"]
    ];
    const accountBtn = user
      ? '<a class="btn-account is-in" href="dashboard.html" aria-label="Open My WickRoads dashboard"><span class="avatar">' + esc(initials(user.name)) + '</span><span class="label-long">My WickRoads</span></a>'
      : '<a class="btn-account" href="login.html" aria-label="Sign in to My WickRoads">' + icon.user + '<span class="label-long">My WickRoads</span></a>';

    host.innerHTML =
      '<div class="alertbar"><div class="container">' + icon.warn +
      '<p><strong>Be aware of scams.</strong> WickRoads will never email or SMS you to verify personal or payment details. Only sign in through this website.</p>' +
      '<a href="help.html#scams">Don\'t get scammed</a></div></div>' +
      '<header class="site-header"><div class="container header-row">' +
      '<a class="brand" href="index.html" aria-label="WickRoads home"><img src="assets/logo-horizontal.png" alt="WickRoads — official portal of the Commonwealth of Greenwick"></a>' +
      '<div class="header-tools">' +
      '<form class="search" id="siteSearch" role="search" autocomplete="off">' +
      '<div class="search-box">' + icon.search + '<input id="searchInput" type="search" placeholder="Search WickRoads" aria-label="Search WickRoads" aria-expanded="false"></div>' +
      '<div class="search-results" id="searchResults"></div></form>' +
      '<button type="button" class="menu-toggle" id="searchToggle" aria-label="Search">' + icon.search + '</button>' +
      accountBtn +
      '<button type="button" class="menu-toggle" id="menuToggle" aria-expanded="false" aria-controls="mainNav">' + icon.menu + '<span>Menu</span></button>' +
      '</div></div>' +
      '<nav class="main-nav" id="mainNav" aria-label="Main"><div class="container">' +
      nav.map(n => '<a href="' + n[1] + '"' + (page === n[0] ? ' class="active" aria-current="page"' : '') + '>' + n[2] + '</a>').join("") +
      '</div></nav></header>';

    const toggle = document.getElementById("menuToggle");
    const navEl = document.getElementById("mainNav");
    toggle.addEventListener("click", () => {
      const open = navEl.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    const st = document.getElementById("searchToggle");
    const searchForm = document.getElementById("siteSearch");
    st.addEventListener("click", () => {
      searchForm.classList.toggle("mobile-open");
      if (searchForm.classList.contains("mobile-open")) document.getElementById("searchInput").focus();
    });

    const input = document.getElementById("searchInput");
    const results = document.getElementById("searchResults");
    function closeResults() { results.classList.remove("open"); input.setAttribute("aria-expanded", "false"); }
    function update() {
      const q = input.value.trim().toLowerCase();
      if (!q) { closeResults(); return; }
      const words = q.split(/\s+/);
      const hits = SEARCH.filter(item => {
        const hay = (item.label + " " + item.kw + " " + item.group).toLowerCase();
        return words.every(w => hay.includes(w));
      }).slice(0, 8);
      if (!hits.length) {
        results.innerHTML = '<div class="sr-empty">No results for “' + esc(input.value) + '”. Try “rego”, “licence” or “fine”.</div>';
      } else {
        let html = "", lastGroup = "";
        hits.forEach(h => {
          if (h.group !== lastGroup) { html += '<div class="sr-group">' + esc(h.group) + '</div>'; lastGroup = h.group; }
          html += '<a href="' + h.href + '">' + esc(h.label) + '</a>';
        });
        results.innerHTML = html;
      }
      results.classList.add("open");
      input.setAttribute("aria-expanded", "true");
    }
    input.addEventListener("input", update);
    input.addEventListener("focus", update);
    searchForm.addEventListener("submit", e => {
      e.preventDefault();
      const first = results.querySelector("a");
      if (first) window.location.href = first.getAttribute("href");
    });
    document.addEventListener("click", e => { if (!searchForm.contains(e.target)) closeResults(); });
    input.addEventListener("keydown", e => { if (e.key === "Escape") { closeResults(); input.blur(); } });
  }

  function renderFooter() {
    const host = document.getElementById("site-footer");
    if (!host) return;
    const col = (title, links) => '<div class="footer-col"><h4>' + title + '</h4><ul>' +
      links.map(l => '<li><a href="' + l[1] + '">' + l[0] + '</a></li>').join("") + '</ul></div>';
    host.innerHTML =
      '<footer class="site-footer"><div class="container">' +
      '<div class="footer-top">' +
      '<div><a class="footer-brand" href="index.html" aria-label="WickRoads home"><img src="assets/logo-horizontal-white.png" alt="WickRoads"></a>' +
      '<p>The official road, registration and licensing portal of the Commonwealth of Greenwick. A service of the Government of the Commonwealth of Greenwick.</p></div>' +
      col("Registrations", [["Check registration status", "registrations.html#check"], ["Renew your registration", "registrations.html#renew"], ["Register a new vehicle", "registrations.html#new"], ["Transfer a vehicle", "registrations.html#transfer"], ["Cancel a registration", "registrations.html#cancel"]]) +
      col("Licences", [["Check licence status", "licences.html#check"], ["Renew your licence", "licences.html#renew"], ["Replace your licence", "licences.html#replace"], ["Learner permits", "licences.html#learners"]]) +
      col("Fines & payments", [["Pay a fine", "fines.html"], ["Search fines", "fines.html#search"], ["Payment plans", "fines.html#plans"], ["Nominate a driver", "fines.html#nominate"]]) +
      col("WickRoads", [["Everything online", "online-services.html"], ["My WickRoads account", "login.html"], ["Road alerts", "index.html#alerts"], ["Help & contact", "help.html"]]) +
      '</div>' +
      '<div class="footer-bottom"><span>© 2026 WickRoads · Government of Greenwick. Official portal.</span>' +
      '<span class="links"><a href="help.html#scams">Scams</a><a href="help.html#privacy">Privacy</a><a href="help.html#terms">Terms</a><a href="help.html#accessibility">Accessibility</a></span></div>' +
      '</div></footer>';
  }

  /* ---------- toast ---------- */
  function toast(msg, type) {
    let wrap = document.querySelector(".toast-wrap");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "toast-wrap"; wrap.setAttribute("role", "status"); document.body.appendChild(wrap); }
    const t = document.createElement("div");
    t.className = "toast" + (type ? " " + type : "");
    t.innerHTML = (type === "success" ? icon.check : "") + "<span>" + esc(msg) + "</span>";
    wrap.appendChild(t);
    setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 320); }, 3000);
  }

  /* ---------- checkout modal ---------- */
  let modalEl = null;

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement("div");
    modalEl.className = "modal-backdrop";
    modalEl.id = "checkoutModal";
    modalEl.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="checkoutTitle"><div class="modal-head"><div><h2 id="checkoutTitle"></h2><p id="checkoutSub"></p></div><button type="button" class="modal-close" aria-label="Close">' + icon.close + '</button></div><div class="modal-body" id="checkoutBody"></div></div>';
    document.body.appendChild(modalEl);
    modalEl.addEventListener("click", e => { if (e.target === modalEl) closeModal(); });
    modalEl.querySelector(".modal-close").addEventListener("click", closeModal);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && modalEl.classList.contains("open")) closeModal(); });
    return modalEl;
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove("open");
    document.body.style.overflow = "";
  }

  /* opts: { title, subtitle, summary: [[label, value]...], total, amount, cta, onPaid(methodLabel) -> Promise<{receipt, message}>, onClose(res), closeLabel } */
  function checkout(opts) {
    const m = ensureModal();
    const title = document.getElementById("checkoutTitle");
    const sub = document.getElementById("checkoutSub");
    const body = document.getElementById("checkoutBody");
    title.textContent = opts.title || "Card payment";
    sub.textContent = opts.subtitle || "WickRoads secure payment";
    const rows = (opts.summary || []).map(r => '<div class="sum-row"><span>' + esc(r[0]) + '</span><span>' + esc(r[1]) + '</span></div>').join("");
    body.innerHTML =
      '<div class="pay-strip">' + icon.shield + 'Card details are not stored. Your receipt is saved to your account.</div>' +
      '<div class="modal-summary">' + rows +
      '<div class="sum-row sum-total"><span>' + esc(opts.total || "Total to pay") + '</span><span>' + esc(S.money(opts.amount)) + '</span></div></div>' +
      '<form id="payForm" novalidate>' +
      '<div class="field"><label for="payName">Name on card</label><input class="input" id="payName" autocomplete="cc-name" placeholder="e.g. Alex Greenwick"><div class="error-text" id="errName">Enter the name on the card.</div></div>' +
      '<div class="field"><label for="payCard">Card number</label><input class="input" id="payCard" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" maxlength="19"><div class="error-text" id="errCard">Enter a 16-digit card number.</div></div>' +
      '<div class="form-row"><div class="field"><label for="payExp">Expiry (MM/YY)</label><input class="input" id="payExp" inputmode="numeric" autocomplete="cc-exp" placeholder="12/29" maxlength="5"><div class="error-text" id="errExp">Enter a valid future expiry.</div></div>' +
      '<div class="field"><label for="payCvc">Security code</label><input class="input" id="payCvc" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4"><div class="error-text" id="errCvc">Enter 3 or 4 digits.</div></div></div>' +
      '<button type="submit" class="btn btn-primary btn-lg btn-block" id="paySubmit">' + esc(opts.cta || "Pay " + S.money(opts.amount)) + '</button>' +
      '<p class="small muted center" style="margin:12px 0 0">Test card: <button type="button" id="fillTest" style="background:none;border:0;color:var(--blue);font-weight:600;text-decoration:underline;padding:0">use 4242 4242 4242 4242</button></p>' +
      '</form>';

    m.classList.add("open");
    document.body.style.overflow = "hidden";
    setTimeout(() => { const n = document.getElementById("payName"); if (n) n.focus(); }, 40);

    const cardEl = document.getElementById("payCard");
    cardEl.addEventListener("input", () => {
      const digits = cardEl.value.replace(/\D/g, "").slice(0, 16);
      cardEl.value = digits.replace(/(.{4})/g, "$1 ").trim();
    });
    const expEl = document.getElementById("payExp");
    expEl.addEventListener("input", () => {
      let d = expEl.value.replace(/\D/g, "").slice(0, 4);
      if (d.length >= 3) d = d.slice(0, 2) + "/" + d.slice(2);
      expEl.value = d;
    });
    document.getElementById("fillTest").addEventListener("click", () => {
      document.getElementById("payName").value = (window.Wick.user && window.Wick.user.name) || "Alex Greenwick";
      cardEl.value = "4242 4242 4242 4242";
      expEl.value = "12/29";
      document.getElementById("payCvc").value = "123";
    });

    const setErr = (id, on) => document.getElementById(id).classList.toggle("show", on);

    document.getElementById("payForm").addEventListener("submit", async e => {
      e.preventDefault();
      const name = document.getElementById("payName").value.trim();
      const digits = cardEl.value.replace(/\D/g, "");
      const exp = expEl.value.trim();
      const cvc = document.getElementById("payCvc").value.trim();
      let ok = true;
      setErr("errName", !name); if (!name) ok = false;
      setErr("errCard", digits.length !== 16); if (digits.length !== 16) ok = false;
      let expOk = /^\d{2}\/\d{2}$/.test(exp);
      if (expOk) {
        const mm = Number(exp.slice(0, 2)), yy = Number(exp.slice(3, 5));
        const now = new Date();
        const curY = now.getFullYear() % 100, curM = now.getMonth() + 1;
        if (mm < 1 || mm > 12 || yy < curY || (yy === curY && mm < curM)) expOk = false;
      }
      setErr("errExp", !expOk); if (!expOk) ok = false;
      setErr("errCvc", !/^\d{3,4}$/.test(cvc)); if (!/^\d{3,4}$/.test(cvc)) ok = false;
      if (!ok) return;

      const btn = document.getElementById("paySubmit");
      const brand = digits.startsWith("4") ? "Visa" : digits.startsWith("5") ? "Mastercard" : "Card";
      const methodLabel = brand + " •••• " + digits.slice(-4);
      btn.disabled = true;
      btn.innerHTML = "Processing…";
      body.innerHTML = '<div class="pay-processing"><div class="spinner"></div><p class="muted">Processing your payment…</p></div>';

      let res = {}, failed = null;
      try {
        res = (opts.onPaid ? await opts.onPaid(methodLabel) : null) || {};
      } catch (err) {
        failed = (err && err.message) || "The payment could not be completed. Try again.";
      }

      if (failed) {
        body.innerHTML =
          '<div class="pay-success"><div class="tick" style="background:var(--red-50);color:var(--red)">' + icon.warn + '</div>' +
          '<h2 style="color:var(--navy);font-size:22px;margin-bottom:6px">Payment could not be completed</h2>' +
          '<p class="muted" style="margin-bottom:18px">' + esc(failed) + '</p>' +
          '<button type="button" class="btn btn-primary btn-block" id="payDone">Close</button></div>';
      } else {
        body.innerHTML =
          '<div class="pay-success"><div class="tick">' + icon.check + '</div>' +
          '<h2 style="color:var(--navy);font-size:24px;margin-bottom:6px">Payment complete</h2>' +
          '<p class="muted" style="margin-bottom:4px">' + esc(res.message || opts.doneText || "Thank you. Your payment has been received.") + '</p>' +
          (res.receipt ? '<p class="small muted" style="margin-bottom:16px">Receipt number <strong style="color:var(--navy)">' + esc(res.receipt) + '</strong></p>' : '') +
          '<p class="small muted" style="margin-bottom:18px">Paid with ' + esc(methodLabel) + ' · ' + esc(S.fmtDate(S.todayISO())) + '</p>' +
          '<button type="button" class="btn btn-primary btn-block" id="payDone">' + esc(opts.closeLabel || "Done") + '</button></div>';
      }
      const done = document.getElementById("payDone");
      done.focus();
      done.addEventListener("click", () => {
        closeModal();
        if (opts.onClose) opts.onClose(failed ? { error: failed } : res);
      });
    });
  }

  window.Wick = { esc: esc, toast: toast, checkout: checkout, closeModal: closeModal, initials: initials, icon: icon, user: null, ready: null, refreshHeader: renderHeader };

  document.addEventListener("DOMContentLoaded", () => {
    renderHeader();
    renderFooter();
    window.Wick.ready = (async () => {
      try {
        const me = await S.me();
        window.Wick.user = me.user || null;
      } catch (e) {
        window.Wick.user = null;
      }
      renderHeader();
      return window.Wick.user;
    })();
  });
})();
