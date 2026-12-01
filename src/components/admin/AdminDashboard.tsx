import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCog,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AdminStats,
  AuditLogEntry,
  AuthUser,
  CustomerOverviewRow,
  DemoTransaction,
  UserRole,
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

export function AdminDashboard() {
  const { adminToken, adminUser, setAdminSession, navigate, apiFetch, pushToast } = useApp();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [customers, setCustomers] = useState<CustomerOverviewRow[]>([]);
  const [transactions, setTransactions] = useState<DemoTransaction[]>([]);
  const [adminUsers, setAdminUsers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [activeSessions, setActiveSessions] = useState<
    { id: number; label: string; createdAt: string; expiresAt: string; isCurrent: boolean }[]
  >([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  // Selected customer drawer
  const [selectedCustomer, setSelectedCustomer] = useState<{
    customer: CustomerOverviewRow;
    transactions: DemoTransaction[];
    activityLogs: AuditLogEntry[];
  } | null>(null);
  const [editProfileModal, setEditProfileModal] = useState<CustomerOverviewRow | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    addressLine: '',
    city: '',
    postalCode: '',
  });

  // Simulated balance adjustment modal
  const [adjustAccount, setAdjustAccount] = useState<CustomerOverviewRow | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('100');
  const [adjustReason, setAdjustReason] = useState('');

  // Selected transaction modal
  const [selectedTx, setSelectedTx] = useState<DemoTransaction | null>(null);

  // Admin creation/edit modals
  const [newAdminModal, setNewAdminModal] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'TRANSACTION_ADMIN' as UserRole,
    password: '',
  });
  const [editAdminTarget, setEditAdminTarget] = useState<AuthUser | null>(null);
  const [editAdminForm, setEditAdminForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'TRANSACTION_ADMIN' as UserRole,
    isActive: true,
  });

  // Own security / password settings
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [logoutOtherSessionsOnChange, setLogoutOtherSessionsOnChange] = useState(true);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordBanner, setPasswordBanner] = useState('');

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

  const isSuperAdmin = adminUser?.role === 'SUPER_ADMIN';
  const canApproveTx = adminUser?.role === 'SUPER_ADMIN' || adminUser?.role === 'TRANSACTION_ADMIN';
  const canEditCustomer = adminUser?.role === 'SUPER_ADMIN' || adminUser?.role === 'SUPPORT_ADMIN';

  const loadAllData = useCallback(async () => {
    if (!adminToken || !adminUser) return;
    setLoading(true);
    try {
      const [sRes, cRes, tRes, sessRes] = await Promise.all([
        apiFetch<AdminStats>('/api/admin/stats', { token: adminToken }),
        apiFetch<{ customers: CustomerOverviewRow[] }>('/api/admin/customers', { token: adminToken }),
        apiFetch<{ transactions: DemoTransaction[] }>('/api/admin/transactions', { token: adminToken }),
        apiFetch<{ sessions: any[] }>('/api/admin/security/sessions', { token: adminToken }),
      ]);
      setStats(sRes);
      setCustomers(cRes.customers);
      setTransactions(tRes.transactions);
      setActiveSessions(sessRes.sessions);

      if (adminUser.role === 'SUPER_ADMIN') {
        const [uRes, aRes] = await Promise.all([
          apiFetch<{ admins: AuthUser[] }>('/api/admin/users', { token: adminToken }),
          apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs', { token: adminToken }),
        ]);
        setAdminUsers(uRes.admins);
        setAuditLogs(aRes.logs);
      }
    } catch (err: any) {
      pushToast('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [adminToken, adminUser, apiFetch, pushToast]);

  useEffect(() => {
    if (!adminToken || !adminUser) {
      navigate('/admin/login');
      return;
    }
    loadAllData();
  }, [adminToken, adminUser, navigate, loadAllData]);

  const handleLogout = async () => {
    if (adminToken) {
      await apiFetch('/api/auth/logout', { method: 'POST', token: adminToken }).catch(() => {});
    }
    setAdminSession(null, null);
    navigate('/admin/login');
  };

  const openCustomerProfile = async (userId: number) => {
    try {
      const data = await apiFetch<{
        customer: CustomerOverviewRow;
        transactions: DemoTransaction[];
        activityLogs: AuditLogEntry[];
      }>(`/api/admin/customers/${userId}`, { token: adminToken });
      setSelectedCustomer(data);
    } catch (err: any) {
      pushToast('error', err.message);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csvText = await apiFetch<string>('/api/admin/transactions/export', {
        token: adminToken,
      });
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nickel-transactions.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast('success', 'CSV exported and logged in audit trail.');
      await loadAllData();
    } catch (err: any) {
      pushToast('error', err.message);
    }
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
          await loadAllData();
        } catch (err: any) {
          pushToast('error', err.message);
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
        c.demoAccountId.toLowerCase().includes(q)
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
        t.demoAccountId.toLowerCase().includes(q) ||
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

  const handleOwnPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordBanner('');
    try {
      const res = await apiFetch<{ message: string; revokedOtherSessions: number }>(
        '/api/admin/security/change-password',
        {
          method: 'POST',
          token: adminToken,
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword,
            logoutOtherSessions: logoutOtherSessionsOnChange,
          }),
        }
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = `${res.message} (${res.revokedOtherSessions} other active session(s) signed out.)`;
      setPasswordBanner(msg);
      pushToast('success', msg);
      await loadAllData();
    } catch (err: any) {
      pushToast('error', err.message);
    } finally {
      setSavingPassword(false);
    }
  };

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
                {adminUser?.firstName} {adminUser?.lastName}
              </div>
              <div className="text-[11px] font-mono text-[#FFE000] truncate">{adminUser?.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-neutral-700 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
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
                Nickel Operations &amp; Compliance · {adminUser?.email}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {adminUser?.mustChangePassword && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold"
              >
                Action: Change Initial Password
              </button>
            )}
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
          {loading || !stats ? (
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
                        {formatEuros(stats.totalSimulatedDepositsCents)}
                      </div>
                      <div className="text-xs text-neutral-500 mt-1">Approved credit inflows</div>
                    </div>
                    <div className="rounded-xl bg-white border border-stone-200 p-5">
                      <div className="text-xs text-neutral-500">Total Outflows</div>
                      <div className="font-display text-2xl font-extrabold font-mono tabular-nums mt-1">
                        {formatEuros(stats.totalSimulatedWithdrawalsCents)}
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

                  {/* Interactive Flow Chart + Transaction Status Breakdown */}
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
                            ...stats.monthlyFlow.map((x) => Math.max(x.depositsCents, x.withdrawalsCents)),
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
                                    style={{ width: `${Math.round((m.depositsCents / maxVal) * 100)}%` }}
                                  />
                                </div>
                                <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-neutral-900"
                                    style={{ width: `${Math.round((m.withdrawalsCents / maxVal) * 100)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-2xl bg-white border border-stone-200 p-6">
                      <h2 className="font-display font-bold text-base mb-4">Recent Account Activities</h2>
                      <div className="divide-y divide-stone-200">
                        {stats.recentActivities.slice(0, 6).map((log) => (
                          <div key={log.id} className="py-2.5 text-xs">
                            <div className="flex justify-between gap-2">
                              <span className="font-semibold text-neutral-950">{log.action}</span>
                              <span className="font-mono text-neutral-400">{log.createdAt.slice(0, 16)}</span>
                            </div>
                            <div className="text-neutral-600 truncate mt-0.5">
                              {log.adminName} · {log.newValue || log.targetId}
                            </div>
                          </div>
                        ))}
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
                        placeholder="Search by name, email, or NVL-FR account ID..."
                        className="w-full rounded-lg border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm"
                      />
                    </div>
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
                          <tr key={c.userId} className="hover:bg-stone-50">
                            <td className="py-3 px-4">
                              <div className="font-semibold">
                                {c.firstName} {c.lastName}
                              </div>
                              <div className="text-xs text-neutral-500">{c.email}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs">{c.demoAccountId}</td>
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
                              {c.userCreatedAt.slice(0, 10)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openCustomerProfile(c.userId)}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                              >
                                Profile
                              </button>
                              {canEditCustomer && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditProfileModal(c);
                                    setEditForm({
                                      firstName: c.firstName,
                                      lastName: c.lastName,
                                      phone: c.phone,
                                      addressLine: c.addressLine,
                                      city: c.city,
                                      postalCode: c.postalCode,
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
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
                                      } ${c.demoAccountId}?`,
                                      confirmLabel: c.status === 'ACTIVE' ? 'Suspend' : 'Reactivate',
                                      variant: c.status === 'ACTIVE' ? 'danger' : 'primary',
                                      requireNote: true,
                                      action: async (note) => {
                                        await apiFetch(`/api/admin/customers/${c.userId}/status`, {
                                          method: 'POST',
                                          token: adminToken,
                                          body: JSON.stringify({
                                            status: c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                            reason: note,
                                          }),
                                        });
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
                                      description: `Permanently delete ${c.firstName} ${c.lastName} (${c.demoAccountId}) and all transaction history?`,
                                      confirmLabel: 'Delete Record',
                                      variant: 'danger',
                                      action: async () => {
                                        await apiFetch(`/api/admin/customers/${c.userId}`, {
                                          method: 'DELETE',
                                          token: adminToken,
                                        });
                                        pushToast('success', 'Customer record deleted.');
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
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. ACCOUNTS */}
              {activeTab === 'accounts' && (
                <div className="space-y-5">
                  <div className="rounded-xl bg-[#FFE000]/20 border border-[#FFE000] px-4 py-3 text-xs text-neutral-900">
                    Account Ledger Controls: Balance adjustments executed here are permanently recorded in the immutable audit trail.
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
                          <tr key={c.accountId} className="hover:bg-stone-50">
                            <td className="py-3 px-4 font-mono text-xs font-semibold">{c.demoAccountId}</td>
                            <td className="py-3 px-4">
                              {c.firstName} {c.lastName}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-600">{c.iban}</td>
                            <td className="py-3 px-4 text-xs font-semibold">{c.status}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                              {formatEuros(c.balanceCents)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openCustomerProfile(c.userId)}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium"
                              >
                                History
                              </button>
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
                                  Adjust Balance
                                </button>
                              )}
                              {isSuperAdmin && c.status !== 'CLOSED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    askConfirm({
                                      title: 'Close Customer Account',
                                      description: `Mark ${c.demoAccountId} as CLOSED? Closed accounts cannot initiate new operations.`,
                                      confirmLabel: 'Close Account',
                                      variant: 'danger',
                                      requireNote: true,
                                      action: async (note) => {
                                        await apiFetch(`/api/admin/customers/${c.userId}/status`, {
                                          method: 'POST',
                                          token: adminToken,
                                          body: JSON.stringify({ status: 'CLOSED', reason: note }),
                                        });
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
                            <option value="DEMO_ADJUSTMENT">Balance Adjustment</option>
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
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[960px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Transaction ID</th>
                          <th className="py-3 px-4">Customer & Account</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Description</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {(activeTab === 'approvals' ? pendingQueue : filteredTransactions).map((t) => (
                          <tr key={t.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4 font-mono text-xs font-semibold">{t.txCode}</td>
                            <td className="py-3 px-4">
                              <div className="font-medium">{t.customerName}</div>
                              <div className="font-mono text-[11px] text-neutral-500">{t.demoAccountId}</div>
                            </td>
                            <td className="py-3 px-4 text-xs">{t.type.replace('_', ' ')}</td>
                            <td className="py-3 px-4 text-xs text-neutral-600 max-w-[220px] truncate">
                              {t.description}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                              {formatEuros(t.amountCents)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                              {t.createdAt.slice(0, 10)}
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
                                className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium"
                              >
                                Details
                              </button>
                              {canApproveTx && t.status === 'PENDING' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      askConfirm({
                                        title: 'Approve Transaction',
                                        description: `Approve ${t.txCode} (${formatEuros(t.amountCents)}) for ${t.customerName}?`,
                                        confirmLabel: 'Approve',
                                        requireNote: true,
                                        action: async (note) => {
                                          await apiFetch(`/api/admin/transactions/${t.id}/action`, {
                                            method: 'POST',
                                            token: adminToken,
                                            body: JSON.stringify({ action: 'APPROVE', note }),
                                          });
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
                                        description: `Reject ${t.txCode} (${formatEuros(t.amountCents)})?`,
                                        confirmLabel: 'Reject',
                                        variant: 'danger',
                                        requireNote: true,
                                        action: async (note) => {
                                          await apiFetch(`/api/admin/transactions/${t.id}/action`, {
                                            method: 'POST',
                                            token: adminToken,
                                            body: JSON.stringify({ action: 'REJECT', note }),
                                          });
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
                                (t.status === 'PENDING' || t.status === 'APPROVED') &&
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
                                          await apiFetch(`/api/admin/transactions/${t.id}/action`, {
                                            method: 'POST',
                                            token: adminToken,
                                            body: JSON.stringify({ action: 'CANCEL', note }),
                                          });
                                          pushToast('info', `Transaction ${t.txCode} cancelled.`);
                                        },
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium text-neutral-700 hover:bg-stone-100"
                                  >
                                    Cancel
                                  </button>
                                )}
                            </td>
                          </tr>
                        ))}
                        {(activeTab === 'approvals' ? pendingQueue : filteredTransactions).length === 0 && (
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

              {/* 6. REPORTS */}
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
                            Math.max(1, stats.approvedTransactions + stats.rejectedTransactions + stats.cancelledTransactions)) *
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
                      <h3 className="font-display font-bold text-base">Transaction Ledger CSV Export</h3>
                      <p className="text-xs text-neutral-500 mt-1">
                        Download all ledger transactions for accounting and compliance review.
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
                </div>
              )}

              {/* 7. ADMIN USERS (SUPER_ADMIN ONLY) */}
              {activeTab === 'admins' && isSuperAdmin && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-xl font-bold">Administrator Accounts</h2>
                      <p className="text-xs text-neutral-500">
                        Passwords are strictly hashed and never readable. You can only trigger resets.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewAdminModal(true)}
                      className="px-4 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                    >
                      Create Admin User
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white border border-stone-200">
                    <table className="w-full text-left border-collapse min-w-[760px]">
                      <thead>
                        <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Administrator</th>
                          <th className="py-3 px-4">Role</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Created</th>
                          <th className="py-3 px-4 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 text-sm">
                        {adminUsers.map((adm) => (
                          <tr key={adm.id}>
                            <td className="py-3 px-4">
                              <div className="font-semibold">
                                {adm.firstName} {adm.lastName}
                              </div>
                              <div className="text-xs text-neutral-500">{adm.email}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs font-semibold">{adm.role}</td>
                            <td className="py-3 px-4 text-xs font-semibold">
                              {adm.isActive ? (
                                <span className="text-emerald-700">ACTIVE</span>
                              ) : (
                                <span className="text-red-700">DEACTIVATED</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500">
                              {adm.createdAt.slice(0, 10)}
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
                              <button
                                type="button"
                                onClick={() =>
                                  askConfirm({
                                    title: 'Trigger Admin Password Reset',
                                    description: `Generate a new one-time temporary password for ${adm.email} and sign out their active sessions?`,
                                    confirmLabel: 'Reset Password',
                                    variant: 'danger',
                                    action: async () => {
                                      const res = await apiFetch<{ oneTimeTemporaryPassword?: string }>(
                                        `/api/admin/users/${adm.id}/reset-password`,
                                        {
                                          method: 'POST',
                                          token: adminToken,
                                          body: JSON.stringify({}),
                                        }
                                      );
                                      pushToast(
                                        'success',
                                        res.oneTimeTemporaryPassword
                                          ? `One-time reset password: ${res.oneTimeTemporaryPassword}`
                                          : 'Admin password reset issued.'
                                      );
                                    },
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium"
                              >
                                Trigger Reset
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
                        Append-only ledger of every administrative action, balance adjustment, and security change.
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

              {/* 9. SECURITY & ACCOUNT SETTINGS */}
              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 space-y-5">
                    <div className="flex items-center gap-2.5">
                      <KeyRound className="h-5 w-5 text-neutral-900" />
                      <h2 className="font-display text-lg font-bold">
                        Security & Password Management
                      </h2>
                    </div>

                    {passwordBanner && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800">
                        {passwordBanner}
                      </div>
                    )}

                    <form onSubmit={handleOwnPasswordChange} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Current Password</label>
                        <input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">New Password (min 8 chars)</label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Confirm New Password</label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={logoutOtherSessionsOnChange}
                          onChange={(e) => setLogoutOtherSessionsOnChange(e.target.checked)}
                          className="accent-[#FFE000]"
                        />
                        <span>Log out all other active administrator sessions after saving</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="px-5 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200]"
                      >
                        {savingPassword ? 'Saving Password...' : 'Save New Password'}
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-6 rounded-2xl bg-white border border-stone-200 p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-5 w-5" />
                        <h2 className="font-display text-lg font-bold">Active Admin Sessions</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Log Out Other Active Sessions',
                            description:
                              'Immediately revoke all other active sessions for your administrator account?',
                            confirmLabel: 'Revoke Other Sessions',
                            variant: 'danger',
                            action: async () => {
                              const res = await apiFetch<{ revokedCount: number }>(
                                '/api/admin/security/logout-other-sessions',
                                { method: 'POST', token: adminToken }
                              );
                              pushToast('success', `Signed out ${res.revokedCount} other session(s).`);
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                      >
                        Log out other sessions
                      </button>
                    </div>
                    <div className="divide-y divide-stone-200">
                      {activeSessions.map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-semibold">
                              {s.label} {s.isCurrent && <span className="text-emerald-700">(Current)</span>}
                            </div>
                            <div className="font-mono text-neutral-500 mt-0.5">Created {s.createdAt}</div>
                          </div>
                          <div className="font-mono text-neutral-400">Exp {s.expiresAt.slice(0, 10)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Customer Profile Drawer */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold">
                  {selectedCustomer.customer.firstName} {selectedCustomer.customer.lastName}
                </h3>
                <div className="font-mono text-xs text-neutral-500">
                  {selectedCustomer.customer.demoAccountId} · {selectedCustomer.customer.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-lg hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
                <div className="text-xs text-neutral-500">Account Balance</div>
                <div className="font-mono text-xl font-bold mt-1">
                  {formatEuros(selectedCustomer.customer.balanceCents)}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200">
                <div className="text-xs text-neutral-500">Status & Card</div>
                <div className="font-semibold mt-1">
                  {selectedCustomer.customer.status} · •••• {selectedCustomer.customer.cardLast4}
                </div>
              </div>
            </div>

            <div className="text-xs space-y-1.5 border-y border-stone-200 py-4">
              <div>
                <span className="text-neutral-500">IBAN:</span>{' '}
                <span className="font-mono">{selectedCustomer.customer.iban}</span>
              </div>
              <div>
                <span className="text-neutral-500">Phone:</span> {selectedCustomer.customer.phone}
              </div>
              <div>
                <span className="text-neutral-500">Address:</span> {selectedCustomer.customer.addressLine},{' '}
                {selectedCustomer.customer.postalCode} {selectedCustomer.customer.city}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-sm mb-2">Customer Transactions</h4>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                {selectedCustomer.transactions.map((t) => (
                  <div key={t.id} className="p-3 flex justify-between text-xs">
                    <div>
                      <div className="font-semibold">{t.txCode} · {t.type}</div>
                      <div className="text-neutral-500">{t.description}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold">{formatEuros(t.amountCents)}</div>
                      <div>{t.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-sm mb-2">Customer Activity & Audit Logs</h4>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                {selectedCustomer.activityLogs.map((l) => (
                  <div key={l.id} className="p-3 text-xs">
                    <div className="font-semibold">{l.action}</div>
                    <div className="text-neutral-600">{l.newValue || l.targetId}</div>
                    <div className="font-mono text-neutral-400 mt-0.5">{l.createdAt}</div>
                  </div>
                ))}
                {selectedCustomer.activityLogs.length === 0 && (
                  <div className="p-4 text-xs text-neutral-500">No audit entries for this customer yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editProfileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Edit Customer Profile</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editForm.firstName}
                onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
                placeholder="First Name"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={editForm.lastName}
                onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
                placeholder="Last Name"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="text"
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="Phone"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={editForm.addressLine}
              onChange={(e) => setEditForm((f) => ({ ...f, addressLine: e.target.value }))}
              placeholder="Address"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editForm.postalCode}
                onChange={(e) => setEditForm((f) => ({ ...f, postalCode: e.target.value }))}
                placeholder="Postal Code"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={editForm.city}
                onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="City"
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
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
                  setEditProfileModal(null);
                  askConfirm({
                    title: 'Save Customer Profile Changes',
                    description: `Update profile for ${target.demoAccountId}? This change is recorded in the audit log.`,
                    confirmLabel: 'Save Changes',
                    action: async () => {
                      await apiFetch(`/api/admin/customers/${target.userId}`, {
                        method: 'PATCH',
                        token: adminToken,
                        body: JSON.stringify(editForm),
                      });
                      pushToast('success', 'Customer profile updated.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
              >
                Continue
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
              Account: <span className="font-mono font-semibold">{adjustAccount.demoAccountId}</span> (Current:{' '}
              {formatEuros(adjustAccount.balanceCents)})
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Signed Delta (EUR, e.g. 250 or -50)</label>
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
                    description: `Apply an adjustment of ${delta >= 0 ? '+' : ''}${delta.toFixed(2)} € to ${target.demoAccountId}?`,
                    confirmLabel: 'Apply Adjustment',
                    action: async () => {
                      await apiFetch(`/api/admin/accounts/${target.accountId}/adjust`, {
                        method: 'POST',
                        token: adminToken,
                        body: JSON.stringify({ deltaEuros: delta, reason }),
                      });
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
              <span className="font-mono">{selectedTx.demoAccountId}</span>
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
          </div>
        </div>
      )}

      {/* Create Admin Modal */}
      {newAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-stone-200 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold">Create Administrator Account</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="First Name"
                value={newAdminForm.firstName}
                onChange={(e) => setNewAdminForm((f) => ({ ...f, firstName: e.target.value }))}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Last Name"
                value={newAdminForm.lastName}
                onChange={(e) => setNewAdminForm((f) => ({ ...f, lastName: e.target.value }))}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <input
              type="email"
              placeholder="Admin Email"
              value={newAdminForm.email}
              onChange={(e) => setNewAdminForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <select
              value={newAdminForm.role}
              onChange={(e) => setNewAdminForm((f) => ({ ...f, role: e.target.value as UserRole }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="TRANSACTION_ADMIN">TRANSACTION_ADMIN</option>
              <option value="SUPPORT_ADMIN">SUPPORT_ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
            <input
              type="password"
              placeholder="Initial Password (min 8 chars)"
              value={newAdminForm.password}
              onChange={(e) => setNewAdminForm((f) => ({ ...f, password: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewAdminModal(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch('/api/admin/users', {
                      method: 'POST',
                      token: adminToken,
                      body: JSON.stringify(newAdminForm),
                    });
                    setNewAdminModal(false);
                    setNewAdminForm({
                      firstName: '',
                      lastName: '',
                      email: '',
                      role: 'TRANSACTION_ADMIN',
                      password: '',
                    });
                    pushToast('success', 'Administrator account created.');
                    await loadAllData();
                  } catch (err: any) {
                    pushToast('error', err.message);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
              >
                Create Admin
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
              onChange={(e) => setEditAdminForm((f) => ({ ...f, role: e.target.value as UserRole }))}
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
                  setEditAdminTarget(null);
                  askConfirm({
                    title: 'Update Administrator Account',
                    description: `Save role and activation updates for ${target.email}?`,
                    confirmLabel: 'Save Admin Update',
                    action: async () => {
                      await apiFetch(`/api/admin/users/${target.id}`, {
                        method: 'PATCH',
                        token: adminToken,
                        body: JSON.stringify(editAdminForm),
                      });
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
