import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { createSecondaryAdminAuthAccount } from '../../lib/firebase';
import {
  LEGACY_STARTER_CUSTOMER_IDS,
  LEGACY_STARTER_TX_IDS,
  adminAdjustCustomerBalance,
  adminClearStarterDemoData,
  adminCreateCustomer,
  adminCreateTransaction,
  adminDeleteCustomerRecord,
  adminDeleteTransaction,
  adminEditCustomerAndBalance,
  adminEditTransaction,
  adminProcessTransactionAction,
  adminUpdateCustomerStatus,
  adminUpsertAdminRecord,
  getTransactionSignedImpactCents,
  resolveAdminRecord,
  subscribeAllAdmins,
  subscribeAllAuditLogs,
  subscribeAllContactMessages,
  subscribeAllCustomers,
  subscribeAllTransactions,
} from '../../lib/firestoreService';
import {
  AccountStatus,
  AdminRecord,
  AdminStats,
  AuditLogEntry,
  BankTransaction,
  CardTier,
  ContactMessageRecord,
  CustomerAccount,
  TransactionStatus,
  TransactionType,
} from '../../types/banking';
import { ConfirmDialog, formatEuros } from '../ui/ConfirmDialog';

const ADMIN_AVATAR = '/src/assets/images/avatar_admin_portrait_1796129106216.jpg';

type AdminTab =
  | 'dashboard'
  | 'customers'
  | 'accounts'
  | 'transactions'
  | 'approvals'
  | 'reports'
  | 'admins'
  | 'audit'
  | 'settings';

function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminDashboard() {
  const {
    authReady,
    firebaseUser,
    adminRecord,
    setAdminRecord,
    signOutAll,
    navigate,
    pushToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [customers, setCustomers] = useState<CustomerAccount[]>([]);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Selected customer drawer (reactive via ID)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Create customer modal
  const [newCustomerModal, setNewCustomerModal] = useState(false);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [newCustomerError, setNewCustomerError] = useState('');
  const [newCustomerForm, setNewCustomerForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    balanceEuros: '0.00',
    cardTier: 'CLASSIC' as CardTier,
    addressLine: '',
    postalCode: '',
    city: '',
  });

  // Edit Customer Profile & Balance modal
  const [editProfileModal, setEditProfileModal] = useState<CustomerAccount | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    balanceEuros: '0.00',
    status: 'ACTIVE' as AccountStatus,
    cardTier: 'CLASSIC' as CardTier,
    addressLine: '',
    city: '',
    postalCode: '',
  });

  // Balance delta adjustment modal
  const [adjustAccount, setAdjustAccount] = useState<CustomerAccount | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('100');
  const [adjustReason, setAdjustReason] = useState('');

  // Selected transaction modal
  const [selectedTx, setSelectedTx] = useState<BankTransaction | null>(null);

  // Edit transaction history modal
  const [editTxTarget, setEditTxTarget] = useState<BankTransaction | null>(null);
  const [savingTxEdit, setSavingTxEdit] = useState(false);
  const [editTxError, setEditTxError] = useState('');
  const [editTxForm, setEditTxForm] = useState({
    type: 'CARD_PAYMENT' as TransactionType,
    category: 'General',
    amountEuros: '0.00',
    merchantOrCounterparty: '',
    description: '',
    status: 'APPROVED' as TransactionStatus,
    transactionDate: new Date().toISOString().slice(0, 10),
    reviewNote: '',
    syncCustomerBalance: true,
  });

  // Add transaction history modal
  const [newTxModalOpen, setNewTxModalOpen] = useState(false);
  const [creatingTx, setCreatingTx] = useState(false);
  const [newTxError, setNewTxError] = useState('');
  const [newTxForm, setNewTxForm] = useState({
    customerId: '',
    type: 'DEPOSIT' as 'DEPOSIT' | 'WITHDRAWAL' | 'CARD_PAYMENT' | 'SEPA_TRANSFER',
    category: 'Cash Point Deposit',
    amountEuros: '100.00',
    merchantOrCounterparty: '',
    description: '',
    status: 'APPROVED' as TransactionStatus,
    transactionDate: new Date().toISOString().slice(0, 10),
    reviewNote: '',
    syncCustomerBalance: true,
  });

  // Delete transaction modal
  const [deleteTxTarget, setDeleteTxTarget] = useState<BankTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);
  const [reverseBalanceOnDelete, setReverseBalanceOnDelete] = useState(true);

  // Admin creation/edit modals
  const [newAdminModal, setNewAdminModal] = useState(false);
  const [newAdminMode, setNewAdminMode] = useState<'email_password' | 'uid'>('email_password');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [newAdminError, setNewAdminError] = useState('');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    uid: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'SUPER_ADMIN' as AdminRecord['role'],
  });
  const [editAdminTarget, setEditAdminTarget] = useState<AdminRecord | null>(null);
  const [editAdminForm, setEditAdminForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'TRANSACTION_ADMIN' as AdminRecord['role'],
    isActive: true,
  });

  // Confirmation modal state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'primary' | 'danger';
    requireNote?: boolean;
    busy?: boolean;
    onConfirm: (note?: string) => Promise<void>;
  } | null>(null);

  // Resolve Firebase Admin access & guard route
  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      navigate('/admin/login');
      return;
    }
    if (adminRecord) return;

    let cancelled = false;
    resolveAdminRecord(firebaseUser)
      .then((rec) => {
        if (cancelled) return;
        if (!rec) {
          pushToast('error', 'Your account does not have active Nickel admin privileges.');
          navigate('/admin/login');
        } else {
          setAdminRecord(rec);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          pushToast('error', err.message || 'Failed to verify administrator privileges.');
          navigate('/admin/login');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, adminRecord, setAdminRecord, navigate, pushToast]);

  // Real-time Firestore subscriptions for Admin Console
  useEffect(() => {
    if (!adminRecord) return;
    let active = true;

    const unsubCustomers = subscribeAllCustomers((rows) => {
      if (!active) return;
      setCustomers(rows);
      setLoading(false);
    });

    const unsubTxs = subscribeAllTransactions((rows) => {
      if (!active) return;
      setTransactions(rows);
    });

    let unsubAudit: (() => void) | undefined;
    let unsubAdmins: (() => void) | undefined;
    let unsubContacts: (() => void) | undefined;

    if (adminRecord.role === 'SUPER_ADMIN') {
      unsubAudit = subscribeAllAuditLogs((rows) => {
        if (active) setAuditLogs(rows);
      });
      unsubAdmins = subscribeAllAdmins((rows) => {
        if (active) setAdminUsers(rows);
      });
      unsubContacts = subscribeAllContactMessages((rows) => {
        if (active) setContactMessages(rows);
      });
    }

    return () => {
      active = false;
      unsubCustomers();
      unsubTxs();
      if (unsubAudit) unsubAudit();
      if (unsubAdmins) unsubAdmins();
      if (unsubContacts) unsubContacts();
    };
  }, [adminRecord, pushToast]);

  const isSuperAdmin = adminRecord?.role === 'SUPER_ADMIN';
  const canApproveTx =
    adminRecord?.role === 'SUPER_ADMIN' || adminRecord?.role === 'TRANSACTION_ADMIN';
  const canEditCustomer =
    adminRecord?.role === 'SUPER_ADMIN' || adminRecord?.role === 'SUPPORT_ADMIN';

  const hasLegacyStarterData = useMemo(() => {
    const legacyCustomerSet = new Set<string>(LEGACY_STARTER_CUSTOMER_IDS);
    const legacyTxSet = new Set<string>(LEGACY_STARTER_TX_IDS);
    return (
      customers.some((c) => legacyCustomerSet.has(c.id)) ||
      transactions.some((t) => legacyTxSet.has(t.id))
    );
  }, [customers, transactions]);

  // Derive real-time KPI statistics from Firestore collections
  const stats: AdminStats = useMemo(() => {
    const activeAccounts = customers.filter((c) => c.status === 'ACTIVE').length;
    const suspendedAccounts = customers.filter((c) => c.status === 'SUSPENDED').length;
    const closedAccounts = customers.filter((c) => c.status === 'CLOSED').length;
    const totalBalanceCents = customers.reduce((sum, c) => sum + c.balanceCents, 0);

    const approvedTxs = transactions.filter((t) => t.status === 'APPROVED');
    const totalDepositsCents = approvedTxs
      .filter((t) => t.type === 'DEPOSIT')
      .reduce((sum, t) => sum + t.amountCents, 0);
    const totalWithdrawalsCents = approvedTxs
      .filter((t) => ['WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER'].includes(t.type))
      .reduce((sum, t) => sum + t.amountCents, 0);

    const monthlyMap = new Map<string, { depositsCents: number; withdrawalsCents: number }>();
    approvedTxs.forEach((t) => {
      const month = (t.transactionDate || t.createdAt || new Date().toISOString()).slice(0, 7);
      const entry = monthlyMap.get(month) || { depositsCents: 0, withdrawalsCents: 0 };
      if (t.type === 'DEPOSIT') {
        entry.depositsCents += t.amountCents;
      } else if (['WITHDRAWAL', 'CARD_PAYMENT', 'SEPA_TRANSFER'].includes(t.type)) {
        entry.withdrawalsCents += t.amountCents;
      }
      monthlyMap.set(month, entry);
    });

    const monthlyFlow = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([month, v]) => ({ month, ...v }));

    return {
      totalCustomers: customers.length,
      activeAccounts,
      suspendedAccounts,
      closedAccounts,
      totalDepositsCents,
      totalWithdrawalsCents,
      pendingTransactions: transactions.filter((t) => t.status === 'PENDING').length,
      approvedTransactions: approvedTxs.length,
      rejectedTransactions: transactions.filter((t) => t.status === 'REJECTED').length,
      cancelledTransactions: transactions.filter((t) => t.status === 'CANCELLED').length,
      totalBalanceCents,
      monthlyFlow,
      recentActivities: auditLogs.slice(0, 8),
    };
  }, [customers, transactions, auditLogs]);

  const customerById = useMemo(() => {
    const map = new Map<string, CustomerAccount>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const selectedCustomerDrawer = useMemo(() => {
    if (!selectedCustomerId) return null;
    const customer = customerById.get(selectedCustomerId);
    if (!customer) return null;
    return {
      customer,
      transactions: transactions.filter((t) => t.customerId === customer.id),
      activityLogs: auditLogs.filter(
        (l) => l.targetId === customer.accountNumber || l.targetId === customer.id
      ),
    };
  }, [selectedCustomerId, customerById, transactions, auditLogs]);

  const handleLogout = async () => {
    await signOutAll();
    navigate('/admin/login');
  };

  const openEditModal = (c: CustomerAccount) => {
    setEditProfileModal(c);
    setEditForm({
      firstName: c.firstName,
      lastName: c.lastName,
      email: c.email,
      phone: c.phone,
      balanceEuros: (c.balanceCents / 100).toFixed(2),
      status: c.status,
      cardTier: c.cardTier,
      addressLine: c.addressLine,
      city: c.city,
      postalCode: c.postalCode,
    });
  };

  const openEditTxModal = (t: BankTransaction) => {
    const oldImpact = getTransactionSignedImpactCents(
      t.type,
      t.amountCents,
      t.status,
      t.description
    );
    setEditTxTarget(t);
    setEditTxError('');
    setEditTxForm({
      type: t.type,
      category: t.category,
      amountEuros: (t.amountCents / 100).toFixed(2),
      merchantOrCounterparty: t.merchantOrCounterparty,
      description: t.description,
      status: t.status,
      transactionDate: (t.transactionDate || t.createdAt).slice(0, 10),
      reviewNote: t.reviewNote,
      syncCustomerBalance: oldImpact !== null,
    });
  };

  const openNewTxModal = (preselectedCustomerId?: string) => {
    setNewTxError('');
    setNewTxForm({
      customerId: preselectedCustomerId || customers[0]?.id || '',
      type: 'DEPOSIT',
      category: 'Cash Point Deposit',
      amountEuros: '100.00',
      merchantOrCounterparty: '',
      description: '',
      status: 'APPROVED',
      transactionDate: new Date().toISOString().slice(0, 10),
      reviewNote: '',
      syncCustomerBalance: true,
    });
    setNewTxModalOpen(true);
  };

  const openDeleteTxModal = (t: BankTransaction) => {
    const impact = getTransactionSignedImpactCents(
      t.type,
      t.amountCents,
      t.status,
      t.description
    );
    setReverseBalanceOnDelete(impact !== null && impact !== 0);
    setDeleteTxTarget(t);
  };

  const handleExportCsv = () => {
    const headers = [
      'txCode',
      'accountNumber',
      'customerName',
      'type',
      'category',
      'amountEur',
      'status',
      'merchantOrCounterparty',
      'description',
      'date',
    ];
    const rows = transactions.map((t) =>
      [
        sanitizeCsvCell(t.txCode),
        sanitizeCsvCell(t.accountNumber),
        sanitizeCsvCell(t.customerName),
        sanitizeCsvCell(t.type),
        sanitizeCsvCell(t.category),
        sanitizeCsvCell((t.amountCents / 100).toFixed(2)),
        sanitizeCsvCell(t.status),
        sanitizeCsvCell(t.merchantOrCounterparty),
        sanitizeCsvCell(t.description),
        sanitizeCsvCell(t.transactionDate || t.createdAt),
      ].join(',')
    );
    const csvText = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nickel-transactions.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast('success', 'CSV exported from live Firestore ledger.');
  };

  const askConfirm = (cfg: {
    title: string;
    description: string;
    confirmLabel: string;
    variant?: 'primary' | 'danger';
    requireNote?: boolean;
    action: (note?: string) => Promise<void>;
  }) => {
    setConfirmState({
      open: true,
      title: cfg.title,
      description: cfg.description,
      confirmLabel: cfg.confirmLabel,
      variant: cfg.variant || 'primary',
      requireNote: cfg.requireNote,
      busy: false,
      onConfirm: async (note) => {
        setConfirmState((prev) => (prev ? { ...prev, busy: true } : null));
        try {
          await cfg.action(note);
          setConfirmState(null);
        } catch (err: any) {
          pushToast('error', err.message || 'Operation failed.');
          setConfirmState((prev) => (prev ? { ...prev, busy: false } : null));
        }
      },
    });
  };

  const filteredCustomers = customers.filter((c) => {
    if (customerStatusFilter !== 'ALL' && c.status !== customerStatusFilter) return false;
    if (customerSearch.trim()) {
      const q = customerSearch.toLowerCase();
      return (
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.accountNumber.toLowerCase().includes(q) ||
        c.iban.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredTransactions = transactions.filter((t) => {
    if (txStatusFilter !== 'ALL' && t.status !== txStatusFilter) return false;
    if (txTypeFilter !== 'ALL' && t.type !== txTypeFilter) return false;
    if (txSearch.trim()) {
      const q = txSearch.toLowerCase();
      return (
        t.txCode.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.accountNumber.toLowerCase().includes(q) ||
        t.merchantOrCounterparty.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingQueue = transactions.filter((t) => t.status === 'PENDING');

  const filteredAuditLogs = auditLogs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase();
    return (
      l.adminEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.targetId.toLowerCase().includes(q) ||
      (l.newValue || '').toLowerCase().includes(q)
    );
  });

  const sidebarItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    superOnly?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'accounts', label: 'Accounts', icon: Wallet },
    { id: 'transactions', label: 'Transactions', icon: Activity },
    { id: 'approvals', label: `Pending Approvals (${pendingQueue.length})`, icon: Clock },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'admins', label: 'Admin Users', icon: UserCog, superOnly: true },
    { id: 'audit', label: 'Audit Logs', icon: FileText, superOnly: true },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  if (!authReady || !adminRecord) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
        <div className="text-sm text-neutral-600">Connecting to Nickel Admin Console...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-stone-50 text-neutral-950">
      {/* Admin Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#111318] text-neutral-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-neutral-800">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-7 rounded-lg bg-[#FFE000] text-neutral-950 flex items-center justify-center">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <span className="font-display font-extrabold text-white tracking-tight">
                Nickel Admin
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden text-neutral-400"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {sidebarItems
              .filter((item) => !item.superOnly || isSuperAdmin)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    activeTab === item.id
                      ? 'bg-[#FFE000] text-neutral-950 font-semibold'
                      : 'text-neutral-400 hover:bg-neutral-800/70 hover:text-white'
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
          </nav>
        </div>

        <div className="p-4 border-t border-neutral-800 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={ADMIN_AVATAR}
              alt="Administrator avatar"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover border border-neutral-700"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {adminRecord.firstName} {adminRecord.lastName}
              </div>
              <div className="text-[11px] font-mono text-[#FFE000] truncate">{adminRecord.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-neutral-700 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-stone-200 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-stone-200"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="font-display text-base font-bold capitalize">
                {activeTab === 'approvals' ? 'Pending Approvals' : activeTab.replace('_', ' ')}
              </h1>
              <div className="text-xs text-neutral-500">
                Nickel Operations · Real-Time Firestore · {adminRecord.email}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100 whitespace-nowrap"
            >
              Public Site
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
          {!loading && isSuperAdmin && hasLegacyStarterData && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <span>
                Default sample accounts from initial setup are still in Firestore. You can remove them permanently so only your own customer records remain.
              </span>
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Remove Default Sample Data',
                    description:
                      'Permanently delete the initial sample accounts (Camille Laurent, Lucas Moreau, Inès Benali, Thomas Lefèvre, Chloé Garnier) and their sample transactions from Firestore? Your own created accounts will not be affected.',
                    confirmLabel: 'Remove Sample Data',
                    variant: 'danger',
                    action: async () => {
                      const removed = await adminClearStarterDemoData(adminRecord);
                      pushToast(
                        'success',
                        removed > 0
                          ? `Removed ${removed} default sample account(s) from Firestore.`
                          : 'Legacy sample records removed from Firestore.'
                      );
                    },
                  })
                }
                className="px-3.5 py-1.5 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 whitespace-nowrap"
              >
                Remove Default Sample Data
              </button>
            </div>
          )}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 rounded-xl bg-stone-200 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* 1. DASHBOARD OVERVIEW */}
              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-white border border-stone-200 p-5">
                      <div className="text-xs text-neutral-500">Customers</div>
                      <div className="font-display text-2xl font-extrabold tabular-nums mt-1">
                        {stats.totalCustomers}
                      </div>
                      <div className="text-xs text-neutral-600 mt-1">
                        {stats.activeAccounts} active · {stats.suspendedAccounts} suspended
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-stone-200 p-5">
                      <div className="text-xs text-neutral-500">Total Deposits</div>
                      <div className="font-display text-2xl font-extrabold font-mono tabular-nums mt-1 text-emerald-700">
                        {formatEuros(stats.totalDepositsCents)}
                      </div>
                      <div className="text-xs text-neutral-500 mt-1">Approved credit inflows</div>
                    </div>
                    <div className="rounded-xl bg-white border border-stone-200 p-5">
                      <div className="text-xs text-neutral-500">Total Outflows</div>
                      <div className="font-display text-2xl font-extrabold font-mono tabular-nums mt-1">
                        {formatEuros(stats.totalWithdrawalsCents)}
                      </div>
                      <div className="text-xs text-neutral-500 mt-1">Withdrawals, card &amp; SEPA</div>
                    </div>
                    <div className="rounded-xl bg-[#FFE000] text-neutral-950 p-5">
                      <div className="text-xs font-medium text-neutral-800">Pending Approvals</div>
                      <div className="font-display text-2xl font-extrabold tabular-nums mt-1">
                        {stats.pendingTransactions}
                      </div>
                      <div className="text-xs text-neutral-800 mt-1">
                        {stats.approvedTransactions} approved · {stats.rejectedTransactions} rejected
                      </div>
                    </div>
                  </div>

                  {/* Interactive Flow Chart + Recent Activities */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 rounded-2xl bg-white border border-stone-200 p-6">
                      <h2 className="font-display font-bold text-base mb-1">
                        Deposit vs Outflow Volume
                      </h2>
                      <p className="text-xs text-neutral-500 mb-6">
                        Monthly aggregated EUR volume across approved operations
                      </p>
                      <div className="space-y-4">
                        {stats.monthlyFlow.map((m) => {
                          const maxVal = Math.max(
                            ...stats.monthlyFlow.map((x) =>
                              Math.max(x.depositsCents, x.withdrawalsCents)
                            ),
                            100
                          );
                          return (
                            <div key={m.month} className="space-y-1.5">
                              <div className="flex justify-between text-xs font-mono">
                                <span className="font-semibold">{m.month}</span>
                                <span>
                                  +{formatEuros(m.depositsCents)} / -{formatEuros(m.withdrawalsCents)}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#FFE000]"
                                    style={{
                                      width: `${Math.round((m.depositsCents / maxVal) * 100)}%`,
                                    }}
                                  />
                                </div>
                                <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-neutral-900"
                                    style={{
                                      width: `${Math.round((m.withdrawalsCents / maxVal) * 100)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {stats.monthlyFlow.length === 0 && (
                          <div className="text-xs text-neutral-500">
                            No settled transaction flows recorded yet.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-2xl bg-white border border-stone-200 p-6">
                      <h2 className="font-display font-bold text-base mb-4">
                        Recent Account Activities
                      </h2>
                      <div className="divide-y divide-stone-200">
                        {stats.recentActivities.slice(0, 6).map((log) => (
                          <div key={log.id} className="py-2.5 text-xs">
                            <div className="flex justify-between gap-2">
                              <span className="font-semibold text-neutral-950">{log.action}</span>
                              <span className="font-mono text-neutral-400">
                                {log.createdAt.slice(0, 16)}
                              </span>
                            </div>
                            <div className="text-neutral-600 truncate mt-0.5">
                              {log.adminName} · {log.newValue || log.targetId}
                            </div>
                          </div>
                        ))}
                        {stats.recentActivities.length === 0 && (
                          <div className="py-4 text-xs text-neutral-500">
                            No administrative activity recorded yet.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. CUSTOMERS */}
              {activeTab === 'customers' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-md">
                      <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search by name, email, IBAN, or NVL-FR account ID..."
                        className="w-full rounded-lg border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <select
                        value={customerStatusFilter}
                        onChange={(e) => setCustomerStatusFilter(e.target.value)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="ACTIVE">Active</option>
                        <option value="SUSPENDED">Suspended</option>
                        <option value="CLOSED">Closed</option>
                      </select>
                      {canEditCustomer && (
                        <button
                          type="button"
                          onClick={() => setNewCustomerModal(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>New Customer</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[860px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Account ID</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Balance</th>
                          <th className="py-3 px-4">Created</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {filteredCustomers.map((c) => (
                          <tr key={c.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4">
                              <div className="font-semibold">
                                {c.firstName} {c.lastName}
                              </div>
                              <div className="text-xs text-neutral-500">{c.email}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs">{c.accountNumber}</td>
                            <td className="py-3 px-4">
                              <span
                                className={`text-xs font-semibold ${
                                  c.status === 'ACTIVE'
                                    ? 'text-emerald-700'
                                    : c.status === 'SUSPENDED'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                                }`}
                              >
                                {c.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                              {formatEuros(c.balanceCents)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                              {c.createdAt.slice(0, 10)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerId(c.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                              >
                                Profile
                              </button>
                              {canEditCustomer && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(c)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                                >
                                  Edit
                                </button>
                              )}
                              {canEditCustomer && c.status !== 'CLOSED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    askConfirm({
                                      title:
                                        c.status === 'ACTIVE'
                                          ? 'Suspend Account'
                                          : 'Reactivate Account',
                                      description: `Are you sure you want to ${
                                        c.status === 'ACTIVE' ? 'suspend' : 'reactivate'
                                      } ${c.accountNumber}?`,
                                      confirmLabel: c.status === 'ACTIVE' ? 'Suspend' : 'Reactivate',
                                      variant: c.status === 'ACTIVE' ? 'danger' : 'primary',
                                      requireNote: true,
                                      action: async (note) => {
                                        await adminUpdateCustomerStatus(
                                          adminRecord,
                                          c,
                                          c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                          note
                                        );
                                        pushToast('success', 'Account status updated.');
                                      },
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                                >
                                  {c.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    askConfirm({
                                      title: 'Delete Customer Record',
                                      description: `Permanently delete ${c.firstName} ${c.lastName} (${c.accountNumber}) and all associated transactions? This cannot be undone.`,
                                      confirmLabel: 'Delete Record',
                                      variant: 'danger',
                                      action: async () => {
                                        await adminDeleteCustomerRecord(adminRecord, c);
                                        if (selectedCustomerId === c.id) {
                                          setSelectedCustomerId(null);
                                        }
                                        pushToast('success', 'Customer record permanently deleted.');
                                      },
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                  aria-label="Delete customer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {filteredCustomers.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-neutral-500">
                              No customer profiles found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. ACCOUNTS */}
              {activeTab === 'accounts' && (
                <div className="space-y-5">
                  <div className="rounded-xl bg-[#FFE000]/20 border border-[#FFE000] px-4 py-3 text-xs text-neutral-900">
                    Real-Time Ledger Controls: Edits and balance updates are persisted immediately in Cloud Firestore and logged to the audit trail.
                  </div>
                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[840px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Account ID</th>
                          <th className="py-3 px-4">Holder</th>
                          <th className="py-3 px-4">IBAN</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Balance</th>
                          <th className="py-3 px-4 text-right">Controls</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {customers.map((c) => (
                          <tr key={c.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4 font-mono text-xs font-semibold">
                              {c.accountNumber}
                            </td>
                            <td className="py-3 px-4">
                              {c.firstName} {c.lastName}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-600">
                              {c.iban}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold">{c.status}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                              {formatEuros(c.balanceCents)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerId(c.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium"
                              >
                                History
                              </button>
                              {canEditCustomer && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(c)}
                                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                                >
                                  Edit Profile &amp; Balance
                                </button>
                              )}
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustAccount(c);
                                    setAdjustDelta('100');
                                    setAdjustReason('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                                >
                                  Adjust (+/-)
                                </button>
                              )}
                              {isSuperAdmin && c.status !== 'CLOSED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    askConfirm({
                                      title: 'Close Customer Account',
                                      description: `Mark ${c.accountNumber} as CLOSED? Closed accounts cannot initiate new operations.`,
                                      confirmLabel: 'Close Account',
                                      variant: 'danger',
                                      requireNote: true,
                                      action: async (note) => {
                                        await adminUpdateCustomerStatus(
                                          adminRecord,
                                          c,
                                          'CLOSED',
                                          note
                                        );
                                        pushToast('success', 'Customer account closed.');
                                      },
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                                >
                                  Close
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. TRANSACTIONS & 5. PENDING APPROVALS */}
              {(activeTab === 'transactions' || activeTab === 'approvals') && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative">
                        <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={txSearch}
                          onChange={(e) => setTxSearch(e.target.value)}
                          placeholder="Search TX ID, customer..."
                          className="rounded-lg border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm"
                        />
                      </div>
                      {activeTab === 'transactions' && (
                        <>
                          <select
                            value={txTypeFilter}
                            onChange={(e) => setTxTypeFilter(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="ALL">All Types</option>
                            <option value="DEPOSIT">Deposit</option>
                            <option value="WITHDRAWAL">Withdrawal</option>
                            <option value="CARD_PAYMENT">Card Payment</option>
                            <option value="SEPA_TRANSFER">SEPA Transfer</option>
                            <option value="BALANCE_ADJUSTMENT">Balance Adjustment</option>
                          </select>
                          <select
                            value={txStatusFilter}
                            onChange={(e) => setTxStatusFilter(e.target.value)}
                            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="ALL">All Statuses</option>
                            <option value="PENDING">Pending</option>
                            <option value="APPROVED">Approved</option>
                            <option value="REJECTED">Rejected</option>
                            <option value="CANCELLED">Cancelled</option>
                          </select>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {canApproveTx && activeTab === 'transactions' && customers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openNewTxModal()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Transaction</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export CSV</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[960px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Transaction ID</th>
                          <th className="py-3 px-4">Customer &amp; Account</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Counterparty &amp; Description</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {(activeTab === 'approvals' ? pendingQueue : filteredTransactions).map((t) => {
                          const targetCust = customerById.get(t.customerId);
                          return (
                            <tr key={t.id} className="hover:bg-stone-50">
                              <td className="py-3 px-4 font-mono text-xs font-semibold">{t.txCode}</td>
                              <td className="py-3 px-4">
                                <div className="font-medium">{t.customerName}</div>
                                <div className="font-mono text-[11px] text-neutral-500">
                                  {t.accountNumber}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs">{t.type.replace('_', ' ')}</td>
                              <td className="py-3 px-4 text-xs max-w-[240px]">
                                <div className="font-medium text-neutral-900 truncate">
                                  {t.merchantOrCounterparty}
                                </div>
                                <div className="text-neutral-500 truncate">{t.description}</div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                                {formatEuros(t.amountCents)}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-neutral-500 whitespace-nowrap">
                                {(t.transactionDate || t.createdAt).slice(0, 10)}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`text-xs font-semibold ${
                                    t.status === 'APPROVED'
                                      ? 'text-emerald-700'
                                      : t.status === 'PENDING'
                                      ? 'text-amber-700'
                                      : t.status === 'REJECTED'
                                      ? 'text-red-700'
                                      : 'text-neutral-500'
                                  }`}
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTx(t)}
                                  className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                                >
                                  Details
                                </button>
                                {canApproveTx && (
                                  <button
                                    type="button"
                                    onClick={() => openEditTxModal(t)}
                                    className="px-2.5 py-1 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                                  >
                                    Edit
                                  </button>
                                )}
                                {canApproveTx && targetCust && t.status === 'PENDING' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        askConfirm({
                                          title: 'Approve Transaction',
                                          description: `Approve ${t.txCode} (${formatEuros(
                                            t.amountCents
                                          )}) for ${t.customerName}?`,
                                          confirmLabel: 'Approve',
                                          requireNote: true,
                                          action: async (note) => {
                                            await adminProcessTransactionAction(
                                              adminRecord,
                                              t,
                                              targetCust,
                                              'APPROVE',
                                              note
                                            );
                                            pushToast('success', `Transaction ${t.txCode} approved.`);
                                          },
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      <span>Approve</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        askConfirm({
                                          title: 'Reject Transaction',
                                          description: `Reject ${t.txCode} (${formatEuros(
                                            t.amountCents
                                          )})?`,
                                          confirmLabel: 'Reject',
                                          variant: 'danger',
                                          requireNote: true,
                                          action: async (note) => {
                                            await adminProcessTransactionAction(
                                              adminRecord,
                                              t,
                                              targetCust,
                                              'REJECT',
                                              note
                                            );
                                            pushToast('info', `Transaction ${t.txCode} rejected.`);
                                          },
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold"
                                    >
                                      <XCircle className="h-3 w-3" />
                                      <span>Reject</span>
                                    </button>
                                  </>
                                )}
                                {canApproveTx &&
                                  targetCust &&
                                  (t.status === 'PENDING' || t.status === 'APPROVED') &&
                                  t.type !== 'BALANCE_ADJUSTMENT' &&
                                  t.type !== 'DEMO_ADJUSTMENT' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        askConfirm({
                                          title: 'Cancel Transaction',
                                          description: `Cancel ${t.txCode}? If previously approved, its balance effect will be reversed.`,
                                          confirmLabel: 'Cancel Operation',
                                          variant: 'danger',
                                          requireNote: true,
                                          action: async (note) => {
                                            await adminProcessTransactionAction(
                                              adminRecord,
                                              t,
                                              targetCust,
                                              'CANCEL',
                                              note
                                            );
                                            pushToast('info', `Transaction ${t.txCode} cancelled.`);
                                          },
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium text-neutral-700 hover:bg-stone-100"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                {canApproveTx && (
                                  <button
                                    type="button"
                                    onClick={() => openDeleteTxModal(t)}
                                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 align-middle"
                                    aria-label="Delete transaction"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {(activeTab === 'approvals' ? pendingQueue : filteredTransactions).length ===
                          0 && (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-sm text-neutral-500">
                              No transactions found in this view.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 6. REPORTS & SUPPORT INBOX */}
              {activeTab === 'reports' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div className="rounded-2xl bg-white border border-stone-200 p-6">
                      <div className="text-xs text-neutral-500">Total System Balance</div>
                      <div className="font-display text-3xl font-extrabold font-mono tabular-nums mt-2">
                        {formatEuros(stats.totalBalanceCents)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-stone-200 p-6">
                      <div className="text-xs text-neutral-500">Approval Rate</div>
                      <div className="font-display text-3xl font-extrabold font-mono tabular-nums mt-2">
                        {Math.round(
                          (stats.approvedTransactions /
                            Math.max(
                              1,
                              stats.approvedTransactions +
                                stats.rejectedTransactions +
                                stats.cancelledTransactions
                            )) *
                            100
                        )}
                        %
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white border border-stone-200 p-6">
                      <div className="text-xs text-neutral-500">Closed Accounts</div>
                      <div className="font-display text-3xl font-extrabold font-mono tabular-nums mt-2">
                        {stats.closedAccounts}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white border border-stone-200 p-6 flex items-center justify-between">
                    <div>
                      <h3 className="font-display font-bold text-base">
                        Transaction Ledger CSV Export
                      </h3>
                      <p className="text-xs text-neutral-500 mt-1">
                        Download all live Firestore ledger transactions for accounting and compliance review.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Full CSV</span>
                    </button>
                  </div>

                  {isSuperAdmin && (
                    <div className="rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-neutral-700" />
                        <h3 className="font-display font-bold text-base">
                          Customer Support Inquiries ({contactMessages.length})
                        </h3>
                      </div>
                      <div className="divide-y divide-stone-200">
                        {contactMessages.map((msg) => (
                          <div key={msg.id} className="py-3 text-xs space-y-1">
                            <div className="flex justify-between gap-2">
                              <span className="font-semibold text-neutral-950">
                                {msg.topic} · {msg.name} ({msg.email})
                              </span>
                              <span className="font-mono text-neutral-400">
                                {msg.createdAt.slice(0, 16)}
                              </span>
                            </div>
                            <p className="text-neutral-600">{msg.message}</p>
                          </div>
                        ))}
                        {contactMessages.length === 0 && (
                          <div className="py-4 text-xs text-neutral-500">
                            No support inquiries submitted yet.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 7. ADMIN USERS (SUPER_ADMIN ONLY) */}
              {activeTab === 'admins' && isSuperAdmin && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-xl font-bold">Administrator Accounts</h2>
                      <p className="text-xs text-neutral-500">
                        Create Primary Admins (SUPER_ADMIN) or staff administrators with Email &amp; Password or Google sign-in.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNewAdminError('');
                        setNewAdminMode('email_password');
                        setNewAdminModal(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                    >
                      Add Admin User
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[760px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Administrator</th>
                          <th className="py-3 px-4">Firebase UID</th>
                          <th className="py-3 px-4">Role</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Granted</th>
                          <th className="py-3 px-4 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {adminUsers.map((adm) => (
                          <tr key={adm.uid}>
                            <td className="py-3 px-4">
                              <div className="font-semibold">
                                {adm.firstName} {adm.lastName}
                              </div>
                              <div className="text-xs text-neutral-500">{adm.email}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                              {adm.uid}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs font-semibold">
                              {adm.role}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold">
                              {adm.isActive ? (
                                <span className="text-emerald-700">ACTIVE</span>
                              ) : (
                                <span className="text-red-700">DEACTIVATED</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                              {adm.grantedAt.slice(0, 10)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditAdminTarget(adm);
                                  setEditAdminForm({
                                    firstName: adm.firstName,
                                    lastName: adm.lastName,
                                    email: adm.email,
                                    role: adm.role,
                                    isActive: adm.isActive,
                                  });
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium"
                              >
                                Edit Role / Status
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 8. IMMUTABLE AUDIT LOGS (SUPER_ADMIN ONLY) */}
              {activeTab === 'audit' && isSuperAdmin && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold">Immutable Audit Trail</h2>
                      <p className="text-xs text-neutral-500">
                        Append-only Firestore ledger of every administrative action, balance edit, and deletion.
                      </p>
                    </div>
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter by admin, action, or target..."
                      className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm min-w-[260px]"
                    />
                  </div>
                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[960px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Timestamp</th>
                          <th className="py-3 px-4">Administrator</th>
                          <th className="py-3 px-4">Action</th>
                          <th className="py-3 px-4">Target</th>
                          <th className="py-3 px-4">Previous Value</th>
                          <th className="py-3 px-4">New Value</th>
                          <th className="py-3 px-4">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-xs">
                        {filteredAuditLogs.map((l) => (
                          <tr key={l.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4 font-mono text-neutral-500 whitespace-nowrap">
                              {l.createdAt}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-neutral-900">{l.adminName}</div>
                              <div className="text-neutral-500">{l.adminEmail}</div>
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold">{l.action}</td>
                            <td className="py-3 px-4 font-mono">
                              {l.targetType}:{l.targetId}
                            </td>
                            <td className="py-3 px-4 text-neutral-500 max-w-[180px] truncate">
                              {l.previousValue || '—'}
                            </td>
                            <td className="py-3 px-4 text-neutral-800 max-w-[220px] truncate">
                              {l.newValue || '—'}
                            </td>
                            <td className="py-3 px-4 font-semibold text-emerald-700">{l.result}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 9. SETTINGS */}
              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold">Administrator Session</h2>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between py-2 border-b border-stone-200">
                        <span className="text-neutral-500">Operator</span>
                        <span className="font-semibold">
                          {adminRecord.firstName} {adminRecord.lastName}
                        </span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-stone-200">
                        <span className="text-neutral-500">Email</span>
                        <span className="font-mono text-xs">{adminRecord.email}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-stone-200">
                        <span className="text-neutral-500">Firebase UID</span>
                        <span className="font-mono text-xs">{adminRecord.uid}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-stone-200">
                        <span className="text-neutral-500">Role</span>
                        <span className="font-mono text-xs font-bold">{adminRecord.role}</span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="text-neutral-500">Persistence Engine</span>
                        <span className="font-mono text-xs text-emerald-700 font-semibold">
                          Cloud Firestore (Real-Time)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold">Authentication &amp; Navigation</h2>
                    <p className="text-xs text-neutral-600 leading-relaxed">
                      Administrator access is protected by verified Google Sign-In and enforced server-side via Cloud Firestore Security Rules.
                    </p>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => navigate('/')}
                        className="px-4 py-2.5 rounded-xl border border-stone-300 text-xs font-semibold hover:bg-stone-100"
                      >
                        View Public Site
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        Sign Out of Console
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Customer Profile Drawer */}
      {selectedCustomerDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold">
                  {selectedCustomerDrawer.customer.firstName}{' '}
                  {selectedCustomerDrawer.customer.lastName}
                </h3>
                <div className="font-mono text-xs text-neutral-500">
                  {selectedCustomerDrawer.customer.accountNumber} ·{' '}
                  {selectedCustomerDrawer.customer.email}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canEditCustomer && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedCustomerDrawer.customer)}
                    className="px-3 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                  >
                    Edit Profile &amp; Balance
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCustomerId(null)}
                  className="p-2 rounded-lg hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
                <div className="text-xs text-neutral-500">Account Balance</div>
                <div className="font-mono text-xl font-bold mt-1">
                  {formatEuros(selectedCustomerDrawer.customer.balanceCents)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
                <div className="text-xs text-neutral-500">Status &amp; Card</div>
                <div className="font-semibold mt-1">
                  {selectedCustomerDrawer.customer.status} · ••••{' '}
                  {selectedCustomerDrawer.customer.cardLast4}
                </div>
              </div>
            </div>

            <div className="text-xs space-y-1.5 border-y border-stone-200 py-4">
              <div>
                <span className="text-neutral-500">IBAN:</span>{' '}
                <span className="font-mono">{selectedCustomerDrawer.customer.iban}</span>
              </div>
              <div>
                <span className="text-neutral-500">Phone:</span>{' '}
                {selectedCustomerDrawer.customer.phone}
              </div>
              <div>
                <span className="text-neutral-500">Address:</span>{' '}
                {selectedCustomerDrawer.customer.addressLine},{' '}
                {selectedCustomerDrawer.customer.postalCode} {selectedCustomerDrawer.customer.city}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-sm">Customer Transactions</h4>
                {canApproveTx && (
                  <button
                    type="button"
                    onClick={() => openNewTxModal(selectedCustomerDrawer.customer.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Transaction</span>
                  </button>
                )}
              </div>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                {selectedCustomerDrawer.transactions.map((t) => (
                  <div key={t.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {t.txCode} · {t.type.replace('_', ' ')} · {(t.transactionDate || t.createdAt).slice(0, 10)}
                      </div>
                      <div className="text-neutral-700 font-medium truncate">
                        {t.merchantOrCounterparty}
                      </div>
                      <div className="text-neutral-500 truncate">{t.description}</div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right font-mono">
                        <div className="font-bold">{formatEuros(t.amountCents)}</div>
                        <div>{t.status}</div>
                      </div>
                      {canApproveTx && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTxModal(t)}
                            className="px-2 py-1 rounded-md border border-stone-300 text-[11px] font-semibold hover:bg-stone-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteTxModal(t)}
                            className="p-1 rounded-md text-red-600 hover:bg-red-50"
                            aria-label="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {selectedCustomerDrawer.transactions.length === 0 && (
                  <div className="p-4 text-xs text-neutral-500">
                    No transactions recorded for this customer yet.
                  </div>
                )}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-sm mb-2">Customer Activity &amp; Audit Logs</h4>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                {selectedCustomerDrawer.activityLogs.map((l) => (
                  <div key={l.id} className="p-3 text-xs">
                    <div className="font-semibold">{l.action}</div>
                    <div className="text-neutral-600">{l.newValue || l.targetId}</div>
                    <div className="font-mono text-neutral-400 mt-0.5">{l.createdAt}</div>
                  </div>
                ))}
                {selectedCustomerDrawer.activityLogs.length === 0 && (
                  <div className="p-4 text-xs text-neutral-500">
                    No audit entries for this customer yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New Customer Modal */}
      {newCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg font-bold">Create Customer Profile</h3>
            {newCustomerError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {newCustomerError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">First Name</label>
                <input
                  type="text"
                  value={newCustomerForm.firstName}
                  onChange={(e) =>
                    setNewCustomerForm((f) => ({ ...f, firstName: e.target.value }))
                  }
                  placeholder="First Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Last Name</label>
                <input
                  type="text"
                  value={newCustomerForm.lastName}
                  onChange={(e) =>
                    setNewCustomerForm((f) => ({ ...f, lastName: e.target.value }))
                  }
                  placeholder="Last Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input
                type="email"
                value={newCustomerForm.email}
                onChange={(e) => setNewCustomerForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="client@example.com"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Initial Balance (EUR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newCustomerForm.balanceEuros}
                  onChange={(e) =>
                    setNewCustomerForm((f) => ({ ...f, balanceEuros: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Card Plan</label>
                <select
                  value={newCustomerForm.cardTier}
                  onChange={(e) =>
                    setNewCustomerForm((f) => ({ ...f, cardTier: e.target.value as CardTier }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="CLASSIC">CLASSIC</option>
                  <option value="MY_NIVELLE">MY_NIVELLE</option>
                  <option value="CHROME">CHROME</option>
                  <option value="METAL">METAL</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="text"
                value={newCustomerForm.phone}
                onChange={(e) => setNewCustomerForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+33 6 12 34 56 78"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Address</label>
              <input
                type="text"
                value={newCustomerForm.addressLine}
                onChange={(e) =>
                  setNewCustomerForm((f) => ({ ...f, addressLine: e.target.value }))
                }
                placeholder="Street Address"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={newCustomerForm.postalCode}
                onChange={(e) =>
                  setNewCustomerForm((f) => ({ ...f, postalCode: e.target.value }))
                }
                placeholder="Postal Code"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newCustomerForm.city}
                onChange={(e) => setNewCustomerForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="City"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={creatingCustomer}
                onClick={() => {
                  setNewCustomerError('');
                  setNewCustomerModal(false);
                }}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingCustomer}
                onClick={async () => {
                  setNewCustomerError('');
                  setCreatingCustomer(true);
                  try {
                    await adminCreateCustomer(adminRecord, {
                      firstName: newCustomerForm.firstName,
                      lastName: newCustomerForm.lastName,
                      email: newCustomerForm.email,
                      phone: newCustomerForm.phone,
                      addressLine: newCustomerForm.addressLine,
                      city: newCustomerForm.city,
                      postalCode: newCustomerForm.postalCode,
                      balanceEuros: Number(newCustomerForm.balanceEuros || 0),
                      cardTier: newCustomerForm.cardTier,
                    });
                    setNewCustomerModal(false);
                    setNewCustomerForm({
                      firstName: '',
                      lastName: '',
                      email: '',
                      phone: '',
                      balanceEuros: '0.00',
                      cardTier: 'CLASSIC',
                      addressLine: '',
                      postalCode: '',
                      city: '',
                    });
                    pushToast('success', 'Customer account saved permanently in Firestore.');
                  } catch (err: any) {
                    const msg = err.message || 'Could not create customer.';
                    setNewCustomerError(msg);
                    pushToast('error', msg);
                  } finally {
                    setCreatingCustomer(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold disabled:opacity-50"
              >
                {creatingCustomer ? 'Saving to Firestore...' : 'Create Customer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Profile & Balance Modal */}
      {editProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div>
              <h3 className="font-display text-lg font-bold">
                Edit Customer Profile &amp; Balance
              </h3>
              <p className="text-xs font-mono text-neutral-500 mt-0.5">
                {editProfileModal.accountNumber} · {editProfileModal.iban}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">First Name</label>
                <input
                  type="text"
                  value={editForm.firstName}
                  onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
                  placeholder="First Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Last Name</label>
                <input
                  type="text"
                  value={editForm.lastName}
                  onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
                  placeholder="Last Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="Email"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl bg-[#FFE000]/20 border border-[#FFE000] p-3.5 space-y-1.5">
              <label className="block text-xs font-bold text-neutral-900">
                Account Balance (EUR)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={editForm.balanceEuros}
                onChange={(e) => setEditForm((f) => ({ ...f, balanceEuros: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base font-mono font-bold"
              />
              <div className="text-[11px] text-neutral-600">
                Current balance: {formatEuros(editProfileModal.balanceCents)}. Changes persist immediately in Firestore.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Account Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, status: e.target.value as AccountStatus }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Card Plan</label>
                <select
                  value={editForm.cardTier}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, cardTier: e.target.value as CardTier }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="CLASSIC">CLASSIC</option>
                  <option value="MY_NIVELLE">MY_NIVELLE</option>
                  <option value="CHROME">CHROME</option>
                  <option value="METAL">METAL</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="text"
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Phone"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Street Address</label>
              <input
                type="text"
                value={editForm.addressLine}
                onChange={(e) => setEditForm((f) => ({ ...f, addressLine: e.target.value }))}
                placeholder="Address"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Postal Code</label>
                <input
                  type="text"
                  value={editForm.postalCode}
                  onChange={(e) => setEditForm((f) => ({ ...f, postalCode: e.target.value }))}
                  placeholder="Postal Code"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">City</label>
                <input
                  type="text"
                  value={editForm.city}
                  onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="City"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditProfileModal(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = editProfileModal;
                  const snapshotForm = { ...editForm };
                  setEditProfileModal(null);
                  askConfirm({
                    title: 'Save Customer Profile & Balance',
                    description: `Save changes for ${target.accountNumber} (New balance: ${Number(
                      snapshotForm.balanceEuros || 0
                    ).toFixed(2)} €)?`,
                    confirmLabel: 'Save Changes',
                    action: async () => {
                      await adminEditCustomerAndBalance(adminRecord, target, {
                        firstName: snapshotForm.firstName,
                        lastName: snapshotForm.lastName,
                        email: snapshotForm.email,
                        phone: snapshotForm.phone,
                        addressLine: snapshotForm.addressLine,
                        city: snapshotForm.city,
                        postalCode: snapshotForm.postalCode,
                        balanceEuros: Number(snapshotForm.balanceEuros),
                        status: snapshotForm.status,
                        cardTier: snapshotForm.cardTier,
                      });
                      pushToast('success', 'Customer profile and balance saved permanently.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Balance Adjustment Modal */}
      {adjustAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Account Balance Adjustment</h3>
            <p className="text-xs text-neutral-600">
              Account:{' '}
              <span className="font-mono font-semibold">{adjustAccount.accountNumber}</span>{' '}
              (Current: {formatEuros(adjustAccount.balanceCents)})
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">
                Signed Delta (EUR, e.g. 250 or -50)
              </label>
              <input
                type="number"
                step="0.01"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mandatory Audit Reason</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g. Fee refund or commercial credit"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustAccount(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adjustReason.trim().length < 4}
                onClick={() => {
                  const target = adjustAccount;
                  const delta = Number(adjustDelta);
                  const reason = adjustReason.trim();
                  setAdjustAccount(null);
                  askConfirm({
                    title: 'Confirm Balance Adjustment',
                    description: `Apply an adjustment of ${delta >= 0 ? '+' : ''}${delta.toFixed(
                      2
                    )} € to ${target.accountNumber}?`,
                    confirmLabel: 'Apply Adjustment',
                    action: async () => {
                      await adminAdjustCustomerBalance(adminRecord, target, delta, reason);
                      pushToast('success', 'Balance adjustment applied.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold disabled:opacity-50"
              >
                Review Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Details Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-3 text-sm">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 className="font-display font-bold text-lg">{selectedTx.txCode}</h3>
              <button type="button" onClick={() => setSelectedTx(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Customer</span>
              <span className="font-medium">{selectedTx.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Account ID</span>
              <span className="font-mono">{selectedTx.accountNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Date</span>
              <span className="font-mono">
                {(selectedTx.transactionDate || selectedTx.createdAt).slice(0, 10)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Counterparty</span>
              <span className="font-medium">{selectedTx.merchantOrCounterparty}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Type / Category</span>
              <span>
                {selectedTx.type} · {selectedTx.category}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Amount</span>
              <span className="font-mono font-bold">{formatEuros(selectedTx.amountCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Status</span>
              <span className="font-semibold">{selectedTx.status}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-xs">Description</span>
              <span>{selectedTx.description}</span>
            </div>
            {selectedTx.reviewNote && (
              <div>
                <span className="text-neutral-500 block text-xs">Admin Review Note</span>
                <span>{selectedTx.reviewNote}</span>
              </div>
            )}
            {canApproveTx && (
              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedTx;
                    setSelectedTx(null);
                    openDeleteTxModal(target);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedTx;
                    setSelectedTx(null);
                    openEditTxModal(target);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                >
                  Edit Transaction
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Transaction History Modal */}
      {editTxTarget && (() => {
        const targetCust = customerById.get(editTxTarget.customerId);
        const oldImpact = getTransactionSignedImpactCents(
          editTxTarget.type,
          editTxTarget.amountCents,
          editTxTarget.status,
          editTxTarget.description
        );
        const parsedCents = Math.round(Number(editTxForm.amountEuros || 0) * 100);
        const validAmount = Number.isFinite(parsedCents) && parsedCents > 0;
        const newImpact = validAmount
          ? getTransactionSignedImpactCents(
              editTxForm.type,
              parsedCents,
              editTxForm.status,
              editTxForm.description
            )
          : null;
        const canSync = Boolean(targetCust && oldImpact !== null && newImpact !== null);
        const balanceDeltaCents =
          canSync && editTxForm.syncCustomerBalance && oldImpact !== null && newImpact !== null
            ? newImpact - oldImpact
            : 0;
        const previewBalanceCents = targetCust
          ? targetCust.balanceCents + balanceDeltaCents
          : 0;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white border border-stone-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b border-stone-200 pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold">Edit Transaction History</h3>
                  <p className="text-xs font-mono text-neutral-500 mt-0.5">
                    {editTxTarget.txCode} · {editTxTarget.customerName} ({editTxTarget.accountNumber})
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingTxEdit}
                  onClick={() => setEditTxTarget(null)}
                  className="p-1 rounded-lg hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {editTxError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {editTxError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Transaction Type</label>
                  <select
                    value={editTxForm.type}
                    onChange={(e) =>
                      setEditTxForm((f) => ({ ...f, type: e.target.value as TransactionType }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="DEPOSIT">DEPOSIT</option>
                    <option value="CARD_PAYMENT">CARD_PAYMENT</option>
                    <option value="SEPA_TRANSFER">SEPA_TRANSFER</option>
                    <option value="WITHDRAWAL">WITHDRAWAL</option>
                    <option value="BALANCE_ADJUSTMENT">BALANCE_ADJUSTMENT</option>
                    <option value="DEMO_ADJUSTMENT">DEMO_ADJUSTMENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Status</label>
                  <select
                    value={editTxForm.status}
                    onChange={(e) =>
                      setEditTxForm((f) => ({
                        ...f,
                        status: e.target.value as TransactionStatus,
                      }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="APPROVED">APPROVED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Amount (EUR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={editTxForm.amountEuros}
                    onChange={(e) =>
                      setEditTxForm((f) => ({ ...f, amountEuros: e.target.value }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Transaction Date</label>
                  <input
                    type="date"
                    value={editTxForm.transactionDate}
                    onChange={(e) =>
                      setEditTxForm((f) => ({ ...f, transactionDate: e.target.value }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Merchant / Counterparty</label>
                  <input
                    type="text"
                    value={editTxForm.merchantOrCounterparty}
                    onChange={(e) =>
                      setEditTxForm((f) => ({ ...f, merchantOrCounterparty: e.target.value }))
                    }
                    maxLength={120}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <input
                    type="text"
                    value={editTxForm.category}
                    onChange={(e) => setEditTxForm((f) => ({ ...f, category: e.target.value }))}
                    maxLength={60}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={editTxForm.description}
                  onChange={(e) => setEditTxForm((f) => ({ ...f, description: e.target.value }))}
                  maxLength={200}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Admin Review Note</label>
                <input
                  type="text"
                  value={editTxForm.reviewNote}
                  onChange={(e) => setEditTxForm((f) => ({ ...f, reviewNote: e.target.value }))}
                  maxLength={240}
                  placeholder="Optional internal note"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              {targetCust && (
                <div className="rounded-xl bg-[#FFE000]/20 border border-[#FFE000] p-3.5 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-neutral-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={canSync && editTxForm.syncCustomerBalance}
                      disabled={!canSync}
                      onChange={(e) =>
                        setEditTxForm((f) => ({ ...f, syncCustomerBalance: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#FFE000]"
                    />
                    <span>Sync customer account balance automatically</span>
                  </label>
                  <div className="text-[11px] text-neutral-700 font-mono">
                    {canSync ? (
                      <>
                        Current: {formatEuros(targetCust.balanceCents)} → New:{' '}
                        <span className="font-bold">{formatEuros(previewBalanceCents)}</span> (
                        {balanceDeltaCents >= 0 ? '+' : '-'}
                        {formatEuros(Math.abs(balanceDeltaCents))})
                      </>
                    ) : (
                      'Automatic balance sync is unavailable for this adjustment type; only the transaction record will be updated.'
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingTxEdit}
                  onClick={() => setEditTxTarget(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingTxEdit}
                  onClick={async () => {
                    setEditTxError('');
                    setSavingTxEdit(true);
                    try {
                      await adminEditTransaction(adminRecord, editTxTarget, targetCust, {
                        type: editTxForm.type,
                        category: editTxForm.category,
                        amountEuros: Number(editTxForm.amountEuros),
                        description: editTxForm.description,
                        merchantOrCounterparty: editTxForm.merchantOrCounterparty,
                        status: editTxForm.status,
                        transactionDate: editTxForm.transactionDate,
                        reviewNote: editTxForm.reviewNote,
                        syncCustomerBalance: canSync && editTxForm.syncCustomerBalance,
                      });
                      setEditTxTarget(null);
                      pushToast('success', `Transaction ${editTxTarget.txCode} updated in Firestore.`);
                    } catch (err: any) {
                      const msg = err.message || 'Could not update transaction.';
                      setEditTxError(msg);
                      pushToast('error', msg);
                    } finally {
                      setSavingTxEdit(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold disabled:opacity-50"
                >
                  {savingTxEdit ? 'Saving...' : 'Save Transaction'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Transaction Modal */}
      {newTxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-stone-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">Add Transaction Record</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Create a persistent transaction entry in the customer&apos;s ledger.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingTx}
                onClick={() => setNewTxModalOpen(false)}
                className="p-1 rounded-lg hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {newTxError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {newTxError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Customer Account</label>
              <select
                value={newTxForm.customerId}
                onChange={(e) => setNewTxForm((f) => ({ ...f, customerId: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.lastName} · {c.accountNumber} ({formatEuros(c.balanceCents)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Transaction Type</label>
                <select
                  value={newTxForm.type}
                  onChange={(e) =>
                    setNewTxForm((f) => ({
                      ...f,
                      type: e.target.value as 'DEPOSIT' | 'WITHDRAWAL' | 'CARD_PAYMENT' | 'SEPA_TRANSFER',
                    }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="DEPOSIT">DEPOSIT (+)</option>
                  <option value="CARD_PAYMENT">CARD_PAYMENT (-)</option>
                  <option value="SEPA_TRANSFER">SEPA_TRANSFER (-)</option>
                  <option value="WITHDRAWAL">WITHDRAWAL (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Status</label>
                <select
                  value={newTxForm.status}
                  onChange={(e) =>
                    setNewTxForm((f) => ({ ...f, status: e.target.value as TransactionStatus }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                >
                  <option value="APPROVED">APPROVED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Amount (EUR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newTxForm.amountEuros}
                  onChange={(e) => setNewTxForm((f) => ({ ...f, amountEuros: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Transaction Date</label>
                <input
                  type="date"
                  value={newTxForm.transactionDate}
                  onChange={(e) =>
                    setNewTxForm((f) => ({ ...f, transactionDate: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Merchant / Counterparty</label>
                <input
                  type="text"
                  value={newTxForm.merchantOrCounterparty}
                  onChange={(e) =>
                    setNewTxForm((f) => ({ ...f, merchantOrCounterparty: e.target.value }))
                  }
                  placeholder="e.g. Carrefour Market"
                  maxLength={120}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <input
                  type="text"
                  value={newTxForm.category}
                  onChange={(e) => setNewTxForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="e.g. Groceries"
                  maxLength={60}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <input
                type="text"
                value={newTxForm.description}
                onChange={(e) => setNewTxForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Transaction description"
                maxLength={200}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newTxForm.syncCustomerBalance}
                onChange={(e) =>
                  setNewTxForm((f) => ({ ...f, syncCustomerBalance: e.target.checked }))
                }
                className="h-4 w-4 accent-[#FFE000]"
              />
              <span>Update customer&apos;s account balance when status is APPROVED</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={creatingTx}
                onClick={() => setNewTxModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingTx}
                onClick={async () => {
                  const targetCust = customerById.get(newTxForm.customerId);
                  if (!targetCust) {
                    setNewTxError('Please select a customer account.');
                    return;
                  }
                  setNewTxError('');
                  setCreatingTx(true);
                  try {
                    const code = await adminCreateTransaction(adminRecord, targetCust, {
                      type: newTxForm.type,
                      category: newTxForm.category,
                      amountEuros: Number(newTxForm.amountEuros),
                      description: newTxForm.description,
                      merchantOrCounterparty: newTxForm.merchantOrCounterparty,
                      status: newTxForm.status,
                      transactionDate: newTxForm.transactionDate,
                      reviewNote: newTxForm.reviewNote,
                      syncCustomerBalance: newTxForm.syncCustomerBalance,
                    });
                    setNewTxModalOpen(false);
                    pushToast('success', `Transaction ${code} added permanently in Firestore.`);
                  } catch (err: any) {
                    const msg = err.message || 'Could not create transaction.';
                    setNewTxError(msg);
                    pushToast('error', msg);
                  } finally {
                    setCreatingTx(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold disabled:opacity-50"
              >
                {creatingTx ? 'Saving...' : 'Add Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Transaction Confirmation Modal */}
      {deleteTxTarget && (() => {
        const targetCust = customerById.get(deleteTxTarget.customerId);
        const impact = getTransactionSignedImpactCents(
          deleteTxTarget.type,
          deleteTxTarget.amountCents,
          deleteTxTarget.status,
          deleteTxTarget.description
        );
        const hasBalanceImpact = Boolean(targetCust && impact !== null && impact !== 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
              <h3 className="font-display text-lg font-bold">Delete Transaction Record</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Permanently remove <span className="font-mono font-semibold">{deleteTxTarget.txCode}</span> ({deleteTxTarget.merchantOrCounterparty} · {formatEuros(deleteTxTarget.amountCents)}) from Firestore? This cannot be undone.
              </p>
              {hasBalanceImpact && targetCust && impact !== null && (
                <label className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reverseBalanceOnDelete}
                    onChange={(e) => setReverseBalanceOnDelete(e.target.checked)}
                    className="h-4 w-4 accent-[#FFE000] mt-0.5"
                  />
                  <span>
                    Reverse this transaction&apos;s balance effect ({impact > 0 ? '-' : '+'}
                    {formatEuros(Math.abs(impact))}) on {targetCust.accountNumber} (New balance:{' '}
                    {formatEuros(targetCust.balanceCents - impact)})
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deletingTx}
                  onClick={() => setDeleteTxTarget(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingTx}
                  onClick={async () => {
                    setDeletingTx(true);
                    try {
                      await adminDeleteTransaction(
                        adminRecord,
                        deleteTxTarget,
                        targetCust,
                        hasBalanceImpact && reverseBalanceOnDelete
                      );
                      setDeleteTxTarget(null);
                      pushToast('success', 'Transaction deleted from Firestore.');
                    } catch (err: any) {
                      pushToast('error', err.message || 'Could not delete transaction.');
                    } finally {
                      setDeletingTx(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                >
                  {deletingTx ? 'Deleting...' : 'Delete Transaction'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Admin Modal */}
      {newAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold">Create Administrator</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Create a Primary Admin (SUPER_ADMIN) or staff role without signing out.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingAdmin}
                onClick={() => setNewAdminModal(false)}
                className="p-1 rounded-lg hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                disabled={creatingAdmin}
                onClick={() => {
                  setNewAdminMode('email_password');
                  setNewAdminError('');
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  newAdminMode === 'email_password'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                Email &amp; Password
              </button>
              <button
                type="button"
                disabled={creatingAdmin}
                onClick={() => {
                  setNewAdminMode('uid');
                  setNewAdminError('');
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  newAdminMode === 'uid'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                Existing Firebase UID
              </button>
            </div>

            {newAdminError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 leading-relaxed">
                {newAdminError}
              </div>
            )}

            {newAdminMode === 'uid' && (
              <div>
                <label className="block text-xs font-medium mb-1">Firebase User UID</label>
                <input
                  type="text"
                  placeholder="e.g. a1b2c3d4..."
                  value={newAdminForm.uid}
                  onChange={(e) => setNewAdminForm((f) => ({ ...f, uid: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">First Name</label>
                <input
                  type="text"
                  placeholder="First Name"
                  maxLength={60}
                  value={newAdminForm.firstName}
                  onChange={(e) => setNewAdminForm((f) => ({ ...f, firstName: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Last Name</label>
                <input
                  type="text"
                  placeholder="Last Name"
                  maxLength={60}
                  value={newAdminForm.lastName}
                  onChange={(e) => setNewAdminForm((f) => ({ ...f, lastName: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Admin Email</label>
              <input
                type="email"
                placeholder="admin@company.com"
                maxLength={200}
                value={newAdminForm.email}
                onChange={(e) => setNewAdminForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {newAdminMode === 'email_password' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Password (min. 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewAdminPassword ? 'text' : 'password'}
                      placeholder="Set initial password"
                      minLength={8}
                      value={newAdminForm.password}
                      onChange={(e) => setNewAdminForm((f) => ({ ...f, password: e.target.value }))}
                      className="w-full rounded-lg border border-stone-300 pl-3 pr-9 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewAdminPassword((s) => !s)}
                      aria-label={showNewAdminPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-900"
                    >
                      {showNewAdminPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Confirm Password</label>
                  <input
                    type={showNewAdminPassword ? 'text' : 'password'}
                    placeholder="Re-enter password"
                    minLength={8}
                    value={newAdminForm.confirmPassword}
                    onChange={(e) =>
                      setNewAdminForm((f) => ({ ...f, confirmPassword: e.target.value }))
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Admin Role</label>
              <select
                value={newAdminForm.role}
                onChange={(e) =>
                  setNewAdminForm((f) => ({
                    ...f,
                    role: e.target.value as AdminRecord['role'],
                  }))
                }
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="SUPER_ADMIN">SUPER_ADMIN (Primary Admin)</option>
                <option value="TRANSACTION_ADMIN">TRANSACTION_ADMIN</option>
                <option value="SUPPORT_ADMIN">SUPPORT_ADMIN</option>
              </select>
            </div>

            {newAdminMode === 'email_password' && (
              <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs text-neutral-600 leading-relaxed">
                A verification email will be sent to the new administrator. They must click the link in that email once before signing in.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creatingAdmin}
                onClick={() => setNewAdminModal(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingAdmin}
                onClick={async () => {
                  setNewAdminError('');
                  const fn = newAdminForm.firstName.trim();
                  const ln = newAdminForm.lastName.trim();
                  const em = newAdminForm.email.trim().toLowerCase();
                  if (!fn || !ln || !em.includes('@')) {
                    setNewAdminError('First name, last name, and a valid email address are required.');
                    return;
                  }

                  if (newAdminMode === 'email_password') {
                    if (newAdminForm.password.length < 8) {
                      setNewAdminError('Password must be at least 8 characters long.');
                      return;
                    }
                    if (newAdminForm.password !== newAdminForm.confirmPassword) {
                      setNewAdminError('Passwords do not match.');
                      return;
                    }
                  } else if (!newAdminForm.uid.trim()) {
                    setNewAdminError('Please enter a valid Firebase User UID.');
                    return;
                  }

                  setCreatingAdmin(true);
                  try {
                    let targetUid = newAdminForm.uid.trim();
                    let verificationSent = false;
                    if (newAdminMode === 'email_password') {
                      const created = await createSecondaryAdminAuthAccount({
                        email: em,
                        password: newAdminForm.password,
                        firstName: fn,
                        lastName: ln,
                      });
                      targetUid = created.uid;
                      verificationSent = created.verificationSent;
                    }

                    await adminUpsertAdminRecord(
                      adminRecord,
                      {
                        uid: targetUid,
                        email: em,
                        firstName: fn,
                        lastName: ln,
                        role: newAdminForm.role,
                        isActive: true,
                      },
                      true
                    );

                    setNewAdminModal(false);
                    setNewAdminForm({
                      uid: '',
                      firstName: '',
                      lastName: '',
                      email: '',
                      password: '',
                      confirmPassword: '',
                      role: 'SUPER_ADMIN',
                    });
                    pushToast(
                      'success',
                      newAdminMode === 'email_password'
                        ? `Administrator (${em}) created.${verificationSent ? ' Verification email sent.' : ''}`
                        : 'Administrator record created.'
                    );
                  } catch (err: any) {
                    const msg = err.message || 'Could not add admin.';
                    setNewAdminError(msg);
                    pushToast('error', msg);
                  } finally {
                    setCreatingAdmin(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold disabled:opacity-50"
              >
                {creatingAdmin ? 'Creating...' : 'Create Admin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Admin Modal */}
      {editAdminTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Edit Administrator</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editAdminForm.firstName}
                onChange={(e) => setEditAdminForm((f) => ({ ...f, firstName: e.target.value }))}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={editAdminForm.lastName}
                onChange={(e) => setEditAdminForm((f) => ({ ...f, lastName: e.target.value }))}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="email"
              value={editAdminForm.email}
              onChange={(e) => setEditAdminForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <select
              value={editAdminForm.role}
              onChange={(e) =>
                setEditAdminForm((f) => ({
                  ...f,
                  role: e.target.value as AdminRecord['role'],
                }))
              }
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="TRANSACTION_ADMIN">TRANSACTION_ADMIN</option>
              <option value="SUPPORT_ADMIN">SUPPORT_ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={editAdminForm.isActive}
                onChange={(e) => setEditAdminForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="accent-[#FFE000]"
              />
              <span>Account Active</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditAdminTarget(null)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = editAdminTarget;
                  const formSnap = { ...editAdminForm };
                  setEditAdminTarget(null);
                  askConfirm({
                    title: 'Update Administrator Account',
                    description: `Save role and activation updates for ${target.email}?`,
                    confirmLabel: 'Save Admin Update',
                    action: async () => {
                      await adminUpsertAdminRecord(
                        adminRecord,
                        {
                          uid: target.uid,
                          email: formSnap.email,
                          firstName: formSnap.firstName,
                          lastName: formSnap.lastName,
                          role: formSnap.role,
                          isActive: formSnap.isActive,
                        },
                        false
                      );
                      pushToast('success', 'Administrator updated.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Confirmation Dialog */}
      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          variant={confirmState.variant}
          requireNote={confirmState.requireNote}
          busy={confirmState.busy}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
