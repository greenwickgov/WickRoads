/* WickRoads API client — talks to the WickRoads server (Turso-backed). */
(function () {
  async function request(method, path, body) {
    const opts = { method: method, headers: {}, credentials: "same-origin" };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      const err = new Error("Cannot reach the WickRoads server. Check your connection and try again.");
      err.status = 0;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      let msg = data && data.error;
      if (!msg) {
        if (res.status === 405 || res.status === 404 || res.status === 501) {
          msg = "The WickRoads server did not answer this request. Open the portal through the WickRoads Node server (npm start), not from static file hosting.";
        } else {
          msg = "Something went wrong (" + res.status + "). Try again.";
        }
      }
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function money(n, decimals) {
    const d = decimals === undefined ? 2 : decimals;
    return "G$" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    const p = String(iso).slice(0, 10).split("-");
    if (p.length !== 3) return iso;
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1] + " " + p[0];
  }
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function addMonths(iso, months) {
    const p = String(iso).slice(0, 10).split("-").map(Number);
    const d = new Date(p[0], p[1] - 1, p[2]);
    const day = d.getDate();
    d.setMonth(d.getMonth() + Number(months));
    if (d.getDate() < day) d.setDate(0);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function fullMonthsBetween(fromISO, toISO) {
    const a = fromISO.split("-").map(Number), b = toISO.split("-").map(Number);
    let m = (b[0] - a[0]) * 12 + (b[1] - a[1]);
    if (b[2] < a[2]) m -= 1;
    return Math.max(0, m);
  }
  function normalizeRego(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function normalizeFine(s) {
    let t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = t.match(/^GW(\d{5})$/);
    return m ? "GW-" + m[1] : t;
  }
  function normalizeLicence(s) {
    const t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = t.match(/^GW(\d{3})(\d{3})$/);
    return m ? "GW-" + m[1] + "-" + m[2] : t;
  }

  window.WickStore = {
    request: request,

    /* accounts */
    me: function () { return request("GET", "/api/me"); },
    login: function (identifier, password) { return request("POST", "/api/auth/login", { identifier: identifier, password: password }); },
    register: function (data) { return request("POST", "/api/auth/register", data); },
    logout: function () { return request("POST", "/api/auth/logout"); },
    updateProfile: function (patch) { return request("PATCH", "/api/me", patch); },
    linkVehicle: function (rego) { return request("POST", "/api/me/vehicles", { rego: rego }); },

    /* registrations */
    findVehicle: async function (rego) {
      try { const r = await request("GET", "/api/registrations/" + encodeURIComponent(rego)); return r.vehicle; }
      catch (e) { if (e.status === 404) return null; throw e; }
    },
    submitNewRegistration: function (data) { return request("POST", "/api/registrations/new", data); },
    submitTransfer: function (data) { return request("POST", "/api/registrations/transfer", data); },
    submitCancel: function (data) { return request("POST", "/api/registrations/cancel", data); },
    renewVehicle: function (rego, months, method) { return request("POST", "/api/registrations/renew", { rego: rego, months: months, method: method }); },

    /* licences */
    findLicence: async function (no) {
      try { const r = await request("GET", "/api/licences/" + encodeURIComponent(no)); return r.licence; }
      catch (e) { if (e.status === 404) return null; throw e; }
    },
    renewLicence: function (licence, years, method) { return request("POST", "/api/licences/renew", { licence: licence, years: years, method: method }); },
    replaceLicence: function (licence, method) { return request("POST", "/api/licences/replace", { licence: licence, method: method }); },

    /* fines */
    searchFines: async function (q) {
      try { const r = await request("GET", "/api/fines?q=" + encodeURIComponent(q)); return r.fines; }
      catch (e) { if (e.status === 404) return []; throw e; }
    },
    payFine: function (id, method) { return request("POST", "/api/fines/" + encodeURIComponent(id) + "/pay", { method: method }); },
    requestPlan: function (id, instalments) { return request("POST", "/api/fines/" + encodeURIComponent(id) + "/plan", { instalments: instalments }); },
    nominateDriver: function (id, data) { return request("POST", "/api/fines/" + encodeURIComponent(id) + "/nominate", data); },

    /* contact */
    sendMessage: function (data) { return request("POST", "/api/contact", data); },

    /* staff (admin) */
    adminMe: function () { return request("GET", "/api/admin/me"); },
    adminLogin: function (email, password) { return request("POST", "/api/admin/login", { email: email, password: password }); },
    adminLogout: function () { return request("POST", "/api/admin/logout"); },
    adminFines: function () { return request("GET", "/api/admin/fines"); },
    issueFine: function (data) { return request("POST", "/api/admin/fines", data); },

    /* helpers */
    money: money, fmtDate: fmtDate, todayISO: todayISO, addMonths: addMonths, fullMonthsBetween: fullMonthsBetween,
    normalizeRego: normalizeRego, normalizeFine: normalizeFine, normalizeLicence: normalizeLicence
  };
})();
