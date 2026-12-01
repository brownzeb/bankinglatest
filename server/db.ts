import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'nivelle-demo.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('CUSTOMER', 'SUPER_ADMIN', 'TRANSACTION_ADMIN', 'SUPPORT_ADMIN')),
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS demo_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      demo_account_id TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      iban TEXT NOT NULL UNIQUE,
      bic TEXT NOT NULL DEFAULT 'NVLLFRPPXXX',
      balance_cents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'EUR',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED')),
      card_tier TEXT NOT NULL DEFAULT 'CLASSIC' CHECK (card_tier IN ('CLASSIC', 'MY_NIVELLE', 'CHROME', 'METAL')),
      card_last4 TEXT NOT NULL,
      card_expiry TEXT NOT NULL,
      card_cvv_demo TEXT NOT NULL,
      card_frozen INTEGER NOT NULL DEFAULT 0,
      contactless_enabled INTEGER NOT NULL DEFAULT 1,
      online_payments_enabled INTEGER NOT NULL DEFAULT 1,
      monthly_limit_cents INTEGER NOT NULL DEFAULT 250000,
      address_line TEXT NOT NULL DEFAULT '18 Rue de Rivoli',
      city TEXT NOT NULL DEFAULT 'Paris',
      postal_code TEXT NOT NULL DEFAULT '75004',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_code TEXT NOT NULL UNIQUE,
      account_id INTEGER NOT NULL REFERENCES demo_accounts(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('DEPOSIT', 'WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER', 'DEMO_ADJUSTMENT')),
      category TEXT NOT NULL DEFAULT 'General',
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'EUR',
      description TEXT NOT NULL,
      merchant_or_counterparty TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
      reviewed_by_admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      review_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      admin_email TEXT NOT NULL,
      admin_name TEXT NOT NULL,
      admin_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'FAILURE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT 'Web Session',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'ACCOUNT' CHECK (category IN ('TRANSACTION', 'SECURITY', 'ACCOUNT')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      topic TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const txCols = db.prepare('PRAGMA table_info(transactions)').all() as { name: string }[];
  if (!txCols.some((c) => c.name === 'recipient_account_id')) {
    db.exec(
      'ALTER TABLE transactions ADD COLUMN recipient_account_id INTEGER REFERENCES demo_accounts(id) ON DELETE SET NULL;'
    );
  }

  seedEnvironmentAdminIfConfigured();
  seedSampleCustomersIfEmpty();
  normalizeLegacySeedText();
}

function normalizeLegacySeedText() {
  db.exec(`
    UPDATE users SET email = REPLACE(email, '@nivelle-demo.fr', '@nickel.fr') WHERE email LIKE '%@nivelle-demo.fr';
    UPDATE users SET email = REPLACE(email, '@nivelle.fr', '@nickel.fr') WHERE email LIKE '%@nivelle.fr';
    UPDATE transactions SET description = 'Monthly Payroll SEPA Credit' WHERE tx_code = 'TX-2026-1001' AND description LIKE '%(Demo)%';
    UPDATE transactions SET description = 'Studio Rent Share' WHERE tx_code = 'TX-2026-1006' AND description LIKE 'Simulated%';
    UPDATE transactions SET description = 'Freelance Design Retainer' WHERE tx_code = 'TX-2026-1010' AND description LIKE '%(Demo)%';
    UPDATE transactions SET description = 'Contractor Payout' WHERE tx_code = 'TX-2026-1012' AND description LIKE 'Simulated%';
    UPDATE transactions SET description = 'International Airline Hold', merchant_or_counterparty = 'Air France' WHERE tx_code = 'TX-2026-1013' AND description LIKE '%(Demo)%';
    UPDATE transactions SET description = 'Annual Insurance Transfer', merchant_or_counterparty = 'Assurance Sud' WHERE tx_code = 'TX-2026-1016' AND description LIKE 'Simulated%';
    UPDATE transactions SET merchant_or_counterparty = 'Nickel Operations' WHERE merchant_or_counterparty = 'Nivelle Operations';
    UPDATE notifications SET title = 'Welcome to Nickel', message = 'Your French IBAN and Metal card are active and ready to use.' WHERE title IN ('Welcome to Nivelle Demo', 'Welcome to Nivelle');
    UPDATE notifications SET message = REPLACE(message, 'Nivelle', 'Nickel') WHERE message LIKE '%Nivelle%';
    UPDATE audit_logs SET admin_email = 'system@nickel.internal', action = 'LEDGER_INITIALIZED', target_id = 'nickel-core', new_value = '5 initial French customer accounts provisioned' WHERE action = 'DEMO_DATASET_INITIALIZED' OR target_id = 'nivelle-core';
  `);
}

function seedEnvironmentAdminIfConfigured() {
  const adminEmail = (process.env.ADMIN_INITIAL_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || '';
  if (!adminEmail || !adminPassword) {
    return;
  }

  const existing = db
    .prepare('SELECT id, role FROM users WHERE lower(email) = ?')
    .get(adminEmail) as { id: number; role: string } | undefined;

  const hash = bcrypt.hashSync(adminPassword, 12);
  if (!existing) {
    db.prepare(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active, must_change_password)
       VALUES (?, ?, 'Super', 'Administrator', '+33 1 84 00 00 01', 'SUPER_ADMIN', 1, 1)`
    ).run(adminEmail, hash);

    db.prepare(
      `INSERT INTO audit_logs (admin_id, admin_email, admin_name, admin_role, action, target_type, target_id, previous_value, new_value, result)
       VALUES (NULL, ?, 'System Bootstrap', 'SYSTEM', 'ENV_ADMIN_SEEDED', 'ADMIN_USER', ?, NULL, 'SUPER_ADMIN initialized from environment', 'SUCCESS')`
    ).run(adminEmail, adminEmail);
  }
}

export function generateDemoAccountId(): string {
  const part1 = crypto.randomInt(1000, 9999);
  const part2 = crypto.randomInt(1000, 9999);
  return `NVL-FR-${part1}-${part2}`;
}

export function generateFictionalFrenchIban(): string {
  const g1 = crypto.randomInt(10, 99);
  const g2 = crypto.randomInt(1000, 9999);
  const g3 = crypto.randomInt(1000, 9999);
  const g4 = crypto.randomInt(1000, 9999);
  const g5 = crypto.randomInt(100, 999);
  return `FR76 3000 6000 ${g2} ${g3} ${g4} ${g5}`.slice(0, 33).replace(/\s+$/, '') + (g1 ? '' : '');
}

export function generateProperFictionalIban(): string {
  const block = () => String(crypto.randomInt(1000, 9999));
  const tail = String(crypto.randomInt(100, 999));
  return `FR76 1759 0001 ${block()} ${block()} ${block()} ${tail}`;
}

function seedSampleCustomersIfEmpty() {
  const countRow = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'CUSTOMER'")
    .get() as { cnt: number };

  if (countRow.cnt > 0) return;

  // Ephemeral random hashes for seeded sample customer profiles (sample preview uses dedicated customer-only demo endpoint)
  const randomSeedHash = () => bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);

  const sampleCustomers = [
    {
      email: 'camille.laurent@nickel.fr',
      firstName: 'Camille',
      lastName: 'Laurent',
      phone: '+33 6 42 18 90 12',
      demoAccountId: 'NVL-FR-4821-9034',
      iban: 'FR76 1759 0001 4821 9034 1182 409',
      balanceCents: 184265,
      status: 'ACTIVE',
      cardTier: 'METAL',
      cardLast4: '4829',
      cardExpiry: '09/29',
      address: '24 Rue des Martyrs',
      city: 'Paris',
      postalCode: '75009',
    },
    {
      email: 'lucas.moreau@nickel.fr',
      firstName: 'Lucas',
      lastName: 'Moreau',
      phone: '+33 6 77 31 44 08',
      demoAccountId: 'NVL-FR-3190-5542',
      iban: 'FR76 1759 0001 3190 5542 7701 215',
      balanceCents: 62450,
      status: 'ACTIVE',
      cardTier: 'CLASSIC',
      cardLast4: '7194',
      cardExpiry: '11/28',
      address: '12 Cours Vitton',
      city: 'Lyon',
      postalCode: '69006',
    },
    {
      email: 'ines.benali@nickel.fr',
      firstName: 'Inès',
      lastName: 'Benali',
      phone: '+33 6 19 85 62 30',
      demoAccountId: 'NVL-FR-7741-2088',
      iban: 'FR76 1759 0001 7741 2088 3319 804',
      balanceCents: 319040,
      status: 'ACTIVE',
      cardTier: 'CHROME',
      cardLast4: '2051',
      cardExpiry: '04/30',
      address: '84 Rue Paradis',
      city: 'Marseille',
      postalCode: '13006',
    },
    {
      email: 'thomas.lefevre@nickel.fr',
      firstName: 'Thomas',
      lastName: 'Lefèvre',
      phone: '+33 7 60 11 29 54',
      demoAccountId: 'NVL-FR-5502-8810',
      iban: 'FR76 1759 0001 5502 8810 9024 117',
      balanceCents: 9410,
      status: 'SUSPENDED',
      cardTier: 'MY_NIVELLE',
      cardLast4: '6382',
      cardExpiry: '07/27',
      address: '5 Place Sainte-Catherine',
      city: 'Bordeaux',
      postalCode: '33000',
    },
    {
      email: 'chloe.garnier@nickel.fr',
      firstName: 'Chloé',
      lastName: 'Garnier',
      phone: '+33 6 51 94 17 83',
      demoAccountId: 'NVL-FR-6409-1275',
      iban: 'FR76 1759 0001 6409 1275 4490 632',
      balanceCents: 147890,
      status: 'ACTIVE',
      cardTier: 'CLASSIC',
      cardLast4: '9043',
      cardExpiry: '02/29',
      address: '19 Rue Alsace-Lorraine',
      city: 'Toulouse',
      postalCode: '31000',
    },
  ];

  const insertUser = db.prepare(
    `INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, 'CUSTOMER', 1, datetime('now', ?))`
  );
  const insertAccount = db.prepare(
    `INSERT INTO demo_accounts (demo_account_id, user_id, iban, balance_cents, status, card_tier, card_last4, card_expiry, card_cvv_demo, address_line, city, postal_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`
  );
  const insertTx = db.prepare(
    `INSERT INTO transactions (tx_code, account_id, type, category, amount_cents, description, merchant_or_counterparty, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`
  );
  const insertNotif = db.prepare(
    `INSERT INTO notifications (user_id, title, message, category, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, datetime('now', ?))`
  );

  const accountIds: number[] = [];

  runInTransaction(() => {
    sampleCustomers.forEach((c, idx) => {
      const offset = `-${45 - idx * 7} days`;
      const uRes = insertUser.run(c.email, randomSeedHash(), c.firstName, c.lastName, c.phone, offset);
      const userId = Number(uRes.lastInsertRowid);
      const cvv = String(crypto.randomInt(100, 999));
      const aRes = insertAccount.run(
        c.demoAccountId,
        userId,
        c.iban,
        c.balanceCents,
        c.status,
        c.cardTier,
        c.cardLast4,
        c.cardExpiry,
        cvv,
        c.address,
        c.city,
        c.postalCode,
        offset
      );
      const accountId = Number(aRes.lastInsertRowid);
      accountIds.push(accountId);

      if (idx === 0) {
        insertNotif.run(
          userId,
          'Welcome to Nickel',
          'Your French IBAN and Metal card are active and ready to use.',
          'ACCOUNT',
          0,
          '-2 days'
        );
        insertNotif.run(
          userId,
          'SEPA Transfer Queued',
          'Transfer of 650.00 € to Atelier Nord is awaiting compliance review.',
          'TRANSACTION',
          0,
          '-4 hours'
        );
      }
    });

    const sampleTxs = [
      { code: 'TX-2026-1001', accIdx: 0, type: 'DEPOSIT', cat: 'Salary & Income', amt: 245000, desc: 'Monthly Payroll SEPA Credit', party: 'Studio Valmy SAS', status: 'APPROVED', ago: '-18 days' },
      { code: 'TX-2026-1002', accIdx: 0, type: 'CARD_PAYMENT', cat: 'Groceries', amt: 6840, desc: 'Carrefour City Paris 9e', party: 'Carrefour City', status: 'APPROVED', ago: '-14 days' },
      { code: 'TX-2026-1003', accIdx: 0, type: 'CARD_PAYMENT', cat: 'Dining & Cafés', amt: 1850, desc: 'Café de Flore Espresso & Croissant', party: 'Café de Flore', status: 'APPROVED', ago: '-10 days' },
      { code: 'TX-2026-1004', accIdx: 0, type: 'CARD_PAYMENT', cat: 'Transport', amt: 8640, desc: 'Navigo Liberté Monthly Pass', party: 'Île-de-France Mobilités', status: 'APPROVED', ago: '-7 days' },
      { code: 'TX-2026-1005', accIdx: 0, type: 'DEPOSIT', cat: 'Cash Point Deposit', amt: 15000, desc: 'Partner Tabac Counter Cash Deposit', party: 'Tabac Saint-Lazare #412', status: 'APPROVED', ago: '-4 days' },
      { code: 'TX-2026-1006', accIdx: 0, type: 'SEPA_TRANSFER', cat: 'Rent & Housing', amt: 65000, desc: 'Studio Rent Share', party: 'Atelier Nord Immobilier', status: 'PENDING', ago: '-4 hours' },
      { code: 'TX-2026-1007', accIdx: 1, type: 'DEPOSIT', cat: 'Cash Point Deposit', amt: 40000, desc: 'Partner Tabac Deposit Lyon 6e', party: 'Presse & Tabac Brotteaux', status: 'APPROVED', ago: '-12 days' },
      { code: 'TX-2026-1008', accIdx: 1, type: 'CARD_PAYMENT', cat: 'Travel', amt: 11900, desc: 'SNCF TGV Inoui Ticket', party: 'SNCF Connect', status: 'APPROVED', ago: '-6 days' },
      { code: 'TX-2026-1009', accIdx: 1, type: 'WITHDRAWAL', cat: 'ATM & Cash', amt: 8000, desc: 'Partner Cash Withdrawal', party: 'Tabac Bellecour #108', status: 'PENDING', ago: '-2 hours' },
      { code: 'TX-2026-1010', accIdx: 2, type: 'DEPOSIT', cat: 'Salary & Income', amt: 310000, desc: 'Freelance Design Retainer', party: 'Maison Soleil SARL', status: 'APPROVED', ago: '-15 days' },
      { code: 'TX-2026-1011', accIdx: 2, type: 'CARD_PAYMENT', cat: 'Utilities', amt: 5490, desc: 'Orange Fibre Internet', party: 'Orange SA', status: 'APPROVED', ago: '-9 days' },
      { code: 'TX-2026-1012', accIdx: 2, type: 'SEPA_TRANSFER', cat: 'Family & Transfers', amt: 92000, desc: 'Contractor Payout', party: 'Kamel Benali', status: 'PENDING', ago: '-1 hours' },
      { code: 'TX-2026-1013', accIdx: 3, type: 'CARD_PAYMENT', cat: 'Travel', amt: 28400, desc: 'International Airline Hold', party: 'Air France', status: 'REJECTED', ago: '-11 days' },
      { code: 'TX-2026-1014', accIdx: 4, type: 'DEPOSIT', cat: 'Cash Point Deposit', amt: 75000, desc: 'Partner Point Cash Deposit Toulouse', party: 'Tabac Capitole #219', status: 'APPROVED', ago: '-8 days' },
      { code: 'TX-2026-1015', accIdx: 4, type: 'CARD_PAYMENT', cat: 'Groceries', amt: 4230, desc: 'Monoprix Capitole', party: 'Monoprix', status: 'APPROVED', ago: '-3 days' },
      { code: 'TX-2026-1016', accIdx: 4, type: 'SEPA_TRANSFER', cat: 'Utilities', amt: 31000, desc: 'Annual Insurance Transfer', party: 'Assurance Sud', status: 'PENDING', ago: '-35 minutes' },
    ];

    for (const t of sampleTxs) {
      insertTx.run(
        t.code,
        accountIds[t.accIdx],
        t.type,
        t.cat,
        t.amt,
        t.desc,
        t.party,
        t.status,
        t.ago,
        t.ago
      );
    }

    db.prepare(
      `INSERT INTO audit_logs (admin_id, admin_email, admin_name, admin_role, action, target_type, target_id, previous_value, new_value, result, created_at)
       VALUES (NULL, 'system@nickel.internal', 'System Initializer', 'SYSTEM', 'LEDGER_INITIALIZED', 'DATABASE', 'nickel-core', NULL, '5 initial French customer accounts provisioned', 'SUCCESS', datetime('now', '-20 days'))`
    ).run();
  });
}

export function createAuditLog(entry: {
  adminId: number | null;
  adminEmail: string;
  adminName: string;
  adminRole: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValue?: string | null;
  newValue?: string | null;
  result?: 'SUCCESS' | 'FAILURE';
}) {
  db.prepare(
    `INSERT INTO audit_logs (admin_id, admin_email, admin_name, admin_role, action, target_type, target_id, previous_value, new_value, result)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.adminId,
    entry.adminEmail,
    entry.adminName,
    entry.adminRole,
    entry.action,
    entry.targetType,
    entry.targetId,
    entry.previousValue ?? null,
    entry.newValue ?? null,
    entry.result ?? 'SUCCESS'
  );
}
