import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AccountStatus,
  AdminRecord,
  AuditLogEntry,
  BankTransaction,
  CardTier,
  ContactMessageRecord,
  CustomerAccount,
  CustomerNotification,
  TransactionStatus,
  TransactionType,
} from '../types/banking';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'thomaspascal079@gmail.com';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date })?.toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function generateAccountNumber(): string {
  const p1 = Math.floor(1000 + Math.random() * 9000);
  const p2 = Math.floor(1000 + Math.random() * 9000);
  return `NVL-FR-${p1}-${p2}`;
}

export function generateFrenchIban(): string {
  const block = () => String(Math.floor(1000 + Math.random() * 9000));
  const tail = String(Math.floor(100 + Math.random() * 900));
  return `FR76 1759 0001 ${block()} ${block()} ${block()} ${tail}`;
}

function mapCustomerDoc(id: string, data: Record<string, any>): CustomerAccount {
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    accountNumber: String(data.accountNumber || ''),
    firstName: String(data.firstName || ''),
    lastName: String(data.lastName || ''),
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    iban: String(data.iban || ''),
    bic: String(data.bic || 'NVLLFRPPXXX'),
    balanceCents: Number(data.balanceCents ?? 0),
    currency: 'EUR',
    status: (data.status || 'ACTIVE') as AccountStatus,
    cardTier: (data.cardTier || 'CLASSIC') as CardTier,
    cardLast4: String(data.cardLast4 || '0000'),
    cardExpiry: String(data.cardExpiry || '08/30'),
    cardCvv: String(data.cardCvv || '123'),
    cardFrozen: Boolean(data.cardFrozen),
    contactlessEnabled: data.contactlessEnabled !== false,
    onlinePaymentsEnabled: data.onlinePaymentsEnabled !== false,
    monthlyLimitCents: Number(data.monthlyLimitCents ?? 250000),
    addressLine: String(data.addressLine || ''),
    city: String(data.city || ''),
    postalCode: String(data.postalCode || ''),
    isActive: data.isActive !== false,
    lastTxId: String(data.lastTxId || ''),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapTxDoc(id: string, data: Record<string, any>): BankTransaction {
  return {
    id,
    txCode: String(data.txCode || ''),
    customerId: String(data.customerId || ''),
    ownerUid: String(data.ownerUid || ''),
    customerEmail: String(data.customerEmail || ''),
    accountNumber: String(data.accountNumber || ''),
    customerName: String(data.customerName || ''),
    type: data.type || 'CARD_PAYMENT',
    category: String(data.category || 'General'),
    amountCents: Number(data.amountCents ?? 0),
    currency: 'EUR',
    description: String(data.description || ''),
    merchantOrCounterparty: String(data.merchantOrCounterparty || ''),
    status: data.status || 'PENDING',
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewNote: String(data.reviewNote || ''),
    recipientCustomerId: String(data.recipientCustomerId || ''),
    transactionDate:
      typeof data.transactionDate === 'string' && data.transactionDate.trim()
        ? data.transactionDate.trim()
        : undefined,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function sortTransactionsDesc(a: BankTransaction, b: BankTransaction): number {
  const dayA = (a.transactionDate || a.createdAt).slice(0, 10);
  const dayB = (b.transactionDate || b.createdAt).slice(0, 10);
  if (dayB !== dayA) return dayB.localeCompare(dayA);
  return b.createdAt.localeCompare(a.createdAt);
}

export function getTransactionSignedImpactCents(
  type: TransactionType,
  amountCents: number,
  status: TransactionStatus,
  description?: string
): number | null {
  if (status !== 'APPROVED') return 0;
  if (type === 'DEPOSIT') return amountCents;
  if (type === 'WITHDRAWAL' || type === 'CARD_PAYMENT' || type === 'SEPA_TRANSFER') {
    return -amountCents;
  }
  const desc = (description || '').trim();
  if (/\(\s*\+/.test(desc)) return amountCents;
  if (/\(\s*-/.test(desc)) return -amountCents;
  const match = desc.match(/from\s+([0-9]+(?:\.[0-9]+)?)\s*€\s+to\s+([0-9]+(?:\.[0-9]+)?)\s*€/i);
  if (match) {
    const prev = Number(match[1]);
    const next = Number(match[2]);
    if (Number.isFinite(prev) && Number.isFinite(next)) {
      return next >= prev ? amountCents : -amountCents;
    }
  }
  return null;
}

function mapNotificationDoc(id: string, data: Record<string, any>): CustomerNotification {
  return {
    id,
    customerId: String(data.customerId || ''),
    ownerUid: String(data.ownerUid || ''),
    customerEmail: String(data.customerEmail || ''),
    title: String(data.title || ''),
    message: String(data.message || ''),
    category: data.category || 'ACCOUNT',
    isRead: Boolean(data.isRead),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapAuditDoc(id: string, data: Record<string, any>): AuditLogEntry {
  return {
    id,
    adminUid: String(data.adminUid || ''),
    adminEmail: String(data.adminEmail || ''),
    adminName: String(data.adminName || ''),
    adminRole: String(data.adminRole || ''),
    action: String(data.action || ''),
    targetType: String(data.targetType || ''),
    targetId: String(data.targetId || ''),
    previousValue: String(data.previousValue || ''),
    newValue: String(data.newValue || ''),
    result: data.result === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
    createdAt: toIsoString(data.createdAt),
  };
}

function mapAdminDoc(id: string, data: Record<string, any>): AdminRecord {
  return {
    uid: String(data.uid || id),
    email: String(data.email || ''),
    firstName: String(data.firstName || 'Admin'),
    lastName: String(data.lastName || 'User'),
    role: (data.role || 'SUPPORT_ADMIN') as AdminRecord['role'],
    isActive: data.isActive !== false,
    grantedAt: toIsoString(data.grantedAt),
  };
}

function mapContactDoc(id: string, data: Record<string, any>): ContactMessageRecord {
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    name: String(data.name || ''),
    email: String(data.email || ''),
    topic: String(data.topic || ''),
    message: String(data.message || ''),
    createdAt: toIsoString(data.createdAt),
  };
}

// ---------------- CUSTOMER AUTH & REAL-TIME SUBSCRIPTIONS ----------------

export async function findOrCreateCustomerForUser(
  user: FirebaseUser,
  onboarding?: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    addressLine?: string;
    city?: string;
    postalCode?: string;
  }
): Promise<CustomerAccount> {
  const emailLower = (user.email || '').trim().toLowerCase();
  const directPath = `customers/${user.uid}`;

  const applyOnboardingIfProvided = async (
    docId: string,
    existingData: Record<string, any>
  ): Promise<CustomerAccount> => {
    if (!onboarding) {
      return mapCustomerDoc(docId, existingData);
    }
    const patch: Record<string, any> = {};
    const fn = onboarding.firstName?.trim().slice(0, 60);
    const ln = onboarding.lastName?.trim().slice(0, 60);
    const ph = onboarding.phone?.trim().slice(0, 30);
    const addr = onboarding.addressLine?.trim().slice(0, 140);
    const ct = onboarding.city?.trim().slice(0, 80);
    const pc = onboarding.postalCode?.trim().slice(0, 20);
    if (fn) patch.firstName = fn;
    if (ln) patch.lastName = ln;
    if (ph !== undefined && ph.length > 0) patch.phone = ph;
    if (addr !== undefined && addr.length > 0) patch.addressLine = addr;
    if (ct !== undefined && ct.length > 0) patch.city = ct;
    if (pc !== undefined && pc.length > 0) patch.postalCode = pc;

    if (Object.keys(patch).length > 0 && (existingData.status || 'ACTIVE') === 'ACTIVE') {
      await updateDoc(doc(db, 'customers', docId), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      return mapCustomerDoc(docId, { ...existingData, ...patch });
    }
    return mapCustomerDoc(docId, existingData);
  };

  try {
    const directSnap = await getDoc(doc(db, 'customers', user.uid));
    if (directSnap.exists()) {
      return await applyOnboardingIfProvided(directSnap.id, directSnap.data());
    }

    const byUidQ = query(collection(db, 'customers'), where('ownerUid', '==', user.uid));
    const byUidSnap = await getDocs(byUidQ);
    if (!byUidSnap.empty) {
      const d = byUidSnap.docs[0];
      return await applyOnboardingIfProvided(d.id, d.data());
    }

    if (emailLower) {
      const byEmailQ = query(collection(db, 'customers'), where('email', '==', emailLower));
      const byEmailSnap = await getDocs(byEmailQ);
      if (!byEmailSnap.empty) {
        const d = byEmailSnap.docs[0];
        const data = d.data();
        if (!data.ownerUid) {
          await updateDoc(doc(db, 'customers', d.id), {
            ownerUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          return await applyOnboardingIfProvided(d.id, { ...data, ownerUid: user.uid });
        }
        return await applyOnboardingIfProvided(d.id, data);
      }
    }

    const displayParts = (user.displayName || 'Nickel Client').trim().split(/\s+/);
    const firstName = (onboarding?.firstName?.trim() || displayParts[0] || 'Nickel').slice(0, 60);
    const lastName = (onboarding?.lastName?.trim() || displayParts.slice(1).join(' ') || 'Client').slice(0, 60);
    const phone = (onboarding?.phone?.trim() || user.phoneNumber || '').slice(0, 30);
    const addressLine = (onboarding?.addressLine?.trim() || '').slice(0, 140);
    const city = (onboarding?.city?.trim() || '').slice(0, 80);
    const postalCode = (onboarding?.postalCode?.trim() || '').slice(0, 20);
    const accountNumber = generateAccountNumber();
    const iban = generateFrenchIban();
    const cardLast4 = String(Math.floor(1000 + Math.random() * 9000));
    const cardCvv = String(Math.floor(100 + Math.random() * 900));

    const batch = writeBatch(db);
    const customerPayload = {
      ownerUid: user.uid,
      accountNumber,
      firstName,
      lastName,
      email: emailLower || `${user.uid}@nickel.fr`,
      phone,
      iban,
      bic: 'NVLLFRPPXXX',
      balanceCents: 0,
      currency: 'EUR',
      status: 'ACTIVE',
      cardTier: 'CLASSIC',
      cardLast4,
      cardExpiry: '08/30',
      cardCvv,
      cardFrozen: false,
      contactlessEnabled: true,
      onlinePaymentsEnabled: true,
      monthlyLimitCents: 250000,
      addressLine,
      city,
      postalCode,
      isActive: true,
      lastTxId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'customers', user.uid), customerPayload);

    const notifId = generateSafeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      customerId: user.uid,
      ownerUid: user.uid,
      customerEmail: emailLower || `${user.uid}@nickel.fr`,
      title: 'Welcome to Nickel',
      message: `Your French IBAN (${accountNumber}) and Mastercard are active and ready.`,
      category: 'ACCOUNT',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const createdSnap = await getDoc(doc(db, 'customers', user.uid));
    return mapCustomerDoc(createdSnap.id, createdSnap.data() || customerPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, directPath);
  }
}

export function subscribeCustomerAccount(
  customerId: string,
  onData: (account: CustomerAccount | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `customers/${customerId}`;
  return onSnapshot(
    doc(db, 'customers', customerId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(mapCustomerDoc(snap.id, snap.data()));
      }
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeCustomerTransactions(
  ownerUid: string,
  verifiedEmail: string | null,
  onData: (txs: BankTransaction[]) => void
): Unsubscribe {
  const path = 'transactions';
  const byUidMap = new Map<string, BankTransaction>();
  const byEmailMap = new Map<string, BankTransaction>();

  const emit = () => {
    const merged = new Map<string, BankTransaction>([...byEmailMap, ...byUidMap]);
    const list = Array.from(merged.values()).sort(sortTransactionsDesc);
    onData(list);
  };

  const unsubUid = onSnapshot(
    query(collection(db, 'transactions'), where('ownerUid', '==', ownerUid)),
    (snap) => {
      byUidMap.clear();
      snap.docs.forEach((d) => byUidMap.set(d.id, mapTxDoc(d.id, d.data())));
      emit();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );

  let unsubEmail: Unsubscribe | null = null;
  if (verifiedEmail) {
    unsubEmail = onSnapshot(
      query(collection(db, 'transactions'), where('customerEmail', '==', verifiedEmail.toLowerCase())),
      (snap) => {
        byEmailMap.clear();
        snap.docs.forEach((d) => byEmailMap.set(d.id, mapTxDoc(d.id, d.data())));
        emit();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
  }

  return () => {
    unsubUid();
    if (unsubEmail) unsubEmail();
  };
}

export function subscribeCustomerNotifications(
  ownerUid: string,
  verifiedEmail: string | null,
  onData: (items: CustomerNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  const byUidMap = new Map<string, CustomerNotification>();
  const byEmailMap = new Map<string, CustomerNotification>();

  const emit = () => {
    const merged = new Map<string, CustomerNotification>([...byEmailMap, ...byUidMap]);
    const list = Array.from(merged.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40);
    onData(list);
  };

  const unsubUid = onSnapshot(
    query(collection(db, 'notifications'), where('ownerUid', '==', ownerUid)),
    (snap) => {
      byUidMap.clear();
      snap.docs.forEach((d) => byUidMap.set(d.id, mapNotificationDoc(d.id, d.data())));
      emit();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );

  let unsubEmail: Unsubscribe | null = null;
  if (verifiedEmail) {
    unsubEmail = onSnapshot(
      query(collection(db, 'notifications'), where('customerEmail', '==', verifiedEmail.toLowerCase())),
      (snap) => {
        byEmailMap.clear();
        snap.docs.forEach((d) => byEmailMap.set(d.id, mapNotificationDoc(d.id, d.data())));
        emit();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
  }

  return () => {
    unsubUid();
    if (unsubEmail) unsubEmail();
  };
}

export async function createCustomerOperation(
  account: CustomerAccount,
  input: {
    type: 'DEPOSIT' | 'WITHDRAWAL' | 'CARD_PAYMENT' | 'SEPA_TRANSFER';
    amountEuros: number;
    counterparty: string;
    recipientIban?: string;
    description: string;
    category: string;
    requireApproval?: boolean;
  }
): Promise<{ txCode: string; status: 'PENDING' | 'APPROVED' }> {
  const amountCents = Math.round(input.amountEuros * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 2500000) {
    throw new Error('Amount must be between 0.01 € and 25,000.00 €.');
  }
  if (account.status !== 'ACTIVE') {
    throw new Error(`Cannot execute operations while account is ${account.status}.`);
  }
  if (input.type === 'CARD_PAYMENT' && account.cardFrozen) {
    throw new Error('Your card is currently frozen.');
  }
  if (
    input.type === 'CARD_PAYMENT' &&
    !account.onlinePaymentsEnabled &&
    input.category.toLowerCase().includes('online')
  ) {
    throw new Error('Online payments are currently disabled on your card.');
  }
  if (input.type === 'CARD_PAYMENT' && amountCents > account.monthlyLimitCents) {
    throw new Error('Transaction exceeds your configured monthly card limit.');
  }
  const isDebit = input.type !== 'DEPOSIT';
  if (isDebit && account.balanceCents < amountCents) {
    throw new Error('Insufficient account balance.');
  }

  const description = input.description.trim().slice(0, 200);
  const counterparty = input.counterparty.trim().slice(0, 120);
  const category = (input.category.trim() || 'General').slice(0, 60);
  if (description.length < 3 || counterparty.length < 2) {
    throw new Error('Please provide a valid description and counterparty.');
  }

  const recipientIbanClean = (input.recipientIban || '').replace(/\s+/g, '').toUpperCase();
  const shouldPend = Boolean(input.requireApproval) || amountCents >= 50000 || (input.type === 'SEPA_TRANSFER' && recipientIbanClean.length > 0);
  const status: 'PENDING' | 'APPROVED' = shouldPend ? 'PENDING' : 'APPROVED';
  const txId = generateSafeId('tx');
  const txCode = `TX-2026-${Math.floor(100000 + Math.random() * 899999)}`;
  const fullDesc = recipientIbanClean ? `${description} (IBAN: ${recipientIbanClean.slice(0, 36)})`.slice(0, 200) : description;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'transactions', txId), {
      txCode,
      customerId: account.id,
      ownerUid: account.ownerUid,
      customerEmail: account.email.toLowerCase(),
      accountNumber: account.accountNumber,
      customerName: `${account.firstName} ${account.lastName}`.slice(0, 130),
      type: input.type,
      category,
      amountCents,
      currency: 'EUR',
      description: fullDesc,
      merchantOrCounterparty: counterparty,
      status,
      reviewedByUid: '',
      reviewedByName: '',
      reviewNote: '',
      recipientCustomerId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (status === 'APPROVED') {
      const nextBalance = isDebit ? account.balanceCents - amountCents : account.balanceCents + amountCents;
      batch.update(doc(db, 'customers', account.id), {
        balanceCents: nextBalance,
        lastTxId: txId,
        updatedAt: serverTimestamp(),
      });
    }

    const notifId = generateSafeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      customerId: account.id,
      ownerUid: account.ownerUid,
      customerEmail: account.email.toLowerCase(),
      title: status === 'PENDING' ? 'Operation Queued for Review' : 'Operation Settled',
      message: `${input.type.replace('_', ' ')} of ${(amountCents / 100).toFixed(2)} € (${counterparty}) is ${status}.`.slice(0, 400),
      category: 'TRANSACTION',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { txCode, status };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function updateCustomerCardControls(
  customerId: string,
  patch: Partial<
    Pick<
      CustomerAccount,
      'cardFrozen' | 'contactlessEnabled' | 'onlinePaymentsEnabled' | 'cardTier' | 'monthlyLimitCents'
    >
  >
): Promise<void> {
  const path = `customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnCustomerProfile(
  customerId: string,
  patch: { phone: string; addressLine: string; city: string; postalCode: string }
): Promise<void> {
  const phone = patch.phone.trim().slice(0, 30);
  const addressLine = patch.addressLine.trim().slice(0, 140);
  const city = patch.city.trim().slice(0, 80);
  const postalCode = patch.postalCode.trim().slice(0, 20);
  if (phone.length < 6 || addressLine.length < 3 || city.length < 2 || postalCode.length < 3) {
    throw new Error('Please provide valid phone number and residential address details.');
  }
  const path = `customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      phone,
      addressLine,
      city,
      postalCode,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markNotificationsRead(notifications: CustomerNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { isRead: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function submitSupportInquiry(
  ownerUid: string,
  payload: { name: string; email: string; topic: string; message: string }
): Promise<void> {
  const name = payload.name.trim().slice(0, 100);
  const email = payload.email.trim().toLowerCase().slice(0, 200);
  const topic = payload.topic.trim().slice(0, 100);
  const message = payload.message.trim().slice(0, 2000);
  if (name.length < 2 || email.length < 3 || message.length < 10) {
    throw new Error('Please provide your name, email, and a message (at least 10 characters).');
  }
  const id = generateSafeId('msg');
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      ownerUid,
      name,
      email,
      topic: topic || 'Support Request',
      message,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contactMessages/${id}`);
  }
}

// ---------------- ADMIN ACCESS & ONE-TIME SEEDING ----------------

export async function resolveAdminRecord(user: FirebaseUser): Promise<AdminRecord | null> {
  if (!user.emailVerified) {
    return null;
  }
  const emailLower = (user.email || '').trim().toLowerCase();
  const adminRef = doc(db, 'admins', user.uid);
  const path = `admins/${user.uid}`;

  try {
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      const rec = mapAdminDoc(snap.id, snap.data());
      return rec.isActive ? rec : null;
    }

    if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
      const parts = (user.displayName || 'Super Administrator').trim().split(/\s+/);
      const firstName = (parts[0] || 'Super').slice(0, 60);
      const lastName = (parts.slice(1).join(' ') || 'Administrator').slice(0, 60);
      const payload = {
        uid: user.uid,
        email: emailLower,
        firstName,
        lastName,
        role: 'SUPER_ADMIN',
        isActive: true,
        grantedAt: serverTimestamp(),
      };
      await setDoc(adminRef, payload);
      return {
        uid: user.uid,
        email: emailLower,
        firstName,
        lastName,
        role: 'SUPER_ADMIN',
        isActive: true,
        grantedAt: new Date().toISOString(),
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isPrimaryAdminClaimed(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'system', 'primaryAdmin'));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'system/primaryAdmin');
  }
}

export async function claimPrimaryAdminAccount(
  user: FirebaseUser,
  names?: { firstName?: string; lastName?: string }
): Promise<AdminRecord> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before activating the Primary Admin account.');
  }

  const emailLower = (user.email || '').trim().toLowerCase().slice(0, 200);
  if (emailLower.length < 3 || !emailLower.includes('@')) {
    throw new Error('A valid verified email address is required.');
  }

  const displayParts = (user.displayName || 'Primary Admin').trim().split(/\s+/);
  const firstName = (names?.firstName?.trim() || displayParts[0] || 'Primary').slice(0, 60);
  const lastName = (names?.lastName?.trim() || displayParts.slice(1).join(' ') || 'Admin').slice(0, 60);

  try {
    const existingAdminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (existingAdminSnap.exists()) {
      const existingRec = mapAdminDoc(existingAdminSnap.id, existingAdminSnap.data());
      if (!existingRec.isActive) {
        throw new Error('This administrator account is currently deactivated.');
      }
      return existingRec;
    }

    const claimSnap = await getDoc(doc(db, 'system', 'primaryAdmin'));
    if (claimSnap.exists()) {
      throw new Error(
        'A Primary Admin has already been initialized. Please ask an existing Super Admin to grant your account admin access under Admin Users.'
      );
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'system', 'primaryAdmin'), {
      claimed: true,
      claimedByUid: user.uid,
      claimedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email: emailLower,
      firstName,
      lastName,
      role: 'SUPER_ADMIN',
      isActive: true,
      grantedAt: serverTimestamp(),
    });

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: user.uid,
      adminEmail: emailLower,
      adminName: `${firstName} ${lastName}`.slice(0, 120),
      adminRole: 'SUPER_ADMIN',
      action: 'PRIMARY_ADMIN_CREATED',
      targetType: 'ADMIN_USER',
      targetId: user.uid,
      previousValue: 'Unclaimed',
      newValue: `${emailLower} (SUPER_ADMIN)`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      uid: user.uid,
      email: emailLower,
      firstName,
      lastName,
      role: 'SUPER_ADMIN',
      isActive: true,
      grantedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Primary Admin has already been initialized') ||
        err.message.includes('currently deactivated'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
  }
}

export const LEGACY_STARTER_CUSTOMER_IDS = [
  'cust_camille_laurent',
  'cust_lucas_moreau',
  'cust_ines_benali',
  'cust_thomas_lefevre',
  'cust_chloe_garnier',
] as const;

export const LEGACY_STARTER_TX_IDS = [
  'tx_1001',
  'tx_1002',
  'tx_1006',
  'tx_1007',
  'tx_1009',
  'tx_1010',
  'tx_1012',
  'tx_1013',
  'tx_1014',
  'tx_1016',
] as const;

export async function seedInitialDatabaseOnce(_admin: AdminRecord): Promise<void> {
  // Intentionally disabled: Nickel uses a real-time Firestore database with no auto-seeded demo records.
}

export async function adminClearStarterDemoData(admin: AdminRecord): Promise<number> {
  try {
    const batch = writeBatch(db);
    let count = 0;

    for (const cid of LEGACY_STARTER_CUSTOMER_IDS) {
      const snap = await getDoc(doc(db, 'customers', cid));
      if (snap.exists()) {
        batch.delete(snap.ref);
        count++;
      }
      const relatedTxSnap = await getDocs(query(collection(db, 'transactions'), where('customerId', '==', cid)));
      relatedTxSnap.docs.forEach((d) => {
        batch.delete(d.ref);
      });
      const relatedNotifSnap = await getDocs(query(collection(db, 'notifications'), where('customerId', '==', cid)));
      relatedNotifSnap.docs.forEach((d) => {
        batch.delete(d.ref);
      });
    }

    for (const tid of LEGACY_STARTER_TX_IDS) {
      const txSnap = await getDoc(doc(db, 'transactions', tid));
      if (txSnap.exists()) {
        batch.delete(txSnap.ref);
      }
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'LEGACY_SAMPLE_DATA_CLEARED',
      targetType: 'DATABASE',
      targetId: 'starter-records',
      previousValue: `${count} sample customer(s)`,
      newValue: 'All legacy starter demo records removed',
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'customers');
  }
}

// ---------------- ADMIN REAL-TIME SUBSCRIPTIONS ----------------

export function subscribeAllCustomers(onData: (rows: CustomerAccount[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'customers'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapCustomerDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'customers');
    }
  );
}

export function subscribeAllTransactions(onData: (rows: BankTransaction[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'transactions'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapTxDoc(d.id, d.data()))
        .sort(sortTransactionsDesc);
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'transactions');
    }
  );
}

export function subscribeAllAuditLogs(onData: (rows: AuditLogEntry[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'auditLogs'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapAuditDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 250);
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'auditLogs');
    }
  );
}

export function subscribeAllAdmins(onData: (rows: AdminRecord[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      onData(snap.docs.map((d) => mapAdminDoc(d.id, d.data())));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'admins');
    }
  );
}

export function subscribeAllContactMessages(onData: (rows: ContactMessageRecord[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'contactMessages'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapContactDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'contactMessages');
    }
  );
}

// ---------------- ADMIN REAL-TIME MUTATIONS ----------------

export async function adminCreateCustomer(
  admin: AdminRecord,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    addressLine: string;
    city: string;
    postalCode: string;
    balanceEuros: number;
    cardTier: CardTier;
  }
): Promise<CustomerAccount> {
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const email = input.email.trim().toLowerCase().slice(0, 200);
  const phone = input.phone.trim().slice(0, 30);
  const addressLine = input.addressLine.trim().slice(0, 140);
  const city = input.city.trim().slice(0, 80);
  const postalCode = input.postalCode.trim().slice(0, 20);
  const balanceCents = Math.round(Number(input.balanceEuros || 0) * 100);

  if (firstName.length < 1 || lastName.length < 1 || !email.includes('@')) {
    throw new Error('First name, last name, and a valid email are required.');
  }
  if (!Number.isFinite(balanceCents) || balanceCents < 0 || balanceCents > 1000000000) {
    throw new Error('Balance must be between 0.00 € and 10,000,000.00 €.');
  }

  const custId = generateSafeId('cust');
  const accountNumber = generateAccountNumber();
  const iban = generateFrenchIban();
  const cardLast4 = String(Math.floor(1000 + Math.random() * 9000));
  const cardCvv = String(Math.floor(100 + Math.random() * 900));

  try {
    const batch = writeBatch(db);
    const payload = {
      ownerUid: '',
      accountNumber,
      firstName,
      lastName,
      email,
      phone,
      iban,
      bic: 'NVLLFRPPXXX',
      balanceCents,
      currency: 'EUR' as const,
      status: 'ACTIVE' as const,
      cardTier: input.cardTier || 'CLASSIC',
      cardLast4,
      cardExpiry: '08/30',
      cardCvv,
      cardFrozen: false,
      contactlessEnabled: true,
      onlinePaymentsEnabled: true,
      monthlyLimitCents: 250000,
      addressLine,
      city,
      postalCode,
      isActive: true,
      lastTxId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'customers', custId), payload);

    if (balanceCents > 0) {
      const txId = generateSafeId('tx');
      batch.set(doc(db, 'transactions', txId), {
        txCode: `TX-INIT-${Math.floor(10000 + Math.random() * 89999)}`,
        customerId: custId,
        ownerUid: '',
        customerEmail: email,
        accountNumber,
        customerName: `${firstName} ${lastName}`.slice(0, 130),
        type: 'DEPOSIT',
        category: 'Opening Balance',
        amountCents: balanceCents,
        currency: 'EUR',
        description: 'Initial Account Opening Balance',
        merchantOrCounterparty: 'Nickel Operations',
        status: 'APPROVED',
        reviewedByUid: admin.uid,
        reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
        reviewNote: 'Opening balance set by admin',
        recipientCustomerId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'CUSTOMER_CREATED',
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: accountNumber,
      previousValue: '',
      newValue: `${firstName} ${lastName} (${email}) · ${(balanceCents / 100).toFixed(2)} EUR`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return mapCustomerDoc(custId, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `customers/${custId}`);
  }
}

export async function adminEditCustomerAndBalance(
  admin: AdminRecord,
  customer: CustomerAccount,
  updates: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    addressLine: string;
    city: string;
    postalCode: string;
    balanceEuros: number;
    status: AccountStatus;
    cardTier: CardTier;
  }
): Promise<void> {
  const firstName = updates.firstName.trim().slice(0, 60);
  const lastName = updates.lastName.trim().slice(0, 60);
  const email = updates.email.trim().toLowerCase().slice(0, 200);
  const phone = updates.phone.trim().slice(0, 30);
  const addressLine = updates.addressLine.trim().slice(0, 140);
  const city = updates.city.trim().slice(0, 80);
  const postalCode = updates.postalCode.trim().slice(0, 20);
  const nextBalanceCents = Math.round(Number(updates.balanceEuros) * 100);

  if (firstName.length < 1 || lastName.length < 1 || !email.includes('@')) {
    throw new Error('Valid first name, last name, and email are required.');
  }
  if (!Number.isFinite(nextBalanceCents) || nextBalanceCents < 0 || nextBalanceCents > 1000000000) {
    throw new Error('Balance must be between 0.00 € and 10,000,000.00 €.');
  }

  const deltaCents = nextBalanceCents - customer.balanceCents;
  const path = `customers/${customer.id}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'customers', customer.id), {
      firstName,
      lastName,
      email,
      phone,
      addressLine,
      city,
      postalCode,
      balanceCents: nextBalanceCents,
      status: updates.status,
      isActive: updates.status === 'ACTIVE',
      cardTier: updates.cardTier,
      updatedAt: serverTimestamp(),
    });

    if (deltaCents !== 0) {
      const txId = generateSafeId('tx');
      const txCode = `TX-ADJ-${Math.floor(10000 + Math.random() * 89999)}`;
      batch.set(doc(db, 'transactions', txId), {
        txCode,
        customerId: customer.id,
        ownerUid: customer.ownerUid,
        customerEmail: email,
        accountNumber: customer.accountNumber,
        customerName: `${firstName} ${lastName}`.slice(0, 130),
        type: 'BALANCE_ADJUSTMENT',
        category: 'Balance Edit',
        amountCents: Math.abs(deltaCents),
        currency: 'EUR',
        description: `Balance updated from ${(customer.balanceCents / 100).toFixed(2)} € to ${(nextBalanceCents / 100).toFixed(2)} €`.slice(0, 200),
        merchantOrCounterparty: 'Nickel Operations',
        status: 'APPROVED',
        reviewedByUid: admin.uid,
        reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
        reviewNote: 'Edited directly from Admin Dashboard',
        recipientCustomerId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        customerId: customer.id,
        ownerUid: customer.ownerUid,
        customerEmail: email,
        title: 'Account Balance Updated',
        message: `Your account balance was updated to ${(nextBalanceCents / 100).toFixed(2)} €.`.slice(0, 400),
        category: 'ACCOUNT',
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'CUSTOMER_PROFILE_UPDATED',
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: customer.accountNumber,
      previousValue: `${customer.firstName} ${customer.lastName} · ${(customer.balanceCents / 100).toFixed(2)} EUR · ${customer.status}`.slice(0, 300),
      newValue: `${firstName} ${lastName} · ${(nextBalanceCents / 100).toFixed(2)} EUR · ${updates.status}`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminAdjustCustomerBalance(
  admin: AdminRecord,
  customer: CustomerAccount,
  deltaEuros: number,
  reason: string
): Promise<void> {
  const deltaCents = Math.round(deltaEuros * 100);
  if (!Number.isFinite(deltaCents) || deltaCents === 0 || Math.abs(deltaCents) > 5000000) {
    throw new Error('Adjustment must be non-zero and within ±50,000.00 €.');
  }
  const cleanReason = reason.trim().slice(0, 200);
  if (cleanReason.length < 4) {
    throw new Error('A clear adjustment reason (at least 4 chars) is required.');
  }
  const nextBalance = customer.balanceCents + deltaCents;
  if (nextBalance < 0) {
    throw new Error('Account balance cannot fall below 0.00 €.');
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'customers', customer.id), {
      balanceCents: nextBalance,
      updatedAt: serverTimestamp(),
    });

    const txId = generateSafeId('tx');
    const txCode = `TX-ADJ-${Math.floor(10000 + Math.random() * 89999)}`;
    batch.set(doc(db, 'transactions', txId), {
      txCode,
      customerId: customer.id,
      ownerUid: customer.ownerUid,
      customerEmail: customer.email.toLowerCase(),
      accountNumber: customer.accountNumber,
      customerName: `${customer.firstName} ${customer.lastName}`.slice(0, 130),
      type: 'BALANCE_ADJUSTMENT',
      category: 'Balance Adjustment',
      amountCents: Math.abs(deltaCents),
      currency: 'EUR',
      description: `Balance Adjustment (${deltaCents >= 0 ? '+' : '-'}${(Math.abs(deltaCents) / 100).toFixed(2)} €): ${cleanReason}`.slice(0, 200),
      merchantOrCounterparty: 'Nickel Operations',
      status: 'APPROVED',
      reviewedByUid: admin.uid,
      reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      reviewNote: cleanReason,
      recipientCustomerId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifId = generateSafeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      customerId: customer.id,
      ownerUid: customer.ownerUid,
      customerEmail: customer.email.toLowerCase(),
      title: 'Account Balance Adjustment',
      message: `Nickel Operations recorded an adjustment of ${deltaCents >= 0 ? '+' : '-'}${(Math.abs(deltaCents) / 100).toFixed(2)} € (${cleanReason}).`.slice(0, 400),
      category: 'ACCOUNT',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'ACCOUNT_BALANCE_ADJUSTMENT',
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: customer.accountNumber,
      previousValue: `${(customer.balanceCents / 100).toFixed(2)} EUR`,
      newValue: `${(nextBalance / 100).toFixed(2)} EUR (${cleanReason})`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${customer.id}`);
  }
}

export async function adminUpdateCustomerStatus(
  admin: AdminRecord,
  customer: CustomerAccount,
  nextStatus: AccountStatus,
  reason?: string
): Promise<void> {
  const cleanReason = (reason || '').trim().slice(0, 200);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'customers', customer.id), {
      status: nextStatus,
      isActive: nextStatus === 'ACTIVE',
      updatedAt: serverTimestamp(),
    });

    const notifId = generateSafeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      customerId: customer.id,
      ownerUid: customer.ownerUid,
      customerEmail: customer.email.toLowerCase(),
      title: `Account Status: ${nextStatus}`,
      message: (cleanReason ? `Your account status changed to ${nextStatus}: ${cleanReason}` : `Your account status is now ${nextStatus}.`).slice(0, 400),
      category: 'ACCOUNT',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: `ACCOUNT_STATUS_${nextStatus}`,
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: customer.accountNumber,
      previousValue: customer.status,
      newValue: (cleanReason ? `${nextStatus} (${cleanReason})` : nextStatus).slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${customer.id}`);
  }
}

export async function adminDeleteCustomerRecord(
  admin: AdminRecord,
  customer: CustomerAccount
): Promise<void> {
  try {
    const txSnap = await getDocs(query(collection(db, 'transactions'), where('customerId', '==', customer.id)));
    const notifSnap = await getDocs(query(collection(db, 'notifications'), where('customerId', '==', customer.id)));

    const batch = writeBatch(db);
    batch.delete(doc(db, 'customers', customer.id));
    txSnap.docs.forEach((d) => batch.delete(d.ref));
    notifSnap.docs.forEach((d) => batch.delete(d.ref));

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'CUSTOMER_RECORD_DELETED',
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: customer.accountNumber,
      previousValue: `${customer.firstName} ${customer.lastName} (${customer.email})`.slice(0, 300),
      newValue: 'DELETED',
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customers/${customer.id}`);
  }
}

export async function adminProcessTransactionAction(
  admin: AdminRecord,
  tx: BankTransaction,
  customer: CustomerAccount,
  action: 'APPROVE' | 'REJECT' | 'CANCEL',
  note?: string
): Promise<void> {
  const cleanNote = (note || '').trim().slice(0, 240);
  const isCredit = tx.type === 'DEPOSIT';
  const prevStatus = tx.status;
  let nextStatus = prevStatus;
  let nextBalance = customer.balanceCents;

  if (action === 'APPROVE') {
    if (prevStatus !== 'PENDING') throw new Error('Only PENDING transactions can be approved.');
    if (customer.status !== 'ACTIVE') throw new Error('Cannot approve transaction on non-active account.');
    if (!isCredit && customer.balanceCents < tx.amountCents) {
      throw new Error('Insufficient account balance to approve debit.');
    }
    nextStatus = 'APPROVED';
    nextBalance = isCredit ? customer.balanceCents + tx.amountCents : customer.balanceCents - tx.amountCents;
  } else if (action === 'REJECT') {
    if (prevStatus !== 'PENDING') throw new Error('Only PENDING transactions can be rejected.');
    nextStatus = 'REJECTED';
  } else if (action === 'CANCEL') {
    if (!['PENDING', 'APPROVED'].includes(prevStatus)) {
      throw new Error('Transaction is already finalized.');
    }
    if (tx.type === 'BALANCE_ADJUSTMENT' || tx.type === 'DEMO_ADJUSTMENT') {
      throw new Error('Balance adjustments cannot be cancelled directly.');
    }
    if (prevStatus === 'APPROVED') {
      nextBalance = isCredit ? customer.balanceCents - tx.amountCents : customer.balanceCents + tx.amountCents;
      if (nextBalance < 0) {
        throw new Error('Cannot cancel deposit because balance would become negative.');
      }
    }
    nextStatus = 'CANCELLED';
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions', tx.id), {
      status: nextStatus,
      reviewedByUid: admin.uid,
      reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      reviewNote: cleanNote,
      updatedAt: serverTimestamp(),
    });

    if (nextBalance !== customer.balanceCents) {
      batch.update(doc(db, 'customers', customer.id), {
        balanceCents: nextBalance,
        updatedAt: serverTimestamp(),
      });
    }

    const notifId = generateSafeId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      customerId: customer.id,
      ownerUid: customer.ownerUid,
      customerEmail: customer.email.toLowerCase(),
      title: `Transaction ${nextStatus}`,
      message: `Transaction ${tx.txCode} (${(tx.amountCents / 100).toFixed(2)} €) was ${nextStatus.toLowerCase()}${cleanNote ? `: ${cleanNote}` : '.'}`.slice(0, 400),
      category: 'TRANSACTION',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: `TRANSACTION_${action}`,
      targetType: 'TRANSACTION',
      targetId: tx.txCode,
      previousValue: prevStatus,
      newValue: (cleanNote ? `${nextStatus} (${cleanNote})` : nextStatus).slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function adminEditTransaction(
  admin: AdminRecord,
  tx: BankTransaction,
  customer: CustomerAccount | undefined,
  updates: {
    type: TransactionType;
    category: string;
    amountEuros: number;
    description: string;
    merchantOrCounterparty: string;
    status: TransactionStatus;
    transactionDate: string;
    reviewNote: string;
    syncCustomerBalance: boolean;
  }
): Promise<void> {
  const amountCents = Math.round(Number(updates.amountEuros) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 1000000000) {
    throw new Error('Amount must be between 0.01 € and 10,000,000.00 €.');
  }

  const category = updates.category.trim().slice(0, 60);
  const description = updates.description.trim().slice(0, 200);
  const merchantOrCounterparty = updates.merchantOrCounterparty.trim().slice(0, 120);
  const reviewNote = updates.reviewNote.trim().slice(0, 240);
  const cleanDate = updates.transactionDate.trim().slice(0, 32);

  if (category.length < 1 || description.length < 1 || merchantOrCounterparty.length < 1) {
    throw new Error('Counterparty, category, and description are required.');
  }
  if (cleanDate.length < 4 || !/^[0-9T:\-.Z ]+$/.test(cleanDate)) {
    throw new Error('Please enter a valid transaction date (YYYY-MM-DD).');
  }

  let nextBalanceCents: number | null = null;
  if (updates.syncCustomerBalance && customer) {
    const oldImpact = getTransactionSignedImpactCents(
      tx.type,
      tx.amountCents,
      tx.status,
      tx.description
    );
    const newImpact = getTransactionSignedImpactCents(
      updates.type,
      amountCents,
      updates.status,
      description
    );
    if (oldImpact !== null && newImpact !== null) {
      const deltaCents = newImpact - oldImpact;
      if (deltaCents !== 0) {
        const candidate = customer.balanceCents + deltaCents;
        if (candidate < 0 || candidate > 1000000000) {
          throw new Error(
            'Resulting customer balance must remain between 0.00 € and 10,000,000.00 €.'
          );
        }
        nextBalanceCents = candidate;
      }
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions', tx.id), {
      type: updates.type,
      category,
      amountCents,
      description,
      merchantOrCounterparty,
      status: updates.status,
      reviewedByUid: admin.uid.slice(0, 128),
      reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      reviewNote,
      transactionDate: cleanDate,
      updatedAt: serverTimestamp(),
    });

    if (customer && nextBalanceCents !== null) {
      batch.update(doc(db, 'customers', customer.id), {
        balanceCents: nextBalanceCents,
        updatedAt: serverTimestamp(),
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'TRANSACTION_EDITED',
      targetType: 'TRANSACTION',
      targetId: tx.txCode,
      previousValue: `${tx.type} · ${(tx.amountCents / 100).toFixed(2)} EUR · ${tx.status} · ${(tx.transactionDate || tx.createdAt).slice(0, 10)} · ${tx.merchantOrCounterparty}`.slice(0, 300),
      newValue: `${updates.type} · ${(amountCents / 100).toFixed(2)} EUR · ${updates.status} · ${cleanDate} · ${merchantOrCounterparty}`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function adminCreateTransaction(
  admin: AdminRecord,
  customer: CustomerAccount,
  input: {
    type: 'DEPOSIT' | 'WITHDRAWAL' | 'CARD_PAYMENT' | 'SEPA_TRANSFER';
    category: string;
    amountEuros: number;
    description: string;
    merchantOrCounterparty: string;
    status: TransactionStatus;
    transactionDate: string;
    reviewNote: string;
    syncCustomerBalance: boolean;
  }
): Promise<string> {
  const amountCents = Math.round(Number(input.amountEuros) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 1000000000) {
    throw new Error('Amount must be between 0.01 € and 10,000,000.00 €.');
  }

  const category = (input.category.trim() || 'General').slice(0, 60);
  const description = input.description.trim().slice(0, 200);
  const merchantOrCounterparty = input.merchantOrCounterparty.trim().slice(0, 120);
  const reviewNote = input.reviewNote.trim().slice(0, 240);
  const cleanDate = input.transactionDate.trim().slice(0, 32);

  if (description.length < 1 || merchantOrCounterparty.length < 1) {
    throw new Error('Counterparty and description are required.');
  }
  if (cleanDate.length < 4 || !/^[0-9T:\-.Z ]+$/.test(cleanDate)) {
    throw new Error('Please enter a valid transaction date (YYYY-MM-DD).');
  }

  let nextBalanceCents: number | null = null;
  if (input.syncCustomerBalance && input.status === 'APPROVED') {
    const impact = getTransactionSignedImpactCents(input.type, amountCents, input.status, description);
    if (impact !== null && impact !== 0) {
      const candidate = customer.balanceCents + impact;
      if (candidate < 0 || candidate > 1000000000) {
        throw new Error(
          'Resulting customer balance must remain between 0.00 € and 10,000,000.00 €.'
        );
      }
      nextBalanceCents = candidate;
    }
  }

  const txId = generateSafeId('tx');
  const txCode = `TX-2026-${Math.floor(100000 + Math.random() * 899999)}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'transactions', txId), {
      txCode,
      customerId: customer.id,
      ownerUid: customer.ownerUid,
      customerEmail: customer.email.toLowerCase(),
      accountNumber: customer.accountNumber,
      customerName: `${customer.firstName} ${customer.lastName}`.slice(0, 130),
      type: input.type,
      category,
      amountCents,
      currency: 'EUR',
      description,
      merchantOrCounterparty,
      status: input.status,
      reviewedByUid: admin.uid.slice(0, 128),
      reviewedByName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      reviewNote,
      recipientCustomerId: '',
      transactionDate: cleanDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (nextBalanceCents !== null) {
      batch.update(doc(db, 'customers', customer.id), {
        balanceCents: nextBalanceCents,
        updatedAt: serverTimestamp(),
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'TRANSACTION_CREATED_ADMIN',
      targetType: 'TRANSACTION',
      targetId: txCode,
      previousValue: customer.accountNumber,
      newValue: `${input.type} · ${(amountCents / 100).toFixed(2)} EUR · ${input.status} · ${cleanDate} · ${merchantOrCounterparty}`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return txCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${txId}`);
  }
}

export async function adminDeleteTransaction(
  admin: AdminRecord,
  tx: BankTransaction,
  customer: CustomerAccount | undefined,
  reverseCustomerBalance: boolean
): Promise<void> {
  let nextBalanceCents: number | null = null;
  if (reverseCustomerBalance && customer) {
    const impact = getTransactionSignedImpactCents(
      tx.type,
      tx.amountCents,
      tx.status,
      tx.description
    );
    if (impact !== null && impact !== 0) {
      const candidate = customer.balanceCents - impact;
      if (candidate < 0 || candidate > 1000000000) {
        throw new Error(
          'Cannot reverse balance for this transaction because resulting balance would be out of range.'
        );
      }
      nextBalanceCents = candidate;
    }
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'transactions', tx.id));

    if (customer && nextBalanceCents !== null) {
      batch.update(doc(db, 'customers', customer.id), {
        balanceCents: nextBalanceCents,
        updatedAt: serverTimestamp(),
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: admin.uid,
      adminEmail: admin.email,
      adminName: `${admin.firstName} ${admin.lastName}`.slice(0, 120),
      adminRole: admin.role,
      action: 'TRANSACTION_DELETED',
      targetType: 'TRANSACTION',
      targetId: tx.txCode,
      previousValue: `${tx.customerName} · ${tx.type} · ${(tx.amountCents / 100).toFixed(2)} EUR · ${tx.status}`.slice(0, 300),
      newValue: nextBalanceCents !== null ? `DELETED (Balance updated to ${(nextBalanceCents / 100).toFixed(2)} EUR)`.slice(0, 300) : 'DELETED',
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transactions/${tx.id}`);
  }
}

export async function adminUpsertAdminRecord(
  actor: AdminRecord,
  target: {
    uid: string;
    email: string;
    firstName: string;
    lastName: string;
    role: 'SUPER_ADMIN' | 'TRANSACTION_ADMIN' | 'SUPPORT_ADMIN';
    isActive: boolean;
  },
  isNew: boolean
): Promise<void> {
  const uid = target.uid.trim().replace(/[^a-zA-Z0-9_\-]/g, '');
  const email = target.email.trim().toLowerCase().slice(0, 200);
  const firstName = target.firstName.trim().slice(0, 60);
  const lastName = target.lastName.trim().slice(0, 60);
  if (!uid || !email.includes('@') || !firstName || !lastName) {
    throw new Error('Valid Firebase UID, name, and email are required.');
  }

  try {
    if (isNew) {
      const existingSnap = await getDoc(doc(db, 'admins', uid));
      if (existingSnap.exists()) {
        throw new Error('An administrator record already exists for this Firebase UID.');
      }
    }

    const batch = writeBatch(db);
    if (isNew) {
      batch.set(doc(db, 'admins', uid), {
        uid,
        email,
        firstName,
        lastName,
        role: target.role,
        isActive: target.isActive,
        grantedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'admins', uid), {
        email,
        firstName,
        lastName,
        role: target.role,
        isActive: target.isActive,
      });
    }

    const logId = generateSafeId('audit');
    batch.set(doc(db, 'auditLogs', logId), {
      adminUid: actor.uid,
      adminEmail: actor.email,
      adminName: `${actor.firstName} ${actor.lastName}`.slice(0, 120),
      adminRole: actor.role,
      action: isNew ? 'ADMIN_USER_CREATED' : 'ADMIN_USER_UPDATED',
      targetType: 'ADMIN_USER',
      targetId: uid,
      previousValue: '',
      newValue: `${email} (${target.role}, active=${target.isActive})`.slice(0, 300),
      result: 'SUCCESS',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }
}
