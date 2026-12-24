/* WickRoads server — serves the portal and its API, backed by Turso (libSQL).
   Run: node server.js  (reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from the environment or .env) */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { loadEnv } = require("./server/env");
loadEnv();
const db = require("./server/turso");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8127);
const SESSION_DAYS = 30;

const FEES = {
  "Private car": { "3": 86, "6": 142, "12": 268 },
  "Motorcycle": { "3": 48, "6": 80, "12": 148 },
  "Commercial utility": { "3": 128, "6": 220, "12": 412 }
};
const TRANSFER_FEE = 34.5;
const LICENCE_RENEW = { "5": 210, "10": 360 };
const REPLACE_FEE = 38;
const REGO_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/* ------------- helpers ------------- */
const round2 = n => Math.round(Number(n) * 100) / 100;
const esc = s => String(s === undefined || s === null ? "" : s);

function todayISO(d) {
  const t = d || new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}
function addMonths(iso, months) {
  const p = String(iso).slice(0, 10).split("-").map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  const day = d.getDate();
  d.setMonth(d.getMonth() + Number(months));
  if (d.getDate() < day) d.setDate(0);
  return todayISO(d);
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
function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "")); }
function isInt(v, min, max) { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max; }

function newRef(prefix) {
  const year = todayISO().slice(0, 4);
  return prefix + "-" + year + "-" + String(Math.floor(10000 + Math.random() * 89999));
}
async function uniqueReceipt() {
  for (let i = 0; i < 5; i++) {
    const r = newRef("WR");
    const hit = await db.one("SELECT receipt FROM payments WHERE receipt = ?", [r]);
    if (!hit) return r;
  }
  return newRef("WR");
}
async function uniqueRego() {
  for (let i = 0; i < 20; i++) {
    const letter = REGO_LETTERS[Math.floor(Math.random() * REGO_LETTERS.length)];
    const num = String(Math.floor(100 + Math.random() * 899));
    const rego = "GW" + letter + " " + num;
    const key = normalizeRego(rego);
    const hit = await db.one("SELECT rego FROM vehicles WHERE rego_key = ?", [key]);
    if (!hit) return { rego: rego, key: key };
  }
  throw new Error("Could not allocate a registration number");
}

/* Password hashes: "pbkdf2$<iterations>$<salt hex>$<hash hex>" (WebCrypto-compatible, used by js/cloud.js too).
   Old "<salt hex>:<scrypt hash hex>" hashes are still accepted for verification. */
const PBKDF2_ITER = 150000;
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITER, 32, "sha256");
  return "pbkdf2$" + PBKDF2_ITER + "$" + salt.toString("hex") + "$" + hash.toString("hex");
}
function verifyPassword(password, stored) {
  const s = String(stored || "");
  if (s.indexOf("pbkdf2$") === 0) {
    const p = s.split("$");
    if (p.length !== 4) return false;
    const iters = Number(p[1]);
    if (!(iters > 0)) return false;
    const a = crypto.pbkdf2Sync(password, Buffer.from(p[2], "hex"), iters, 32, "sha256");
    const b = Buffer.from(p[3], "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const parts = s.split(":");
  if (parts.length !== 2) return false;
  const a = crypto.scryptSync(password, parts[0], 32);
  const b = Buffer.from(parts[1], "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------- serialisers ------------- */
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
  let classes = [];
  try { classes = JSON.parse(l.classes || "[]"); } catch (e) { classes = []; }
  return {
    licence: l.licence_no, card: l.card_no || "", name: l.name, status: l.status, expiry: l.expiry,
    classes: classes, demerit: l.demerit || 0, since: l.licensed_since || ""
  };
}
function fineOut(f) {
  const o = {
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

/* ------------- HTTP helpers ------------- */
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}
function fail(res, code, message) { json(res, code, { error: message }); }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", c => {
      size += c.length;
      if (size > 200000) { reject(new Error("Request is too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (e) { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

function parseCookies(header) {
  const out = {};
  String(header || "").split(";").forEach(part => {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

async function getUser(req) {
  const token = parseCookies(req.headers.cookie || "").wr_session;
  if (!token) return null;
  return await db.one(
    "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at >= ?",
    [token, todayISO()]
  );
}

/* Staff (admin) session helpers — separate cookie wr_admin, separate table. */
async function getAdmin(req) {
  const token = parseCookies(req.headers.cookie || "").wr_admin;
  if (!token) return null;
  return await db.one(
    "SELECT a.* FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token = ? AND s.expires_at >= ?",
    [token, todayISO()]
  );
}
async function createAdminSession(res, adminId) {
  const token = crypto.randomBytes(24).toString("hex");
  const now = todayISO();
  const exp = todayISO(new Date(Date.now() + SESSION_DAYS * 86400000));
  await db.run("INSERT INTO admin_sessions (token, admin_id, created_at, expires_at) VALUES (?,?,?,?)", [token, adminId, now, exp]);
  res.setHeader("Set-Cookie", "wr_admin=" + token + "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + (SESSION_DAYS * 86400));
  return token;
}
async function uniqueFineId() {
  for (let i = 0; i < 30; i++) {
    const id = "GW-" + String(Math.floor(10000 + Math.random() * 89999));
    const hit = await db.one("SELECT id FROM fines WHERE id = ?", [id]);
    if (!hit) return id;
  }
  throw new Error("Could not allocate a fine number");
}

function sessionCookie(token, maxAgeSeconds) {
  return "wr_session=" + token + "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" + maxAgeSeconds;
}

async function createSession(res, userId) {
  const token = crypto.randomBytes(24).toString("hex");
  const now = todayISO();
  const exp = todayISO(new Date(Date.now() + SESSION_DAYS * 86400000));
  await db.run("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)", [token, userId, now, exp]);
  res.setHeader("Set-Cookie", sessionCookie(token, SESSION_DAYS * 86400));
  return token;
}

async function addNotification(userId, text) {
  if (!userId) return;
  await db.run("INSERT INTO notifications (user_id, text, created_at) VALUES (?,?,?)", [userId, text, todayISO()]);
}

async function addPayment(opts) {
  const receipt = await uniqueReceipt();
  await db.run(
    "INSERT INTO payments (receipt, user_id, date, description, amount, method, status, ref_type, ref_id) VALUES (?,?,?,?,?,?,?,?,?)",
    [receipt, opts.userId || null, todayISO(), opts.desc, round2(opts.amount), opts.method || "", "Paid", opts.refType || "", opts.refId || ""]
  );
  return receipt;
}

async function addApplication(type, rego, userId, payload) {
  let ref = newRef("APP");
  for (let i = 0; i < 5; i++) {
    const hit = await db.one("SELECT reference FROM applications WHERE reference = ?", [ref]);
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
  const vehicles = (await db.all("SELECT * FROM vehicles WHERE owner_user_id = ? ORDER BY expiry ASC", [user.id])).map(vehicleOut);
  const licence = user.licence_no ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [user.licence_no]) : null;
  const keys = vehicles.map(v => v.key);
  let fines = [];
  if (keys.length) {
    const marks = keys.map(() => "?").join(",");
    fines = (await db.all("SELECT * FROM fines WHERE rego_key IN (" + marks + ") ORDER BY date DESC", keys)).map(fineOut);
  }
  const payments = (await db.all("SELECT * FROM payments WHERE user_id = ? ORDER BY date DESC, receipt DESC LIMIT 100", [user.id])).map(paymentOut);
  const notifications = (await db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20", [user.id]))
    .map(n => ({ text: n.text, date: n.created_at }));
  return { user: userOut(user), vehicles: vehicles, licence: licence ? licenceOut(licence) : null, fines: fines, payments: payments, notifications: notifications };
}

/* =========================================================================
   API
   ========================================================================= */
async function handleApi(req, res, url) {
  const method = req.method.toUpperCase();
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const seg = pathname.split("/").filter(Boolean); // e.g. ["api","fines","GW-84210","pay"]
  const body = ["POST", "PATCH", "PUT"].includes(method) ? await readBody(req).catch(e => ({ __error: e.message })) : {};
  if (body && body.__error) return fail(res, 400, body.__error);

  /* ---- health ---- */
  if (method === "GET" && pathname === "/api/health") {
    const r = await db.one("SELECT COUNT(*) AS users FROM users");
    return json(res, 200, { ok: true, database: "turso", users: r ? r.users : 0 });
  }

  /* ---- auth ---- */
  if (method === "POST" && pathname === "/api/auth/register") {
    const firstName = String(body.firstName || "").trim();
    const lastName = String(body.lastName || "").trim();
    const username = String(body.username || "").trim().toLowerCase();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!firstName || !lastName) return fail(res, 400, "Enter your first and last name.");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail(res, 400, "Username must be 3 to 20 characters: letters, numbers or underscore.");
    if (!validEmail(email)) return fail(res, 400, "Enter a valid email address.");
    if (password.length < 8) return fail(res, 400, "Your password must be at least 8 characters.");
    const dupe = await db.one("SELECT id FROM users WHERE lower(username) = ? OR lower(email) = ?", [username, email]);
    if (dupe) return fail(res, 409, "An account with that username or email already exists. Try signing in.");
    const now = todayISO();
    await db.run(
      "INSERT INTO users (first_name, last_name, username, email, password_hash, phone, dob, address, licence_no, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      [firstName, lastName, username, email, hashPassword(password), String(body.phone || "").trim(), String(body.dob || "").trim(), String(body.address || "").trim(), "", now]
    );
    const user = await db.one("SELECT * FROM users WHERE lower(username) = ?", [username]);
    const fullName = (firstName + " " + lastName).toLowerCase();
    // link a licence when name and number match
    if (body.licence) {
      const lic = await db.one("SELECT * FROM licences WHERE licence_no = ?", [normalizeLicence(body.licence)]);
      if (lic && String(lic.name).toLowerCase() === fullName) {
        await db.run("UPDATE users SET licence_no = ? WHERE id = ?", [lic.licence_no, user.id]);
      }
    }
    // link a vehicle when the owner name matches
    if (body.rego) {
      const key = normalizeRego(body.rego);
      const veh = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
      if (veh && String(veh.owner_name).toLowerCase() === fullName && (veh.owner_user_id === null || veh.owner_user_id === user.id)) {
        await db.run("UPDATE vehicles SET owner_user_id = ? WHERE rego_key = ?", [user.id, key]);
      }
    }
    await createSession(res, user.id);
    const fresh = await db.one("SELECT * FROM users WHERE id = ?", [user.id]);
    return json(res, 201, await mePayload(fresh));
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    const id = String(body.identifier || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!id || !password) return fail(res, 400, "Enter your username or email and your password.");
    const user = await db.one("SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?", [id, id]);
    if (!user || !verifyPassword(password, user.password_hash)) return fail(res, 401, "That username, email and password do not match a WickRoads account.");
    await createSession(res, user.id);
    return json(res, 200, await mePayload(user));
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    const token = parseCookies(req.headers.cookie || "").wr_session;
    if (token) await db.run("DELETE FROM sessions WHERE token = ?", [token]);
    res.setHeader("Set-Cookie", "wr_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
    return json(res, 200, { ok: true });
  }

  /* ---- account ---- */
  const user = await getUser(req);

  if (method === "GET" && pathname === "/api/me") {
    if (!user) return json(res, 200, { user: null });
    return json(res, 200, await mePayload(user));
  }

  if (method === "PATCH" && pathname === "/api/me") {
    if (!user) return fail(res, 401, "Sign in first.");
    const firstName = String(body.firstName !== undefined ? body.firstName : user.first_name).trim();
    const lastName = String(body.lastName !== undefined ? body.lastName : user.last_name).trim();
    if (!firstName || !lastName) return fail(res, 400, "Your name cannot be empty.");
    const fullName = (firstName + " " + lastName).toLowerCase();
    let licenceNo = user.licence_no || "";
    if (body.licence !== undefined) {
      const wanted = normalizeLicence(body.licence);
      if (!wanted) licenceNo = "";
      else {
        const lic = await db.one("SELECT * FROM licences WHERE licence_no = ?", [wanted]);
        if (!lic) return fail(res, 400, "No Greenwick licence found for that number.");
        if (String(lic.name).toLowerCase() !== fullName) return fail(res, 400, "The licence " + lic.licence_no + " belongs to " + lic.name + ". Enter your own licence number.");
        licenceNo = lic.licence_no;
      }
    }
    await db.run(
      "UPDATE users SET first_name = ?, last_name = ?, phone = ?, address = ?, licence_no = ? WHERE id = ?",
      [firstName, lastName, String(body.phone !== undefined ? body.phone : (user.phone || "")).trim(), String(body.address !== undefined ? body.address : (user.address || "")).trim(), licenceNo, user.id]
    );
    const fresh = await db.one("SELECT * FROM users WHERE id = ?", [user.id]);
    return json(res, 200, await mePayload(fresh));
  }

  if (method === "POST" && pathname === "/api/me/vehicles") {
    if (!user) return fail(res, 401, "Sign in first.");
    const key = normalizeRego(body.rego);
    if (!key) return fail(res, 400, "Enter a registration number.");
    const veh = await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]);
    if (!veh) return fail(res, 404, "No Greenwick registration found for that number.");
    const fullName = (user.first_name + " " + user.last_name).toLowerCase();
    if (String(veh.owner_name).toLowerCase() !== fullName) {
      return fail(res, 403, "This vehicle is registered to " + veh.owner_name + ", not you. Only the registered owner can link it.");
    }
    if (veh.owner_user_id && veh.owner_user_id !== user.id) return fail(res, 409, "This vehicle is already linked to another account.");
    await db.run("UPDATE vehicles SET owner_user_id = ? WHERE rego_key = ?", [user.id, key]);
    return json(res, 200, await mePayload(user));
  }

  /* ---- registrations ---- */
  if (method === "GET" && seg[0] === "api" && seg[1] === "registrations" && seg.length === 3) {
    const key = normalizeRego(decodeURIComponent(seg[2]));
    const v = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
    if (!v) return fail(res, 404, "No registration found for that number.");
    return json(res, 200, { vehicle: vehicleOut(v) });
  }

  if (method === "POST" && pathname === "/api/registrations/new") {
    const b = body;
    const firstName = String(b.firstName || "").trim(), lastName = String(b.lastName || "").trim();
    const email = String(b.email || "").trim(), phone = String(b.phone || "").trim();
    const address = String(b.address || "").trim();
    const type = String(b.type || "");
    const make = String(b.make || "").trim(), model = String(b.model || "").trim(), variant = String(b.variant || "").trim();
    const colour = String(b.colour || "").trim(), vin = String(b.vin || "").trim().toUpperCase();
    const engineNo = String(b.engineNo || "").trim().toUpperCase();
    const period = String(b.period || "");
    const concession = b.concession === "seniors" ? "seniors" : "none";
    const year = Number(b.year), odometer = Number(b.odometer), purchasePrice = Number(b.purchasePrice);
    const purchaseDate = String(b.purchaseDate || "").trim();

    if (!firstName || !lastName) return fail(res, 400, "Enter the owner's first and last name.");
    if (!validEmail(email)) return fail(res, 400, "Enter a valid email address.");
    if (!phone) return fail(res, 400, "Enter a contact phone number.");
    if (!address) return fail(res, 400, "Enter the residential address.");
    if (!FEES[type]) return fail(res, 400, "Choose a vehicle type.");
    if (!make || !model) return fail(res, 400, "Enter the vehicle make and model.");
    if (!isInt(year, 1900, new Date().getFullYear() + 1)) return fail(res, 400, "Enter a valid build year.");
    if (!colour) return fail(res, 400, "Enter the vehicle colour.");
    if (!/^[A-Z0-9]{17}$/.test(vin)) return fail(res, 400, "The VIN must be 17 letters and numbers.");
    if (!engineNo) return fail(res, 400, "Enter the engine number.");
    if (!isInt(odometer, 0, 5000000)) return fail(res, 400, "Enter the odometer reading in whole kilometres.");
    if (!FEES[type][period]) return fail(res, 400, "Choose a registration period: 3, 6 or 12 months.");
    if (purchaseDate && purchaseDate > todayISO()) return fail(res, 400, "The purchase date cannot be in the future.");
    if (b.declaration !== true) return fail(res, 400, "Tick the declaration to continue.");

    let price = FEES[type][period];
    if (concession === "seniors") price = round2(price * 0.5);
    const { rego, key } = await uniqueRego();
    const expiry = addMonths(todayISO(), period);
    const fullName = firstName + " " + lastName;
    const ownerUserId = user && (user.first_name + " " + user.last_name).toLowerCase() === fullName.toLowerCase() ? user.id : null;
    await db.run(
      "INSERT INTO vehicles (rego, rego_key, make, model, variant, year, colour, type, status, expiry, owner_name, owner_user_id, vin, engine_no, odometer, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [rego, key, make, model, variant, year, colour, type, "current", expiry, fullName, ownerUserId, vin, engineNo, odometer, todayISO()]
    );
    const receipt = await addPayment({
      userId: user ? user.id : null,
      desc: "New registration — " + rego + " (" + period + " months)",
      amount: price, method: String(b.method || "Card"), refType: "registration", refId: key
    });
    const reference = await addApplication("new_registration", rego, user ? user.id : null, {
      owner: { firstName: firstName, lastName: lastName, email: email, phone: phone, address: address },
      vehicle: { type: type, make: make, model: model, variant: variant, year: year, colour: colour, vin: vin, engineNo: engineNo, odometer: odometer, purchasePrice: purchasePrice || 0, purchaseDate: purchaseDate },
      period: Number(period), concession: concession, expiry: expiry, amount: price, receipt: receipt
    });
    await addNotification(ownerUserId, "Vehicle " + rego + " registered until " + expiry + ". Receipt " + receipt + ".");
    return json(res, 201, {
      rego: rego, expiry: expiry, amount: price, receipt: receipt, reference: reference,
      owner: fullName, period: Number(period), linked: !!ownerUserId
    });
  }

  if (method === "POST" && pathname === "/api/registrations/transfer") {
    const b = body;
    const key = normalizeRego(b.rego);
    const veh = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
    if (!veh) return fail(res, 404, "No registration found for that number.");
    if (veh.status === "cancelled") return fail(res, 400, "This registration is cancelled. A cancelled vehicle must be registered again before it can be transferred.");
    const nFirst = String(b.newFirstName || "").trim(), nLast = String(b.newLastName || "").trim();
    const nEmail = String(b.newEmail || "").trim(), nPhone = String(b.newPhone || "").trim();
    const nAddress = String(b.newAddress || "").trim();
    const nLicence = normalizeLicence(b.newLicence || "");
    const saleDate = String(b.saleDate || "").trim();
    const relationship = String(b.relationship || "sale");
    const odometer = Number(b.odometer), salePrice = Number(b.salePrice || 0);
    if (!nFirst || !nLast) return fail(res, 400, "Enter the new owner's first and last name.");
    if (!validEmail(nEmail)) return fail(res, 400, "Enter a valid email address for the new owner.");
    if (!nPhone) return fail(res, 400, "Enter a phone number for the new owner.");
    if (!nAddress) return fail(res, 400, "Enter the new owner's address.");
    if (!saleDate) return fail(res, 400, "Enter the date of sale or transfer.");
    if (saleDate > todayISO()) return fail(res, 400, "The sale date cannot be in the future.");
    if (!isInt(odometer, 0, 5000000)) return fail(res, 400, "Enter the odometer reading in whole kilometres.");
    if (b.declaration !== true) return fail(res, 400, "The seller must tick the declaration to continue.");
    const newName = nFirst + " " + nLast;
    if (newName.toLowerCase() === String(veh.owner_name).toLowerCase()) return fail(res, 400, "The new owner must be a different person from the current owner.");

    // find the new owner's WickRoads account, if any
    let newOwnerId = null;
    const byEmail = await db.one("SELECT id FROM users WHERE lower(email) = ?", [nEmail.toLowerCase()]);
    if (byEmail) newOwnerId = byEmail.id;
    else {
      const fullLow = newName.toLowerCase();
      const candidates = await db.all("SELECT id, first_name, last_name, licence_no FROM users");
      const match = candidates.find(u => (u.first_name + " " + u.last_name).toLowerCase() === fullLow);
      if (match) newOwnerId = match.id;
    }
    const oldOwnerId = veh.owner_user_id;
    const oldOwnerName = veh.owner_name;
    await db.run("UPDATE vehicles SET owner_name = ?, owner_user_id = ? WHERE rego_key = ?", [newName, newOwnerId, key]);
    if (newOwnerId && nLicence) {
      const lic = await db.one("SELECT * FROM licences WHERE licence_no = ?", [nLicence]);
      if (lic && String(lic.name).toLowerCase() === newName.toLowerCase()) {
        await db.run("UPDATE users SET licence_no = ? WHERE id = ? AND (licence_no IS NULL OR licence_no = '')", [lic.licence_no, newOwnerId]);
      }
    }
    const receipt = await addPayment({
      userId: user ? user.id : null,
      desc: "Registration transfer — " + veh.rego + " to " + newName,
      amount: TRANSFER_FEE, method: String(b.method || "Card"), refType: "transfer", refId: key
    });
    const reference = await addApplication("transfer", veh.rego, user ? user.id : null, {
      fromOwner: oldOwnerName, toOwner: { firstName: nFirst, lastName: nLast, email: nEmail, phone: nPhone, address: nAddress, licence: nLicence },
      relationship: relationship, saleDate: saleDate, salePrice: salePrice || 0, odometer: odometer, amount: TRANSFER_FEE, receipt: receipt
    });
    if (oldOwnerId) await addNotification(oldOwnerId, "Vehicle " + veh.rego + " has been transferred to " + newName + ". Receipt " + receipt + ".");
    if (newOwnerId) await addNotification(newOwnerId, "Vehicle " + veh.rego + " is now registered in your name. Expiry " + veh.expiry + ".");
    return json(res, 200, {
      rego: veh.rego, expiry: veh.expiry, newOwner: newName, previousOwner: oldOwnerName,
      amount: TRANSFER_FEE, receipt: receipt, reference: reference, linkedAccount: !!newOwnerId
    });
  }

  if (method === "POST" && pathname === "/api/registrations/cancel") {
    const b = body;
    const key = normalizeRego(b.rego);
    const veh = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
    if (!veh) return fail(res, 404, "No registration found for that number.");
    if (veh.status === "cancelled") return fail(res, 400, "This registration is already cancelled.");
    const reason = String(b.reason || "").trim();
    const cancelDate = String(b.date || "").trim();
    const odometer = Number(b.odometer);
    if (!reason) return fail(res, 400, "Choose a reason for cancelling.");
    if (!cancelDate) return fail(res, 400, "Enter the date the vehicle came off the road.");
    if (cancelDate > todayISO()) return fail(res, 400, "The date cannot be in the future.");
    if (!isInt(odometer, 0, 5000000)) return fail(res, 400, "Enter the odometer reading in whole kilometres.");
    if (b.declaration !== true) return fail(res, 400, "Tick the declaration to continue.");
    if (b.surrenderPlates !== true) return fail(res, 400, "Confirm that you will return the number plates.");

    // refund of unused full months, based on the 12 month fee for the vehicle type
    let months = 0;
    if (veh.status === "current" && veh.expiry > todayISO()) months = Math.min(12, fullMonthsBetween(todayISO(), veh.expiry));
    const fees = FEES[veh.type] || FEES["Private car"];
    const refund = round2((fees["12"] / 12) * months);
    const refundDetails = refund > 0
      ? { accountName: String(b.refundName || "").trim(), bsb: String(b.bsb || "").trim(), accountNumber: String(b.accountNumber || "").trim() }
      : null;
    if (refund > 0 && (!refundDetails.accountName || !/^\d{3}-?\d{3}$/.test(refundDetails.bsb) || !/^\d{6,10}$/.test(refundDetails.accountNumber))) {
      return fail(res, 400, "Enter the refund account name, a 6-digit bank branch code and an account number to receive the refund.");
    }
    await db.run("UPDATE vehicles SET status = 'cancelled', odometer = ? WHERE rego_key = ?", [odometer, key]);
    const reference = await addApplication("cancellation", veh.rego, user ? user.id : null, {
      reason: reason, date: cancelDate, odometer: odometer, surrenderPlates: true,
      unusedMonths: months, refund: refund, refundDetails: refundDetails
    });
    if (veh.owner_user_id) await addNotification(veh.owner_user_id, "Registration " + veh.rego + " cancelled. " + (refund > 0 ? "Refund of G$" + refund.toFixed(2) + " approved." : "No refund applies.") + " Reference " + reference + ".");
    return json(res, 200, { rego: veh.rego, status: "cancelled", refund: refund, unusedMonths: months, reference: reference });
  }

  if (method === "POST" && pathname === "/api/registrations/renew") {
    const key = normalizeRego(body.rego);
    const months = String(body.months || "");
    const veh = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
    if (!veh) return fail(res, 404, "No registration found for that number.");
    if (veh.status === "cancelled") return fail(res, 400, "This registration is cancelled and cannot be renewed. The vehicle must be registered again.");
    const fees = FEES[veh.type] || FEES["Private car"];
    const price = fees[months];
    if (!price) return fail(res, 400, "Choose a registration period: 3, 6 or 12 months.");
    const base = veh.expiry && veh.expiry > todayISO() ? veh.expiry : todayISO();
    const expiry = addMonths(base, months);
    const receipt = await addPayment({
      userId: user ? user.id : null,
      desc: "Registration renewal — " + veh.rego + " (" + months + " months)",
      amount: price, method: String(body.method || "Card"), refType: "renewal", refId: key
    });
    await db.run("UPDATE vehicles SET expiry = ?, status = 'current' WHERE rego_key = ?", [expiry, key]);
    await addNotification(veh.owner_user_id, "Registration for " + veh.rego + " renewed until " + expiry + ". Receipt " + receipt + ".");
    return json(res, 200, { rego: veh.rego, expiry: expiry, amount: price, months: Number(months), receipt: receipt });
  }

  /* ---- licences ---- */
  if (method === "GET" && seg[0] === "api" && seg[1] === "licences" && seg.length === 3) {
    const no = normalizeLicence(decodeURIComponent(seg[2]));
    const l = no ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [no]) : null;
    if (!l) return fail(res, 404, "No licence found for that number.");
    return json(res, 200, { licence: licenceOut(l) });
  }

  if (method === "POST" && pathname === "/api/licences/renew") {
    const no = normalizeLicence(body.licence);
    const years = String(body.years || "");
    const l = no ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [no]) : null;
    if (!l) return fail(res, 404, "No licence found for that number.");
    const price = LICENCE_RENEW[years];
    if (!price) return fail(res, 400, "Choose a renewal period of 5 or 10 years.");
    const base = l.expiry && l.expiry > todayISO() ? l.expiry : todayISO();
    const expiry = addMonths(base, Number(years) * 12);
    const card = "CW " + String(Math.floor(1000 + Math.random() * 8999));
    const receipt = await addPayment({
      userId: user ? user.id : null, desc: "Driver licence renewal — " + l.licence_no + " (" + years + " years)",
      amount: price, method: String(body.method || "Card"), refType: "licence", refId: l.licence_no
    });
    await db.run("UPDATE licences SET expiry = ?, status = 'current', card_no = ? WHERE licence_no = ?", [expiry, card, l.licence_no]);
    const owner = await db.one("SELECT id FROM users WHERE licence_no = ?", [l.licence_no]);
    if (owner) await addNotification(owner.id, "Driver licence " + l.licence_no + " renewed until " + expiry + ". Receipt " + receipt + ".");
    return json(res, 200, { licence: l.licence_no, expiry: expiry, amount: price, card: card, receipt: receipt });
  }

  if (method === "POST" && pathname === "/api/licences/replace") {
    const no = normalizeLicence(body.licence);
    const l = no ? await db.one("SELECT * FROM licences WHERE licence_no = ?", [no]) : null;
    if (!l) return fail(res, 404, "No licence found for that number.");
    const card = "CW " + String(Math.floor(1000 + Math.random() * 8999));
    const receipt = await addPayment({
      userId: user ? user.id : null, desc: "Replacement driver licence — " + l.licence_no,
      amount: REPLACE_FEE, method: String(body.method || "Card"), refType: "licence", refId: l.licence_no
    });
    await db.run("UPDATE licences SET card_no = ? WHERE licence_no = ?", [card, l.licence_no]);
    const owner = await db.one("SELECT id FROM users WHERE licence_no = ?", [l.licence_no]);
    if (owner) await addNotification(owner.id, "Replacement licence card ordered for " + l.licence_no + ". New card number " + card + ".");
    return json(res, 200, { licence: l.licence_no, amount: REPLACE_FEE, card: card, receipt: receipt });
  }

  /* ---- fines ---- */
  if (method === "GET" && pathname === "/api/fines") {
    const raw = String(url.searchParams.get("q") || "").trim();
    if (!raw) return fail(res, 400, "Enter a fine number or vehicle registration number.");
    const fineId = normalizeFine(raw);
    const byFine = await db.one("SELECT * FROM fines WHERE id = ?", [fineId]);
    if (byFine) return json(res, 200, { fines: [fineOut(byFine)] });
    const key = normalizeRego(raw);
    const rows = key ? await db.all("SELECT * FROM fines WHERE rego_key = ? ORDER BY date DESC", [key]) : [];
    if (!rows.length) return fail(res, 404, "No fine found for that number.");
    return json(res, 200, { fines: rows.map(fineOut) });
  }

  const finePay = pathname.match(/^\/api\/fines\/([^/]+)\/pay$/);
  if (method === "POST" && finePay) {
    const id = normalizeFine(decodeURIComponent(finePay[1]));
    const f = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
    if (!f) return fail(res, 404, "Fine not found.");
    if (f.status === "paid") return json(res, 200, { fine: fineOut(f), receipt: f.receipt, already: true });
    const receipt = await addPayment({
      userId: user ? user.id : null, desc: "Fine " + f.id + " — " + f.offence,
      amount: f.amount, method: String(body.method || "Card"), refType: "fine", refId: f.id
    });
    await db.run("UPDATE fines SET status = 'paid', paid_date = ?, paid_amount = ?, receipt = ?, plan_instalments = NULL, plan_per = NULL, plan_ref = NULL WHERE id = ?", [todayISO(), f.amount, receipt, f.id]);
    // notify linked owners of the vehicle's account
    const veh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [f.rego_key]);
    if (veh && veh.owner_user_id) await addNotification(veh.owner_user_id, "Payment received for fine " + f.id + " (G$" + Number(f.amount).toFixed(2) + "). Receipt " + receipt + ".");
    const fresh = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
    return json(res, 200, { fine: fineOut(fresh), receipt: receipt });
  }

  const finePlan = pathname.match(/^\/api\/fines\/([^/]+)\/plan$/);
  if (method === "POST" && finePlan) {
    const id = normalizeFine(decodeURIComponent(finePlan[1]));
    const f = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
    if (!f) return fail(res, 404, "Fine not found.");
    if (f.status === "paid") return fail(res, 400, "This fine is already paid.");
    const n = Number(body.instalments);
    if (![2, 3, 4].includes(n)) return fail(res, 400, "Choose 2, 3 or 4 monthly instalments.");
    const per = round2(Math.ceil((f.amount / n) * 100) / 100);
    const ref = newRef("PLAN");
    await db.run("UPDATE fines SET plan_instalments = ?, plan_per = ?, plan_ref = ?, plan_date = ? WHERE id = ?", [n, per, ref, todayISO(), f.id]);
    const veh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [f.rego_key]);
    if (veh && veh.owner_user_id) await addNotification(veh.owner_user_id, "Payment plan requested for fine " + f.id + ". Reference " + ref + ".");
    const fresh = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
    return json(res, 200, { fine: fineOut(fresh) });
  }

  const fineNom = pathname.match(/^\/api\/fines\/([^/]+)\/nominate$/);
  if (method === "POST" && fineNom) {
    const id = normalizeFine(decodeURIComponent(fineNom[1]));
    const f = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
    if (!f) return fail(res, 404, "Fine not found.");
    if (f.status === "paid") return fail(res, 400, "This fine is already paid and cannot be nominated.");
    const name = String(body.name || "").trim();
    const licence = normalizeLicence(body.licence || "");
    const reason = String(body.reason || "").trim();
    if (!name || !licence) return fail(res, 400, "Enter the nominated driver's full name and licence number.");
    const ref = newRef("NOM");
    await db.run("UPDATE fines SET nom_name = ?, nom_licence = ?, nom_reason = ?, nom_at = ? WHERE id = ?", [name, licence, reason, todayISO(), f.id]);
    const reference = await addApplication("nomination", f.rego, user ? user.id : null, { fine: f.id, name: name, licence: licence, reason: reason });
    const veh = await db.one("SELECT owner_user_id FROM vehicles WHERE rego_key = ?", [f.rego_key]);
    if (veh && veh.owner_user_id) await addNotification(veh.owner_user_id, "Nomination received for fine " + f.id + ". Reference " + ref + ".");
    return json(res, 200, { fine: fineOut(await db.one("SELECT * FROM fines WHERE id = ?", [id])), reference: reference });
  }

  /* ---- contact ---- */
  if (method === "POST" && pathname === "/api/contact") {
    const name = String(body.name || "").trim(), email = String(body.email || "").trim();
    const topic = String(body.topic || "General").trim(), message = String(body.message || "").trim();
    if (!name || !email || !message) return fail(res, 400, "Fill in your name, email and message.");
    if (!validEmail(email)) return fail(res, 400, "Enter a valid email address.");
    const reference = newRef("MSG");
    await db.run("INSERT INTO messages (reference, name, email, topic, message, created_at) VALUES (?,?,?,?,?,?)", [reference, name, email, topic, message, todayISO()]);
    return json(res, 201, { reference: reference });
  }

  /* ---- staff (admin): sign in and issue fines ---- */
  if (method === "POST" && pathname === "/api/admin/login") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) return fail(res, 400, "Enter your staff email and password.");
    const admin = await db.one("SELECT * FROM admins WHERE lower(email) = ?", [email]);
    if (!admin || !verifyPassword(password, admin.password_hash)) return fail(res, 401, "That staff email and password do not match a WickRoads staff account.");
    await createAdminSession(res, admin.id);
    return json(res, 200, { admin: { email: admin.email } });
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    const token = parseCookies(req.headers.cookie || "").wr_admin;
    if (token) await db.run("DELETE FROM admin_sessions WHERE token = ?", [token]);
    res.setHeader("Set-Cookie", "wr_admin=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
    return json(res, 200, { ok: true });
  }

  if (method === "GET" && pathname === "/api/admin/me") {
    const admin = await getAdmin(req);
    return json(res, 200, { admin: admin ? { email: admin.email } : null });
  }

  if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "fines") {
    const admin = await getAdmin(req);
    if (!admin) return fail(res, 401, "Sign in with a staff account first.");

    if (method === "GET") {
      const rows = await db.all("SELECT * FROM fines ORDER BY date DESC, id DESC LIMIT 100");
      return json(res, 200, { fines: rows.map(fineOut) });
    }

    if (method === "POST") {
      const b = body;
      const key = normalizeRego(b.rego);
      const veh = key ? await db.one("SELECT * FROM vehicles WHERE rego_key = ?", [key]) : null;
      if (!veh) return fail(res, 404, "No Greenwick registration found for that number. Register the vehicle before you issue a fine.");
      const offence = String(b.offence || "").trim();
      const code = String(b.code || "").trim().toUpperCase();
      const location = String(b.location || "").trim();
      const officer = String(b.officer || "").trim();
      const date = String(b.date || "").trim();
      const time = String(b.time || "").trim();
      const due = String(b.due || "").trim();
      const amount = round2(Number(b.amount));
      const demerit = Number(b.demerit || 0);
      if (!offence) return fail(res, 400, "Describe the offence.");
      if (offence.length > 200) return fail(res, 400, "Keep the offence description under 200 characters.");
      if (code.length > 12) return fail(res, 400, "The offence code is too long.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO()) return fail(res, 400, "Enter the date of the offence (today or earlier).");
      if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail(res, 400, "Enter the time as HH:MM (24 hour).");
      if (!(amount > 0) || amount > 100000) return fail(res, 400, "Enter the fine amount in Greenwick dollars (greater than 0).");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || due < date) return fail(res, 400, "Enter a due date on or after the offence date.");
      if (!isInt(demerit, 0, 20)) return fail(res, 400, "Enter demerit points from 0 to 20.");
      const id = await uniqueFineId();
      await db.run(
        "INSERT INTO fines (id, rego, rego_key, code, offence, date, time, location, amount, due, demerit, officer, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [id, veh.rego, key, code, offence, date, time, location, amount, due, demerit, officer, "unpaid"]
      );
      if (veh.owner_user_id) {
        await addNotification(veh.owner_user_id, "New infringement notice " + id + " for " + veh.rego + ": " + offence + ". Amount G$" + amount.toFixed(2) + ", due " + due + ".");
      }
      const fresh = await db.one("SELECT * FROM fines WHERE id = ?", [id]);
      return json(res, 201, { fine: fineOut(fresh), ownerNotified: !!veh.owner_user_id });
    }
  }

  return fail(res, 404, "Unknown API endpoint.");
}

/* =========================================================================
   Static files
   ========================================================================= */
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8"
};

function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end("Method not allowed"); }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end("Bad request"); }
  if (pathname === "/") pathname = "/index.html";
  if (pathname.includes("..") || pathname.includes("\\")) { res.writeHead(400); return res.end("Bad request"); }
  // only public site files: root .html pages, /css, /js and /assets
  const allowed = /^\/[A-Za-z0-9_-]+\.html$/.test(pathname) || /^\/(css|js|assets)\/[A-Za-z0-9._/-]+$/.test(pathname);
  if (!allowed) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
  const file = path.join(ROOT, pathname);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

/* =========================================================================
   Server
   ========================================================================= */
const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, "http://" + (req.headers.host || "localhost")); }
  catch (e) { res.writeHead(400); return res.end("Bad request"); }

  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    try { await handleApi(req, res, url); }
    catch (err) {
      console.error("[api]", req.method, url.pathname, "->", err.message);
      if (!res.headersSent) fail(res, 500, "Something went wrong on the server. Try again.");
      else try { res.end(); } catch (e) { /* ignore */ }
    }
    return;
  }
  serveStatic(req, res, url);
});

const HOST = process.env.HOST || "127.0.0.1";

server.listen(PORT, HOST, () => {
  console.log("WickRoads server running at http://" + HOST + ":" + PORT);
  console.log("Database:", process.env.TURSO_DATABASE_URL ? process.env.TURSO_DATABASE_URL : "(TURSO_DATABASE_URL not set)");
});
