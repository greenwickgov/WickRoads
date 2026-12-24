CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT DEFAULT '',
  dob TEXT DEFAULT '',
  address TEXT DEFAULT '',
  licence_no TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
  rego TEXT PRIMARY KEY,
  rego_key TEXT NOT NULL UNIQUE,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  variant TEXT DEFAULT '',
  year INTEGER,
  colour TEXT DEFAULT '',
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'current',
  expiry TEXT,
  owner_name TEXT NOT NULL,
  owner_user_id INTEGER,
  vin TEXT DEFAULT '',
  engine_no TEXT DEFAULT '',
  odometer INTEGER,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS licences (
  licence_no TEXT PRIMARY KEY,
  card_no TEXT DEFAULT '',
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'current',
  expiry TEXT,
  classes TEXT DEFAULT '[]',
  demerit INTEGER DEFAULT 0,
  licensed_since TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS fines (
  id TEXT PRIMARY KEY,
  rego TEXT NOT NULL,
  rego_key TEXT NOT NULL,
  code TEXT DEFAULT '',
  offence TEXT NOT NULL,
  date TEXT,
  time TEXT DEFAULT '',
  location TEXT DEFAULT '',
  amount REAL NOT NULL,
  due TEXT,
  demerit INTEGER DEFAULT 0,
  officer TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unpaid',
  paid_date TEXT,
  paid_amount REAL,
  receipt TEXT,
  plan_instalments INTEGER,
  plan_per REAL,
  plan_ref TEXT,
  plan_date TEXT,
  nom_name TEXT,
  nom_licence TEXT,
  nom_reason TEXT,
  nom_at TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  receipt TEXT PRIMARY KEY,
  user_id INTEGER,
  date TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  method TEXT DEFAULT '',
  status TEXT DEFAULT 'Paid',
  ref_type TEXT DEFAULT '',
  ref_id TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS applications (
  reference TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Submitted',
  rego TEXT DEFAULT '',
  user_id INTEGER,
  payload TEXT DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  reference TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT DEFAULT '',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
