import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DB_PATH } from '../config/paths.js';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = process.env.TECHBAZAAR_DB_PATH
  ? path.resolve(process.env.TECHBAZAAR_DB_PATH)
  : DB_PATH;
const schemaPath = path.resolve(__dirname, 'schema.sql');

export const db = new Database(dbPath);

// Enable WAL mode and foreign key constraints
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize schema
const schema = fs.readFileSync(schemaPath, 'utf-8');
db.exec(schema);

// Runtime schema compatibility migration.
// Additive only: does not delete existing records.

const ensureColumn = (table, column, definition) => {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();

  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    console.log(`Database migration: added ${table}.${column}`);
  }
};

const applyRuntimeSchemaCompatibility = db.transaction(() => {
  // Branding settings
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // Banner audience support
  ensureColumn('banners', 'audience', "TEXT DEFAULT 'both'");

  // Authentication and wholesale user fields
  ensureColumn('users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'buyer_type', "TEXT DEFAULT 'retail'");
  ensureColumn('users', 'wholesale_status', "TEXT DEFAULT 'none'");
  ensureColumn('users', 'group_id', 'INTEGER');
  ensureColumn('users', 'business_name', 'TEXT');
  ensureColumn('users', 'gstin', 'TEXT');
  ensureColumn('users', 'credit_limit_override', 'INTEGER');

  // Wholesale group lookup used by authentication.
  db.exec(`
    CREATE TABLE IF NOT EXISTS wholesale_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      extra_discount_percent REAL DEFAULT 0,
      credit_limit INTEGER DEFAULT 0,
      payment_terms TEXT DEFAULT 'prepaid',
      min_order_value INTEGER DEFAULT 0,
      free_shipping_threshold INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
});

applyRuntimeSchemaCompatibility();

console.log('Database compatibility migration completed.');


// Admin-only bootstrap.
// Runs AFTER schema migrations have created the required columns.

const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;

if (adminEmail && adminPassword) {
  const passwordBytes = Buffer.byteLength(adminPassword, 'utf8');

  if (passwordBytes < 16 || passwordBytes > 72) {
    throw new Error(
      'ADMIN_PASSWORD must be between 16 and 72 bytes.'
    );
  }

  const alreadyBootstrapped = db.prepare(
    'SELECT value FROM settings WHERE key = ?'
  ).get('admin_bootstrap_completed');

  if (!alreadyBootstrapped) {
    const adminName =
      process.env.ADMIN_NAME || 'TechBazaar Administrator';

    const bootstrapAdmin = db.transaction(() => {
      const otherAdmin = db.prepare(`
        SELECT id, email
        FROM users
        WHERE role = 'admin'
          AND LOWER(email) != ?
        LIMIT 1
      `).get(adminEmail);

      if (otherAdmin) {
        return { status: 'conflict' };
      }

      const passwordHash = bcrypt.hashSync(adminPassword, 12);

      db.prepare(`
        INSERT INTO users (
          email,
          password_hash,
          name,
          role,
          must_change_password,
          token_version
        )
        VALUES (?, ?, ?, 'admin', 0, 0)
        ON CONFLICT(email) DO UPDATE SET
          password_hash = excluded.password_hash,
          name = excluded.name,
          role = 'admin',
          must_change_password = 0,
          token_version = COALESCE(users.token_version, 0) + 1
      `).run(adminEmail, passwordHash, adminName);

      db.prepare(`
        INSERT INTO settings (key, value)
        VALUES (?, ?)
      `).run('admin_bootstrap_completed', adminEmail);

      return { status: 'created_or_updated' };
    });

    const result = bootstrapAdmin();

    if (result.status === 'conflict') {
      console.error(
        'Admin bootstrap skipped: a different admin account already exists.'
      );
    } else {
      console.log(
        `Admin bootstrap completed for ${adminEmail}.`
      );
    }
  } else {
    console.log('Admin bootstrap already completed.');
  }
}


// Ensure token_version column exists for session invalidation on password change
try {
  const userCols = db.prepare("PRAGMA table_info('users')").all();
  if (!userCols.some(c => c.name === 'token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }
} catch {}

// Apply numbered SQL migrations idempotently
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const sqlMigrationPath = path.resolve(__dirname, 'migrations', '002_indexes_and_constraints.sql');
  if (fs.existsSync(sqlMigrationPath)) {
    const applied = db.prepare('SELECT id FROM schema_migrations WHERE id = ?').get('002_indexes_and_constraints');
    if (!applied) {
      db.exec(fs.readFileSync(sqlMigrationPath, 'utf-8'));
      db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run('002_indexes_and_constraints');
    }
  }
} catch {}

export default db;
