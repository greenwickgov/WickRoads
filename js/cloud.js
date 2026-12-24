/* WickRoads browser API — talks to the Turso database directly, so the portal works on
   static hosting (such as GitHub Pages) with no Node server.

   The database address and key below are visible to anyone who opens this file. This is
   the "no server" mode the portal owner chose. Keep a backup of the database in Turso.

   Session tokens are kept in localStorage: "wr_session" for the public account and
   "wr_admin" for the staff page. */
(function () {
  "use strict";

  /* ---------- config (filled from wickroads/.env) ---------- */
  var CLOUD = {
    url: "libsql://wickroads-wickroads.aws-ap-southeast-2.turso.io",
    token: "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTgwODc4NzMsImlkIjoiMDFhMmE2NjMtMmYwMS03OTE4LTk4NzEtZmRkNjNkMGYzZWM1Iiwia2lkIjoiY2Q2dVpuVDhTSG12clVMWDBTWTAyaGxWNkVkN05Zd3R1SmtHalBwWnowayIsInJpZCI6IjM0MTJhYTI5LWZiYzItNGU4Mi1hNWE0LTE5NjYwNTI0NGU5ZSJ9.P7TN9-lxVKqUtV3ioBc6jnz50JCewzMcGYa1pxFW7SzcqJ7AQN96LGHO_VzQCaagR5LQOB2M3WebxA3MsgkbCw"
  };

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  var HF = window.WickCloudDebug || (window.WickCloudDebug = {});

  /* ---------- Turso HTTP pipeline client ---------- */
  function httpBase() {
    var url = String(CLOUD.url || "");
    if (!url) throw new Error("Database address is missing in js/cloud.js.");
    return url.replace(/^libsql:/, "https:").replace(/\/$/, "");
  }
  function enc(v) {
    if (v === null || v === undefined) return { type: "null" };
    if (typeof v === "number") {
      if (Number.isInteger(v)) return { type: "integer", value: String(v) };
      return { type: "float", value: v };
    }
    if (typeof v === "boolean") return { type: "integer", value: v ? "1" : "0" };
    return { type: "text", value: String(v) };
  }
  function dec(cell) {
    if (!cell || cell.type === "null") return null;
    if (cell.type === "integer" || cell.type === "float") return Number(cell.value);
    return cell.value;
  }
  function stmt(sql, args) {
    return { type: "execute", stmt: { sql: sql, args: (args || []).map(enc), want_rows: true } };
  }
  async function pipeline(requests) {
    var res = await realFetch(httpBase() + "/v2/pipeline", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + CLOUD.token },
      body: JSON.stringify({ requests: requests.concat([{ type: "close" }]) })
    });
    var text = await res.text();
    if (!res.ok) throw new Error("The database refused the request (" + res.status + "). Check the key in js/cloud.js.");
    var data;
    try { data = JSON.parse(text); } catch (e) { throw new Error("The database returned an invalid answer."); }
    if (data.error) throw new Error("Database error: " + (data.error.message || JSON.stringify(data.error)));
    var out = [];
    for (var i = 0; i < requests.length; i++) {
      var r = (data.results || [])[i];
      if (!r) { out.push(null); continue; }
      if (r.type === "error") throw new Error("SQL error: " + ((r.error && r.error.message) || JSON.stringify(r.error)));
      if (r.type === "ok") {
        var resp = r.response || {};
        if (resp.type === "execute") {
          var result = resp.result || {};
          var cols = (result.cols || []).map(function (c) { return c.name; });
          var rows = (result.rows || []).map(function (row) { return row.map(dec); });
          out.push({ cols: cols, rows: rows, rowsAffected: result.rows_written || 0 });
        } else out.push(resp);
      } else out.push(r);
    }
    return out;
  }
  async function query(sql, args) { var r = await pipeline([stmt(sql, args || [])]); return r[0] || { cols: [], rows: [] }; }
  async function all(sql, args) {
    var r = await query(sql, args || []);
    return r.rows.map(function (row) { var o = {}; r.cols.forEach(function (c, i) { o[c] = row[i]; }); return o; });
  }
  async function one(sql, args) { var rows = await all(sql, args || []); return rows[0] || null; }
  async function run(sql, args) { var r = await query(sql, args || []); return r.rowsAffected || 0; }
  var db = { query: query, all: all, one: one, run: run };

  /* ---------- browser helpers ---------- */
  function bytesToHex(b) { return Array.from(b).map(function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
  function hexToBytes(h) {
    var a = new Uint8Array(h.length / 2);
    for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16);
    return a;
  }
  function randomHex(nBytes) { var b = new Uint8Array(nBytes); crypto.getRandomValues(b); return bytesToHex(b); }

  var PBKDF2_ITER = 150000;
  async function pbkdf2Hex(password, saltBytes, iterations) {
    var encText = new TextEncoder();
    var key = await crypto.subtle.importKey("raw", encText.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
    var bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations: iterations, hash: "SHA-256" }, key, 256);
    return bytesToHex(new Uint8Array(bits));
  }
  async function hashPassword(password) {
    var salt = new Uint8Array(16); crypto.getRandomValues(salt);
    var hash = await pbkdf2Hex(password, salt, PBKDF2_ITER);
    return "pbkdf2$" + PBKDF2_ITER + "$" + bytesToHex(salt) + "$" + hash;
  }
  async function verifyPassword(password, stored) {
    var parts = String(stored || "").split("$");
    if (parts[0] !== "pbkdf2" || parts.length !== 4) return false;
    var iters = Number(parts[1]);
    if (!(iters > 0)) return false;
    var got = await pbkdf2Hex(password, hexToBytes(parts[2]), iters);
    var a = got, b = parts[3];
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* private mode */ } }

  /* ---------- shared logic (same rules as server.js) ---------- */
  var SESSION_DAYS = 30;
  var FEES = {
    "Private car": { "3": 86, "6": 142, "12": 268 },
    "Motorcycle": { "3": 48, "6": 80, "12": 148 },
    "Commercial utility": { "3": 128, "6": 220, "12": 412 }
  };
  var TRANSFER_FEE = 34.5;
  var LICENCE_RENEW = { "5": 210, "10": 360 };
  var REPLACE_FEE = 38;
  var REGO_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

  var round2 = function (n) { return Math.round(Number(n) * 100) / 100; };
  function todayISO(d) {
    var t = d || new Date();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  }
  function addMonths(iso, months) {
    var p = String(iso).slice(0, 10).split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    var day = d.getDate();
    d.setMonth(d.getMonth() + Number(months));
    if (d.getDate() < day) d.setDate(0);
    return todayISO(d);
  }
  function fullMonthsBetween(fromISO, toISO) {
    var a = fromISO.split("-").map(Number), b = toISO.split("-").map(Number);
    var m = (b[0] - a[0]) * 12 + (b[1] - a[1]);
    if (b[2] < a[2]) m -= 1;
    return Math.max(0, m);
  }
  function normalizeRego(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function normalizeFine(s) {
    var t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    var m = t.match(/^GW(\d{5})$/);
    return m ? "GW-" + m[1] : t;
  }
  function normalizeLicence(s) {
    var t = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    var m = t.match(/^GW(\d{3})(\d{3})$/);
    return m ? "GW-" + m[1] + "-" + m[2] : t;
  }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); }
  function isInt(v, min, max) { var n = Number(v); return Number.isInteger(n) && n >= min && n <= max; }

  function newRef(prefix) {
    var year = todayISO().slice(0, 4);
    return prefix + "-" + year + "-" + String(Math.floor(10000 + Math.random() * 89999));
  }
  async function uniqueReceipt() {
    for (var i = 0; i < 5; i++) {
      var r = newRef("WR");
      var hit = await db.one("SELECT receipt FROM payments WHERE receipt = ?", [r]);
      if (!hit) return r;
    }
    return newRef("WR");
  }
  async function uniqueRego() {
    for (var i = 0; i < 20; i++) {
      var letter = REGO_LETTERS[Math.floor(Math.random() * REGO_LETTERS.length)];
      var num = String(Math.floor(100 + Math.random() * 899));
      var rego = "GW" + letter + " " + num;
      var key = normalizeRego(rego);
      var hit = await db.one("SELECT rego FROM vehicles WHERE rego_key = ?", [key]);
      if (!hit) return { rego: rego, key: key };
    }
    throw new Error("Could not allocate a registration number");
  }
  async function uniqueFineId() {
    for (var i = 0; i < 30; i++) {
      var id = "GW-" + String(Math.floor(10000 + Math.random() * 89999));
      var hit = await db.one("SELECT id FROM fines WHERE id = ?", [id]);
      if (!hit) return id;
    }
    throw new Error("Could not allocate a fine number");
  }

  function userOut(u) {
    return {
      id: u.id, firstName: u.first_name, lastName: u.last_name,
      name: (u.first_name + " " + u.last_name).trim(), username: u.username, email: u.email,
      phone: u.phone || "", dob: u.dob || "", address: u.address || "", licence: u.licence_no || ""
    };
  }
  function vehicleOut(v) {
    return {
      rego: v.rego, key: v.rego_key, make: v.make, model: v.model, variant: v.variant || "",
      year: v.year, colour: v.colour || "", type: v.type, status: v.status, expiry: v.expiry,
      owner: v.owner_name, vin: v.vin || "", engineNo: v.engine_no || "", odometer: v.odometer
    };
  }
  function licenceOut(l) {
    var classes = [];
    try { classes = JSON.parse(l.classes || "[]"); } catch (e) { classes = []; }
    return {
      licence: l.licence_no, card: l.card_no || "", name: l.name, status: l.status, expiry: l.expiry,
      classes: classes, demerit: l.demerit || 0, since: l.licensed_since || ""
    };
  }
  function fineOut(f) {
    var o = {
      id: f.id, rego: f.rego, code: f.code, offence: f.offence, date: f.date, time: f.time || "",
      location: f.location, amount: f.amount, due: f.due, demerit: f.demerit || 0, officer: f.officer || "",
      status: f.status
    };
    if (f.status !== "paid" && f.due && f.due < todayISO()) o.status = "overdue";
    if (f.status === "paid") { o.paidDate = f.paid_date; o.receipt = f.receipt; }
    if (f.status !== "paid" && f.plan_ref) {
      o.paymentPlan = true;
      o.plan = { instalments: f.plan_instalments, perInstalment: f.plan_per, reference: f.plan_ref, date: f.plan_date };
    }
    if (f.nom_at) o.nomination = { name: f.nom_name, licence: f.nom_licence, reason: f.nom_reason, date: f.nom_at };
    return o;
  }
  function paymentOut(p) {
    return { receipt: p.receipt, date: p.date, desc: p.description, amount: p.amount, method: p.method, status: p.status };
  }

  /* ---------- session helpers (localStorage tokens) ---------- */
  async function getUser() {
    var token = lsGet("wr_session");
    if (!token) return null;
    return await db.one(
      "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at >= ?",
      [token, todayISO()]
    );
  }
  async function getAdmin() {
    var token = lsGet("wr_admin");
    if (!token) return null;
    return await db.one(
      "SELECT a.* FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token = ? AND s.expires_at >= ?",
      [token, todayISO()]
    );
  }
  async function createSession(userId) {
    var token = randomHex(24), now = todayISO(), exp = todayISO(new Date(Date.now() + SESSION_DAYS * 86400000));
    await db.run("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)", [token, userId, now, exp]);
    lsSet("wr_session", token);
  }
  async function createAdminSession(adminId) {
    var token = randomHex(24), now = todayISO(), exp = todayISO(new Date(Date.now() + SESSION_DAYS * 86400000));
    await db.run("INSERT INTO admin_sessions (token, admin_id, created_at, expires_at) VALUES (?,?,?,?)", [token, adminId, now, exp]);
    lsSet("wr_admin", token);
  }

  async function addNotification(userId, text) {
    if (!userId) return;
    await db.run("INSERT INTO notifications (user_id, text, created_at) VALUES (?,?,?)", [userId, text, todayISO()]);
  }
  async function addPayment(opts) {
    var receipt = await uniqueReceipt();
    await db.run(
      "INSERT INTO payments (receipt, user_id, date, description, amount, method, status, ref_type, ref_id) VALUES (?,?,?,?,?,?,?,?,?)",
      [receipt, opts.userId || null, todayISO(), opts.desc, round2(opts.amount), opts.method || "", "Paid", opts.refType || "", opts.refId || ""]
    );
    return receipt;
  }
  async function addApplication(type, rego, userId, payload) {
    var ref = newRef("APP");
    for (var i = 0; i < 5; i++) {
      var hit = await db.one("SELECT reference FROM applications WHERE reference = ?", [ref]);
      if (!hit) break;
      ref = newRef("APP");
    }
    await db.run(
      "INSERT INTO applications (reference, type, status, rego, user_id, payload, created_at) VALUES (?,?,?,?,?,?,?)",
      [ref, type, "Submitted", rego || "", userId || null, JSON.stringify(payload || {}), todayISO()]
    );
    return ref;
  }
  async function mePayload(user) {
    var vehicles = (await db.all("SELECT * FROM vehicles WHERE owner_user_id = ? ORDER BY expiry ASC", [user.id])).map(vehicleOut);
    var licence = user.licence_no ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [user.licence_no]) : null;
    var keys = vehicles.map(function (v) { return v.key; });
    var fines = [];
    if (keys.length) {
      var marks = keys.map(function () { return "?"; }).join(",");
      fines = (await db.all("SELECT * FROM fines WHERE rego_key IN (" + marks + ") ORDER BY date DESC", keys)).map(fineOut);
    }
    var payments = (await db.all("SELECT * FROM payments WHERE user_id = ? ORDER BY date DESC, receipt DESC LIMIT 100", [user.id])).map(paymentOut);
    var notifications = (await db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20", [user.id]))
      .map(function (n) { return { text: n.text, date: n.created_at }; });
    return { user: userOut(user), vehicles: vehicles, licence: licence ? licenceOut(licence) : null, fines: fines, payments: payments, notifications: notifications };
  }

  /* ---------- API ---------- */
  function ok(body, status) { return { status: status || 200, body: body }; }
  function bad(status, message) { return { status: status, body: { error: message } }; }

  async function handleApi(method, pathname, searchParams, body) {
    var seg = pathname.split("/").filter(Boolean);

    /* ---- health ---- */
    if (method === "GET" && pathname === "/api/health") {
      var r0 = await db.one("SELECT COUNT(*) AS users FROM users");
      return ok({ ok: true, database: "turso", users: r0 ? r0.users : 0 });
    }

    /* ---- auth ---- */
    if (method === "POST" && pathname === "/api/auth/register") {
      var firstName = String(body.firstName || "").trim();
      var lastName = String(body.lastName || "").trim();
      var username = String(body.username || "").trim().toLowerCase();
      var email = String(body.email || "").trim().toLowerCase();
      var password = String(body.password || "");
      if (!firstName || !lastName) return bad(400, "Enter your first and last name.");
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return bad(400, "Username must be 3 to 20 characters: letters, numbers or underscore.");
      if (!validEmail(email)) return bad(400, "Enter a valid email address.");
      if (password.length < 8) return bad(400, "Your password must be at least 8 characters.");
      var dupe = await db.one("SELECT id FROM users WHERE lower(username) = ? OR lower(email) = ?", [username, email]);
      if (dupe) return bad(409, "An account with that username or email already exists. Try signing in.");
      var now = todayISO();
      var pwHash = await hashPassword(password);
      await db.run(
        "INSERT INTO users (first_name, last_name, username, email, password_hash, phone, dob, address, licence_no, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [firstName, lastName, username, email, pwHash, String(body.phone || "").trim(), String(body.dob || "").trim(), String(body.address || "").trim(), "", now]
      );
      var user = await db.one("SELECT * FROM users WHERE lower(username) = ?", [username]);
      var fullName = (firstName + " " + lastName).toLowerCase();
      if (body.licence) {
        var lic0 = await db.one("SELECT * FROM licences WHERE licence_no = ?", [normalizeLicence(body.licence)]);
        if (lic0 && String(lic0.name).toLowerCase() === fullName) {
          await db.run("UPDATE users SET licence_no = ? WHERE id = ?", [lic0.licence_no, user.id]);
        }
      }
      if (body.rego) {
        var key0 = normalizeRego(body.rego);
        var veh0 = key0 ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key0]) : null;
        if (veh0 && String(veh0.owner_name).toLowerCase() === fullName && (veh0.owner_user_id === null || veh0.owner_user_id === user.id)) {
          await db.run("UPDATE vehicles SET owner_user_id = ? WHERE rego_key = ?", [user.id, key0]);
        }
      }
      await createSession(user.id);
      var fresh0 = await db.one("SELECT * FROM users WHERE id = ?", [user.id]);
      return ok(await mePayload(fresh0), 201);
    }

    if (method === "POST" && pathname === "/api/auth/login") {
      var id0 = String(body.identifier || "").trim().toLowerCase();
      var pass0 = String(body.password || "");
      if (!id0 || !pass0) return bad(400, "Enter your username or email and your password.");
      var u0 = await db.one("SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?", [id0, id0]);
      if (!u0 || !(await verifyPassword(pass0, u0.password_hash))) return bad(401, "That username, email and password do not match a WickRoads account.");
      await createSession(u0.id);
      return ok(await mePayload(u0));
    }

    if (method === "POST" && pathname === "/api/auth/logout") {
      var t0 = lsGet("wr_session");
      if (t0) await db.run("DELETE FROM sessions WHERE token = ?", [t0]);
      lsSet("wr_session", "");
      return ok({ ok: true });
    }

    /* ---- account ---- */
    var user = await getUser();

    if (method === "GET" && pathname === "/api/me") {
      if (!user) return ok({ user: null });
      return ok(await mePayload(user));
    }

    if (method === "PATCH" && pathname === "/api/me") {
      if (!user) return bad(401, "Sign in first.");
      var fn = String(body.firstName !== undefined ? body.firstName : user.first_name).trim();
      var ln = String(body.lastName !== undefined ? body.lastName : user.last_name).trim();
      if (!fn || !ln) return bad(400, "Your name cannot be empty.");
      var fullLow = (fn + " " + ln).toLowerCase();
      var licenceNo = user.licence_no || "";
      if (body.licence !== undefined) {
        var wanted = normalizeLicence(body.licence);
        if (!wanted) licenceNo = "";
        else {
          var lic1 = await db.one("SELECT * FROM licences WHERE licence_no = ?", [wanted]);
          if (!lic1) return bad(400, "No Greenwick licence found for that number.");
          if (String(lic1.name).toLowerCase() !== fullLow) return bad(400, "The licence " + lic1.licence_no + " belongs to " + lic1.name + ". Enter your own licence number.");
          licenceNo = lic1.licence_no;
        }
      }
      await db.run(
        "UPDATE users SET first_name = ?, last_name = ?, phone = ?, address = ?, licence_no = ? WHERE id = ?",
        [fn, ln, String(body.phone !== undefined ? body.phone : (user.phone || "")).trim(), String(body.address !== undefined ? body.address : (user.address || "")).trim(), licenceNo, user.id]
      );
      var fresh1 = await db.one("SELECT * FROM users WHERE id = ?", [user.id]);
      return ok(await mePayload(fresh1));
    }

    if (method === "POST" && pathname === "/api/me/vehicles") {
      if (!user) return bad(401, "Sign in first.");
      var key1 = normalizeRego(body.rego);
      if (!key1) return bad(400, "Enter a registration number.");
      var veh1 = await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key1]);
      if (!veh1) return bad(404, "No Greenwick registration found for that number.");
      var fullLow2 = (user.first_name + " " + user.last_name).toLowerCase();
      if (String(veh1.owner_name).toLowerCase() !== fullLow2) {
        return bad(403, "This vehicle is registered to " + veh1.owner_name + ", not you. Only the registered owner can link it.");
      }
      if (veh1.owner_user_id && veh1.owner_user_id !== user.id) return bad(409, "This vehicle is already linked to another account.");
      await db.run("UPDATE vehicles SET owner_user_id = ? WHERE rego_key = ?", [user.id, key1]);
      return ok(await mePayload(user));
    }

    /* ---- registrations ---- */
    if (method === "GET" && seg[0] === "api" && seg[1] === "registrations" && seg.length === 3) {
      var key2 = normalizeRego(decodeURIComponent(seg[2]));
      var v2 = key2 ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key2]) : null;
      if (!v2) return bad(404, "No registration found for that number.");
      return ok({ vehicle: vehicleOut(v2) });
    }

    if (method === "POST" && pathname === "/api/registrations/new") {
      var b = body;
      var rFn = String(b.firstName || "").trim(), rLn = String(b.lastName || "").trim();
      var rEmail = String(b.email || "").trim(), rPhone = String(b.phone || "").trim();
      var rAddr = String(b.address || "").trim();
      var vType = String(b.type || "");
      var make = String(b.make || "").trim(), model = String(b.model || "").trim(), variant = String(b.variant || "").trim();
      var colour = String(b.colour || "").trim(), vin = String(b.vin || "").trim().toUpperCase();
      var engineNo = String(b.engineNo || "").trim().toUpperCase();
      var period = String(b.period || "");
      var concession = b.concession === "seniors" ? "seniors" : "none";
      var year = Number(b.year), odometer = Number(b.odometer), purchasePrice = Number(b.purchasePrice);
      var purchaseDate = String(b.purchaseDate || "").trim();

      if (!rFn || !rLn) return bad(400, "Enter the owner's first and last name.");
      if (!validEmail(rEmail)) return bad(400, "Enter a valid email address.");
      if (!rPhone) return bad(400, "Enter a contact phone number.");
      if (!rAddr) return bad(400, "Enter the residential address.");
      if (!FEES[vType]) return bad(400, "Choose a vehicle type.");
      if (!make || !model) return bad(400, "Enter the vehicle make and model.");
      if (!isInt(year, 1900, new Date().getFullYear() + 1)) return bad(400, "Enter a valid build year.");
      if (!colour) return bad(400, "Enter the vehicle colour.");
      if (!/^[A-Z0-9]{17}$/.test(vin)) return bad(400, "The VIN must be 17 letters and numbers.");
      if (!engineNo) return bad(400, "Enter the engine number.");
      if (!isInt(odometer, 0, 5000000)) return bad(400, "Enter the odometer reading in whole kilometres.");
      if (!FEES[vType][period]) return bad(400, "Choose a registration period: 3, 6 or 12 months.");
      if (purchaseDate && purchaseDate > todayISO()) return bad(400, "The purchase date cannot be in the future.");
      if (b.declaration !== true) return bad(400, "Tick the declaration to continue.");

      var price = FEES[vType][period];
      if (concession === "seniors") price = round2(price * 0.5);
      var alloc = await uniqueRego();
      var expiry = addMonths(todayISO(), period);
      var ownerFull = rFn + " " + rLn;
      var ownerUserId = user && (user.first_name + " " + user.last_name).toLowerCase() === ownerFull.toLowerCase() ? user.id : null;
      await db.run(
        "INSERT INTO vehicles (rego, rego_key, make, model, variant, year, colour, type, status, expiry, owner_name, owner_user_id, vin, engine_no, odometer, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [alloc.rego, alloc.key, make, model, variant, year, colour, vType, "current", expiry, ownerFull, ownerUserId, vin, engineNo, odometer, todayISO()]
      );
      var receipt = await addPayment({
        userId: user ? user.id : null,
        desc: "New registration — " + alloc.rego + " (" + period + " months)",
        amount: price, method: String(b.method || "Card"), refType: "registration", refId: alloc.key
      });
      var reference = await addApplication("new_registration", alloc.rego, user ? user.id : null, {
        owner: { firstName: rFn, lastName: rLn, email: rEmail, phone: rPhone, address: rAddr },
        vehicle: { type: vType, make: make, model: model, variant: variant, year: year, colour: colour, vin: vin, engineNo: engineNo, odometer: odometer, purchasePrice: purchasePrice || 0, purchaseDate: purchaseDate },
        period: Number(period), concession: concession, expiry: expiry, amount: price, receipt: receipt
      });
      await addNotification(ownerUserId, "Vehicle " + alloc.rego + " registered until " + expiry + ". Receipt " + receipt + ".");
      return ok({
        rego: alloc.rego, expiry: expiry, amount: price, receipt: receipt, reference: reference,
        owner: ownerFull, period: Number(period), linked: !!ownerUserId
      }, 201);
    }

    if (method === "POST" && pathname === "/api/registrations/transfer") {
      var tb = body;
      var tKey = normalizeRego(tb.rego);
      var tVeh = tKey ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [tKey]) : null;
      if (!tVeh) return bad(404, "No registration found for that number.");
      if (tVeh.status === "cancelled") return bad(400, "This registration is cancelled. A cancelled vehicle must be registered again before it can be transferred.");
      var nFirst = String(tb.newFirstName || "").trim(), nLast = String(tb.newLastName || "").trim();
      var nEmail = String(tb.newEmail || "").trim(), nPhone = String(tb.newPhone || "").trim();
      var nAddress = String(tb.newAddress || "").trim();
      var nLicence = normalizeLicence(tb.newLicence || "");
      var saleDate = String(tb.saleDate || "").trim();
      var relationship = String(tb.relationship || "sale");
      var tOdo = Number(tb.odometer), salePrice = Number(tb.salePrice || 0);
      if (!nFirst || !nLast) return bad(400, "Enter the new owner's first and last name.");
      if (!validEmail(nEmail)) return bad(400, "Enter a valid email address for the new owner.");
      if (!nPhone) return bad(400, "Enter a phone number for the new owner.");
      if (!nAddress) return bad(400, "Enter the new owner's address.");
      if (!saleDate) return bad(400, "Enter the date of sale or transfer.");
      if (saleDate > todayISO()) return bad(400, "The sale date cannot be in the future.");
      if (!isInt(tOdo, 0, 5000000)) return bad(400, "Enter the odometer reading in whole kilometres.");
      if (tb.declaration !== true) return bad(400, "The seller must tick the declaration to continue.");
      var newName = nFirst + " " + nLast;
      if (newName.toLowerCase() === String(tVeh.owner_name).toLowerCase()) return bad(400, "The new owner must be a different person from the current owner.");

      var newOwnerId = null;
      var byEmail = await db.one("SELECT id FROM users WHERE lower(email) = ?", [nEmail.toLowerCase()]);
      if (byEmail) newOwnerId = byEmail.id;
      else {
        var fullLow3 = newName.toLowerCase();
        var candidates = await db.all("SELECT id, first_name, last_name, licence_no FROM users");
        var match = candidates.find(function (u) { return (u.first_name + " " + u.last_name).toLowerCase() === fullLow3; });
        if (match) newOwnerId = match.id;
      }
      var oldOwnerId = tVeh.owner_user_id;
      var oldOwnerName = tVeh.owner_name;
      await db.run("UPDATE vehicles SET owner_name = ?, owner_user_id = ? WHERE rego_key = ?", [newName, newOwnerId, tKey]);
      if (newOwnerId && nLicence) {
        var tLic = await db.one("SELECT * FROM licences WHERE licence_no = ?", [nLicence]);
        if (tLic && String(tLic.name).toLowerCase() === newName.toLowerCase()) {
          await db.run("UPDATE users SET licence_no = ? WHERE id = ? AND (licence_no IS NULL OR licence_no = '')", [tLic.licence_no, newOwnerId]);
        }
      }
      var tReceipt = await addPayment({
        userId: user ? user.id : null,
        desc: "Registration transfer — " + tVeh.rego + " to " + newName,
        amount: TRANSFER_FEE, method: String(tb.method || "Card"), refType: "transfer", refId: tKey
      });
      var tRef = await addApplication("transfer", tVeh.rego, user ? user.id : null, {
        fromOwner: oldOwnerName, toOwner: { firstName: nFirst, lastName: nLast, email: nEmail, phone: nPhone, address: nAddress, licence: nLicence },
        relationship: relationship, saleDate: saleDate, salePrice: salePrice || 0, odometer: tOdo, amount: TRANSFER_FEE, receipt: tReceipt
      });
      if (oldOwnerId) await addNotification(oldOwnerId, "Vehicle " + tVeh.rego + " has been transferred to " + newName + ". Receipt " + tReceipt + ".");
      if (newOwnerId) await addNotification(newOwnerId, "Vehicle " + tVeh.rego + " is now registered in your name. Expiry " + tVeh.expiry + ".");
      return ok({
        rego: tVeh.rego, expiry: tVeh.expiry, newOwner: newName, previousOwner: oldOwnerName,
        amount: TRANSFER_FEE, receipt: tReceipt, reference: tRef, linkedAccount: !!newOwnerId
      });
    }

    if (method === "POST" && pathname === "/api/registrations/cancel") {
      var cb = body;
      var cKey = normalizeRego(cb.rego);
      var cVeh = cKey ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [cKey]) : null;
      if (!cVeh) return bad(404, "No registration found for that number.");
      if (cVeh.status === "cancelled") return bad(400, "This registration is already cancelled.");
      var reason = String(cb.reason || "").trim();
      var cancelDate = String(cb.date || "").trim();
      var cOdo = Number(cb.odometer);
      if (!reason) return bad(400, "Choose a reason for cancelling.");
      if (!cancelDate) return bad(400, "Enter the date the vehicle came off the road.");
      if (cancelDate > todayISO()) return bad(400, "The date cannot be in the future.");
      if (!isInt(cOdo, 0, 5000000)) return bad(400, "Enter the odometer reading in whole kilometres.");
      if (cb.declaration !== true) return bad(400, "Tick the declaration to continue.");
      if (cb.surrenderPlates !== true) return bad(400, "Confirm that you will return the number plates.");

      var months = 0;
      if (cVeh.status === "current" && cVeh.expiry > todayISO()) months = Math.min(12, fullMonthsBetween(todayISO(), cVeh.expiry));
      var cFees = FEES[cVeh.type] || FEES["Private car"];
      var refund = round2((cFees["12"] / 12) * months);
      var refundDetails = refund > 0
        ? { accountName: String(cb.refundName || "").trim(), bsb: String(cb.bsb || "").trim(), accountNumber: String(cb.accountNumber || "").trim() }
        : null;
      if (refund > 0 && (!refundDetails.accountName || !/^\d{3}-?\d{3}$/.test(refundDetails.bsb) || !/^\d{6,10}$/.test(refundDetails.accountNumber))) {
        return bad(400, "Enter the refund account name, a 6-digit bank branch code and an account number to receive the refund.");
      }
      await db.run("UPDATE vehicles SET status = 'cancelled', odometer = ? WHERE rego_key = ?", [cOdo, cKey]);
      var cRef = await addApplication("cancellation", cVeh.rego, user ? user.id : null, {
        reason: reason, date: cancelDate, odometer: cOdo, surrenderPlates: true,
        unusedMonths: months, refund: refund, refundDetails: refundDetails
      });
      if (cVeh.owner_user_id) await addNotification(cVeh.owner_user_id, "Registration " + cVeh.rego + " cancelled. " + (refund > 0 ? "Refund of G$" + refund.toFixed(2) + " approved." : "No refund applies.") + " Reference " + cRef + ".");
      return ok({ rego: cVeh.rego, status: "cancelled", refund: refund, unusedMonths: months, reference: cRef });
    }

    if (method === "POST" && pathname === "/api/registrations/renew") {
      var rKey = normalizeRego(body.rego);
      var rMonths = String(body.months || "");
      var rVeh = rKey ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [rKey]) : null;
      if (!rVeh) return bad(404, "No registration found for that number.");
      if (rVeh.status === "cancelled") return bad(400, "This registration is cancelled and cannot be renewed. The vehicle must be registered again.");
      var rFees = FEES[rVeh.type] || FEES["Private car"];
      var rPrice = rFees[rMonths];
      if (!rPrice) return bad(400, "Choose a registration period: 3, 6 or 12 months.");
      var rBase = rVeh.expiry && rVeh.expiry > todayISO() ? rVeh.expiry : todayISO();
      var rExpiry = addMonths(rBase, rMonths);
      var rReceipt = await addPayment({
        userId: user ? user.id : null,
        desc: "Registration renewal — " + rVeh.rego + " (" + rMonths + " months)",
        amount: rPrice, method: String(body.method || "Card"), refType: "renewal", refId: rKey
      });
      await db.run("UPDATE vehicles SET expiry = ?, status = 'current' WHERE rego_key = ?", [rExpiry, rKey]);
      await addNotification(rVeh.owner_user_id, "Registration for " + rVeh.rego + " renewed until " + rExpiry + ". Receipt " + rReceipt + ".");
      return ok({ rego: rVeh.rego, expiry: rExpiry, amount: rPrice, months: Number(rMonths), receipt: rReceipt });
    }

    /* ---- licences ---- */
    if (method === "GET" && seg[0] === "api" && seg[1] === "licences" && seg.length === 3) {
      var lNo = normalizeLicence(decodeURIComponent(seg[2]));
      var lRow = lNo ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [lNo]) : null;
      if (!lRow) return bad(404, "No licence found for that number.");
      return ok({ licence: licenceOut(lRow) });
    }

    if (method === "POST" && pathname === "/api/licences/renew") {
      var yNo = normalizeLicence(body.licence);
      var years = String(body.years || "");
      var lyRow = yNo ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [yNo]) : null;
      if (!lyRow) return bad(404, "No licence found for that number.");
      var lPrice = LICENCE_RENEW[years];
      if (!lPrice) return bad(400, "Choose a renewal period of 5 or 10 years.");
      var lBase = lyRow.expiry && lyRow.expiry > todayISO() ? lyRow.expiry : todayISO();
      var lExpiry = addMonths(lBase, Number(years) * 12);
      var lCard = "CW " + String(Math.floor(1000 + Math.random() * 8999));
      var lReceipt = await addPayment({
        userId: user ? user.id : null, desc: "Driver licence renewal — " + lyRow.licence_no + " (" + years + " years)",
        amount: lPrice, method: String(body.method || "Card"), refType: "licence", refId: lyRow.licence_no
      });
      await db.run("UPDATE licences SET expiry = ?, status = 'current', card_no = ? WHERE licence_no = ?", [lExpiry, lCard, lyRow.licence_no]);
      var lOwner = await db.one("SELECT id FROM users WHERE licence_no = ?", [lyRow.licence_no]);
      if (lOwner) await addNotification(lOwner.id, "Driver licence " + lyRow.licence_no + " renewed until " + lExpiry + ". Receipt " + lReceipt + ".");
      return ok({ licence: lyRow.licence_no, expiry: lExpiry, amount: lPrice, card: lCard, receipt: lReceipt });
    }

    if (method === "POST" && pathname === "/api/licences/replace") {
      var pNo = normalizeLicence(body.licence);
      var lpRow = pNo ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [pNo]) : null;
      if (!lpRow) return bad(404, "No licence found for that number.");
      var pCard = "CW " + String(Math.floor(1000 + Math.random() * 8999));
      var pReceipt = await addPayment({
        userId: user ? user.id : null, desc: "Replacement driver licence — " + lpRow.licence_no,
        amount: REPLACE_FEE, method: String(body.method || "Card"), refType: "licence", refId: lpRow.licence_no
      });
      await db.run("UPDATE licences SET card_no = ? WHERE licence_no = ?", [pCard, lpRow.licence_no]);
      var pOwner = await db.one("SELECT id FROM users WHERE licence_no = ?", [lpRow.licence_no]);
      if (pOwner) await addNotification(pOwner.id, "Replacement licence card ordered for " + lpRow.licence_no + ". New card number " + pCard + ".");
      return ok({ licence: lpRow.licence_no, amount: REPLACE_FEE, card: pCard, receipt: pReceipt });
    }

    /* ---- fines ---- */
    if (method === "GET" && pathname === "/api/fines") {
      var raw = String(searchParams.get("q") || "").trim();
      if (!raw) return bad(400, "Enter a fine number or vehicle registration number.");
      var fineId = normalizeFine(raw);
      var byFine = await db.one("SELECT * FROM fines WHERE id = ?", [fineId]);
      if (byFine) return ok({ fines: [fineOut(byFine)] });
      var fKey = normalizeRego(raw);
      var fRows = fKey ? await db.all("SELECT * FROM fines WHERE rego_key = ? ORDER BY date DESC", [fKey]) : [];
      if (!fRows.length) return bad(404, "No fine found for that number.");
      return ok({ fines: fRows.map(fineOut) });
    }

    var finePay = pathname.match(/^\/api\/fines\/([^/]+)\/pay$/);
    if (method === "POST" && finePay) {
      var fpId = normalizeFine(decodeURIComponent(finePay[1]));
      var fpRow = await db.one("SELECT * FROM fines WHERE id = ?", [fpId]);
      if (!fpRow) return bad(404, "Fine not found.");
      if (fpRow.status === "paid") return ok({ fine: fineOut(fpRow), receipt: fpRow.receipt, already: true });
      var fpReceipt = await addPayment({
        userId: user ? user.id : null, desc: "Fine " + fpRow.id + " — " + fpRow.offence,
        amount: fpRow.amount, method: String(body.method || "Card"), refType: "fine", refId: fpRow.id
      });
      await db.run("UPDATE fines SET status = 'paid', paid_date = ?, paid_amount = ?, receipt = ?, plan_instalments = NULL, plan_per = NULL, plan_ref = NULL WHERE id = ?", [todayISO(), fpRow.amount, fpReceipt, fpRow.id]);
      var fpVeh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [fpRow.rego_key]);
      if (fpVeh && fpVeh.owner_user_id) await addNotification(fpVeh.owner_user_id, "Payment received for fine " + fpRow.id + " (G$" + Number(fpRow.amount).toFixed(2) + "). Receipt " + fpReceipt + ".");
      var fpFresh = await db.one("SELECT * FROM fines WHERE id = ?", [fpId]);
      return ok({ fine: fineOut(fpFresh), receipt: fpReceipt });
    }

    var finePlan = pathname.match(/^\/api\/fines\/([^/]+)\/plan$/);
    if (method === "POST" && finePlan) {
      var plId = normalizeFine(decodeURIComponent(finePlan[1]));
      var plRow = await db.one("SELECT * FROM fines WHERE id = ?", [plId]);
      if (!plRow) return bad(404, "Fine not found.");
      if (plRow.status === "paid") return bad(400, "This fine is already paid.");
      var nInst = Number(body.instalments);
      if ([2, 3, 4].indexOf(nInst) === -1) return bad(400, "Choose 2, 3 or 4 monthly instalments.");
      var per = round2(Math.ceil((plRow.amount / nInst) * 100) / 100);
      var plRef = newRef("PLAN");
      await db.run("UPDATE fines SET plan_instalments = ?, plan_per = ?, plan_ref = ?, plan_date = ? WHERE id = ?", [nInst, per, plRef, todayISO(), plId]);
      var plVeh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [plRow.rego_key]);
      if (plVeh && plVeh.owner_user_id) await addNotification(plVeh.owner_user_id, "Payment plan requested for fine " + plRow.id + ". Reference " + plRef + ".");
      var plFresh = await db.one("SELECT * FROM fines WHERE id = ?", [plId]);
      return ok({ fine: fineOut(plFresh) });
    }

    var fineNom = pathname.match(/^\/api\/fines\/([^/]+)\/nominate$/);
    if (method === "POST" && fineNom) {
      var nmId = normalizeFine(decodeURIComponent(fineNom[1]));
      var nmRow = await db.one("SELECT * FROM fines WHERE id = ?", [nmId]);
      if (!nmRow) return bad(404, "Fine not found.");
      if (nmRow.status === "paid") return bad(400, "This fine is already paid and cannot be nominated.");
      var nmName = String(body.name || "").trim();
      var nmLic = normalizeLicence(body.licence || "");
      var nmReason = String(body.reason || "").trim();
      if (!nmName || !nmLic) return bad(400, "Enter the nominated driver's full name and licence number.");
      var nmRef = newRef("NOM");
      await db.run("UPDATE fines SET nom_name = ?, nom_licence = ?, nom_reason = ?, nom_at = ? WHERE id = ?", [nmName, nmLic, nmReason, todayISO(), nmId]);
      var nmRef2 = await addApplication("nomination", nmRow.rego, user ? user.id : null, { fine: nmRow.id, name: nmName, licence: nmLic, reason: nmReason });
      var nmVeh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [nmRow.rego_key]);
      if (nmVeh && nmVeh.owner_user_id) await addNotification(nmVeh.owner_user_id, "Nomination received for fine " + nmRow.id + ". Reference " + nmRef + ".");
      return ok({ fine: fineOut(await db.one("SELECT * FROM fines WHERE id = ?", [nmId])), reference: nmRef2 });
    }

    /* ---- contact ---- */
    if (method === "POST" && pathname === "/api/contact") {
      var cName = String(body.name || "").trim(), cEmail = String(body.email || "").trim();
      var cTopic = String(body.topic || "General").trim(), cMsg = String(body.message || "").trim();
      if (!cName || !cEmail || !cMsg) return bad(400, "Fill in your name, email and message.");
      if (!validEmail(cEmail)) return bad(400, "Enter a valid email address.");
      var msgRef = newRef("MSG");
      await db.run("INSERT INTO messages (reference, name, email, topic, message, created_at) VALUES (?,?,?,?,?,?)", [msgRef, cName, cEmail, cTopic, cMsg, todayISO()]);
      return ok({ reference: msgRef }, 201);
    }

    /* ---- staff (admin) ---- */
    if (method === "POST" && pathname === "/api/admin/login") {
      var aEmail = String(body.email || "").trim().toLowerCase();
      var aPass = String(body.password || "");
      if (!aEmail || !aPass) return bad(400, "Enter your staff email and password.");
      var admin = await db.one("SELECT * FROM admins WHERE lower(email) = ?", [aEmail]);
      if (!admin || !(await verifyPassword(aPass, admin.password_hash))) return bad(401, "That staff email and password do not match a WickRoads staff account.");
      await createAdminSession(admin.id);
      return ok({ admin: { email: admin.email } });
    }

    if (method === "POST" && pathname === "/api/admin/logout") {
      var at = lsGet("wr_admin");
      if (at) await db.run("DELETE FROM admin_sessions WHERE token = ?", [at]);
      lsSet("wr_admin", "");
      return ok({ ok: true });
    }

    if (method === "GET" && pathname === "/api/admin/me") {
      var meAdmin = await getAdmin();
      return ok({ admin: meAdmin ? { email: meAdmin.email } : null });
    }

    if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "fines") {
      var curAdmin = await getAdmin();
      if (!curAdmin) return bad(401, "Sign in with a staff account first.");

      if (method === "GET") {
        var rows = await db.all("SELECT * FROM fines ORDER BY date DESC, id DESC LIMIT 100");
        return ok({ fines: rows.map(fineOut) });
      }

      if (method === "POST") {
        var fb = body;
        var fRegoKey = normalizeRego(fb.rego);
        var fVeh = fRegoKey ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [fRegoKey]) : null;
        if (!fVeh) return bad(404, "No Greenwick registration found for that number. Register the vehicle before you issue a fine.");
        var offence = String(fb.offence || "").trim();
        var code = String(fb.code || "").trim().toUpperCase();
        var location = String(fb.location || "").trim();
        var officer = String(fb.officer || "").trim();
        var fDate = String(fb.date || "").trim();
        var fTime = String(fb.time || "").trim();
        var fDue = String(fb.due || "").trim();
        var fAmount = round2(Number(fb.amount));
        var fDemerit = Number(fb.demerit || 0);
        if (!offence) return bad(400, "Describe the offence.");
        if (offence.length > 200) return bad(400, "Keep the offence description under 200 characters.");
        if (code.length > 12) return bad(400, "The offence code is too long.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fDate) || fDate > todayISO()) return bad(400, "Enter the date of the offence (today or earlier).");
        if (fTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(fTime)) return bad(400, "Enter the time as HH:MM (24 hour).");
        if (!(fAmount > 0) || fAmount > 100000) return bad(400, "Enter the fine amount in Greenwick dollars (greater than 0).");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fDue) || fDue < fDate) return bad(400, "Enter a due date on or after the offence date.");
        if (!isInt(fDemerit, 0, 20)) return bad(400, "Enter demerit points from 0 to 20.");
        var newFineId = await uniqueFineId();
        await db.run(
          "INSERT INTO fines (id, rego, rego_key, code, offence, date, time, location, amount, due, demerit, officer, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
          [newFineId, fVeh.rego, fRegoKey, code, offence, fDate, fTime, location, fAmount, fDue, fDemerit, officer, "unpaid"]
        );
        if (fVeh.owner_user_id) {
          await addNotification(fVeh.owner_user_id, "New infringement notice " + newFineId + " for " + fVeh.rego + ": " + offence + ". Amount G$" + fAmount.toFixed(2) + ", due " + fDue + ".");
        }
        var fFresh = await db.one("SELECT * FROM fines WHERE id = ?", [newFineId]);
        return ok({ fine: fineOut(fFresh), ownerNotified: !!fVeh.owner_user_id }, 201);
      }
    }

    return bad(404, "Unknown API endpoint.");
  }

  /* ---------- intercept /api/* calls from the page ---------- */
  function toResponse(r) {
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var u;
    try { u = new URL(url, location.href); } catch (e) { return realFetch(input, init); }
    if (u.origin === location.origin && (u.pathname === "/api" || u.pathname.indexOf("/api/") === 0)) {
      var method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      var body = {};
      if (init && init.body) { try { body = JSON.parse(init.body); } catch (e) { body = {}; } }
      var pathname = u.pathname.replace(/\/+$/, "") || "/";
      return handleApi(method, pathname, u.searchParams, body)
        .then(toResponse)
        .catch(function (err) {
          return toResponse(bad(500, (err && err.message) || "Something went wrong. Try again."));
        });
    }
    return realFetch(input, init);
  };

  /* exposed for seed/setup tools */
  HF.hashPassword = hashPassword;
  HF.verifyPassword = verifyPassword;
  HF.db = db;
})();
