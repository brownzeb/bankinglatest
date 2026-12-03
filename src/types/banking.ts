export type UserRole =
  | 'CUSTOMER'
  | 'SUPER_ADMIN'
  | 'TRANSACTION_ADMIN'
  | 'SUPPORT_ADMIN';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

export type CardTier = 'CLASSIC' | 'MY_NIVELLE' | 'CHROME' | 'METAL';

export type TransactionType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'CARD_PAYMENT'
  | 'SEPA_TRANSFER'
  | 'BALANCE_ADJUSTMENT'
  | 'DEMO_ADJUSTMENT';

export type TransactionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface CustomerAccount {
  id: string;
  ownerUid: string;
  accountNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  iban: string;
  bic: string;
  balanceCents: number;
  currency: 'EUR';
  status: AccountStatus;
  cardTier: CardTier;
  cardLast4: string;
  cardExpiry: string;
  cardCvv: string;
  cardFrozen: boolean;
  contactlessEnabled: boolean;
  onlinePaymentsEnabled: boolean;
  monthlyLimitCents: number;
  addressLine: string;
  city: string;
  postalCode: string;
  isActive: boolean;
  lastTxId: string;
  createdAt: string;
  updatedAt: string;
}

export interface BankTransaction {
  id: string;
  txCode: string;
  customerId: string;
  ownerUid: string;
  customerEmail: string;
  accountNumber: string;
  customerName: string;
  type: TransactionType;
  category: string;
  amountCents: number;
  currency: 'EUR';
  description: string;
  merchantOrCounterparty: string;
  status: TransactionStatus;
  reviewedByUid: string;
  reviewedByName: string;
  reviewNote: string;
  recipientCustomerId: string;
  transactionDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerNotification {
  id: string;
  customerId: string;
  ownerUid: string;
  customerEmail: string;
  title: string;
  message: string;
  category: 'TRANSACTION' | 'SECURITY' | 'ACCOUNT';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  adminUid: string;
  adminEmail: string;
  adminName: string;
  adminRole: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValue: string;
  newValue: string;
  result: 'SUCCESS' | 'FAILURE';
  createdAt: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'SUPER_ADMIN' | 'TRANSACTION_ADMIN' | 'SUPPORT_ADMIN';
  isActive: boolean;
  grantedAt: string;
}

export interface ContactMessageRecord {
  id: string;
  ownerUid: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  createdAt: string;
}

export interface AdminStats {
  totalCustomers: number;
  activeAccounts: number;
  suspendedAccounts: number;
  closedAccounts: number;
  totalDepositsCents: number;
  totalWithdrawalsCents: number;
  pendingTransactions: number;
  approvedTransactions: number;
  rejectedTransactions: number;
  cancelledTransactions: number;
  totalBalanceCents: number;
  monthlyFlow: { month: string; depositsCents: number; withdrawalsCents: number }[];
  recentActivities: AuditLogEntry[];
}
