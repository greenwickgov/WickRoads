/* WickRoads staff page: sign in with a staff account and issue infringement notices (fines). */
(function () {
  const S = window.WickStore;
  const esc = window.Wick.esc;
  const root = document.getElementById("adminApp");
  if (!root) return;

  function badge(status) {
    return window.WickUI ? window.WickUI.statusBadge(status) : esc(status);
  }
  function notice(type, html) {
    return window.WickUI ? window.WickUI.notice(type, html) : '<div class="notice notice-' + type + '"><div>' + html + '</div></div>';
  }
  function renderLogin(message) {
    root.innerHTML =
      '<div class="auth-wrap" style="padding:0">' +
      '<div class="auth-card">' +
      '<p class="eyebrow">WickRoads staff</p>' +
      '<h1>Staff sign in</h1>' +
      '<p class="muted" style="margin-bottom:20px">Sign in to issue infringement notices (fines) to Greenwick vehicles.</p>' +
      (message ? notice("info", message) : "") +
      '<form id="adminLoginForm" novalidate style="margin-top:14px">' +
      '<div class="field"><label for="admEmail">Staff email</label><input class="input" id="admEmail" type="email" autocomplete="username" placeholder="you@wikiroads.com.gw"></div>' +
      '<div class="field"><label for="admPass">Password</label><input class="input" id="admPass" type="password" autocomplete="current-password" placeholder="Your password"></div>' +
      '<div class="error-text" id="admError" role="alert"></div>' +
      '<button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:6px">Sign in</button>' +
      '</form>' +
      '<hr class="divider">' +
      '<p class="center small muted" style="margin-bottom:0">Not staff? <a href="index.html"><strong>Go to the public portal</strong></a></p>' +
      '</div>' +
      '<aside class="auth-side">' +
      '<p class="eyebrow" style="color:#9fbcf5">Staff tools</p>' +
      '<h2>Issue a fine in under a minute</h2>' +
      '<p>Enter the vehicle registration number, the offence and the penalty. The notice goes to the vehicle record straight away.</p>' +
      '<ul>' +
      '<li>Only registered vehicles can receive a notice</li>' +
      '<li>The owner sees the fine in My WickRoads the same day</li>' +
      '<li>Drivers can then pay, set a plan or nominate someone else</li>' +
      '</ul>' +
      '</aside></div>';

    const form = document.getElementById("adminLoginForm");
    const err = document.getElementById("admError");
    form.addEventListener("submit", async e => {
      e.preventDefault();
      err.classList.remove("show");
      const email = document.getElementById("admEmail").value.trim();
      const pass = document.getElementById("admPass").value;
      if (!email || !pass) { err.textContent = "Enter your staff email and password."; err.classList.add("show"); return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = "Signing in…";
      try {
        await S.adminLogin(email, pass);
        await renderPanel();
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add("show");
        btn.disabled = false; btn.textContent = "Sign in";
      }
    });
  }

  function fineRows(list) {
    if (!list.length) return '<p class="muted" style="padding:20px;margin:0">No fines have been issued yet.</p>';
    return '<div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Fine</th><th>Vehicle</th><th>Offence</th><th>Issued</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' +
      list.map(f => '<tr><td><strong>' + esc(f.id) + '</strong></td><td>' + esc(f.rego) + '</td><td>' + esc(f.offence) + '<br><span class="small muted">' + esc(f.code || "") + (f.location ? (f.code ? " · " : "") + esc(f.location) : "") + '</span></td><td>' + esc(S.fmtDate(f.date)) + '</td><td class="num"><strong>' + esc(S.money(f.amount)) + '</strong></td><td>' + badge(f.status !== "paid" && f.paymentPlan ? "planned" : f.status) + '</td></tr>').join("") +
      '</tbody></table></div>';
  }

  async function renderPanel(message) {
    let me, fines;
    try {
      me = (await S.adminMe()).admin;
      if (!me) { renderLogin(); return; }
      fines = (await S.adminFines()).fines;
    } catch (ex) {
      root.innerHTML = notice("error", esc(ex.message));
      return;
    }

    const today = S.todayISO();
    const dueDefault = S.addMonths(today, 1);

    root.innerHTML =
      '<div class="dash-title" style="display:flex;flex-wrap:wrap;gap:14px;justify-content:space-between;align-items:flex-end">' +
      '<div><p class="eyebrow">WickRoads staff</p><h1 style="margin-bottom:4px">Issue a fine</h1>' +
      '<p class="muted" style="margin:0">Signed in as <strong>' + esc(me.email) + '</strong></p></div>' +
      '<button type="button" class="btn btn-ghost" id="admOut">Sign out</button></div>' +

      (message || "") +

      '<form id="fineForm" class="lookup reg-form" style="margin-top:20px">' +
      '<div class="form-section">' +
      '<h3><span class="step-n">1</span>Vehicle and offence</h3>' +
      '<div class="form-row">' +
      '<div class="field"><label for="afRego">Vehicle registration <span class="req">*</span></label><input class="input upper" id="afRego" name="rego" placeholder="e.g. GWX 482" maxlength="10" autocomplete="off" required><div class="hint">Sample registrations: GWX 482, GWT 017, GWC 754, GWV 903, GWN 226</div></div>' +
      '<div class="field"><label for="afCode">Offence code</label><input class="input upper" id="afCode" name="code" placeholder="e.g. S-104" maxlength="12"></div>' +
      '</div>' +
      '<div class="field"><label for="afOffence">Offence <span class="req">*</span></label><input class="input" id="afOffence" name="offence" maxlength="200" placeholder="e.g. Exceeded the speed limit by 10 km/h or less" required></div>' +
      '<div class="form-row">' +
      '<div class="field"><label for="afDate">Date of offence <span class="req">*</span></label><input class="input" id="afDate" name="date" type="date" value="' + today + '" required></div>' +
      '<div class="field"><label for="afTime">Time of offence</label><input class="input" id="afTime" name="time" type="time" placeholder="e.g. 08:42"></div>' +
      '</div>' +
      '<div class="field"><label for="afLocation">Location</label><input class="input" id="afLocation" name="location" maxlength="120" placeholder="e.g. Elderview Parkway near Civic Square, Elderview"></div>' +
      '</div>' +

      '<div class="form-section">' +
      '<h3><span class="step-n">2</span>Penalty</h3>' +
      '<div class="form-row">' +
      '<div class="field"><label for="afAmount">Amount (G$) <span class="req">*</span></label><input class="input" id="afAmount" name="amount" type="number" min="1" max="100000" step="0.01" placeholder="e.g. 385" required></div>' +
      '<div class="field"><label for="afDue">Pay by <span class="req">*</span></label><input class="input" id="afDue" name="due" type="date" value="' + dueDefault + '" required></div>' +
      '</div>' +
      '<div class="form-row">' +
      '<div class="field"><label for="afDemerit">Demerit points</label><input class="input" id="afDemerit" name="demerit" type="number" min="0" max="20" step="1" value="0"></div>' +
      '<div class="field"><label for="afOfficer">Issuing officer</label><input class="input" id="afOfficer" name="officer" maxlength="60" placeholder="e.g. Const. R. Vale"></div>' +
      '</div>' +
      '</div>' +

      '<div class="form-actions">' +
      '<button type="submit" class="btn btn-primary btn-lg">Issue fine</button>' +
      '<span class="total-note">The fine number is issued straight away. The vehicle owner gets a notification in My WickRoads.</span>' +
      '</div>' +
      '</form>' +

      '<div id="fineResult" aria-live="polite" style="margin-top:18px"></div>' +

      '<div class="card" id="recentFines" style="padding:0;overflow:hidden;margin-top:26px">' +
      '<div style="padding:18px 20px 0"><h2 style="font-size:19px;margin:0">Recent fines</h2>' +
      '<p class="small muted" style="margin:4px 0 14px">The last 100 infringement notices in the register.</p></div>' +
      fineRows(fines) + '</div>';

    document.getElementById("admOut").addEventListener("click", async () => {
      try { await S.adminLogout(); } catch (e) { /* ignore */ }
      renderLogin("You have signed out.");
    });

    const form = document.getElementById("fineForm");
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const data = {};
      new FormData(form).forEach((v, k) => { data[k] = typeof v === "string" ? v.trim() : v; });
      const out = document.getElementById("fineResult");
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = "Issuing…";
      out.innerHTML = "";
      try {
        const res = await S.issueFine(data);
        const f = res.fine;
        out.innerHTML = '<div class="card">' +
          notice("success", '<strong>Fine ' + esc(f.id) + ' issued.</strong><p>' + esc(f.rego) + ' · ' + esc(f.offence) + ' · ' + esc(S.money(f.amount)) + ' due ' + esc(S.fmtDate(f.due)) + '.</p>') +
          (res.ownerNotified
            ? '<p class="small muted" style="margin:10px 0 0">The vehicle owner has a linked My WickRoads account and can see this notice in their dashboard now.</p>'
            : '<p class="small muted" style="margin:10px 0 0">The owner can find this notice on the Fines page with fine number <strong>' + esc(f.id) + '</strong> or registration <strong>' + esc(f.rego) + '</strong>.</p>') +
          '<p class="small muted" style="margin:6px 0 0">A receipt is not issued until the fine is paid.</p>' +
          '</div>';
        window.Wick.toast("Fine " + f.id + " issued", "success");
        form.reset();
        document.getElementById("afDate").value = today;
        document.getElementById("afDue").value = dueDefault;
        document.getElementById("afDemerit").value = "0";
        btn.disabled = false; btn.textContent = "Issue fine";
        const list = (await S.adminFines()).fines;
        const card = document.getElementById("recentFines");
        if (card) card.innerHTML = '<div style="padding:18px 20px 0"><h2 style="font-size:19px;margin:0">Recent fines</h2><p class="small muted" style="margin:4px 0 14px">The last 100 infringement notices in the register.</p></div>' + fineRows(list);
        out.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (ex) {
        btn.disabled = false; btn.textContent = "Issue fine";
        out.innerHTML = notice("error", "<strong>Could not issue the fine.</strong><p>" + esc(ex.message) + "</p>");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const start = () => renderPanel();
    if (window.Wick && window.Wick.ready) window.Wick.ready.then(start);
    else start();
  });
})();
