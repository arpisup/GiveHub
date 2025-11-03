const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const dbPath = path.join(__dirname, '..', 'givehub.db');
const db = new sqlite3.Database(dbPath);

// Initialize schema
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      description TEXT,
      image TEXT,
      status TEXT,
      created_at TEXT,
      claimed_by TEXT,
      area TEXT,
      tracking_history TEXT
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password_hash TEXT,
      role TEXT DEFAULT 'user',
      created_at TEXT
    )
  `);

  // Ensure new columns exist (SQLite simple migration)
  function ensureColumn(table, column, type){
    db.get(`PRAGMA table_info(${table})`, (err) => {
      if (err) return; // ignore
      db.all(`PRAGMA table_info(${table})`, [], (e, rows) => {
        if (e) return;
        const exists = rows && rows.some(r => r.name === column);
        if (!exists){
          db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`, () => {});
        }
      });
    });
  }
  ensureColumn('products','category','TEXT');
  ensureColumn('products','tracking_code','TEXT');

  // Support tickets table
  db.run(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      subject TEXT,
      message TEXT,
      status TEXT DEFAULT 'open',
      created_at TEXT
    )
  `);
});

module.exports = db;
