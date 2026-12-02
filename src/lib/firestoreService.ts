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
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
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

  try {
    const directSnap = await getDoc(doc(db, 'customers', user.uid));
    if (directSnap.exists()) {
      return mapCustomerDoc(directSnap.id, directSnap.data());
    }

    const byUidQ = query(collection(db, 'customers'), where('ownerUid', '==', user.uid));
    const byUidSnap = await getDocs(byUidQ);
    if (!byUidSnap.empty) {
      const d = byUidSnap.docs[0];
      return mapCustomerDoc(d.id, d.data());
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
          return mapCustomerDoc(d.id, { ...data, ownerUid: user.uid });
        }
        return mapCustomerDoc(d.id, data);
      }
    }

    const displayParts = (user.displayName || 'Nickel Customer').trim().split(/\s+/);
    const firstName = (onboarding?.firstName?.trim() || displayParts[0] || 'Nickel').slice(0, 60);
    const lastName = (onboarding?.lastName?.trim() || displayParts.slice(1).join(' ') || 'Client').slice(0, 60);
    const phone = (onboarding?.phone?.trim() || user.phoneNumber || '+33 6 00 00 00 00').slice(0, 30);
    const addressLine = (onboarding?.addressLine?.trim() || '18 Rue de Rivoli').slice(0, 140);
    const city = (onboarding?.city?.trim() || 'Paris').slice(0, 80);
    const postalCode = (onboarding?.postalCode?.trim() || '75004').slice(0, 20);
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
    const list = Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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

let seedInFlight: Promise<void> | null = null;

export async function seedInitialDatabaseOnce(admin: AdminRecord): Promise<void> {
  if (seedInFlight) return seedInFlight;

  seedInFlight = (async () => {
    const seedRef = doc(db, 'system', 'seedState');
    try {
      const seedSnap = await getDoc(seedRef);
      if (seedSnap.exists()) return;

      const existingCustomers = await getDocs(collection(db, 'customers'));
      const batch = writeBatch(db);

    if (existingCustomers.empty) {
      const starters = [
        {
          id: 'cust_camille_laurent',
          accountNumber: 'NVL-FR-4821-9034',
          firstName: 'Camille',
          lastName: 'Laurent',
          email: 'camille.laurent@nickel.fr',
          phone: '+33 6 42 18 90 12',
          iban: 'FR76 1759 0001 4821 9034 1182 409',
          balanceCents: 184265,
          status: 'ACTIVE' as AccountStatus,
          cardTier: 'METAL' as CardTier,
          cardLast4: '4829',
          cardExpiry: '09/29',
          addressLine: '24 Rue des Martyrs',
          city: 'Paris',
          postalCode: '75009',
        },
        {
          id: 'cust_lucas_moreau',
          accountNumber: 'NVL-FR-3190-5542',
          firstName: 'Lucas',
          lastName: 'Moreau',
          email: 'lucas.moreau@nickel.fr',
          phone: '+33 6 77 31 44 08',
          iban: 'FR76 1759 0001 3190 5542 7701 215',
          balanceCents: 62450,
          status: 'ACTIVE' as AccountStatus,
          cardTier: 'CLASSIC' as CardTier,
          cardLast4: '7194',
          cardExpiry: '11/28',
          addressLine: '12 Cours Vitton',
          city: 'Lyon',
          postalCode: '69006',
        },
        {
          id: 'cust_ines_benali',
          accountNumber: 'NVL-FR-7741-2088',
          firstName: 'Inès',
          lastName: 'Benali',
          email: 'ines.benali@nickel.fr',
          phone: '+33 6 19 85 62 30',
          iban: 'FR76 1759 0001 7741 2088 3319 804',
          balanceCents: 319040,
          status: 'ACTIVE' as AccountStatus,
          cardTier: 'CHROME' as CardTier,
          cardLast4: '2051',
          cardExpiry: '04/30',
          addressLine: '84 Rue Paradis',
          city: 'Marseille',
          postalCode: '13006',
        },
        {
          id: 'cust_thomas_lefevre',
          accountNumber: 'NVL-FR-5502-8810',
          firstName: 'Thomas',
          lastName: 'Lefèvre',
          email: 'thomas.lefevre@nickel.fr',
          phone: '+33 7 60 11 29 54',
          iban: 'FR76 1759 0001 5502 8810 9024 117',
          balanceCents: 9410,
          status: 'SUSPENDED' as AccountStatus,
          cardTier: 'MY_NIVELLE' as CardTier,
          cardLast4: '6382',
          cardExpiry: '07/27',
          addressLine: '5 Place Sainte-Catherine',
          city: 'Bordeaux',
          postalCode: '33000',
        },
        {
          id: 'cust_chloe_garnier',
          accountNumber: 'NVL-FR-6409-1275',
          firstName: 'Chloé',
          lastName: 'Garnier',
          email: 'chloe.garnier@nickel.fr',
          phone: '+33 6 51 94 17 83',
          iban: 'FR76 1759 0001 6409 1275 4490 632',
          balanceCents: 147890,
          status: 'ACTIVE' as AccountStatus,
          cardTier: 'CLASSIC' as CardTier,
          cardLast4: '9043',
          cardExpiry: '02/29',
          addressLine: '19 Rue Alsace-Lorraine',
          city: 'Toulouse',
          postalCode: '31000',
        },
      ];

      starters.forEach((c) => {
        batch.set(doc(db, 'customers', c.id), {
          ownerUid: '',
          accountNumber: c.accountNumber,
          firstName: c.firstName,
          lastName: c.lastName,
          email: c.email,
          phone: c.phone,
          iban: c.iban,
          bic: 'NVLLFRPPXXX',
          balanceCents: c.balanceCents,
          currency: 'EUR',
          status: c.status,
          cardTier: c.cardTier,
          cardLast4: c.cardLast4,
          cardExpiry: c.cardExpiry,
          cardCvv: String(Math.floor(100 + Math.random() * 900)),
          cardFrozen: c.status !== 'ACTIVE',
          contactlessEnabled: true,
          onlinePaymentsEnabled: true,
          monthlyLimitCents: 250000,
          addressLine: c.addressLine,
          city: c.city,
          postalCode: c.postalCode,
          isActive: c.status === 'ACTIVE',
          lastTxId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      const starterTxs = [
        { id: 'tx_1001', code: 'TX-2026-1001', cust: starters[0], type: 'DEPOSIT', cat: 'Salary & Income', amt: 245000, desc: 'Monthly Payroll SEPA Credit', party: 'Studio Valmy SAS', status: 'APPROVED' },
        { id: 'tx_1002', code: 'TX-2026-1002', cust: starters[0], type: 'CARD_PAYMENT', cat: 'Groceries', amt: 6840, desc: 'Carrefour City Paris 9e', party: 'Carrefour City', status: 'APPROVED' },
        { id: 'tx_1006', code: 'TX-2026-1006', cust: starters[0], type: 'SEPA_TRANSFER', cat: 'Rent & Housing', amt: 65000, desc: 'Studio Rent Share', party: 'Atelier Nord Immobilier', status: 'PENDING' },
        { id: 'tx_1007', code: 'TX-2026-1007', cust: starters[1], type: 'DEPOSIT', cat: 'Cash Point Deposit', amt: 40000, desc: 'Partner Tabac Deposit Lyon 6e', party: 'Presse & Tabac Brotteaux', status: 'APPROVED' },
        { id: 'tx_1009', code: 'TX-2026-1009', cust: starters[1], type: 'WITHDRAWAL', cat: 'ATM & Cash', amt: 8000, desc: 'Partner Cash Withdrawal', party: 'Tabac Bellecour #108', status: 'PENDING' },
        { id: 'tx_1010', code: 'TX-2026-1010', cust: starters[2], type: 'DEPOSIT', cat: 'Salary & Income', amt: 310000, desc: 'Freelance Design Retainer', party: 'Maison Soleil SARL', status: 'APPROVED' },
        { id: 'tx_1012', code: 'TX-2026-1012', cust: starters[2], type: 'SEPA_TRANSFER', cat: 'Family & Transfers', amt: 92000, desc: 'Contractor Payout', party: 'Kamel Benali', status: 'PENDING' },
        { id: 'tx_1013', code: 'TX-2026-1013', cust: starters[3], type: 'CARD_PAYMENT', cat: 'Travel', amt: 28400, desc: 'International Airline Hold', party: 'Air France', status: 'REJECTED' },
        { id: 'tx_1014', code: 'TX-2026-1014', cust: starters[4], type: 'DEPOSIT', cat: 'Cash Point Deposit', amt: 75000, desc: 'Partner Point Cash Deposit Toulouse', party: 'Tabac Capitole #219', status: 'APPROVED' },
        { id: 'tx_1016', code: 'TX-2026-1016', cust: starters[4], type: 'SEPA_TRANSFER', cat: 'Utilities', amt: 31000, desc: 'Annual Insurance Transfer', party: 'Assurance Sud', status: 'PENDING' },
      ];

      starterTxs.forEach((t) => {
        batch.set(doc(db, 'transactions', t.id), {
          txCode: t.code,
          customerId: t.cust.id,
          ownerUid: '',
          customerEmail: t.cust.email,
          accountNumber: t.cust.accountNumber,
          customerName: `${t.cust.firstName} ${t.cust.lastName}`,
          type: t.type,
          category: t.cat,
          amountCents: t.amt,
          currency: 'EUR',
          description: t.desc,
          merchantOrCounterparty: t.party,
          status: t.status,
          reviewedByUid: '',
          reviewedByName: '',
          reviewNote: '',
          recipientCustomerId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      const logId = generateSafeId('audit');
      batch.set(doc(db, 'auditLogs', logId), {
        adminUid: admin.uid,
        adminEmail: admin.email,
        adminName: `${admin.firstName} ${admin.lastName}`,
        adminRole: admin.role,
        action: 'LEDGER_INITIALIZED',
        targetType: 'DATABASE',
        targetId: 'nickel-firestore',
        previousValue: '',
        newValue: 'Initial customer accounts provisioned in Firestore',
        result: 'SUCCESS',
        createdAt: serverTimestamp(),
      });
    }

    batch.set(seedRef, {
      seeded: true,
      seededAt: serverTimestamp(),
    });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system/seedState');
    }
  })().finally(() => {
    seedInFlight = null;
  });

  return seedInFlight;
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
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  const addressLine = (input.addressLine.trim() || '18 Rue de Rivoli').slice(0, 140);
  const city = (input.city.trim() || 'Paris').slice(0, 80);
  const postalCode = (input.postalCode.trim() || '75004').slice(0, 20);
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
        customerName: `${firstName} ${lastName}`,
        type: 'DEPOSIT',
        category: 'Opening Balance',
        amountCents: balanceCents,
        currency: 'EUR',
        description: 'Initial Account Opening Balance',
        merchantOrCounterparty: 'Nickel Operations',
        status: 'APPROVED',
        reviewedByUid: admin.uid,
        reviewedByName: `${admin.firstName} ${admin.lastName}`,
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
      adminName: `${admin.firstName} ${admin.lastName}`,
      adminRole: admin.role,
      action: 'CUSTOMER_CREATED',
      targetType: 'CUSTOMER_ACCOUNT',
      targetId: accountNumber,
      previousValue: '',
      newValue: `${firstName} ${lastName} (${email}) · ${(balanceCents / 100).toFixed(2)} EUR`,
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
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }
}
