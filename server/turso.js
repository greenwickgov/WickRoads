/* Minimal Turso (libSQL) HTTP client — no dependencies. Uses the v2/pipeline endpoint. */
"use strict";

function env(name) {
  return process.env[name] || "";
}

function httpBase() {
  const url = env("TURSO_DATABASE_URL");
  if (!url) throw new Error("TURSO_DATABASE_URL is not set");
  return url.replace(/^libsql:/, "https:").replace(/^https:/, "https:").replace(/\/$/, "");
}

/* Encode a JavaScript value to the libSQL HTTP value object. */
function enc(v) {
  if (v === null || v === undefined) return { type: "null" };
  if (typeof v === "number") {
    if (Number.isInteger(v)) return { type: "integer", value: String(v) };
    return { type: "float", value: v };
  }
  if (typeof v === "boolean") return { type: "integer", value: v ? "1" : "0" };
  return { type: "text", value: String(v) };
}

/* Decode a libSQL HTTP value object to a JavaScript value. */
function dec(cell) {
  if (!cell || cell.type === "null") return null;
  if (cell.type === "integer") return Number(cell.value);
  if (cell.type === "float") return Number(cell.value);
  if (cell.type === "blob") return cell.value;
  return cell.value;
}

async function pipeline(requests) {
  const token = env("TURSO_AUTH_TOKEN");
  const res = await fetch(httpBase() + "/v2/pipeline", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token
    },
    body: JSON.stringify({ requests: requests.concat([{ type: "close" }]) })
  });
  const text = await res.text();
  if (!res.ok) throw new Error("Turso HTTP " + res.status + ": " + text.slice(0, 300));
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error("Turso returned invalid JSON"); }
  if (data.error) throw new Error("Turso error: " + (data.error.message || JSON.stringify(data.error)));
  const out = [];
  for (let i = 0; i < requests.length; i++) {
    const r = (data.results || [])[i];
    if (!r) { out.push(null); continue; }
    if (r.type === "error") throw new Error("SQL error: " + ((r.error && r.error.message) || JSON.stringify(r.error)));
    if (r.type === "ok") {
      const resp = r.response || {};
      if (resp.type === "execute") {
        const result = resp.result || {};
        const cols = (result.cols || []).map(c => c.name);
        const rows = (result.rows || []).map(row => row.map(dec));
        out.push({ cols: cols, rows: rows, rawRows: rows, rowsAffected: result.rows_written || 0 });
      } else {
        out.push(resp);
      }
    } else {
      out.push(r);
    }
  }
  return out;
}

function stmt(sql, args) {
  return { type: "execute", stmt: { sql: sql, args: (args || []).map(enc), want_rows: true } };
}

/* Run one statement and return its result ({cols, rows}). */
async function query(sql, args) {
  const r = await pipeline([stmt(sql, args || [])]);
  return r[0] || { cols: [], rows: [] };
}

/* Run one statement and return rows as objects. */
async function all(sql, args) {
  const r = await query(sql, args || []);
  return r.rows.map(row => {
    const o = {};
    r.cols.forEach((c, i) => { o[c] = row[i]; });
    return o;
  });
}

async function one(sql, args) {
  const rows = await all(sql, args || []);
  return rows[0] || null;
}

/* Run one statement and return rowsAffected. */
async function run(sql, args) {
  const r = await query(sql, args || []);
  return r.rowsAffected || 0;
}

/* Run several statements in order. */
async function batch(list) {
  return pipeline(list.map(s => (Array.isArray(s) ? stmt(s[0], s[1]) : stmt(s))));
}

module.exports = { query, all, one, run, batch, stmt, pipeline, env };
