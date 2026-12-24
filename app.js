/* WickRoads page logic: registrations (check, renew, new, transfer, cancel), licences, fines, help */
(function () {
  const S = window.WickStore;
  const D = window.WICK_DATA;
  const I = window.WickIcons;
  const esc = window.Wick.esc;

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function statusBadge(status) {
    const map = {
      current: ["green", "Current"], paid: ["green", "Paid"], unpaid: ["amber", "Unpaid"],
      overdue: ["red", "Overdue"], expired: ["red", "Expired"], cancelled: ["grey", "Cancelled"],
      planned: ["blue", "Payment plan"]
    };
    const s = map[status] || ["grey", status];
    return '<span class="badge badge-' + s[0] + '">' + esc(s[1]) + '</span>';
  }

  function notice(type, html) {
    const ic = type === "error" || type === "warn" ? I.warn : type === "success" ? I.check : I.info;
    return '<div class="notice notice-' + type + '">' + ic + '<div>' + html + '</div></div>';
  }

  function formError(host, err) {
    host.innerHTML = notice("error", "<strong>Something went wrong.</strong><p>" + esc((err && err.message) || "Try again in a moment.") + "</p>");
  }

  function formData(form) {
    const out = {};
    new FormData(form).forEach((v, k) => { out[k] = typeof v === "string" ? v.trim() : v; });
    qsa('input[type="checkbox"]', form).forEach(c => { out[c.name] = c.checked; });
    return out;
  }

  function setTodayMax() {
    const t = S.todayISO();
    qsa('input[type="date"]').forEach(i => { if (!i.max) i.max = t; });
  }

  /* =====================================================================
     HOME — hero tabs
     ===================================================================== */
  function initHome() {
    const tabs = qsa(".tab[data-tab]");
    if (!tabs.length) return;
    tabs.forEach(tab => {
      tab.addEventListener("click", () => {
        tabs.forEach(t => { t.classList.toggle("active", t === tab); t.setAttribute("aria-selected", t === tab ? "true" : "false"); });
        qsa(".tab-panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + tab.dataset.tab));
      });
    });
  }

  /* =====================================================================
     REGISTRATIONS
     ===================================================================== */
  function vehicleSummary(v) {
    return '<dl class="kv">' +
      '<dt>Registration number</dt><dd>' + esc(v.rego) + '</dd>' +
      '<dt>Status</dt><dd>' + statusBadge(v.status) + '</dd>' +
      '<dt>Vehicle</dt><dd>' + esc(v.year + " " + v.make + " " + v.model + " " + v.variant) + '</dd>' +
      '<dt>Colour</dt><dd>' + esc(v.colour) + '</dd>' +
      '<dt>Registration type</dt><dd>' + esc(v.type) + '</dd>' +
      '<dt>Registered owner</dt><dd>' + esc(v.owner) + '</dd>' +
      '<dt>Registration expires</dt><dd>' + esc(S.fmtDate(v.expiry)) + '</dd>' +
      '<dt>VIN</dt><dd>' + esc(v.vin) + '</dd>' +
      '</dl>';
  }

  function bindDemoLinks(root, selector) {
    qsa(".demo-link[data-rego]", root).forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const input = qs(selector);
        if (!input) return;
        input.value = btn.dataset.rego;
        const form = input.closest("form");
        if (form && form.requestSubmit) form.requestSubmit();
      });
    });
  }

  function initRegistrations() {
    setTodayMax();

    /* ---------- 1. status check ---------- */
    const checkForm = qs("#regoLookup");
    if (checkForm) {
      const input = qs("#regoInput");
      const out = qs("#regoResult");
      const run = async key => {
        out.innerHTML = '<p class="muted small">Checking the register…</p>';
        let v;
        try { v = await S.findVehicle(key); } catch (e) { formError(out, e); return; }
        if (!v) {
          out.innerHTML = notice("warn", '<strong>No registration found for “' + esc(key) + '”.</strong><p>Check the registration number on the renewal notice or the number plate. Try <button type="button" class="demo-link" data-rego="GWX482">GWX 482</button>.</p>');
          bindDemoLinks(out, "#regoInput");
          return;
        }
        input.value = v.rego;
        const msg = v.status === "current"
          ? "This vehicle is registered until " + S.fmtDate(v.expiry) + "."
          : v.status === "expired"
            ? "This registration expired on " + S.fmtDate(v.expiry) + ". Renew it now to drive legally on Greenwick roads."
            : "This registration was cancelled. The vehicle must be registered again before it can be driven.";
        const extra = v.status === "cancelled"
          ? '<p style="margin:10px 0 0"><a class="btn btn-outline btn-sm" href="registrations.html#new">Register this vehicle again</a></p>'
          : v.status === "expired"
            ? '<p style="margin:10px 0 0"><a class="btn btn-primary btn-sm" href="registrations.html?rego=' + encodeURIComponent(v.key) + '#renew">Renew this registration</a></p>'
            : '';
        out.innerHTML = '<div class="card">' +
          '<div class="fine-head"><span class="fine-id">' + esc(v.rego) + '</span>' + statusBadge(v.status) + '</div>' +
          notice(v.status === "current" ? "success" : v.status === "expired" ? "warn" : "error", msg + extra) +
          '<div class="mt-2">' + vehicleSummary(v) + '</div></div>';
      };
      checkForm.addEventListener("submit", e => {
        e.preventDefault();
        const k = S.normalizeRego(input.value);
        if (!k) { out.innerHTML = notice("warn", "Enter a registration number first."); return; }
        run(k);
      });
      bindDemoLinks(checkForm.parentElement, "#regoInput");
    }

    /* ---------- 2. renewal flow ---------- */
    const renewRoot = qs("#renewFlow");
    if (renewRoot) {
      const input = qs("#renewRego");
      const form = qs("#renewLookup");
      const stepsEl = qs("#renewSteps");
      const body = qs("#renewBody");

      function setSteps(active, done) {
        const labels = ["Find registration", "Choose period", "Review & pay"];
        stepsEl.innerHTML = labels.map((l, i) => {
          const cls = i < done ? "done" : i === active ? "active" : "";
          return '<span class="step-pill ' + cls + '"><i>' + (i < done ? "✓" : i + 1) + '</i>' + l + '</span>';
        }).join("");
      }
      function renderSearch() {
        setSteps(0, 0);
        form.classList.remove("hide");
        body.innerHTML = "";
      }

      function renderPeriod(v) {
        setSteps(1, 1);
        form.classList.add("hide");
        const fees = D.regoFees[v.type] || D.regoFees["Private car"];
        const base = v.expiry > S.todayISO() ? v.expiry : S.todayISO();
        const opts = [["12", "12 months", "Best value"], ["6", "6 months", "Standard"], ["3", "3 months", "Short term"]];
        body.innerHTML = '<div class="card">' +
          '<div class="fine-head"><span class="fine-id">' + esc(v.rego) + '</span>' + statusBadge(v.status) + '</div>' +
          notice(v.status === "current" ? "success" : "warn",
            v.status === "current"
              ? "Registered until " + S.fmtDate(v.expiry) + ". Your new period will start when the current one ends."
              : "This registration expired on " + S.fmtDate(v.expiry) + ". Your new period will start today.") +
          '<p class="muted mt-2" style="margin-bottom:10px">' + esc(v.year + " " + v.make + " " + v.model + " " + v.variant) + ' · ' + esc(v.type) + ' · Owner: ' + esc(v.owner) + '</p>' +
          '<h3 style="margin-bottom:10px">Choose a registration period</h3>' +
          '<div class="options" id="periodOptions">' +
          opts.map((o, i) =>
            '<div class="option"><input type="radio" name="period" id="period' + o[0] + '" value="' + o[0] + '"' + (i === 0 ? " checked" : "") + '>' +
            '<label for="period' + o[0] + '"><strong>' + o[1] + ' — ' + S.money(fees[o[0]]) + '</strong><span>' + o[2] + ' · renews to ' + S.fmtDate(S.addMonths(base, Number(o[0]))) + '</span></label></div>'
          ).join("") + '</div>' +
          '<div class="row mt-3"><button type="button" class="btn btn-primary" id="toReview">Continue to review</button>' +
          '<button type="button" class="btn btn-ghost" id="cancelRenew">Cancel</button></div></div>';

        qs("#cancelRenew", body).addEventListener("click", () => { input.value = ""; renderSearch(); });
        qs("#toReview", body).addEventListener("click", () => {
          const months = qs('input[name="period"]:checked', body).value;
          renderReview(v, months);
        });
      }

      function renderReview(v, months) {
        setSteps(2, 2);
        const fees = D.regoFees[v.type] || D.regoFees["Private car"];
        const price = fees[String(months)];
        const base = v.expiry > S.todayISO() ? v.expiry : S.todayISO();
        const expiry = S.addMonths(base, Number(months));
        body.innerHTML = '<div class="card">' +
          '<h3>Review your renewal</h3>' +
          '<dl class="kv" style="margin-bottom:18px">' +
          '<dt>Registration</dt><dd>' + esc(v.rego) + '</dd>' +
          '<dt>Vehicle</dt><dd>' + esc(v.year + " " + v.make + " " + v.model) + '</dd>' +
          '<dt>New period</dt><dd>' + months + ' months</dd>' +
          '<dt>New expiry date</dt><dd>' + esc(S.fmtDate(expiry)) + '</dd>' +
          '<dt>Fee</dt><dd>' + esc(S.money(price)) + '</dd></dl>' +
          '<div class="row"><button type="button" class="btn btn-primary btn-lg" id="payRenew">Pay ' + esc(S.money(price)) + '</button>' +
          '<button type="button" class="btn btn-ghost" id="backRenew">Change period</button></div></div>';
        qs("#backRenew", body).addEventListener("click", () => renderPeriod(v));
        qs("#payRenew", body).addEventListener("click", () => {
          window.Wick.checkout({
            title: "Pay registration renewal",
            subtitle: v.rego + " · " + months + " months",
            summary: [["Registration", v.rego], ["Vehicle", v.year + " " + v.make + " " + v.model], ["Period", months + " months"], ["New expiry", S.fmtDate(expiry)]],
            amount: price,
            cta: "Pay " + S.money(price),
            onPaid: async method => {
              const res = await S.renewVehicle(v.key, months, method);
              return { receipt: res.receipt, message: "Registration " + v.rego + " is renewed until " + S.fmtDate(res.expiry) + ".", expiry: res.expiry };
            },
            onClose: res => {
              if (!res || !res.receipt) { if (res && !res.error) renderPeriod(v); return; }
              form.classList.add("hide");
              setSteps(3, 3);
              const expiryTxt = S.fmtDate(res.expiry || expiry);
              body.innerHTML = '<div class="card">' + notice("success",
                '<strong>Registration renewed.</strong><p>' + esc(v.rego) + ' is now registered until ' + esc(expiryTxt) + '. A confirmation is in your My WickRoads notifications.</p>' +
                '<p class="small" style="margin:6px 0 0">Receipt <strong>' + esc(res.receipt) + '</strong></p>') +
                '<div class="row mt-3"><a class="btn btn-primary" href="dashboard.html">Go to My WickRoads</a>' +
                '<button type="button" class="btn btn-ghost" id="renewAnother">Renew another vehicle</button></div></div>';
              qs("#renewAnother", body).addEventListener("click", () => { input.value = ""; renderSearch(); });
              window.Wick.toast("Registration renewed", "success");
            }
          });
        });
      }

      form.addEventListener("submit", async e => {
        e.preventDefault();
        const key = S.normalizeRego(input.value);
        if (!key) { window.Wick.toast("Enter a registration number", "error"); return; }
        body.innerHTML = '<p class="muted small">Checking the register…</p>';
        let v;
        try { v = await S.findVehicle(key); } catch (err) { form.classList.add("hide"); formError(body, err); return; }
        if (!v) {
          form.classList.add("hide");
          body.innerHTML = '<div class="card">' + notice("warn",
            '<strong>No registration found for “' + esc(key) + '”.</strong><p>Check the number and try again. Sample registrations: GWX 482 (current), GWT 017 (current), GWC 754 (current), GWV 903 (expired), GWN 226 (cancelled).</p>') +
            '<button type="button" class="btn btn-ghost mt-2" id="tryAgain">Try another number</button></div>';
          qs("#tryAgain", body).addEventListener("click", renderSearch);
          return;
        }
        if (v.status === "cancelled") {
          form.classList.add("hide");
          body.innerHTML = '<div class="card">' + notice("error",
            '<strong>' + esc(v.rego) + ' is cancelled and cannot be renewed.</strong><p>To drive this vehicle again, register it as a new registration.</p>') +
            '<div class="row mt-3"><a class="btn btn-primary" href="#new">Register a new vehicle</a><button type="button" class="btn btn-ghost" id="tryAgain2">Try another number</button></div></div>';
          qs("#tryAgain2", body).addEventListener("click", renderSearch);
          return;
        }
        renderPeriod(v);
      });

      bindDemoLinks(renewRoot, "#renewRego");
      setSteps(0, 0);

      const pre = new URLSearchParams(window.location.search).get("rego");
      if (pre) {
        S.findVehicle(pre).then(v => { if (v) { input.value = v.rego; renderPeriod(v); } }).catch(() => {});
      }
    }

    /* ---------- 3. new registration (full online form) ---------- */
    const newForm = qs("#newForm");
    if (newForm) {
      const totalEl = qs("#newTotal");
      const resultEl = qs("#newResult");
      const priceFor = (type, period, concession) => {
        const fees = D.regoFees[type] || D.regoFees["Private car"];
        const base = fees[String(period)] || 0;
        return Math.round(base * (concession === "seniors" ? D.seniorsDiscount : 1) * 100) / 100;
      };
      const updateTotal = () => {
        const type = newForm.elements.type.value;
        const concession = newForm.elements.concession.value;
        const checked = qs('input[name="period"]:checked', newForm);
        const period = checked ? checked.value : "12";
        qsa("[data-price]", newForm).forEach(el => { el.textContent = S.money(priceFor(type, el.dataset.price, concession)); });
        totalEl.textContent = "— " + S.money(priceFor(type, period, concession));
      };
      newForm.addEventListener("change", updateTotal);
      updateTotal();

      const user = window.Wick.user;
      if (user) {
        if (!newForm.elements.firstName.value) newForm.elements.firstName.value = user.firstName;
        if (!newForm.elements.lastName.value) newForm.elements.lastName.value = user.lastName;
        if (!newForm.elements.email.value) newForm.elements.email.value = user.email;
        if (!newForm.elements.phone.value) newForm.elements.phone.value = user.phone || "";
        if (!newForm.elements.address.value) newForm.elements.address.value = user.address || "";
      }

      newForm.addEventListener("submit", e => {
        e.preventDefault();
        const d = formData(newForm);
        const period = (qs('input[name="period"]:checked', newForm) || {}).value || "12";
        const price = priceFor(d.type, period, d.concession);
        const expiryPreview = S.addMonths(S.todayISO(), Number(period));
        window.Wick.checkout({
          title: "Pay for a new registration",
          subtitle: "Registration starts on the day of payment",
          summary: [
            ["Owner", d.firstName + " " + d.lastName],
            ["Vehicle", d.year + " " + d.make + " " + d.model + (d.variant ? " " + d.variant : "")],
            ["Type", d.type],
            ["Registration period", period + " months"],
            ["Concession", d.concession === "seniors" ? "Greenwick Seniors Concession (−50%)" : "None"],
            ["Expires", S.fmtDate(expiryPreview)]
          ],
          amount: price,
          cta: "Pay " + S.money(price) + " and register",
          closeLabel: "View registration details",
          onPaid: async method => {
            const res = await S.submitNewRegistration(Object.assign({}, d, { period: Number(period), year: Number(d.year), odometer: Number(d.odometer), purchasePrice: Number(d.purchasePrice || 0), method: method }));
            return {
              receipt: res.receipt,
              message: "Vehicle registered as " + res.rego + " until " + S.fmtDate(res.expiry) + ".",
              details: res
            };
          },
          onClose: res => {
            if (!res || res.error) return;
            const r = res.details;
            resultEl.innerHTML = '<div class="card" style="margin-top:20px">' +
              notice("success", '<strong>Your vehicle is registered.</strong><p>New registration number: <span class="plate" style="margin-left:6px">' + esc(r.rego) + '</span></p>') +
              '<dl class="kv" style="margin-top:14px">' +
              '<dt>Registered owner</dt><dd>' + esc(r.owner) + '</dd>' +
              '<dt>Registration number</dt><dd>' + esc(r.rego) + '</dd>' +
              '<dt>Registration period</dt><dd>' + r.period + ' months</dd>' +
              '<dt>Expires</dt><dd>' + esc(S.fmtDate(r.expiry)) + '</dd>' +
              '<dt>Amount paid</dt><dd>' + esc(S.money(r.amount)) + '</dd>' +
              '<dt>Receipt number</dt><dd>' + esc(r.receipt) + '</dd>' +
              '<dt>Application reference</dt><dd>' + esc(r.reference) + '</dd></dl>' +
              '<p class="small muted" style="margin-top:12px">' + (r.linked
                ? "This vehicle is linked to your My WickRoads account."
                : "This vehicle is registered in the owner's name. The owner can link it by creating a My WickRoads account with the same name.") + ' Return your plates at a WickRoads service centre or wait for them by post (5–7 business days).</p>' +
              '<div class="row mt-2"><a class="btn btn-primary" href="dashboard.html">Go to My WickRoads</a>' +
              '<button type="button" class="btn btn-ghost" id="newAnother">Register another vehicle</button></div></div>';
            newForm.reset();
            updateTotal();
            window.Wick.toast("Registration complete — " + r.rego, "success");
            qs("#newAnother", resultEl).addEventListener("click", () => { resultEl.innerHTML = ""; qs("#newForm").scrollIntoView({ behavior: "smooth", block: "start" }); });
            resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      });
    }

    /* ---------- 4. transfer ---------- */
    const transferFlow = qs("#transferFlow");
    if (transferFlow) {
      const lookup = qs("#transferLookup");
      const regoInput = qs("#transferRego");
      const vehicleBox = qs("#transferVehicle");
      const details = qs("#transferDetails");
      const resultEl = qs("#transferResult");
      let veh = null;

      lookup.addEventListener("submit", async e => {
        e.preventDefault();
        const key = S.normalizeRego(regoInput.value);
        if (!key) { vehicleBox.innerHTML = notice("warn", "Enter a registration number first."); return; }
        vehicleBox.innerHTML = '<p class="muted small">Checking the register…</p>';
        resultEl.innerHTML = "";
        try { veh = await S.findVehicle(key); } catch (err) { formError(vehicleBox, err); return; }
        if (!veh) {
          details.classList.add("hide");
          vehicleBox.innerHTML = notice("warn", '<strong>No registration found for “' + esc(key) + '”.</strong><p>Try <button type="button" class="demo-link" data-rego="GWX482">GWX 482</button>.</p>');
          bindDemoLinks(vehicleBox, "#transferRego");
          return;
        }
        regoInput.value = veh.rego;
        if (veh.status === "cancelled") {
          details.classList.add("hide");
          vehicleBox.innerHTML = notice("error", '<strong>' + esc(veh.rego) + ' is cancelled.</strong><p>A cancelled vehicle must be registered again before it can be transferred. <a href="#new">Register a new vehicle</a>.</p>');
          return;
        }
        vehicleBox.innerHTML = '<div class="card" style="margin-top:16px">' +
          '<div class="fine-head"><span class="fine-id">' + esc(veh.rego) + '</span>' + statusBadge(veh.status) + '</div>' +
          '<p class="muted small" style="margin-bottom:10px">' + esc(veh.year + " " + veh.make + " " + veh.model + " " + veh.variant) + ' · ' + esc(veh.colour) + ' · VIN ' + esc(veh.vin) + '</p>' +
          '<dl class="kv"><dt>Current owner</dt><dd>' + esc(veh.owner) + '</dd><dt>Registration expires</dt><dd>' + esc(S.fmtDate(veh.expiry)) + '</dd></dl></div>';
        details.classList.remove("hide");
        if (!details.elements.odometer.value) details.elements.odometer.value = veh.odometer !== null && veh.odometer !== undefined ? veh.odometer : "";
        details.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      bindDemoLinks(transferFlow, "#transferRego");

      details.addEventListener("submit", e => {
        e.preventDefault();
        if (!veh) return;
        const d = formData(details);
        const relLabels = { sale: "Sale", gift: "Gift", family: "Family transfer", other: "Other" };
        window.Wick.checkout({
          title: "Pay transfer fee",
          subtitle: veh.rego + " · transfer to " + d.newFirstName + " " + d.newLastName,
          summary: [
            ["Registration", veh.rego],
            ["Vehicle", veh.year + " " + veh.make + " " + veh.model],
            ["Current owner", veh.owner],
            ["New owner", d.newFirstName + " " + d.newLastName],
            ["Reason", relLabels[d.relationship] || d.relationship],
            ["Date of sale", S.fmtDate(d.saleDate)],
            ["Transfer fee", S.money(D.transferFee)]
          ],
          amount: D.transferFee,
          cta: "Pay " + S.money(D.transferFee) + " and transfer",
          closeLabel: "View transfer confirmation",
          onPaid: async method => {
            const res = await S.submitTransfer(Object.assign({}, d, { rego: veh.rego, odometer: Number(d.odometer), salePrice: Number(d.salePrice || 0), method: method }));
            return { receipt: res.receipt, message: "Registration " + res.rego + " is now in the name of " + res.newOwner + ".", details: res };
          },
          onClose: res => {
            if (!res || res.error) return;
            const r = res.details;
            details.classList.add("hide");
            vehicleBox.innerHTML = "";
            resultEl.innerHTML = '<div class="card" style="margin-top:18px">' +
              notice("success", '<strong>Transfer complete.</strong><p>' + esc(r.rego) + ' is now registered to <strong>' + esc(r.newOwner) + '</strong>.</p>') +
              '<dl class="kv" style="margin-top:14px">' +
              '<dt>Registration</dt><dd>' + esc(r.rego) + '</dd>' +
              '<dt>Previous owner</dt><dd>' + esc(r.previousOwner) + '</dd>' +
              '<dt>New owner</dt><dd>' + esc(r.newOwner) + '</dd>' +
              '<dt>Registration expires</dt><dd>' + esc(S.fmtDate(r.expiry)) + '</dd>' +
              '<dt>Fee paid</dt><dd>' + esc(S.money(r.amount)) + '</dd>' +
              '<dt>Receipt number</dt><dd>' + esc(r.receipt) + '</dd>' +
              '<dt>Application reference</dt><dd>' + esc(r.reference) + '</dd></dl>' +
              '<p class="small muted" style="margin-top:12px">' + (r.linkedAccount
                ? "The new owner has a My WickRoads account, so the vehicle is now in their dashboard."
                : "The new owner can link this vehicle by creating a My WickRoads account with the same name and email.") + ' The registration stays valid until its expiry date.</p>' +
              '<div class="row mt-2"><a class="btn btn-primary" href="dashboard.html">Go to My WickRoads</a>' +
              '<button type="button" class="btn btn-ghost" id="transferAnother">Transfer another vehicle</button></div></div>';
            details.reset();
            veh = null;
            window.Wick.toast("Registration transferred", "success");
            qs("#transferAnother", resultEl).addEventListener("click", () => { resultEl.innerHTML = ""; regoInput.value = ""; regoInput.focus(); });
            resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      });
    }

    /* ---------- 5. cancel ---------- */
    const cancelFlow = qs("#cancelFlow");
    if (cancelFlow) {
      const lookup = qs("#cancelLookup");
      const regoInput = qs("#cancelRego");
      const vehicleBox = qs("#cancelVehicle");
      const details = qs("#cancelDetails");
      const resultEl = qs("#cancelResult");
      const refundBox = qs("#cancelRefundBox");
      let veh = null;

      function refundFor(v) {
        if (!v || v.status !== "current" || !v.expiry || v.expiry <= S.todayISO()) return { months: 0, refund: 0 };
        const months = Math.min(12, S.fullMonthsBetween(S.todayISO(), v.expiry));
        const fees = D.regoFees[v.type] || D.regoFees["Private car"];
        return { months: months, refund: Math.round((fees["12"] / 12) * months * 100) / 100 };
      }

      lookup.addEventListener("submit", async e => {
        e.preventDefault();
        const key = S.normalizeRego(regoInput.value);
        if (!key) { vehicleBox.innerHTML = notice("warn", "Enter a registration number first."); return; }
        vehicleBox.innerHTML = '<p class="muted small">Checking the register…</p>';
        resultEl.innerHTML = "";
        try { veh = await S.findVehicle(key); } catch (err) { formError(vehicleBox, err); return; }
        if (!veh) {
          details.classList.add("hide");
          vehicleBox.innerHTML = notice("warn", '<strong>No registration found for “' + esc(key) + '”.</strong><p>Try <button type="button" class="demo-link" data-rego="GWX482">GWX 482</button> or <button type="button" class="demo-link" data-rego="GWV903">GWV 903</button>.</p>');
          bindDemoLinks(vehicleBox, "#cancelRego");
          return;
        }
        regoInput.value = veh.rego;
        if (veh.status === "cancelled") {
          details.classList.add("hide");
          vehicleBox.innerHTML = notice("error", '<strong>' + esc(veh.rego) + ' is already cancelled.</strong><p>No further action is needed.</p>');
          return;
        }
        const r = refundFor(veh);
        vehicleBox.innerHTML = '<div class="card" style="margin-top:16px">' +
          '<div class="fine-head"><span class="fine-id">' + esc(veh.rego) + '</span>' + statusBadge(veh.status) + '</div>' +
          '<p class="muted small" style="margin-bottom:10px">' + esc(veh.year + " " + veh.make + " " + veh.model + " " + veh.variant) + ' · ' + esc(veh.type) + ' · Owner: ' + esc(veh.owner) + '</p>' +
          '<dl class="kv"><dt>Registration expires</dt><dd>' + esc(S.fmtDate(veh.expiry)) + '</dd>' +
          '<dt>Unused full months</dt><dd>' + r.months + '</dd>' +
          '<dt>Estimated refund</dt><dd>' + esc(S.money(r.refund)) + '</dd></dl></div>';
        const hasRefund = r.refund > 0;
        refundBox.classList.toggle("hide", !hasRefund);
        qsa("input", refundBox).forEach(i => { i.required = hasRefund; });
        qs("#cancelRefundNote").textContent = hasRefund
          ? "Your refund of " + S.money(r.refund) + " for " + r.months + " unused full month" + (r.months === 1 ? "" : "s") + " is paid to this account within 10 business days."
          : "No refund applies to this registration.";
        details.classList.remove("hide");
        if (!details.elements.odometer.value) details.elements.odometer.value = veh.odometer !== null && veh.odometer !== undefined ? veh.odometer : "";
        details.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      bindDemoLinks(cancelFlow, "#cancelRego");

      details.addEventListener("submit", async e => {
        e.preventDefault();
        if (!veh) return;
        const d = formData(details);
        const btn = qs("#cancelSubmit", details);
        btn.disabled = true;
        btn.textContent = "Cancelling…";
        try {
          const res = await S.submitCancel(Object.assign({}, d, { rego: veh.rego, odometer: Number(d.odometer) }));
          details.classList.add("hide");
          vehicleBox.innerHTML = "";
          const reasonLabels = { sold: "Sold", written_off: "Written off", off_road: "Off the road", stolen: "Stolen", other: "Other" };
          resultEl.innerHTML = '<div class="card" style="margin-top:18px">' +
            notice("success", '<strong>Registration cancelled.</strong><p>' + esc(res.rego) + ' is now cancelled and must not be driven. Return the number plates within 14 days.</p>') +
            '<dl class="kv" style="margin-top:14px">' +
            '<dt>Registration</dt><dd>' + esc(res.rego) + '</dd>' +
            '<dt>Status</dt><dd>' + statusBadge("cancelled") + '</dd>' +
            '<dt>Reason</dt><dd>' + esc(reasonLabels[d.reason] || d.reason) + '</dd>' +
            '<dt>Unused full months</dt><dd>' + res.unusedMonths + '</dd>' +
            '<dt>Refund approved</dt><dd>' + esc(S.money(res.refund)) + '</dd>' +
            '<dt>Application reference</dt><dd>' + esc(res.reference) + '</dd></dl>' +
            (res.refund > 0 ? '<p class="small muted" style="margin-top:12px">The refund is paid to the bank account you provided within 10 business days.</p>' : "") +
            '<div class="row mt-2"><a class="btn btn-primary" href="dashboard.html">Go to My WickRoads</a>' +
            '<button type="button" class="btn btn-ghost" id="cancelAnother">Cancel another registration</button></div></div>';
          details.reset();
          veh = null;
          window.Wick.toast("Registration cancelled", "success");
          qs("#cancelAnother", resultEl).addEventListener("click", () => { resultEl.innerHTML = ""; regoInput.value = ""; regoInput.focus(); });
          resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (err) {
          formError(resultEl, err);
        } finally {
          btn.disabled = false;
          btn.textContent = "Cancel registration";
        }
      });
    }
  }

  /* =====================================================================
     LICENCES
     ===================================================================== */
  function initLicences() {
    const form = qs("#licLookup");
    if (!form) return;
    const input = qs("#licInput");
    const out = qs("#licResult");

    function licenceCard(l) {
      return '<div class="card">' +
        '<div class="fine-head"><span class="fine-id">' + esc(l.licence) + '</span>' + statusBadge(l.status) + '</div>' +
        '<dl class="kv">' +
        '<dt>Licence holder</dt><dd>' + esc(l.name) + '</dd>' +
        '<dt>Licence type</dt><dd>Greenwick driver licence</dd>' +
        '<dt>Licence classes</dt><dd>' + esc(l.classes.join(", ")) + '</dd>' +
        '<dt>Card number</dt><dd>' + esc(l.card) + '</dd>' +
        '<dt>Licence status</dt><dd>' + statusBadge(l.status) + '</dd>' +
        '<dt>Expires</dt><dd>' + esc(S.fmtDate(l.expiry)) + '</dd>' +
        '<dt>Demerit points</dt><dd>' + l.demerit + ' of 12</dd>' +
        '<dt>Licensed since</dt><dd>' + esc(l.since || "—") + '</dd>' +
        '</dl>' +
        '<div class="divider"></div>' +
        '<h3 style="margin-bottom:10px">What would you like to do?</h3>' +
        '<div class="row">' +
        '<button type="button" class="btn btn-primary" data-lic-action="renew" data-years="5">Renew 5 years — ' + S.money(D.licenceRenew["5"]) + '</button>' +
        '<button type="button" class="btn btn-outline" data-lic-action="renew" data-years="10">Renew 10 years — ' + S.money(D.licenceRenew["10"]) + '</button>' +
        '<button type="button" class="btn btn-ghost" data-lic-action="replace">Replace card — ' + S.money(D.replaceFee) + '</button>' +
        '</div>' +
        (l.status === "expired" ? '<p class="small muted" style="margin:12px 0 0">Your licence expired on ' + esc(S.fmtDate(l.expiry)) + '. Renew it to drive again.</p>' : '') +
        '</div>';
    }

    function bindActions(l) {
      qsa("[data-lic-action]", out).forEach(btn => {
        btn.addEventListener("click", () => {
          const action = btn.dataset.licAction;
          if (action === "renew") {
            const years = btn.dataset.years;
            const price = D.licenceRenew[years];
            const base = l.expiry > S.todayISO() ? l.expiry : S.todayISO();
            const expiry = S.addMonths(base, Number(years) * 12);
            window.Wick.checkout({
              title: "Renew driver licence",
              subtitle: l.licence + " · " + years + " years",
              summary: [["Licence", l.licence], ["Holder", l.name], ["New period", years + " years"], ["New expiry", S.fmtDate(expiry)]],
              amount: price,
              onPaid: async method => {
                const res = await S.renewLicence(l.licence, years, method);
                return { receipt: res.receipt, message: "Licence " + l.licence + " renewed until " + S.fmtDate(res.expiry) + ". Your new card number is " + res.card + "." };
              },
              onClose: res => { if (res && res.receipt) window.Wick.toast("Licence renewed", "success"); run(l.licence); }
            });
          } else {
            window.Wick.checkout({
              title: "Replace driver licence",
              subtitle: l.licence + " · new card posted to your address",
              summary: [["Licence", l.licence], ["Holder", l.name], ["Delivery", "Posted to your registered address (5–7 days)"]],
              amount: D.replaceFee,
              onPaid: async method => {
                const res = await S.replaceLicence(l.licence, method);
                return { receipt: res.receipt, message: "Replacement card ordered. Your new card number is " + res.card + "." };
              },
              onClose: res => { if (res && res.receipt) window.Wick.toast("Replacement card ordered", "success"); run(l.licence); }
            });
          }
        });
      });
    }

    function bindLicDemo(root) {
      qsa(".demo-link[data-lic]", root || document).forEach(btn => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = "1";
        btn.addEventListener("click", () => { input.value = btn.dataset.lic; if (form.requestSubmit) form.requestSubmit(); });
      });
    }

    async function run(key) {
      out.innerHTML = '<p class="muted small">Checking the licence register…</p>';
      let l;
      try { l = await S.findLicence(key); } catch (err) { formError(out, err); return; }
      if (!l) {
        out.innerHTML = notice("warn", '<strong>No licence found for “' + esc(key) + '”.</strong><p>Check the licence number on your card or renewal notice. Try <button type="button" class="demo-link" data-lic="GW-582-914">GW-582-914</button>.</p>');
        bindLicDemo(out);
        return;
      }
      input.value = l.licence;
      out.innerHTML = licenceCard(l);
      bindActions(l);
    }

    form.addEventListener("submit", e => {
      e.preventDefault();
      const key = S.normalizeLicence(input.value);
      if (!key) { out.innerHTML = notice("warn", "Enter a licence number first."); return; }
      run(key);
    });
    bindLicDemo(form.parentElement);
    const pre = new URLSearchParams(window.location.search).get("licence");
    if (pre) { input.value = pre; run(pre); }
  }

  /* =====================================================================
     FINES
     ===================================================================== */
  function initFines() {
    const form = qs("#fineLookup");
    if (!form) return;
    const input = qs("#fineInput");
    const out = qs("#fineResult");
    let lastQuery = "";

    function fineDetail(f) {
      let badge = statusBadge(f.status);
      if (f.status !== "paid" && f.paymentPlan) badge = statusBadge("planned");
      const actions = [];
      if (f.status !== "paid") {
        actions.push('<button type="button" class="btn btn-primary btn-lg" data-fine-pay="' + esc(f.id) + '">Pay ' + S.money(f.amount) + '</button>');
        if (!f.paymentPlan) actions.push('<button type="button" class="btn btn-outline" data-fine-plan="' + esc(f.id) + '">Set up a payment plan</button>');
        if (!f.nomination) actions.push('<button type="button" class="btn btn-ghost" data-fine-nom="' + esc(f.id) + '">Nominate another driver</button>');
      } else {
        actions.push('<a class="btn btn-outline" href="help.html">Request a review</a>');
      }

      let extraBox = "";
      if (f.status !== "paid" && f.paymentPlan) {
        extraBox += notice("info", '<strong>Payment plan active.</strong> ' + f.plan.instalments + ' monthly instalments of ' + esc(S.money(f.plan.perInstalment)) + '. Reference <strong>' + esc(f.plan.reference) + '</strong>. First instalment is due ' + esc(S.fmtDate(S.addMonths(S.todayISO(), 1))) + '. Pay online at any time to close the plan early.');
      }
      if (f.nomination) {
        extraBox += '<div style="margin-top:12px">' + notice("info", '<strong>Driver nominated.</strong> ' + esc(f.nomination.name) + ' (licence ' + esc(f.nomination.licence) + ') was nominated on ' + esc(S.fmtDate(f.nomination.date)) + '. We will contact them about this notice.') + '</div>';
      }
      if (f.status === "paid") {
        extraBox = notice("success", '<strong>Paid on ' + esc(S.fmtDate(f.paidDate)) + '.</strong> Receipt <strong>' + esc(f.receipt) + '</strong>. No further action is needed.');
      }
      if (f.status === "overdue" && !f.paymentPlan) {
        extraBox += '<div style="margin-top:12px">' + notice("warn", '<strong>This fine is overdue.</strong> Pay now or set up a payment plan to avoid extra enforcement costs.') + '</div>';
      }

      return '<div class="fine-card">' +
        '<div class="fine-head"><span class="fine-id">' + esc(f.id) + '</span><div class="row" style="gap:8px">' + badge + '</div></div>' +
        '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:16px">' +
        '<div style="flex:1;min-width:220px"><h3 style="margin-bottom:4px">' + esc(f.offence) + '</h3>' +
        '<p class="muted small" style="margin:0">Issued ' + esc(S.fmtDate(f.date)) + ' at ' + esc(f.time) + ' · ' + esc(f.location) + '</p></div>' +
        '<div style="text-align:right"><div class="fine-amount">' + esc(S.money(f.amount)) + '</div><div class="small muted">' + (f.status === "paid" ? "Paid" : "Due " + esc(S.fmtDate(f.due))) + '</div></div></div>' +
        '<div class="divider"></div>' +
        extraBox +
        (extraBox ? '<div class="mt-2"></div>' : "") +
        '<dl class="kv">' +
        '<dt>Fine number</dt><dd>' + esc(f.id) + '</dd>' +
        '<dt>Vehicle registration</dt><dd>' + esc(f.rego) + '</dd>' +
        '<dt>Offence code</dt><dd>' + esc(f.code) + '</dd>' +
        '<dt>Date and time</dt><dd>' + esc(S.fmtDate(f.date) + ", " + f.time) + '</dd>' +
        '<dt>Location</dt><dd>' + esc(f.location) + '</dd>' +
        '<dt>Demerit points</dt><dd>' + (f.demerit ? f.demerit + " point" + (f.demerit === 1 ? "" : "s") : "None") + '</dd>' +
        '<dt>Issuing officer</dt><dd>' + esc(f.officer) + '</dd>' +
        '</dl>' +
        '<div class="fine-actions" id="fineActions">' + actions.join("") + '</div>' +
        '<div id="fineExtra" class="mt-2"></div>' +
        '</div>';
    }

    function attachActions(box) {
      qsa("[data-fine-pay]", box).forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.finePay;
          const card = btn.closest(".fine-card");
          const amount = Number(String(qs(".fine-amount", card).textContent).replace(/[^0-9.]/g, ""));
          const offence = qs("h3", card).textContent;
          window.Wick.checkout({
            title: "Pay infringement notice",
            subtitle: "Fine " + id,
            summary: [["Fine number", id], ["Offence", offence], ["Date due", S.fmtDate(S.todayISO())]],
            amount: amount,
            total: "Amount payable",
            onPaid: async method => {
              const res = await S.payFine(id, method);
              return { receipt: res.receipt, message: "Fine " + id + " is paid in full. Thank you." };
            },
            onClose: res => {
              if (res && res.receipt) window.Wick.toast("Fine " + id + " paid", "success");
              render();
            }
          });
        });
      });
      qsa("[data-fine-plan]", box).forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.finePlan;
          const card = btn.closest(".fine-card");
          const amount = Number(String(qs(".fine-amount", card).textContent).replace(/[^0-9.]/g, ""));
          const extra = qs("#fineExtra", card);
          extra.innerHTML = '<div class="card-soft">' +
            '<h3 style="margin-bottom:6px">Set up a payment plan</h3>' +
            '<p class="small muted" style="margin-bottom:12px">Spread ' + esc(S.money(amount)) + ' over monthly instalments. No interest or fees apply.</p>' +
            '<div class="lookup-row"><div class="field"><label for="planCount">Number of monthly instalments</label>' +
            '<select class="input" id="planCount">' + [2, 3, 4].map(n => '<option value="' + n + '"' + (n === 3 ? ' selected' : '') + '>' + n + ' instalments — ' + esc(S.money(Math.ceil((amount / n) * 100) / 100)) + ' per month</option>').join('') + '</select></div>' +
            '<button type="button" class="btn btn-primary" id="confirmPlan">Request plan</button></div>' +
            '<p class="small muted" style="margin:10px 0 0">The first instalment is due one month from today. Late instalments may cancel the plan.</p></div>';
          qs("#confirmPlan", extra).addEventListener("click", async () => {
            const n = Number(qs("#planCount", extra).value);
            const btnPlan = qs("#confirmPlan", extra);
            btnPlan.disabled = true; btnPlan.textContent = "Saving…";
            try {
              const res = await S.requestPlan(id, n);
              window.Wick.toast("Payment plan set up — " + (res.fine.plan ? res.fine.plan.reference : ""), "success");
              render();
            } catch (err) {
              btnPlan.disabled = false; btnPlan.textContent = "Request plan";
              extra.insertAdjacentHTML("beforeend", '<div class="mt-2">' + notice("error", esc(err.message)) + '</div>');
            }
          });
          extra.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      });
      qsa("[data-fine-nom]", box).forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.fineNom;
          const card = btn.closest(".fine-card");
          const extra = qs("#fineExtra", card);
          extra.innerHTML = '<div class="card-soft">' +
            '<h3 style="margin-bottom:6px">Nominate another driver</h3>' +
            '<p class="small muted" style="margin-bottom:12px">If someone else was driving the vehicle at the time of the offence, tell us who. The fine will be sent to them for review.</p>' +
            '<form id="nomForm"><div class="form-row"><div class="field"><label for="nomName">Driver\'s full name <span class="req">*</span></label><input class="input" id="nomName" required></div>' +
            '<div class="field"><label for="nomLic">Driver\'s licence number <span class="req">*</span></label><input class="input" id="nomLic" placeholder="GW-000-000" required></div></div>' +
            '<div class="field"><label for="nomReason">Why were they driving? (optional)</label><input class="input" id="nomReason" placeholder="e.g. I lent them my car"></div>' +
            '<div class="row"><button type="submit" class="btn btn-primary">Submit nomination</button><button type="button" class="btn btn-ghost" id="cancelNom">Cancel</button></div></form></div>';
          qs("#cancelNom", extra).addEventListener("click", () => { extra.innerHTML = ""; });
          qs("#nomForm", extra).addEventListener("submit", async e => {
            e.preventDefault();
            const formEl = qs("#nomForm", extra);
            const name = qs("#nomName", extra).value.trim();
            const lic = qs("#nomLic", extra).value.trim();
            const reason = qs("#nomReason", extra).value.trim();
            if (!name || !lic) { window.Wick.toast("Enter the driver's name and licence number", "error"); return; }
            const submitBtn = qs('button[type="submit"]', formEl);
            submitBtn.disabled = true; submitBtn.textContent = "Submitting…";
            try {
              await S.nominateDriver(id, { name: name, licence: lic, reason: reason });
              window.Wick.toast("Nomination submitted", "success");
              render();
            } catch (err) {
              submitBtn.disabled = false; submitBtn.textContent = "Submit nomination";
              formEl.insertAdjacentHTML("beforebegin", notice("error", esc(err.message)));
            }
          });
          extra.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      });
    }

    function showFines(list, heading) {
      out.innerHTML = '<h3 style="margin-bottom:12px">' + esc(heading) + '</h3>' +
        '<div class="stack">' + list.map(f => fineDetail(f)).join("") + '</div>';
      attachActions(out);
    }

    async function run(raw) {
      lastQuery = raw;
      out.innerHTML = '<p class="muted small">Searching fines…</p>';
      let list;
      try { list = await S.searchFines(raw); } catch (err) { formError(out, err); return; }
      if (!list.length) {
        out.innerHTML = notice("warn", '<strong>No fine found for “' + esc(raw) + '”.</strong><p>Check the fine number at the top of your infringement notice, or search with the vehicle registration number. Try <button type="button" class="demo-link" data-fine="GW-84210">GW-84210</button> or rego <button type="button" class="demo-link" data-fine="GWX 482">GWX 482</button>.</p>');
        bindFineDemo();
        return;
      }
      const byId = list.length === 1 && list[0].id === S.normalizeFine(raw);
      showFines(list, byId ? "Fine " + list[0].id : list.length + " fine" + (list.length === 1 ? "" : "s") + " for " + list[0].rego);
      qs(".fine-card", out).scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function bindFineDemo() {
      qsa(".demo-link[data-fine]", out).forEach(btn => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = "1";
        btn.addEventListener("click", () => { input.value = btn.dataset.fine; if (form.requestSubmit) form.requestSubmit(); });
      });
    }

    function render() {
      const val = lastQuery || input.value.trim();
      if (val) run(val);
    }

    form.addEventListener("submit", e => {
      e.preventDefault();
      const raw = input.value.trim();
      if (!raw) { out.innerHTML = notice("warn", "Enter a fine number or vehicle registration number."); return; }
      run(raw);
    });
    bindFineDemo();
    qsa(".demo-chip[data-fine]", document).forEach(btn => btn.addEventListener("click", () => { input.value = btn.dataset.fine; if (form.requestSubmit) form.requestSubmit(); }));

    const pre = new URLSearchParams(window.location.search).get("fine");
    if (pre) { input.value = pre; run(pre); }
  }

  /* =====================================================================
     HELP — contact form
     ===================================================================== */
  function initHelp() {
    const f = qs("#contactForm");
    if (!f) return;
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const name = qs("#cName").value.trim();
      const email = qs("#cEmail").value.trim();
      const topic = qs("#cTopic").value;
      const msg = qs("#cMsg").value.trim();
      if (!name || !email || !msg) { window.Wick.toast("Fill in your name, email and message", "error"); return; }
      const btn = qs('button[type="submit"]', f);
      btn.disabled = true; btn.textContent = "Sending…";
      try {
        const res = await S.sendMessage({ name: name, email: email, topic: topic, message: msg });
        qs("#contactResult").innerHTML = notice("success", '<strong>Thanks, ' + esc(name) + '. Your message has been sent.</strong><p>Our team replies within 2 business days. Your reference is <strong>' + esc(res.reference) + '</strong>.</p>');
        f.reset();
        window.Wick.toast("Message sent — reference " + res.reference, "success");
      } catch (err) {
        qs("#contactResult").innerHTML = notice("error", esc(err.message));
      } finally {
        btn.disabled = false; btn.textContent = "Send message";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    if (page === "home") initHome();
    const start = () => {
      if (page === "registrations") initRegistrations();
      if (page === "licences") initLicences();
      if (page === "fines") initFines();
      if (page === "help") initHelp();
    };
    if (window.Wick && window.Wick.ready) window.Wick.ready.then(start);
    else start();
  });

  window.WickUI = { statusBadge: statusBadge, notice: notice };
})();
