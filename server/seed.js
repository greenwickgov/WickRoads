/* Create the WickRoads schema in Turso and the staff (admin) account.
   Run:  node seed.js            (creates missing tables and the staff account if needed)
         node seed.js --force    (drops every table first, then creates the schema and staff account)

   The register starts empty: no sample users, vehicles, licences, fines or payments. */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { loadEnv } = require("./env");
loadEnv();
const db = require("./turso");

const TODAY = () => new Date().toISOString().slice(0, 10);

/* Same format as cloud.js: pbkdf2$<iterations>$<salt hex>$<hash hex>. */
const PBKDF2_ITER = 150000;
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITER, 32, "sha256");
  return "pbkdf2$" + PBKDF2_ITER + "$" + salt.toString("hex") + "$" + hash.toString("hex");
}

async function ensureSchema() {
  const sql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  const statements = sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean);
  await db.batch(statements);
  console.log("Schema ready (" + statements.length + " statements).");
}

/* Create the staff (admin) account from ADMIN_EMAIL and ADMIN_PASSWORD in .env, if it does not exist yet. */
async function ensureAdmin() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  if (!email || !password) {
    console.log("Staff account skipped: set ADMIN_EMAIL and ADMIN_PASSWORD in .env, then run this script again.");
    return;
  }
  const hit = await db.one("SELECT id FROM admins WHERE lower(email) = ?", [email]);
  if (hit) {
    console.log("Staff account already exists (" + email + ").");
    return;
  }
  await db.run("INSERT INTO admins (email, password_hash, created_at) VALUES (?,?,?)", [email, hashPassword(password), TODAY()]);
  console.log("Created staff account: " + email);
}

async function main() {
  const force = process.argv.includes("--force");
  if (force) {
    await db.batch([
      "DROP TABLE IF EXISTS users", "DROP TABLE IF EXISTS sessions", "DROP TABLE IF EXISTS vehicles",
      "DROP TABLE IF EXISTS licences", "DROP TABLE IF EXISTS fines", "DROP TABLE IF EXISTS payments",
      "DROP TABLE IF EXISTS applications", "DROP TABLE IF EXISTS messages", "DROP TABLE IF EXISTS notifications",
      "DROP TABLE IF EXISTS admins", "DROP TABLE IF EXISTS admin_sessions"
    ]);
    console.log("Dropped existing tables.");
  }
  await ensureSchema();
  await ensureAdmin();
}

main().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
