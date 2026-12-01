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
  | 'DEMO_ADJUSTMENT';

export type TransactionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface AuthUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface DemoAccount {
  id: number;
  demoAccountId: string;
  userId: number;
  iban: string;
  bic: string;
  balanceCents: number;
  currency: 'EUR';
  status: AccountStatus;
  cardTier: CardTier;
  cardLast4: string;
  cardExpiry: string;
  cardCvvDemo: string;
  cardFrozen: boolean;
  contactlessEnabled: boolean;
  onlinePaymentsEnabled: boolean;
  monthlyLimitCents: number;
  addressLine: string;
  city: string;
  postalCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoTransaction {
  id: number;
  txCode: string;
  accountId: number;
  demoAccountId: string;
  customerName: string;
  customerEmail?: string;
  type: TransactionType;
  category: string;
  amountCents: number;
  currency: 'EUR';
  description: string;
  merchantOrCounterparty: string;
  status: TransactionStatus;
  reviewedByAdminId: number | null;
  reviewedByName: string | null;
  reviewNote: string | null;
  recipientAccountId?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  category: 'TRANSACTION' | 'SECURITY' | 'ACCOUNT';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  adminId: number | null;
  adminEmail: string;
  adminName: string;
  adminRole: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValue: string | null;
  newValue: string | null;
  result: 'SUCCESS' | 'FAILURE';
  createdAt: string;
}

export interface CustomerOverviewRow {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  isActive: boolean;
  userCreatedAt: string;
  accountId: number;
  demoAccountId: string;
  iban: string;
  balanceCents: number;
  status: AccountStatus;
  cardTier: CardTier;
  cardLast4: string;
  cardFrozen: boolean;
  addressLine: string;
  city: string;
  postalCode: string;
  txCount: number;
}

export interface AdminStats {
  totalCustomers: number;
  activeAccounts: number;
  suspendedAccounts: number;
  closedAccounts: number;
  totalSimulatedDepositsCents: number;
  totalSimulatedWithdrawalsCents: number;
  pendingTransactions: number;
  approvedTransactions: number;
  rejectedTransactions: number;
  cancelledTransactions: number;
  totalBalanceCents: number;
  monthlyFlow: { month: string; depositsCents: number; withdrawalsCents: number }[];
  recentActivities: AuditLogEntry[];
}
