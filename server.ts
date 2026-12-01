import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  runInTransaction,
  createAuditLog,
  generateDemoAccountId,
  generateProperFictionalIban,
} from './server/db.ts';

initDatabase();

const app = express();
const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

app.use(express.json({ limit: '256kb' }));

// Sliding-window rate limiter for auth endpoints
const rateBuckets = new Map<string, number[]>();
function rateLimitAuth(req: Request, res: Response, next: NextFunction) {
  const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${ip}:${email}`;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 12;

  const history = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxAttempts) {
    return res.status(429).json({
      error: 'Too many authentication attempts. Please wait 15 minutes and try again.',
    });
  }
  history.push(now);
  rateBuckets.set(key, history);
  next();
}

interface AuthenticatedUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: 'CUSTOMER' | 'SUPER_ADMIN' | 'TRANSACTION_ADMIN' | 'SUPPORT_ADMIN';
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  sessionId: number;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
}

function createSessionForUser(userId: number, label = 'Web Session'): { token: string; sessionId: number } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const res = db
    .prepare(
      `INSERT INTO sessions (user_id, token_hash, label, expires_at)
       VALUES (?, ?, ?, datetime('now', '+24 hours'))`
    )
    .run(userId, tokenHash, label.slice(0, 80));
  return { token: rawToken, sessionId: Number(res.lastInsertRowid) };
}

function mapUserRow(row: any): Omit<AuthenticatedUser, 'sessionId'> {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    role: row.role,
    isActive: Boolean(row.is_active),
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const rawToken = header.slice('Bearer '.length).trim();
  if (!rawToken) {
    return res.status(401).json({ error: 'Invalid authentication token' });
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.*, s.id as session_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?
         AND s.revoked_at IS NULL
         AND s.expires_at > datetime('now')
         AND u.is_active = 1`
    )
    .get(tokenHash) as any;

  if (!row) {
    return res.status(401).json({ error: 'Session expired or revoked' });
  }

  req.authUser = {
    ...mapUserRow(row),
    sessionId: row.session_id,
  };
  next();
}

function requireRole(...allowedRoles: AuthenticatedUser['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action' });
    }
    next();
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  // Neutralize spreadsheet formula prefixes (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

// ---------------- PUBLIC & CONTACT ROUTES ----------------

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'nickel-api' });
});

app.post('/api/contact', (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const topic = String(req.body?.topic || 'General Inquiry').trim();
    const message = String(req.body?.message || '').trim();

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (message.length < 10 || message.length > 2000) {
      return res.status(400).json({ error: 'Message must be between 10 and 2000 characters.' });
    }

    db.prepare(
      `INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)`
    ).run(name, email, topic.slice(0, 100), message);

    res.status(201).json({
      success: true,
      message: 'Your message has been received by Nickel Support.',
    });
  } catch (err) {
    console.error('Contact error:', err);
    res.status(500).json({ error: 'Failed to submit contact form.' });
  }
});

// ---------------- CUSTOMER AUTH ROUTES ----------------

app.post('/api/auth/register', rateLimitAuth, (req, res) => {
  try {
    const firstName = String(req.body?.firstName || '').trim();
    const lastName = String(req.body?.lastName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');
    const acceptedTerms = Boolean(req.body?.acceptedTerms);

    if (firstName.length < 2 || firstName.length > 60) {
      return res.status(400).json({ error: 'First name must be between 2 and 60 characters.' });
    }
    if (lastName.length < 2 || lastName.length > 60) {
      return res.status(400).json({ error: 'Last name must be between 2 and 60 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (phone.length < 6 || phone.length > 30) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (!acceptedTerms) {
      return res.status(400).json({ error: 'You must accept the Nickel terms and conditions.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 12);
    const demoAccountId = generateDemoAccountId();
    const iban = generateProperFictionalIban();
    const cardLast4 = String(crypto.randomInt(1000, 9999));
    const cardCvv = String(crypto.randomInt(100, 999));

    const created = runInTransaction(() => {
      // Strictly enforce CUSTOMER role — ignore any role sent by client
      const uRes = db
        .prepare(
          `INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active)
           VALUES (?, ?, ?, ?, ?, 'CUSTOMER', 1)`
        )
        .run(email, passwordHash, firstName, lastName, phone);

      const userId = Number(uRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO demo_accounts (demo_account_id, user_id, iban, balance_cents, status, card_tier, card_last4, card_expiry, card_cvv_demo)
         VALUES (?, ?, ?, 0, 'ACTIVE', 'CLASSIC', ?, '08/30', ?)`
      ).run(demoAccountId, userId, iban, cardLast4, cardCvv);

      db.prepare(
        `INSERT INTO notifications (user_id, title, message, category)
         VALUES (?, 'Account Ready', 'Your French IBAN and Nickel card are ready. Top up your balance anytime.', 'ACCOUNT')`
      ).run(userId);

      createAuditLog({
        adminId: null,
        adminEmail: email,
        adminName: `${firstName} ${lastName}`,
        adminRole: 'CUSTOMER',
        action: 'CUSTOMER_REGISTERED',
        targetType: 'CUSTOMER_ACCOUNT',
        targetId: demoAccountId,
        previousValue: null,
        newValue: `Registered customer ${email} with account ${demoAccountId}`,
        result: 'SUCCESS',
      });

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const { token } = createSessionForUser(userId, 'Customer Web Session');
      return { token, user: mapUserRow(userRow) };
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

app.post('/api/auth/login', rateLimitAuth, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const userRow = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email) as any;
    if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (userRow.role !== 'CUSTOMER') {
      return res.status(403).json({
        error: 'Administrator accounts must sign in through the dedicated Admin Portal.',
      });
    }
    if (!userRow.is_active) {
      return res.status(403).json({ error: 'This account is currently inactive.' });
    }

    const { token } = createSessionForUser(userRow.id, 'Customer Web Session');
    res.json({ token, user: mapUserRow(userRow) });
  } catch (err) {
    console.error('Customer login error:', err);
    res.status(500).json({ error: 'Authentication failed.' });
  }
});

app.post('/api/auth/request-reset', rateLimitAuth, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const userRow = db
      .prepare("SELECT id, role FROM users WHERE lower(email) = ? AND role = 'CUSTOMER'")
      .get(email) as { id: number; role: string } | undefined;

    if (!userRow) {
      // Do not leak account existence; return uniform response
      return res.json({
        success: true,
        message: 'If a matching customer account exists, a one-time verification code has been issued.',
      });
    }

    const rawCode = `NVL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const codeHash = hashToken(rawCode);
    db.prepare(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES (?, ?, datetime('now', '+20 minutes'))`
    ).run(userRow.id, codeHash);

    res.json({
      success: true,
      message: 'One-time password reset code generated (valid 20 minutes).',
      resetCode: rawCode,
    });
  } catch (err) {
    console.error('Request reset error:', err);
    res.status(500).json({ error: 'Failed to generate reset code.' });
  }
});

app.post('/api/auth/confirm-reset', rateLimitAuth, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!isValidEmail(email) || !code) {
      return res.status(400).json({ error: 'Email and reset code are required.' });
    }
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords must match and be at least 8 characters.' });
    }

    const userRow = db
      .prepare("SELECT * FROM users WHERE lower(email) = ? AND role = 'CUSTOMER'")
      .get(email) as any;
    if (!userRow) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const codeHash = hashToken(code);
    const resetRow = db
      .prepare(
        `SELECT * FROM password_resets
         WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')
         ORDER BY id DESC LIMIT 1`
      )
      .get(userRow.id, codeHash) as any;

    if (!resetRow) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const newHash = bcrypt.hashSync(newPassword, 12);
    runInTransaction(() => {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
        newHash,
        userRow.id
      );
      db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(resetRow.id);
      db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL").run(
        userRow.id
      );
      createAuditLog({
        adminId: null,
        adminEmail: userRow.email,
        adminName: `${userRow.first_name} ${userRow.last_name}`,
        adminRole: 'CUSTOMER',
        action: 'CUSTOMER_PASSWORD_RESET',
        targetType: 'USER',
        targetId: String(userRow.id),
        previousValue: null,
        newValue: 'Customer password updated via reset token',
        result: 'SUCCESS',
      });
    });

    res.json({ success: true, message: 'Password updated. You may now sign in.' });
  } catch (err) {
    console.error('Confirm reset error:', err);
    res.status(500).json({ error: 'Could not reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authUser) {
    db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").run(req.authUser.sessionId);
  }
  res.json({ success: true });
});

// ---------------- CUSTOMER DASHBOARD ROUTES ----------------

app.get('/api/customer/overview', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const account = db.prepare('SELECT * FROM demo_accounts WHERE user_id = ?').get(userId) as any;
    if (!account) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const transactions = db
      .prepare(
        `SELECT t.*, a.demo_account_id, (u.first_name || ' ' || u.last_name) as customer_name,
                (r.first_name || ' ' || r.last_name) as reviewed_by_name
         FROM transactions t
         JOIN demo_accounts a ON a.id = t.account_id
         JOIN users u ON u.id = a.user_id
         LEFT JOIN users r ON r.id = t.reviewed_by_admin_id
         WHERE t.account_id = ?
         ORDER BY t.created_at DESC, t.id DESC`
      )
      .all(account.id) as any[];

    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30')
      .all(userId) as any[];

    res.json({
      user: req.authUser,
      account: {
        id: account.id,
        demoAccountId: account.demo_account_id,
        userId: account.user_id,
        iban: account.iban,
        bic: account.bic,
        balanceCents: account.balance_cents,
        currency: account.currency,
        status: account.status,
        cardTier: account.card_tier,
        cardLast4: account.card_last4,
        cardExpiry: account.card_expiry,
        cardCvvDemo: account.card_cvv_demo,
        cardFrozen: Boolean(account.card_frozen),
        contactlessEnabled: Boolean(account.contactless_enabled),
        onlinePaymentsEnabled: Boolean(account.online_payments_enabled),
        monthlyLimitCents: account.monthly_limit_cents,
        addressLine: account.address_line,
        city: account.city,
        postalCode: account.postal_code,
        createdAt: account.created_at,
        updatedAt: account.updated_at,
      },
      transactions: transactions.map((t) => ({
        id: t.id,
        txCode: t.tx_code,
        accountId: t.account_id,
        demoAccountId: t.demo_account_id,
        customerName: t.customer_name,
        type: t.type,
        category: t.category,
        amountCents: t.amount_cents,
        currency: t.currency,
        description: t.description,
        merchantOrCounterparty: t.merchant_or_counterparty,
        status: t.status,
        reviewedByAdminId: t.reviewed_by_admin_id,
        reviewedByName: t.reviewed_by_name || null,
        reviewNote: t.review_note,
        recipientAccountId: t.recipient_account_id ?? null,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
      notifications: notifications.map((n) => ({
        id: n.id,
        userId: n.user_id,
        title: n.title,
        message: n.message,
        category: n.category,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      })),
    });
  } catch (err) {
    console.error('Customer overview error:', err);
    res.status(500).json({ error: 'Failed to load dashboard overview.' });
  }
});

app.post('/api/customer/transactions', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const type = String(req.body?.type || '');
    const amountEuros = Number(req.body?.amountEuros);
    const description = String(req.body?.description || '').trim();
    const counterparty = String(req.body?.counterparty || '').trim();
    const recipientIbanRaw = String(req.body?.recipientIban || '').replace(/\s+/g, '').toUpperCase();
    const category = String(req.body?.category || 'General').trim();
    const requireApproval = Boolean(req.body?.requireApproval);

    if (!['DEPOSIT', 'WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER'].includes(type)) {
      return res.status(400).json({ error: 'Unsupported transaction type.' });
    }
    if (!Number.isFinite(amountEuros) || amountEuros <= 0 || amountEuros > 25000) {
      return res.status(400).json({ error: 'Amount must be between 0.01 € and 25,000.00 €.' });
    }
    if (description.length < 3 || description.length > 140) {
      return res.status(400).json({ error: 'Description must be 3–140 characters.' });
    }
    if (counterparty.length < 2 || counterparty.length > 100) {
      return res.status(400).json({ error: 'Recipient or merchant name is required.' });
    }

    const amountCents = Math.round(amountEuros * 100);
    const txCode = `TX-2026-${crypto.randomInt(1000, 9999)}${crypto.randomInt(10, 99)}`;

    const result = runInTransaction(() => {
      const account = db.prepare('SELECT * FROM demo_accounts WHERE user_id = ?').get(userId) as any;
      if (!account) {
        throw Object.assign(new Error('Account not found.'), { statusCode: 404 });
      }
      if (account.status !== 'ACTIVE') {
        throw Object.assign(
          new Error(`Cannot execute transactions while account is ${account.status}.`),
          { statusCode: 400 }
        );
      }
      if (type === 'CARD_PAYMENT' && account.card_frozen) {
        throw Object.assign(new Error('Your card is currently frozen.'), { statusCode: 400 });
      }
      if (type === 'CARD_PAYMENT' && !account.online_payments_enabled && category.toLowerCase().includes('online')) {
        throw Object.assign(new Error('Online payments are currently disabled on your card.'), { statusCode: 400 });
      }
      if (type === 'CARD_PAYMENT' && amountCents > account.monthly_limit_cents) {
        throw Object.assign(new Error('Transaction exceeds your configured monthly card limit.'), { statusCode: 400 });
      }

      const isDebit = type !== 'DEPOSIT';
      if (isDebit && account.balance_cents < amountCents) {
        throw Object.assign(new Error('Insufficient account balance.'), { statusCode: 400 });
      }

      let recipientAccount: any = null;
      if (type === 'SEPA_TRANSFER' && recipientIbanRaw) {
        recipientAccount = db
          .prepare(
            `SELECT a.*, u.first_name, u.last_name
             FROM demo_accounts a
             JOIN users u ON u.id = a.user_id
             WHERE REPLACE(UPPER(a.iban), ' ', '') = ?`
          )
          .get(recipientIbanRaw) as any;

        if (recipientAccount) {
          if (recipientAccount.id === account.id) {
            throw Object.assign(new Error('Cannot transfer to your own IBAN.'), { statusCode: 400 });
          }
          if (recipientAccount.status !== 'ACTIVE') {
            throw Object.assign(new Error('Recipient account is not active.'), { statusCode: 400 });
          }
        }
      }

      // Operations >= 500 € or flagged for manual review enter PENDING compliance queue
      const shouldPend = requireApproval || amountCents >= 50000;
      const status = shouldPend ? 'PENDING' : 'APPROVED';

      db.prepare(
        `INSERT INTO transactions (tx_code, account_id, type, category, amount_cents, description, merchant_or_counterparty, status, recipient_account_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        txCode,
        account.id,
        type,
        category.slice(0, 50),
        amountCents,
        description,
        counterparty,
        status,
        recipientAccount ? recipientAccount.id : null
      );

      if (status === 'APPROVED') {
        const nextBalance = isDebit
          ? account.balance_cents - amountCents
          : account.balance_cents + amountCents;
        db.prepare("UPDATE demo_accounts SET balance_cents = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextBalance,
          account.id
        );

        if (recipientAccount) {
          db.prepare("UPDATE demo_accounts SET balance_cents = balance_cents + ?, updated_at = datetime('now') WHERE id = ?").run(
            amountCents,
            recipientAccount.id
          );
          const senderName = `${req.authUser!.firstName} ${req.authUser!.lastName}`;
          db.prepare(
            `INSERT INTO transactions (tx_code, account_id, type, category, amount_cents, description, merchant_or_counterparty, status)
             VALUES (?, ?, 'DEPOSIT', 'SEPA Transfer Received', ?, ?, ?, 'APPROVED')`
          ).run(`${txCode}-RCV`, recipientAccount.id, amountCents, description, senderName);

          db.prepare(
            `INSERT INTO notifications (user_id, title, message, category)
             VALUES (?, 'SEPA Transfer Received', ?, 'TRANSACTION')`
          ).run(
            recipientAccount.user_id,
            `Received ${(amountCents / 100).toFixed(2)} € from ${senderName} (${description}).`
          );
        }
      }

      db.prepare(
        `INSERT INTO notifications (user_id, title, message, category)
         VALUES (?, ?, ?, 'TRANSACTION')`
      ).run(
        userId,
        status === 'PENDING' ? 'Operation Queued for Review' : 'Operation Settled',
        `${type.replace('_', ' ')} of ${(amountCents / 100).toFixed(2)} € (${counterparty}) is ${status}.`
      );

      return { txCode, status, internalTransfer: Boolean(recipientAccount) };
    });

    res.status(201).json(result);
  } catch (err: any) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Create transaction error:', err);
    res.status(500).json({ error: 'Could not process transaction.' });
  }
});

app.patch('/api/customer/card', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const account = db.prepare('SELECT * FROM demo_accounts WHERE user_id = ?').get(userId) as any;
    if (!account) return res.status(404).json({ error: 'Account not found.' });

    const cardFrozen =
      typeof req.body?.cardFrozen === 'boolean' ? (req.body.cardFrozen ? 1 : 0) : account.card_frozen;
    const contactlessEnabled =
      typeof req.body?.contactlessEnabled === 'boolean'
        ? req.body.contactlessEnabled
          ? 1
          : 0
        : account.contactless_enabled;
    const onlinePaymentsEnabled =
      typeof req.body?.onlinePaymentsEnabled === 'boolean'
        ? req.body.onlinePaymentsEnabled
          ? 1
          : 0
        : account.online_payments_enabled;
    const allowedTiers = ['CLASSIC', 'MY_NIVELLE', 'CHROME', 'METAL'];
    const cardTier = allowedTiers.includes(req.body?.cardTier) ? req.body.cardTier : account.card_tier;
    const monthlyLimitCents =
      typeof req.body?.monthlyLimitCents === 'number' &&
      Number.isInteger(req.body.monthlyLimitCents) &&
      req.body.monthlyLimitCents >= 10000 &&
      req.body.monthlyLimitCents <= 1000000
        ? req.body.monthlyLimitCents
        : account.monthly_limit_cents;

    db.prepare(
      `UPDATE demo_accounts
       SET card_frozen = ?, contactless_enabled = ?, online_payments_enabled = ?, card_tier = ?, monthly_limit_cents = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(cardFrozen, contactlessEnabled, onlinePaymentsEnabled, cardTier, monthlyLimitCents, account.id);

    res.json({ success: true });
  } catch (err) {
    console.error('Card update error:', err);
    res.status(500).json({ error: 'Failed to update card preferences.' });
  }
});

app.patch('/api/customer/profile', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const phone = String(req.body?.phone || '').trim();
    const addressLine = String(req.body?.addressLine || '').trim();
    const city = String(req.body?.city || '').trim();
    const postalCode = String(req.body?.postalCode || '').trim();

    if (phone.length < 6 || phone.length > 30) {
      return res.status(400).json({ error: 'Valid phone number required.' });
    }
    if (addressLine.length < 3 || addressLine.length > 140 || city.length < 2 || postalCode.length < 3) {
      return res.status(400).json({ error: 'Please provide complete residential address details.' });
    }

    runInTransaction(() => {
      db.prepare("UPDATE users SET phone = ?, updated_at = datetime('now') WHERE id = ?").run(phone, userId);
      db.prepare(
        `UPDATE demo_accounts
         SET address_line = ?, city = ?, postal_code = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(addressLine, city.slice(0, 80), postalCode.slice(0, 20), userId);
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

app.post('/api/customer/notifications/read-all', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
  res.json({ success: true });
});

app.post('/api/customer/change-password', requireAuth, requireRole('CUSTOMER'), (req: AuthedRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New passwords must match and be at least 8 characters.' });
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as any;
    if (!userRow || !bcrypt.compareSync(currentPassword, userRow.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = bcrypt.hashSync(newPassword, 12);
    runInTransaction(() => {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
        newHash,
        userRow.id
      );
      db.prepare(
        "UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND id != ? AND revoked_at IS NULL"
      ).run(userRow.id, req.authUser!.sessionId);
    });

    res.json({ success: true, message: 'Password changed and other sessions signed out.' });
  } catch (err) {
    console.error('Customer password change error:', err);
    res.status(500).json({ error: 'Could not update password.' });
  }
});

// ---------------- ADMIN BOOTSTRAP & AUTH ROUTES ----------------

app.get('/api/admin/bootstrap-status', (_req, res) => {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'SUPER_ADMIN'")
    .get() as { cnt: number };
  res.json({
    needsSetup: row.cnt === 0,
    suggestedEmail: process.env.ADMIN_INITIAL_EMAIL || 'uzebbon@gmail.com',
  });
});

app.post('/api/admin/bootstrap', rateLimitAuth, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const firstName = String(req.body?.firstName || 'Super').trim();
    const lastName = String(req.body?.lastName || 'Admin').trim();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const result = runInTransaction(() => {
      const superCount = db
        .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'SUPER_ADMIN'")
        .get() as { cnt: number };
      if (superCount.cnt > 0) {
        throw Object.assign(new Error('Super Admin has already been initialized.'), { statusCode: 409 });
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
      if (existingEmail) {
        throw Object.assign(new Error('That email is already registered.'), { statusCode: 409 });
      }

      const hash = bcrypt.hashSync(password, 12);
      const uRes = db
        .prepare(
          `INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active, must_change_password)
           VALUES (?, ?, ?, ?, '+33 1 84 00 00 01', 'SUPER_ADMIN', 1, 0)`
        )
        .run(email, hash, firstName.slice(0, 60), lastName.slice(0, 60));

      const adminId = Number(uRes.lastInsertRowid);
      createAuditLog({
        adminId,
        adminEmail: email,
        adminName: `${firstName} ${lastName}`,
        adminRole: 'SUPER_ADMIN',
        action: 'SUPER_ADMIN_CLAIMED',
        targetType: 'ADMIN_USER',
        targetId: String(adminId),
        previousValue: null,
        newValue: `Initial Super Admin initialized (${email})`,
        result: 'SUCCESS',
      });

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(adminId);
      const { token } = createSessionForUser(adminId, 'Admin Console Session');
      return { token, user: mapUserRow(userRow) };
    });

    res.status(201).json(result);
  } catch (err: any) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Admin bootstrap error:', err);
    res.status(500).json({ error: 'Failed to initialize Super Admin.' });
  }
});

app.post('/api/admin/login', rateLimitAuth, (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Administrator email and password are required.' });
    }

    const userRow = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email) as any;
    if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    if (!['SUPER_ADMIN', 'TRANSACTION_ADMIN', 'SUPPORT_ADMIN'].includes(userRow.role)) {
      return res.status(403).json({ error: 'Customer accounts cannot access the admin portal.' });
    }

    if (!userRow.is_active) {
      return res.status(403).json({ error: 'This administrator account has been deactivated.' });
    }

    const { token } = createSessionForUser(userRow.id, `Admin Console (${userRow.role})`);
    createAuditLog({
      adminId: userRow.id,
      adminEmail: userRow.email,
      adminName: `${userRow.first_name} ${userRow.last_name}`,
      adminRole: userRow.role,
      action: 'ADMIN_LOGIN',
      targetType: 'SESSION',
      targetId: String(userRow.id),
      previousValue: null,
      newValue: 'Administrator signed in',
      result: 'SUCCESS',
    });

    res.json({ token, user: mapUserRow(userRow) });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Administrator login failed.' });
  }
});

// ---------------- ADMIN PROTECTED ROUTES ----------------

const ALL_ADMIN_ROLES: AuthenticatedUser['role'][] = [
  'SUPER_ADMIN',
  'TRANSACTION_ADMIN',
  'SUPPORT_ADMIN',
];

app.get('/api/admin/stats', requireAuth, requireRole(...ALL_ADMIN_ROLES), (_req, res) => {
  try {
    const customerCounts = db
      .prepare(
        `SELECT
           COUNT(*) as totalCustomers,
           SUM(CASE WHEN a.status = 'ACTIVE' THEN 1 ELSE 0 END) as activeAccounts,
           SUM(CASE WHEN a.status = 'SUSPENDED' THEN 1 ELSE 0 END) as suspendedAccounts,
           SUM(CASE WHEN a.status = 'CLOSED' THEN 1 ELSE 0 END) as closedAccounts,
           COALESCE(SUM(a.balance_cents), 0) as totalBalanceCents
         FROM users u
         JOIN demo_accounts a ON a.user_id = u.id
         WHERE u.role = 'CUSTOMER'`
      )
      .get() as any;

    const txStats = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'DEPOSIT' AND status = 'APPROVED' THEN amount_cents ELSE 0 END), 0) as totalDeposits,
           COALESCE(SUM(CASE WHEN type IN ('WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER') AND status = 'APPROVED' THEN amount_cents ELSE 0 END), 0) as totalWithdrawals,
           SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pendingCount,
           SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) as approvedCount,
           SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejectedCount,
           SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelledCount
         FROM transactions`
      )
      .get() as any;

    const monthlyRaw = db
      .prepare(
        `SELECT strftime('%Y-%m', created_at) as month,
                COALESCE(SUM(CASE WHEN type = 'DEPOSIT' AND status = 'APPROVED' THEN amount_cents ELSE 0 END), 0) as depositsCents,
                COALESCE(SUM(CASE WHEN type != 'DEPOSIT' AND status = 'APPROVED' THEN amount_cents ELSE 0 END), 0) as withdrawalsCents
         FROM transactions
         GROUP BY strftime('%Y-%m', created_at)
         ORDER BY month ASC
         LIMIT 6`
      )
      .all() as any[];

    const recentLogs = db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 12')
      .all() as any[];

    res.json({
      totalCustomers: customerCounts.totalCustomers || 0,
      activeAccounts: customerCounts.activeAccounts || 0,
      suspendedAccounts: customerCounts.suspendedAccounts || 0,
      closedAccounts: customerCounts.closedAccounts || 0,
      totalBalanceCents: customerCounts.totalBalanceCents || 0,
      totalSimulatedDepositsCents: txStats.totalDeposits || 0,
      totalSimulatedWithdrawalsCents: txStats.totalWithdrawals || 0,
      pendingTransactions: txStats.pendingCount || 0,
      approvedTransactions: txStats.approvedCount || 0,
      rejectedTransactions: txStats.rejectedCount || 0,
      cancelledTransactions: txStats.cancelledCount || 0,
      monthlyFlow: monthlyRaw,
      recentActivities: recentLogs.map(mapAuditRow),
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    res.status(500).json({ error: 'Failed to load admin overview statistics.' });
  }
});

function mapAuditRow(row: any) {
  return {
    id: row.id,
    adminId: row.admin_id,
    adminEmail: row.admin_email,
    adminName: row.admin_name,
    adminRole: row.admin_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    previousValue: row.previous_value,
    newValue: row.new_value,
    result: row.result,
    createdAt: row.created_at,
  };
}

app.get('/api/admin/customers', requireAuth, requireRole(...ALL_ADMIN_ROLES), (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toUpperCase();

    let sql = `
      SELECT u.id as user_id, u.first_name, u.last_name, u.email, u.phone, u.is_active, u.created_at as user_created_at,
             a.id as account_id, a.demo_account_id, a.iban, a.balance_cents, a.status, a.card_tier, a.card_last4, a.card_frozen,
             a.address_line, a.city, a.postal_code,
             (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id) as tx_count
      FROM users u
      JOIN demo_accounts a ON a.user_id = u.id
      WHERE u.role = 'CUSTOMER'
    `;
    const params: any[] = [];
    if (q) {
      sql += ` AND (lower(u.first_name || ' ' || u.last_name) LIKE ? OR lower(u.email) LIKE ? OR lower(a.demo_account_id) LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (['ACTIVE', 'SUSPENDED', 'CLOSED'].includes(status)) {
      sql += ` AND a.status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY u.created_at DESC, u.id DESC`;

    const rows = db.prepare(sql).all(...params) as any[];
    res.json({
      customers: rows.map((r) => ({
        userId: r.user_id,
        firstName: r.first_name,
        lastName: r.last_name,
        email: r.email,
        phone: r.phone,
        isActive: Boolean(r.is_active),
        userCreatedAt: r.user_created_at,
        accountId: r.account_id,
        demoAccountId: r.demo_account_id,
        iban: r.iban,
        balanceCents: r.balance_cents,
        status: r.status,
        cardTier: r.card_tier,
        cardLast4: r.card_last4,
        cardFrozen: Boolean(r.card_frozen),
        addressLine: r.address_line,
        city: r.city,
        postalCode: r.postal_code,
        txCount: r.tx_count,
      })),
    });
  } catch (err) {
    console.error('Admin customers list error:', err);
    res.status(500).json({ error: 'Failed to load customers.' });
  }
});

app.get('/api/admin/customers/:userId', requireAuth, requireRole(...ALL_ADMIN_ROLES), (req, res) => {
  try {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }

    const row = db
      .prepare(
        `SELECT u.id as user_id, u.first_name, u.last_name, u.email, u.phone, u.is_active, u.created_at as user_created_at,
                a.*
         FROM users u
         JOIN demo_accounts a ON a.user_id = u.id
         WHERE u.id = ? AND u.role = 'CUSTOMER'`
      )
      .get(userId) as any;

    if (!row) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const txs = db
      .prepare(
        `SELECT t.*, (r.first_name || ' ' || r.last_name) as reviewed_by_name
         FROM transactions t
         LEFT JOIN users r ON r.id = t.reviewed_by_admin_id
         WHERE t.account_id = ?
         ORDER BY t.created_at DESC, t.id DESC`
      )
      .all(row.id) as any[];

    const logs = db
      .prepare(
        `SELECT * FROM audit_logs
         WHERE target_id = ? OR target_id = ? OR admin_email = ?
         ORDER BY created_at DESC, id DESC LIMIT 40`
      )
      .all(String(userId), row.demo_account_id, row.email) as any[];

    res.json({
      customer: {
        userId: row.user_id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        phone: row.phone,
        isActive: Boolean(row.is_active),
        userCreatedAt: row.user_created_at,
        accountId: row.id,
        demoAccountId: row.demo_account_id,
        iban: row.iban,
        bic: row.bic,
        balanceCents: row.balance_cents,
        status: row.status,
        cardTier: row.card_tier,
        cardLast4: row.card_last4,
        cardFrozen: Boolean(row.card_frozen),
        addressLine: row.address_line,
        city: row.city,
        postalCode: row.postal_code,
      },
      transactions: txs.map((t) => ({
        id: t.id,
        txCode: t.tx_code,
        accountId: t.account_id,
        demoAccountId: row.demo_account_id,
        customerName: `${row.first_name} ${row.last_name}`,
        type: t.type,
        category: t.category,
        amountCents: t.amount_cents,
        currency: t.currency,
        description: t.description,
        merchantOrCounterparty: t.merchant_or_counterparty,
        status: t.status,
        reviewedByAdminId: t.reviewed_by_admin_id,
        reviewedByName: t.reviewed_by_name || null,
        reviewNote: t.review_note,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
      activityLogs: logs.map(mapAuditRow),
    });
  } catch (err) {
    console.error('Customer detail error:', err);
    res.status(500).json({ error: 'Failed to load customer details.' });
  }
});

app.patch(
  '/api/admin/customers/:userId',
  requireAuth,
  requireRole('SUPER_ADMIN', 'SUPPORT_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const userId = Number(req.params.userId);
      const firstName = String(req.body?.firstName || '').trim();
      const lastName = String(req.body?.lastName || '').trim();
      const phone = String(req.body?.phone || '').trim();
      const addressLine = String(req.body?.addressLine || '').trim();
      const city = String(req.body?.city || '').trim();
      const postalCode = String(req.body?.postalCode || '').trim();

      if (firstName.length < 2 || lastName.length < 2 || phone.length < 6) {
        return res.status(400).json({ error: 'Valid name and phone number are required.' });
      }

      runInTransaction(() => {
        const existing = db
          .prepare(
            `SELECT u.*, a.demo_account_id, a.address_line, a.city, a.postal_code
             FROM users u JOIN demo_accounts a ON a.user_id = u.id
             WHERE u.id = ? AND u.role = 'CUSTOMER'`
          )
          .get(userId) as any;
        if (!existing) {
          throw Object.assign(new Error('Customer not found.'), { statusCode: 404 });
        }

        db.prepare(
          `UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(firstName.slice(0, 60), lastName.slice(0, 60), phone.slice(0, 30), userId);

        db.prepare(
          `UPDATE demo_accounts SET address_line = ?, city = ?, postal_code = ?, updated_at = datetime('now') WHERE user_id = ?`
        ).run(
          (addressLine || existing.address_line).slice(0, 140),
          (city || existing.city).slice(0, 80),
          (postalCode || existing.postal_code).slice(0, 20),
          userId
        );

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: 'CUSTOMER_PROFILE_UPDATED',
          targetType: 'CUSTOMER_ACCOUNT',
          targetId: existing.demo_account_id,
          previousValue: `${existing.first_name} ${existing.last_name} · ${existing.phone} · ${existing.city}`,
          newValue: `${firstName} ${lastName} · ${phone} · ${city || existing.city}`,
          result: 'SUCCESS',
        });
      });

      res.json({ success: true });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Update customer error:', err);
      res.status(500).json({ error: 'Failed to update customer profile.' });
    }
  }
);

app.post(
  '/api/admin/customers/:userId/status',
  requireAuth,
  requireRole('SUPER_ADMIN', 'SUPPORT_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const userId = Number(req.params.userId);
      const nextStatus = String(req.body?.status || '').toUpperCase();
      const reason = String(req.body?.reason || '').trim();

      if (!['ACTIVE', 'SUSPENDED', 'CLOSED'].includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid account status.' });
      }
      if (nextStatus === 'CLOSED' && req.authUser!.role !== 'SUPER_ADMIN') {
        return res.status(403).json({ error: 'Only Super Admin can permanently close an account.' });
      }

      runInTransaction(() => {
        const account = db
          .prepare('SELECT a.*, u.email FROM demo_accounts a JOIN users u ON u.id = a.user_id WHERE a.user_id = ?')
          .get(userId) as any;
        if (!account) {
          throw Object.assign(new Error('Account not found.'), { statusCode: 404 });
        }

        const prevStatus = account.status;
        db.prepare("UPDATE demo_accounts SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextStatus,
          account.id
        );

        db.prepare(
          `INSERT INTO notifications (user_id, title, message, category)
           VALUES (?, ?, ?, 'ACCOUNT')`
        ).run(
          userId,
          `Account Status: ${nextStatus}`,
          reason ? `Your account status changed to ${nextStatus}: ${reason}` : `Your account status is now ${nextStatus}.`
        );

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: `ACCOUNT_STATUS_${nextStatus}`,
          targetType: 'CUSTOMER_ACCOUNT',
          targetId: account.demo_account_id,
          previousValue: prevStatus,
          newValue: reason ? `${nextStatus} (${reason})` : nextStatus,
          result: 'SUCCESS',
        });
      });

      res.json({ success: true });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Status update error:', err);
      res.status(500).json({ error: 'Failed to update account status.' });
    }
  }
);

app.delete(
  '/api/admin/customers/:userId',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const userId = Number(req.params.userId);
      runInTransaction(() => {
        const row = db
          .prepare(
            `SELECT u.email, u.first_name, u.last_name, a.demo_account_id
             FROM users u LEFT JOIN demo_accounts a ON a.user_id = u.id
             WHERE u.id = ? AND u.role = 'CUSTOMER'`
          )
          .get(userId) as any;
        if (!row) {
          throw Object.assign(new Error('Customer not found.'), { statusCode: 404 });
        }

        db.prepare('DELETE FROM users WHERE id = ?').run(userId);

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: 'CUSTOMER_RECORD_DELETED',
          targetType: 'CUSTOMER_ACCOUNT',
          targetId: row.demo_account_id || String(userId),
          previousValue: `${row.first_name} ${row.last_name} (${row.email})`,
          newValue: 'DELETED',
          result: 'SUCCESS',
        });
      });

      res.json({ success: true });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Delete customer error:', err);
      res.status(500).json({ error: 'Failed to delete customer record.' });
    }
  }
);

app.post(
  '/api/admin/accounts/:accountId/adjust',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const accountId = Number(req.params.accountId);
      const deltaEuros = Number(req.body?.deltaEuros);
      const reason = String(req.body?.reason || '').trim();

      if (!Number.isFinite(deltaEuros) || deltaEuros === 0 || Math.abs(deltaEuros) > 50000) {
        return res.status(400).json({ error: 'Adjustment must be non-zero and within ±50,000.00 €.' });
      }
      if (reason.length < 4 || reason.length > 200) {
        return res.status(400).json({ error: 'A clear adjustment reason (4–200 chars) is required.' });
      }

      const deltaCents = Math.round(deltaEuros * 100);
      runInTransaction(() => {
        const account = db.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(accountId) as any;
        if (!account) {
          throw Object.assign(new Error('Account not found.'), { statusCode: 404 });
        }
        const nextBalance = account.balance_cents + deltaCents;
        if (nextBalance < 0) {
          throw Object.assign(new Error('Account balance cannot fall below 0.00 €.'), { statusCode: 400 });
        }

        db.prepare("UPDATE demo_accounts SET balance_cents = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextBalance,
          account.id
        );

        const txCode = `TX-ADJ-${crypto.randomInt(10000, 99999)}`;
        db.prepare(
          `INSERT INTO transactions (tx_code, account_id, type, category, amount_cents, description, merchant_or_counterparty, status, reviewed_by_admin_id, review_note)
           VALUES (?, ?, 'DEMO_ADJUSTMENT', 'Balance Adjustment', ?, ?, 'Nickel Operations', 'APPROVED', ?, ?)`
        ).run(
          txCode,
          account.id,
          Math.abs(deltaCents),
          `Balance Adjustment (${deltaCents >= 0 ? '+' : '-'}${(Math.abs(deltaCents) / 100).toFixed(2)} €): ${reason}`,
          req.authUser!.id,
          reason
        );

        db.prepare(
          `INSERT INTO notifications (user_id, title, message, category)
           VALUES (?, 'Account Balance Adjustment', ?, 'ACCOUNT')`
        ).run(
          account.user_id,
          `Nickel Operations recorded an adjustment of ${deltaCents >= 0 ? '+' : '-'}${(Math.abs(deltaCents) / 100).toFixed(2)} € (${reason}).`
        );

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: 'ACCOUNT_BALANCE_ADJUSTMENT',
          targetType: 'CUSTOMER_ACCOUNT',
          targetId: account.demo_account_id,
          previousValue: `${(account.balance_cents / 100).toFixed(2)} EUR`,
          newValue: `${(nextBalance / 100).toFixed(2)} EUR (${reason})`,
          result: 'SUCCESS',
        });
      });

      res.json({ success: true });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Balance adjust error:', err);
      res.status(500).json({ error: 'Failed to apply balance adjustment.' });
    }
  }
);

app.get('/api/admin/transactions', requireAuth, requireRole(...ALL_ADMIN_ROLES), (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toUpperCase();
    const type = String(req.query.type || '').trim().toUpperCase();

    let sql = `
      SELECT t.*, a.demo_account_id,
             (u.first_name || ' ' || u.last_name) as customer_name, u.email as customer_email,
             (r.first_name || ' ' || r.last_name) as reviewed_by_name
      FROM transactions t
      JOIN demo_accounts a ON a.id = t.account_id
      JOIN users u ON u.id = a.user_id
      LEFT JOIN users r ON r.id = t.reviewed_by_admin_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (q) {
      sql += ` AND (lower(t.tx_code) LIKE ? OR lower(u.first_name || ' ' || u.last_name) LIKE ? OR lower(a.demo_account_id) LIKE ? OR lower(t.description) LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(status)) {
      sql += ` AND t.status = ?`;
      params.push(status);
    }
    if (['DEPOSIT', 'WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER', 'DEMO_ADJUSTMENT'].includes(type)) {
      sql += ` AND t.type = ?`;
      params.push(type);
    }
    sql += ` ORDER BY t.created_at DESC, t.id DESC`;

    const rows = db.prepare(sql).all(...params) as any[];
    res.json({
      transactions: rows.map((t) => ({
        id: t.id,
        txCode: t.tx_code,
        accountId: t.account_id,
        demoAccountId: t.demo_account_id,
        customerName: t.customer_name,
        customerEmail: t.customer_email,
        type: t.type,
        category: t.category,
        amountCents: t.amount_cents,
        currency: t.currency,
        description: t.description,
        merchantOrCounterparty: t.merchant_or_counterparty,
        status: t.status,
        reviewedByAdminId: t.reviewed_by_admin_id,
        reviewedByName: t.reviewed_by_name || null,
        reviewNote: t.review_note,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
    });
  } catch (err) {
    console.error('Admin transactions list error:', err);
    res.status(500).json({ error: 'Failed to load transactions.' });
  }
});

app.get('/api/admin/transactions/export', requireAuth, requireRole(...ALL_ADMIN_ROLES), (req: AuthedRequest, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT t.tx_code, (u.first_name || ' ' || u.last_name) as customer_name, a.demo_account_id,
                t.type, t.amount_cents, t.currency, t.created_at, t.description, t.status
         FROM transactions t
         JOIN demo_accounts a ON a.id = t.account_id
         JOIN users u ON u.id = a.user_id
         ORDER BY t.created_at DESC, t.id DESC`
      )
      .all() as any[];

    const header = [
      'Transaction ID',
      'Customer Name',
      'Account ID',
      'Type',
      'Amount',
      'Currency',
      'Date',
      'Description',
      'Status',
    ].join(',');

    const lines = rows.map((r) =>
      [
        escapeCsvCell(r.tx_code),
        escapeCsvCell(r.customer_name),
        escapeCsvCell(r.demo_account_id),
        escapeCsvCell(r.type),
        escapeCsvCell((r.amount_cents / 100).toFixed(2)),
        escapeCsvCell(r.currency),
        escapeCsvCell(r.created_at),
        escapeCsvCell(r.description),
        escapeCsvCell(r.status),
      ].join(',')
    );

    createAuditLog({
      adminId: req.authUser!.id,
      adminEmail: req.authUser!.email,
      adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
      adminRole: req.authUser!.role,
      action: 'EXPORT_TRANSACTIONS_CSV',
      targetType: 'TRANSACTIONS',
      targetId: `${rows.length}_rows`,
      previousValue: null,
      newValue: `Exported ${rows.length} transaction rows`,
      result: 'SUCCESS',
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nickel-transactions.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    console.error('Export CSV error:', err);
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

app.post(
  '/api/admin/transactions/:txId/action',
  requireAuth,
  requireRole('SUPER_ADMIN', 'TRANSACTION_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const txId = Number(req.params.txId);
      const action = String(req.body?.action || '').toUpperCase();
      const note = String(req.body?.note || '').trim();

      if (!['APPROVE', 'REJECT', 'CANCEL'].includes(action)) {
        return res.status(400).json({ error: 'Invalid transaction action.' });
      }

      runInTransaction(() => {
        const tx = db
          .prepare(
            `SELECT t.*, a.user_id, a.balance_cents, a.demo_account_id, a.status as account_status,
                    (u.first_name || ' ' || u.last_name) as customer_name
             FROM transactions t
             JOIN demo_accounts a ON a.id = t.account_id
             JOIN users u ON u.id = a.user_id
             WHERE t.id = ?`
          )
          .get(txId) as any;

        if (!tx) {
          throw Object.assign(new Error('Transaction not found.'), { statusCode: 404 });
        }

        const prevStatus = tx.status;
        let nextStatus = prevStatus;
        let nextBalance = tx.balance_cents;
        const isCredit = tx.type === 'DEPOSIT';

        if (action === 'APPROVE') {
          if (prevStatus !== 'PENDING') {
            throw Object.assign(new Error('Only PENDING transactions can be approved.'), { statusCode: 400 });
          }
          if (tx.account_status !== 'ACTIVE') {
            throw Object.assign(new Error('Cannot approve transaction on non-active account.'), { statusCode: 400 });
          }
          if (!isCredit && tx.balance_cents < tx.amount_cents) {
            throw Object.assign(new Error('Insufficient account balance to approve debit.'), {
              statusCode: 400,
            });
          }
          nextStatus = 'APPROVED';
          nextBalance = isCredit ? tx.balance_cents + tx.amount_cents : tx.balance_cents - tx.amount_cents;

          if (tx.recipient_account_id) {
            const recipientAcc = db.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(tx.recipient_account_id) as any;
            if (!recipientAcc || recipientAcc.status !== 'ACTIVE') {
              throw Object.assign(new Error('Recipient account is not active.'), { statusCode: 400 });
            }
            db.prepare("UPDATE demo_accounts SET balance_cents = balance_cents + ?, updated_at = datetime('now') WHERE id = ?").run(
              tx.amount_cents,
              recipientAcc.id
            );
            db.prepare(
              `INSERT INTO transactions (tx_code, account_id, type, category, amount_cents, description, merchant_or_counterparty, status)
               VALUES (?, ?, 'DEPOSIT', 'SEPA Transfer Received', ?, ?, ?, 'APPROVED')`
            ).run(`${tx.tx_code}-RCV`, recipientAcc.id, tx.amount_cents, tx.description, tx.customer_name);

            db.prepare(
              `INSERT INTO notifications (user_id, title, message, category)
               VALUES (?, 'SEPA Transfer Received', ?, 'TRANSACTION')`
            ).run(
              recipientAcc.user_id,
              `Received ${(tx.amount_cents / 100).toFixed(2)} € from ${tx.customer_name}.`
            );
          }
        } else if (action === 'REJECT') {
          if (prevStatus !== 'PENDING') {
            throw Object.assign(new Error('Only PENDING transactions can be rejected.'), { statusCode: 400 });
          }
          nextStatus = 'REJECTED';
        } else if (action === 'CANCEL') {
          if (!['PENDING', 'APPROVED'].includes(prevStatus)) {
            throw Object.assign(new Error('Transaction is already finalized as rejected or cancelled.'), {
              statusCode: 400,
            });
          }
          if (tx.type === 'DEMO_ADJUSTMENT') {
            throw Object.assign(new Error('Balance adjustments cannot be cancelled directly.'), { statusCode: 400 });
          }
          if (prevStatus === 'APPROVED') {
            nextBalance = isCredit ? tx.balance_cents - tx.amount_cents : tx.balance_cents + tx.amount_cents;
            if (nextBalance < 0) {
              throw Object.assign(new Error('Cannot cancel deposit because balance would become negative.'), {
                statusCode: 400,
              });
            }
            if (tx.recipient_account_id) {
              const recipientAcc = db.prepare('SELECT * FROM demo_accounts WHERE id = ?').get(tx.recipient_account_id) as any;
              if (recipientAcc) {
                if (recipientAcc.balance_cents < tx.amount_cents) {
                  throw Object.assign(new Error('Cannot reverse internal transfer because recipient balance is insufficient.'), {
                    statusCode: 400,
                  });
                }
                db.prepare("UPDATE demo_accounts SET balance_cents = balance_cents - ?, updated_at = datetime('now') WHERE id = ?").run(
                  tx.amount_cents,
                  recipientAcc.id
                );
                db.prepare("UPDATE transactions SET status = 'CANCELLED', updated_at = datetime('now') WHERE tx_code = ?").run(
                  `${tx.tx_code}-RCV`
                );
              }
            }
          }
          nextStatus = 'CANCELLED';
        }

        db.prepare(
          `UPDATE transactions
           SET status = ?, reviewed_by_admin_id = ?, review_note = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextStatus, req.authUser!.id, note.slice(0, 200) || null, tx.id);

        if (nextBalance !== tx.balance_cents) {
          db.prepare("UPDATE demo_accounts SET balance_cents = ?, updated_at = datetime('now') WHERE id = ?").run(
            nextBalance,
            tx.account_id
          );
        }

        db.prepare(
          `INSERT INTO notifications (user_id, title, message, category)
           VALUES (?, ?, ?, 'TRANSACTION')`
        ).run(
          tx.user_id,
          `Transaction ${nextStatus}`,
          `Transaction ${tx.tx_code} (${(tx.amount_cents / 100).toFixed(2)} €) was ${nextStatus.toLowerCase()}${note ? `: ${note}` : '.'}`
        );

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: `TRANSACTION_${action}`,
          targetType: 'TRANSACTION',
          targetId: tx.tx_code,
          previousValue: prevStatus,
          newValue: note ? `${nextStatus} (${note})` : nextStatus,
          result: 'SUCCESS',
        });
      });

      res.json({ success: true });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Transaction action error:', err);
      res.status(500).json({ error: 'Failed to process transaction action.' });
    }
  }
);

// ---------------- SUPER ADMIN USER MANAGEMENT ----------------

app.get('/api/admin/users', requireAuth, requireRole('SUPER_ADMIN'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, email, first_name, last_name, phone, role, is_active, must_change_password, created_at
       FROM users
       WHERE role IN ('SUPER_ADMIN', 'TRANSACTION_ADMIN', 'SUPPORT_ADMIN')
       ORDER BY id ASC`
    )
    .all() as any[];

  res.json({
    admins: rows.map(mapUserRow),
  });
});

app.post('/api/admin/users', requireAuth, requireRole('SUPER_ADMIN'), (req: AuthedRequest, res) => {
  try {
    const firstName = String(req.body?.firstName || '').trim();
    const lastName = String(req.body?.lastName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || '').toUpperCase();
    const password = String(req.body?.password || '');

    if (firstName.length < 2 || lastName.length < 2 || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid name and email address are required.' });
    }
    if (!['SUPER_ADMIN', 'TRANSACTION_ADMIN', 'SUPPORT_ADMIN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid administrator role.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (exists) {
      return res.status(409).json({ error: 'Email already belongs to an existing account.' });
    }

    const hash = bcrypt.hashSync(password, 12);
    runInTransaction(() => {
      const r = db
        .prepare(
          `INSERT INTO users (email, password_hash, first_name, last_name, phone, role, is_active, must_change_password)
           VALUES (?, ?, ?, ?, '', ?, 1, 1)`
        )
        .run(email, hash, firstName.slice(0, 60), lastName.slice(0, 60), role);

      createAuditLog({
        adminId: req.authUser!.id,
        adminEmail: req.authUser!.email,
        adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
        adminRole: req.authUser!.role,
        action: 'ADMIN_USER_CREATED',
        targetType: 'ADMIN_USER',
        targetId: String(r.lastInsertRowid),
        previousValue: null,
        newValue: `${email} (${role})`,
        result: 'SUCCESS',
      });
    });

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Create admin error:', err);
    res.status(500).json({ error: 'Failed to create administrator account.' });
  }
});

app.patch('/api/admin/users/:adminId', requireAuth, requireRole('SUPER_ADMIN'), (req: AuthedRequest, res) => {
  try {
    const adminId = Number(req.params.adminId);
    const firstName = String(req.body?.firstName || '').trim();
    const lastName = String(req.body?.lastName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || '').toUpperCase();
    const isActive = Boolean(req.body?.isActive);

    if (firstName.length < 2 || lastName.length < 2 || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid name and email are required.' });
    }
    if (!['SUPER_ADMIN', 'TRANSACTION_ADMIN', 'SUPPORT_ADMIN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    if (adminId === req.authUser!.id && (!isActive || role !== 'SUPER_ADMIN')) {
      return res.status(400).json({ error: 'You cannot deactivate or demote your own Super Admin account.' });
    }

    runInTransaction(() => {
      const existing = db
        .prepare("SELECT * FROM users WHERE id = ? AND role != 'CUSTOMER'")
        .get(adminId) as any;
      if (!existing) {
        throw Object.assign(new Error('Administrator not found.'), { statusCode: 404 });
      }

      const conflict = db
        .prepare('SELECT id FROM users WHERE lower(email) = ? AND id != ?')
        .get(email, adminId);
      if (conflict) {
        throw Object.assign(new Error('Email is already used by another account.'), { statusCode: 409 });
      }

      db.prepare(
        `UPDATE users
         SET first_name = ?, last_name = ?, email = ?, role = ?, is_active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(firstName.slice(0, 60), lastName.slice(0, 60), email, role, isActive ? 1 : 0, adminId);

      if (!isActive) {
        db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL").run(
          adminId
        );
      }

      createAuditLog({
        adminId: req.authUser!.id,
        adminEmail: req.authUser!.email,
        adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
        adminRole: req.authUser!.role,
        action: 'ADMIN_USER_UPDATED',
        targetType: 'ADMIN_USER',
        targetId: String(adminId),
        previousValue: `${existing.email} · ${existing.role} · active=${Boolean(existing.is_active)}`,
        newValue: `${email} · ${role} · active=${isActive}`,
        result: 'SUCCESS',
      });
    });

    res.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    console.error('Update admin error:', err);
    res.status(500).json({ error: 'Failed to update administrator.' });
  }
});

app.post(
  '/api/admin/users/:adminId/reset-password',
  requireAuth,
  requireRole('SUPER_ADMIN'),
  (req: AuthedRequest, res) => {
    try {
      const adminId = Number(req.params.adminId);
      const newTemporaryPassword = String(req.body?.temporaryPassword || '');

      if (newTemporaryPassword && newTemporaryPassword.length < 8) {
        return res.status(400).json({ error: 'Reset password must be at least 8 characters.' });
      }

      const generated = newTemporaryPassword || `Nvl-${crypto.randomBytes(6).toString('base64url')}`;
      const hash = bcrypt.hashSync(generated, 12);

      runInTransaction(() => {
        const target = db
          .prepare("SELECT * FROM users WHERE id = ? AND role != 'CUSTOMER'")
          .get(adminId) as any;
        if (!target) {
          throw Object.assign(new Error('Administrator not found.'), { statusCode: 404 });
        }

        db.prepare(
          `UPDATE users
           SET password_hash = ?, must_change_password = 1, updated_at = datetime('now')
           WHERE id = ?`
        ).run(hash, adminId);

        db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL").run(
          adminId
        );

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: 'ADMIN_PASSWORD_RESET_TRIGGERED',
          targetType: 'ADMIN_USER',
          targetId: String(adminId),
          previousValue: null,
          newValue: `Password reset issued for ${target.email}; active sessions revoked`,
          result: 'SUCCESS',
        });
      });

      res.json({
        success: true,
        message: 'Temporary password set and all active sessions for this administrator revoked.',
        oneTimeTemporaryPassword: newTemporaryPassword ? undefined : generated,
      });
    } catch (err: any) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
      console.error('Admin password reset error:', err);
      res.status(500).json({ error: 'Failed to trigger administrator password reset.' });
    }
  }
);

// ---------------- AUDIT LOGS & ADMIN SECURITY SETTINGS ----------------

app.get('/api/admin/audit-logs', requireAuth, requireRole('SUPER_ADMIN'), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let sql = 'SELECT * FROM audit_logs';
  const params: any[] = [];
  if (q) {
    sql +=
      ' WHERE lower(admin_email) LIKE ? OR lower(action) LIKE ? OR lower(target_id) LIKE ? OR lower(new_value) LIKE ?';
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY created_at DESC, id DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as any[];
  res.json({ logs: rows.map(mapAuditRow) });
});

app.get('/api/admin/security/sessions', requireAuth, requireRole(...ALL_ADMIN_ROLES), (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, label, created_at, expires_at
       FROM sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > datetime('now')
       ORDER BY id DESC`
    )
    .all(req.authUser!.id) as any[];

  res.json({
    sessions: rows.map((s) => ({
      id: s.id,
      label: s.label,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      isCurrent: s.id === req.authUser!.sessionId,
    })),
  });
});

app.post(
  '/api/admin/security/change-password',
  requireAuth,
  requireRole(...ALL_ADMIN_ROLES),
  (req: AuthedRequest, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      const confirmPassword = String(req.body?.confirmPassword || '');
      const logoutOtherSessions = req.body?.logoutOtherSessions !== false;

      if (!currentPassword) {
        return res.status(400).json({ error: 'Current password is required.' });
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ error: 'New password and confirmation do not match.' });
      }

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as any;
      if (!userRow || !bcrypt.compareSync(currentPassword, userRow.password_hash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }

      const newHash = bcrypt.hashSync(newPassword, 12);
      let revokedCount = 0;

      runInTransaction(() => {
        db.prepare(
          `UPDATE users
           SET password_hash = ?, must_change_password = 0, updated_at = datetime('now')
           WHERE id = ?`
        ).run(newHash, userRow.id);

        if (logoutOtherSessions) {
          const info = db
            .prepare(
              `UPDATE sessions
               SET revoked_at = datetime('now')
               WHERE user_id = ? AND id != ? AND revoked_at IS NULL`
            )
            .run(userRow.id, req.authUser!.sessionId);
          revokedCount = Number(info.changes || 0);
        }

        createAuditLog({
          adminId: req.authUser!.id,
          adminEmail: req.authUser!.email,
          adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
          adminRole: req.authUser!.role,
          action: 'ADMIN_OWN_PASSWORD_CHANGED',
          targetType: 'ADMIN_USER',
          targetId: String(req.authUser!.id),
          previousValue: null,
          newValue: logoutOtherSessions
            ? `Password changed; ${revokedCount} other session(s) signed out`
            : 'Password changed',
          result: 'SUCCESS',
        });
      });

      res.json({
        success: true,
        revokedOtherSessions: revokedCount,
        message: 'Administrator password updated successfully.',
      });
    } catch (err) {
      console.error('Admin change password error:', err);
      res.status(500).json({ error: 'Failed to update administrator password.' });
    }
  }
);

app.post(
  '/api/admin/security/logout-other-sessions',
  requireAuth,
  requireRole(...ALL_ADMIN_ROLES),
  (req: AuthedRequest, res) => {
    const info = db
      .prepare(
        `UPDATE sessions
         SET revoked_at = datetime('now')
         WHERE user_id = ? AND id != ? AND revoked_at IS NULL`
      )
      .run(req.authUser!.id, req.authUser!.sessionId);

    const revoked = Number(info.changes || 0);
    createAuditLog({
      adminId: req.authUser!.id,
      adminEmail: req.authUser!.email,
      adminName: `${req.authUser!.firstName} ${req.authUser!.lastName}`,
      adminRole: req.authUser!.role,
      action: 'ADMIN_LOGOUT_OTHER_SESSIONS',
      targetType: 'SESSION',
      targetId: String(req.authUser!.id),
      previousValue: null,
      newValue: `Signed out ${revoked} other active session(s)`,
      result: 'SUCCESS',
    });

    res.json({ success: true, revokedCount: revoked });
  }
);

// ---------------- VITE / STATIC SERVING ----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nickel server running at http://localhost:${PORT}`);
  });
}

startServer();
