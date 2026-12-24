/* WickRoads account pages: sign in, create account, dashboard (Turso-backed via /api) */
(function () {
  const S = window.WickStore;
  const I = window.WickIcons;
  const esc = window.Wick.esc;

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function badge(status) {
    return window.WickUI ? window.WickUI.statusBadge(status) : '<span class="badge badge-grey">' + esc(status) + '</span>';
  }
  function notice(type, html) {
    return window.WickUI ? window.WickUI.notice(type, html) : '<div class="notice notice-' + type + '"><div>' + html + '</div></div>';
  }
  function formError(host, err) {
    host.innerHTML = notice("error", "<strong>Something went wrong.</strong><p>" + esc((err && err.message) || "Try again in a moment.") + "</p>");
  }

  /* ---------- sign in ---------- */
  function initLogin() {
    const form = qs("#loginForm");
    if (!form) return;
    if (window.Wick.user) { window.location.replace("dashboard.html"); return; }
    const err = qs("#loginError");
    form.addEventListener("submit", async e => {
      e.preventDefault();
      err.classList.remove("show");
      const identifier = qs("#loginEmail").value.trim();
      const pass = qs("#loginPassword").value;
      if (!identifier || !pass) { err.textContent = "Enter your username or email and your password."; err.classList.add("show"); return; }
      const btn = qs('button[type="submit"]', form);
      btn.disabled = true; btn.textContent = "Signing in…";
      try {
        const res = await S.login(identifier, pass);
        window.Wick.user = res.user;
        window.location.href = "dashboard.html";
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add("show");
        btn.disabled = false; btn.textContent = "Sign in";
      }
    });
    const fill = qs("#fillDemo");
    if (fill) fill.addEventListener("click", () => {
      qs("#loginEmail").value = "demo";
      qs("#loginPassword").value = "greenwick";
      err.classList.remove("show");
    });
  }

  /* ---------- create account ---------- */
  function initRegister() {
    const form = qs("#registerForm");
    if (!form) return;
    if (window.Wick.user) { window.location.replace("dashboard.html"); return; }
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const firstName = qs("#regFirstName").value.trim();
      const lastName = qs("#regLastName").value.trim();
      const username = qs("#regUsername").value.trim();
      const email = qs("#regEmail").value.trim();
      const mobile = qs("#regMobile").value.trim();
      const pass = qs("#regPassword").value;
      const pass2 = qs("#regPassword2").value;
      const licence = qs("#regLicence").value.trim();
      const rego = qs("#regRego").value.trim();
      const agree = qs("#regAgree").checked;
      const err = qs("#registerError");
      const fail = msg => { err.textContent = msg; err.classList.add("show"); err.scrollIntoView({ block: "center", behavior: "smooth" }); };
      err.classList.remove("show");
      if (!firstName || !lastName) return fail("Enter your first and last name.");
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) return fail("Username must be 3 to 20 characters: letters, numbers or underscore.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");
      if (pass.length < 8) return fail("Your password must be at least 8 characters.");
      if (pass !== pass2) return fail("The two passwords do not match.");
      if (!agree) return fail("Tick the box to agree to the WickRoads terms of use.");
      const btn = qs('button[type="submit"]', form);
      btn.disabled = true; btn.textContent = "Creating account…";
      try {
        const res = await S.register({ firstName: firstName, lastName: lastName, username: username, email: email, phone: mobile, password: pass, licence: licence, rego: rego });
        window.Wick.user = res.user;
        window.location.href = "dashboard.html?welcome=1";
      } catch (ex) {
        fail(ex.message);
        btn.disabled = false; btn.textContent = "Create account";
      }
    });
  }

  /* ---------- dashboard ---------- */
  function initDashboard() {
    const root = qs("#dashboard");
    if (!root) return;
    if (!window.Wick.user) { window.location.replace("login.html"); return; }
    let me = null;

    function qs(sel, r) { return (r || document).querySelector(sel); }
    function title(name, sub) {
      return '<div class="dash-title"><div><h1>' + esc(name) + '</h1><p>' + esc(sub || "") + '</p></div></div>';
    }

    function renderSide() {
      qs("#sideUser").innerHTML = '<span class="dash-avatar">' + esc(window.Wick.initials(me.user.name)) + '</span><div><strong>' + esc(me.user.name) + '</strong><span>' + esc(me.user.email) + '</span></div>';
    }

    function renderOverview() {
      const vs = me.vehicles;
      const fines = me.fines;
      const unpaid = fines.filter(f => f.status !== "paid");
      const owed = unpaid.reduce((a, f) => a + f.amount, 0);
      const lic = me.licence;
      const next = vs.filter(v => v.status !== "cancelled").sort((a, b) => a.expiry < b.expiry ? -1 : 1)[0];
      const pays = me.payments.slice(0, 3);

      let html = title("Overview", "Welcome back, " + me.user.firstName + ". Here is a summary of your Greenwick road services.") + '<div class="stat-grid">' +
        '<div class="stat"><div class="stat-label">' + I.car + ' Registered vehicles</div><div class="stat-value">' + vs.filter(v => v.status === "current").length + '</div><div class="stat-sub">' + vs.length + ' linked to your account</div></div>' +
        '<div class="stat"><div class="stat-label">' + I.fine + ' Outstanding fines</div><div class="stat-value">' + S.money(owed, 0) + '</div><div class="stat-sub">' + (unpaid.length ? unpaid.length + ' notice' + (unpaid.length === 1 ? "" : "s") + ' to pay' : "Nothing to pay") + '</div></div>' +
        '<div class="stat"><div class="stat-label">' + I.card + ' Licence</div><div class="stat-value">' + (lic ? (lic.status === "current" ? "Current" : lic.status === "expired" ? "Expired" : "—") : "Not linked") + '</div><div class="stat-sub">' + (lic ? "Expires " + S.fmtDate(lic.expiry) : "Link a licence in Profile") + '</div></div>' +
        '<div class="stat"><div class="stat-label">' + I.clock + ' Next renewal</div><div class="stat-value" style="font-size:20px">' + (next ? esc(S.fmtDate(next.expiry)) : "—") + '</div><div class="stat-sub">' + (next ? next.rego + " registration" : "No renewals due") + '</div></div>' +
        '</div>';

      html += '<div class="grid-2">';
      html += '<div class="card"><div class="dash-title" style="margin-bottom:12px"><h2 style="margin:0;font-size:19px">Your vehicles</h2><button type="button" class="link-arrow" data-goto="vehicles">View all ' + I.chev + '</button></div>' +
        (vs.length ? '<div class="stack" style="gap:10px">' + vs.map(v => '<div class="row" style="justify-content:space-between;gap:10px;border:1px solid var(--line);border-radius:12px;padding:12px 14px">' +
          '<div class="row" style="gap:12px"><span class="plate mini">' + esc(v.rego) + '</span><div><strong style="font-size:14.5px">' + esc(v.year + " " + v.make + " " + v.model) + '</strong><div class="small muted">Expires ' + esc(S.fmtDate(v.expiry)) + '</div></div></div>' +
          badge(v.status) + '</div>').join("") + '</div>'
          : '<p class="muted">No vehicles linked yet. Add a vehicle in the Vehicles tab.</p>') + '</div>';

      html += '<div class="card"><div class="dash-title" style="margin-bottom:12px"><h2 style="margin:0;font-size:19px">Fines and payments</h2><button type="button" class="link-arrow" data-goto="fines">View all ' + I.chev + '</button></div>';
      if (unpaid.length) {
        html += '<div class="stack" style="gap:10px">' + unpaid.slice(0, 2).map(f => '<div style="border:1px solid var(--line);border-radius:12px;padding:12px 14px">' +
          '<div class="row" style="justify-content:space-between;gap:8px;margin-bottom:4px"><strong>' + esc(f.id) + '</strong>' + badge(f.paymentPlan ? "planned" : f.status) + '</div>' +
          '<div class="small muted" style="margin-bottom:8px">' + esc(f.offence) + ' · ' + esc(S.money(f.amount)) + '</div>' +
          (f.paymentPlan ? '<span class="small muted">Payment plan: ' + f.plan.instalments + ' × ' + esc(S.money(f.plan.perInstalment)) + '</span>' : '<button type="button" class="btn btn-primary btn-sm" data-pay-fine="' + esc(f.id) + '">Pay ' + esc(S.money(f.amount)) + '</button>') + '</div>').join("") + '</div>';
      } else {
        html += notice("success", "You have no outstanding fines. Thank you for keeping Greenwick roads safe.");
      }
      if (pays.length) {
        html += '<div class="divider"></div><h3 class="small" style="margin-bottom:8px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-size:12px">Recent payments</h3>' +
          pays.map(p => '<div class="row" style="justify-content:space-between;gap:10px;padding:6px 0;font-size:14px"><span>' + esc(p.desc) + '<br><span class="small muted">' + esc(S.fmtDate(p.date)) + ' · ' + esc(p.receipt) + '</span></span><strong>' + esc(S.money(p.amount)) + '</strong></div>').join("");
      }
      html += '</div></div>';

      const notes = me.notifications.slice(0, 4);
      html += '<div class="card mt-2"><h2 style="font-size:19px">Notifications</h2>' +
        (notes.length ? '<ul class="stack" style="gap:10px">' + notes.map(n => '<li class="row" style="justify-content:space-between;gap:14px;align-items:flex-start;border-bottom:1px solid var(--line);padding-bottom:10px"><span style="font-size:14.5px">' + esc(n.text) + '</span><span class="small muted" style="white-space:nowrap">' + esc(S.fmtDate(n.date)) + '</span></li>').join("") + '</ul>'
          : '<p class="muted" style="margin:0">No notifications yet. Renewals, payments and plan requests appear here.</p>') + '</div>';

      qs("#panel-overview").innerHTML = html;
      bindPayButtons(qs("#panel-overview"));
    }

    function renderVehicles() {
      const mine = me.vehicles;
      let html = title("Vehicles", "Vehicles linked to your My WickRoads account.") + '<div class="grid-2" style="margin-bottom:18px">' +
        mine.map(v => '<div class="vehicle-card"><div class="vehicle-top"><span class="plate">' + esc(v.rego) + '</span><div class="vehicle-info"><h3>' + esc(v.year + " " + v.make + " " + v.model + " " + v.variant) + '</h3><p>' + esc(v.colour) + ' · ' + esc(v.type) + '</p></div></div>' +
          '<div class="row" style="justify-content:space-between">' + badge(v.status) + '<span class="small muted">' + (v.status === "cancelled" ? "Cancelled" : "Expires " + esc(S.fmtDate(v.expiry))) + '</span></div>' +
          '<div class="vehicle-meta"><span><strong>Owner:</strong> ' + esc(v.owner) + '</span><span><strong>VIN:</strong> ' + esc(v.vin) + '</span></div>' +
          '<div class="vehicle-actions">' +
          (v.status === "cancelled"
            ? '<a class="btn btn-ghost btn-sm" href="registrations.html#new">Register again</a>'
            : '<a class="btn btn-primary btn-sm" href="registrations.html?rego=' + encodeURIComponent(v.key) + '#renew">Renew registration</a>' +
              '<a class="btn btn-ghost btn-sm" href="registrations.html?rego=' + encodeURIComponent(v.key) + '#check">View on register</a>' +
              '<a class="btn btn-ghost btn-sm" href="registrations.html#cancel">Cancel registration</a>') +
          '</div></div>').join("") + '</div>';
      if (!mine.length) html += '<div class="card" style="margin-bottom:18px"><p class="muted" style="margin:0">You have no vehicles linked to your account yet. Add one below with its Greenwick registration number.</p></div>';

      html += '<div class="card"><h2 style="font-size:19px">Add a vehicle to your account</h2>' +
        '<p class="muted small">Enter a Greenwick registration number to link a vehicle you own. It must already be registered in your name (' + esc(me.user.name) + ').</p>' +
        '<form id="addVehForm" class="lookup-row"><div class="field"><label for="addVehInput">Registration number</label><input class="input upper" id="addVehInput" placeholder="e.g. GWX 482" maxlength="10"></div>' +
        '<button type="submit" class="btn btn-primary">Link vehicle</button></form>' +
        '<div id="addVehMsg" class="mt-2"></div>' +
        '<div class="demo-hint">Buying or selling a vehicle? Use <a href="registrations.html#transfer">Transfer a registration</a> to move it into the new owner\'s name online.</div>' +
        '</div>';
      qs("#panel-vehicles").innerHTML = html;

      qs("#addVehForm").addEventListener("submit", async e => {
        e.preventDefault();
        const msg = qs("#addVehMsg");
        const rego = qs("#addVehInput").value.trim();
        if (!rego) { msg.innerHTML = notice("warn", "Enter a registration number."); return; }
        const btn = qs("#addVehForm button");
        btn.disabled = true; btn.textContent = "Linking…";
        try {
          await S.linkVehicle(rego);
          window.Wick.toast("Vehicle linked to your account", "success");
          await refresh();
        } catch (err) {
          btn.disabled = false; btn.textContent = "Link vehicle";
          msg.innerHTML = notice("error", "<strong>" + esc(err.message) + "</strong>");
        }
      });
    }

    function renderLicence() {
      const lic = me.licence;
      let html = title("Licence", "Your Greenwick driver licence details.");
      if (!lic) {
        html += '<div class="card"><h2 style="font-size:19px">No licence linked</h2>' +
          '<p class="muted">Add your Greenwick driver licence number in <button type="button" class="link-arrow" data-goto="profile">Profile &amp; settings</button> to see your licence details, restrictions and demerit points.</p>' +
          '<form id="licLinkForm" class="lookup-row mt-2"><div class="field"><label for="licLinkInput">Licence number</label><input class="input upper" id="licLinkInput" placeholder="GW-582-914" maxlength="12"></div><button type="submit" class="btn btn-primary">Link licence</button></form>' +
          '<div id="licLinkMsg" class="mt-2"></div></div>';
      } else {
        html += '<div class="card"><div class="fine-head"><span class="fine-id">' + esc(lic.licence) + '</span>' + badge(lic.status) + '</div>' +
          '<dl class="kv">' +
          '<dt>Licence holder</dt><dd>' + esc(lic.name) + '</dd>' +
          '<dt>Licence type</dt><dd>Greenwick driver licence</dd>' +
          '<dt>Licence classes</dt><dd>' + esc(lic.classes.join(", ")) + '</dd>' +
          '<dt>Card number</dt><dd>' + esc(lic.card) + '</dd>' +
          '<dt>Expires</dt><dd>' + esc(S.fmtDate(lic.expiry)) + '</dd>' +
          '<dt>Demerit points</dt><dd>' + lic.demerit + ' of 12</dd>' +
          '<dt>Licensed since</dt><dd>' + esc(lic.since || "—") + '</dd></dl>' +
          '<div class="vehicle-actions mt-3">' +
          '<a class="btn btn-primary" href="licences.html?licence=' + encodeURIComponent(lic.licence) + '#check">Renew or replace licence</a>' +
          '<a class="btn btn-ghost" href="licences.html?licence=' + encodeURIComponent(lic.licence) + '#check">Check on register</a>' +
          '</div></div>';
      }
      qs("#panel-licence").innerHTML = html;
      const lf = qs("#licLinkForm");
      if (lf) {
        lf.addEventListener("submit", async e => {
          e.preventDefault();
          const msg = qs("#licLinkMsg");
          const btn = qs("#licLinkForm button");
          btn.disabled = true; btn.textContent = "Linking…";
          try {
            await S.updateProfile({ licence: qs("#licLinkInput").value.trim() });
            window.Wick.toast("Licence linked", "success");
            await refresh();
          } catch (err) {
            btn.disabled = false; btn.textContent = "Link licence";
            msg.innerHTML = notice("error", "<strong>" + esc(err.message) + "</strong>");
          }
        });
      }
    }

    function renderFines() {
      const fines = me.fines;
      let html = title("Fines", "Infringement notices matched to the vehicles linked to your account.") + '<div class="card" style="padding:0;overflow:hidden">';
      if (!fines.length) {
        html += '<div style="padding:26px">' + notice("success", "You have no fines linked to your vehicles.") + '</div>';
      } else {
        html += '<div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Fine</th><th>Offence</th><th>Vehicle</th><th>Due</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>' +
          fines.map(f => '<tr><td><strong>' + esc(f.id) + '</strong></td><td>' + esc(f.offence) + '</td><td>' + esc(f.rego) + '</td><td>' + esc(S.fmtDate(f.due)) + '</td><td class="num"><strong>' + esc(S.money(f.amount)) + '</strong></td><td>' + badge(f.status !== "paid" && f.paymentPlan ? "planned" : f.status) + '</td>' +
            '<td style="text-align:right">' + (f.status === "paid" ? '<span class="small muted">Paid ' + esc(S.fmtDate(f.paidDate)) + '</span>' : (f.paymentPlan ? '<span class="small muted">Plan · ' + f.plan.instalments + ' × ' + esc(S.money(f.plan.perInstalment)) + '</span>' : '<button type="button" class="btn btn-primary btn-sm" data-pay-fine="' + esc(f.id) + '">Pay now</button>')) + '</td></tr>').join("") +
          '</tbody></table></div>';
      }
      html += '</div><p class="small muted mt-2">Fines are matched to the vehicles linked to your account. <a href="fines.html">Search for a fine by number</a>.</p>';
      qs("#panel-fines").innerHTML = html;
      bindPayButtons(qs("#panel-fines"));
    }

    function renderPayments() {
      const pays = me.payments;
      let html = title("Payments", "All payments made through your My WickRoads account.") + '<div class="card" style="padding:0;overflow:hidden">';
      if (!pays.length) {
        html += '<div style="padding:26px"><p class="muted" style="margin:0">No payments yet. Payments for registrations, licences and fines will appear here.</p></div>';
      } else {
        html += '<div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Receipt</th><th>Date</th><th>Description</th><th>Method</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' +
          pays.map(p => '<tr><td><strong>' + esc(p.receipt) + '</strong></td><td>' + esc(S.fmtDate(p.date)) + '</td><td>' + esc(p.desc) + '</td><td>' + esc(p.method) + '</td><td class="num"><strong>' + esc(S.money(p.amount)) + '</strong></td><td>' + badge("paid") + '</td></tr>').join("") +
          '</tbody></table></div>';
      }
      html += '</div>';
      qs("#panel-payments").innerHTML = html;
    }

    function renderProfile() {
      const u = me.user;
      qs("#panel-profile").innerHTML = title("Profile & settings", "Keep your details up to date so renewals and notices reach you.") +
        '<form id="profileForm" class="card" style="max-width:660px">' +
        '<h2 style="font-size:19px">Personal details</h2>' +
        '<div class="form-row"><div class="field"><label for="pFirst">First name</label><input class="input" id="pFirst" value="' + esc(u.firstName) + '"></div>' +
        '<div class="field"><label for="pLast">Last name</label><input class="input" id="pLast" value="' + esc(u.lastName) + '"></div></div>' +
        '<div class="form-row"><div class="field"><label for="pUser">Username</label><input class="input" id="pUser" value="' + esc(u.username) + '" disabled></div>' +
        '<div class="field"><label for="pEmail">Email address</label><input class="input" id="pEmail" value="' + esc(u.email) + '" disabled></div></div>' +
        '<div class="form-row"><div class="field"><label for="pPhone">Mobile number</label><input class="input" id="pPhone" value="' + esc(u.phone || "") + '"></div>' +
        '<div class="field"><label for="pDob">Date of birth</label><input class="input" id="pDob" value="' + esc(u.dob || "") + '" disabled></div></div>' +
        '<div class="field"><label for="pAddress">Residential address</label><input class="input" id="pAddress" value="' + esc(u.address || "") + '"></div>' +
        '<div class="field"><label for="pLicence">Licence number</label><input class="input upper" id="pLicence" value="' + esc(u.licence || "") + '" placeholder="GW-000-000"><div class="hint">Leave empty to unlink your licence. The number must match your name.</div></div>' +
        '<div class="row"><button type="submit" class="btn btn-primary">Save changes</button></div>' +
        '<div id="profileMsg" class="mt-2"></div>' +
        '<p class="small muted" style="margin:14px 0 0">Your details are stored securely in the WickRoads register. Contact WickRoads to change your username, email or date of birth.</p></form>';

      qs("#profileForm").addEventListener("submit", async e => {
        e.preventDefault();
        const msg = qs("#profileMsg");
        const btn = qs('#profileForm button[type="submit"]');
        btn.disabled = true; btn.textContent = "Saving…";
        try {
          const res = await S.updateProfile({
            firstName: qs("#pFirst").value.trim(), lastName: qs("#pLast").value.trim(),
            phone: qs("#pPhone").value.trim(), address: qs("#pAddress").value.trim(),
            licence: qs("#pLicence").value.trim()
          });
          me = res;
          window.Wick.user = res.user;
          if (window.Wick.refreshHeader) window.Wick.refreshHeader();
          layout();
          qs("#profileMsg").innerHTML = notice("success", "Your details have been saved.");
          window.Wick.toast("Profile updated", "success");
        } catch (err) {
          btn.disabled = false; btn.textContent = "Save changes";
          msg.innerHTML = notice("error", "<strong>" + esc(err.message) + "</strong>");
        }
      });
    }

    function bindPayButtons(root) {
      qsa("[data-pay-fine]", root).forEach(btn => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = "1";
        btn.addEventListener("click", () => {
          const id = btn.dataset.payFine;
          const f = (me.fines || []).find(x => x.id === id);
          if (!f) return;
          window.Wick.checkout({
            title: "Pay infringement notice",
            subtitle: "Fine " + f.id,
            summary: [["Fine number", f.id], ["Vehicle", f.rego], ["Offence", f.offence], ["Date issued", S.fmtDate(f.date)]],
            amount: f.amount,
            total: "Amount payable",
            onPaid: async method => {
              const res = await S.payFine(f.id, method);
              return { receipt: res.receipt, message: "Fine " + f.id + " is paid in full. Thank you." };
            },
            onClose: async res => {
              if (res && res.receipt) window.Wick.toast("Fine " + f.id + " paid", "success");
              await refresh();
            }
          });
        });
      });
    }

    function showTab(name) {
      const valid = ["overview", "vehicles", "licence", "fines", "payments", "profile"];
      if (!valid.includes(name)) name = "overview";
      qsa(".dash-panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + name));
      qsa(".dash-nav button[data-tab]").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
      const t = qs("#panel-" + name + " .dash-title h1");
      if (t) document.title = t.textContent + " · My WickRoads";
    }

    function bindNav() {
      qsa(".dash-nav button[data-tab]").forEach(b => {
        if (b.dataset.bound) return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => { history.replaceState(null, "", "#" + b.dataset.tab); showTab(b.dataset.tab); });
      });
      qsa(".dash-nav .signout").forEach(b => {
        if (b.dataset.bound) return;
        b.dataset.bound = "1";
        b.addEventListener("click", async () => {
          try { await S.logout(); } catch (e) { /* ignore */ }
          window.Wick.user = null;
          window.location.href = "index.html";
        });
      });
      qsa("[data-goto]").forEach(b => {
        if (b.dataset.bound) return;
        b.dataset.bound = "1";
        b.addEventListener("click", () => { history.replaceState(null, "", "#" + b.dataset.goto); showTab(b.dataset.goto); });
      });
    }

    function layout() {
      qsa(".dash-panel").forEach(p => p.classList.remove("active"));
      renderSide();
      renderOverview();
      renderVehicles();
      renderLicence();
      renderFines();
      renderPayments();
      renderProfile();
      bindNav();
      showTab((location.hash || "#overview").slice(1));
    }

    async function refresh() {
      try { me = await S.me(); } catch (e) { window.Wick.toast(e.message, "error"); return; }
      window.Wick.user = me.user;
      layout();
    }

    window.addEventListener("hashchange", () => showTab((location.hash || "#overview").slice(1)));

    (async () => {
      await refresh();
      if (new URLSearchParams(window.location.search).get("welcome")) {
        window.Wick.toast("Welcome to My WickRoads, " + me.user.firstName, "success");
        history.replaceState(null, "", "dashboard.html");
      }
    })();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    const start = () => {
      if (page === "login") initLogin();
      if (page === "register") initRegister();
      if (page === "dashboard") initDashboard();
    };
    if (window.Wick && window.Wick.ready) window.Wick.ready.then(start);
    else start();
  });
})();
