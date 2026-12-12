import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  Home,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PieChart,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WHATSAPP_SUPPORT_DISPLAY, getWhatsAppSupportUrl } from '../../lib/supportConfig';
import { BankTransaction, CustomerAccount, CustomerNotification } from '../../types/banking';
import { formatEuros } from '../ui/ConfirmDialog';
import {
  createCustomerOperation,
  findOrCreateCustomerForUser,
  formatTxDateDisplay,
  markNotificationsRead,
  subscribeCustomerAccount,
  subscribeCustomerNotifications,
  subscribeCustomerTransactions,
  submitSupportInquiry,
  updateCustomerCardControls,
  updateOwnCustomerProfile,
} from '../../lib/firestoreService';

type CustomerTab =
  | 'overview'
  | 'transactions'
  | 'spending'
  | 'card'
  | 'profile'
  | 'notifications'
  | 'settings'
  | 'help';

function StatusTextBadge({ status }: { status: BankTransaction['status'] }) {
  const styles: Record<BankTransaction['status'], string> = {
    APPROVED: 'text-emerald-700 dark:text-emerald-400',
    PENDING: 'text-amber-700 dark:text-amber-400',
    REJECTED: 'text-red-700 dark:text-red-400',
    CANCELLED: 'text-neutral-500 dark:text-neutral-400',
  };
  return <span className={`text-xs font-semibold ${styles[status]}`}>{status}</span>;
}

export function CustomerDashboard() {
  const {
    authReady,
    firebaseUser,
    customerAccount,
    setCustomerAccount,
    signOutAll,
    navigate,
    theme,
    toggleTheme,
    balanceHidden: hideBalance,
    toggleBalanceHidden,
    pushToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<CustomerTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<CustomerAccount | null>(customerAccount);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);

  // Filters
  const [txQuery, setTxQuery] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');

  // Card flip
  const [cardFlipped, setCardFlipped] = useState(false);

  // New banking operation modal
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simType, setSimType] = useState<'DEPOSIT' | 'SEPA_TRANSFER' | 'CARD_PAYMENT' | 'WITHDRAWAL'>('DEPOSIT');
  const [simAmount, setSimAmount] = useState('120');
  const [simParty, setSimParty] = useState('Tabac Saint-Lazare');
  const [simRecipientIban, setSimRecipientIban] = useState('');
  const [simDesc, setSimDesc] = useState('Partner Counter Deposit');
  const [simCat, setSimCat] = useState('Cash Point Deposit');
  const [simRequireApproval, setSimRequireApproval] = useState(false);
  const [simBusy, setSimBusy] = useState(false);

  // Profile form
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Support ticket
  const [helpMessage, setHelpMessage] = useState('');
  const [sendingHelp, setSendingHelp] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      navigate('/login');
      return;
    }

    let unsubAcc: (() => void) | null = null;
    let unsubTx: (() => void) | null = null;
    let unsubNotif: (() => void) | null = null;
    let active = true;

    (async () => {
      try {
        const resolved = customerAccount || (await findOrCreateCustomerForUser(firebaseUser));
        if (!active) return;
        setCustomerAccount(resolved);
        setAccount(resolved);
        setPhone(resolved.phone);
        setAddressLine(resolved.addressLine);
        setCity(resolved.city);
        setPostalCode(resolved.postalCode);

        unsubAcc = subscribeCustomerAccount(resolved.id, (liveAcc) => {
          if (!active) return;
          if (!liveAcc) {
            setAccount(null);
            setCustomerAccount(null);
            pushToast('info', 'This customer account has been removed.');
            navigate('/login');
            return;
          }
          setAccount(liveAcc);
          setCustomerAccount(liveAcc);
          setPhone(liveAcc.phone);
          setAddressLine(liveAcc.addressLine);
          setCity(liveAcc.city);
          setPostalCode(liveAcc.postalCode);
          setLoading(false);
        });

        unsubTx = subscribeCustomerTransactions(
          firebaseUser.uid,
          firebaseUser.email,
          (liveTxs) => {
            if (active) setTransactions(liveTxs);
          }
        );

        unsubNotif = subscribeCustomerNotifications(
          firebaseUser.uid,
          firebaseUser.email,
          (liveNotifs) => {
            if (active) setNotifications(liveNotifs);
          }
        );

        setLoading(false);
      } catch (err: any) {
        if (active) {
          pushToast('error', err.message || 'Unable to load account.');
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      if (unsubAcc) unsubAcc();
      if (unsubTx) unsubTx();
      if (unsubNotif) unsubNotif();
    };
  }, [authReady, firebaseUser, navigate, pushToast]);

  const handleToggleBalance = () => {
    toggleBalanceHidden();
  };

  const handleLogout = async () => {
    await signOutAll();
    navigate('/');
  };

  const handleSimulateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setSimBusy(true);
    try {
      const res = await createCustomerOperation(account, {
        type: simType,
        amountEuros: Number(simAmount),
        counterparty: simParty,
        recipientIban: simType === 'SEPA_TRANSFER' ? simRecipientIban : undefined,
        description: simDesc,
        category: simCat,
        requireApproval: simRequireApproval,
      });
      pushToast(
        res.status === 'PENDING' ? 'info' : 'success',
        `Operation ${res.txCode} recorded (${res.status}).`
      );
      setSimModalOpen(false);
      setSimRecipientIban('');
    } catch (err: any) {
      pushToast('error', err.message);
    } finally {
      setSimBusy(false);
    }
  };

  const handleCardPatch = async (
    patch: Partial<
      Pick<
        CustomerAccount,
        'cardFrozen' | 'contactlessEnabled' | 'onlinePaymentsEnabled' | 'cardTier' | 'monthlyLimitCents'
      >
    >
  ) => {
    if (!account) return;
    try {
      await updateCustomerCardControls(account.id, patch);
      pushToast('success', 'Card control updated.');
    } catch (err: any) {
      pushToast('error', err.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setSavingProfile(true);
    try {
      await updateOwnCustomerProfile(account.id, {
        phone,
        addressLine,
        city,
        postalCode,
      });
      pushToast('success', 'Profile details saved.');
    } catch (err: any) {
      pushToast('error', err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await markNotificationsRead(notifications);
    } catch (err: any) {
      pushToast('error', err.message);
    }
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (txTypeFilter !== 'ALL' && tx.type !== txTypeFilter) return false;
      if (txStatusFilter !== 'ALL' && tx.status !== txStatusFilter) return false;
      if (txQuery.trim()) {
        const q = txQuery.toLowerCase();
        return (
          tx.txCode.toLowerCase().includes(q) ||
          tx.description.toLowerCase().includes(q) ||
          tx.merchantOrCounterparty.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, txTypeFilter, txStatusFilter, txQuery]);

  const spendingByCategory = useMemo(() => {
    const map = new Map<string, number>();
    transactions
      .filter(
        (t) =>
          t.status === 'APPROVED' &&
          t.type !== 'DEPOSIT' &&
          t.type !== 'BALANCE_ADJUSTMENT' &&
          t.type !== 'DEMO_ADJUSTMENT'
      )
      .forEach((t) => {
        map.set(t.category, (map.get(t.category) || 0) + t.amountCents);
      });
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((acc, [, v]) => acc + v, 0) || 1;
    return entries.map(([cat, cents]) => ({
      category: cat,
      cents,
      pct: Math.round((cents / total) * 100),
    }));
  }, [transactions]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navItems: { id: CustomerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'spending', label: 'Spending Stats', icon: PieChart },
    { id: 'card', label: 'My Card', icon: CreditCard },
    { id: 'profile', label: 'Account & RIB', icon: User },
    { id: 'notifications', label: unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help & Support', icon: HelpCircle },
  ];

  const cardBg =
    account?.cardTier === 'METAL'
      ? 'bg-gradient-to-br from-[#14171F] to-[#0B0D11] text-white border border-neutral-700'
      : account?.cardTier === 'CHROME'
      ? 'bg-gradient-to-br from-stone-200 to-stone-400 text-neutral-950'
      : account?.cardTier === 'MY_NIVELLE'
      ? 'bg-neutral-900 text-white border border-neutral-700'
      : 'bg-[#FFE000] text-neutral-950';

  return (
    <div className="min-h-screen flex bg-stone-50 dark:bg-[#0D0F13] text-neutral-950 dark:text-neutral-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-[#13161D] border-r border-stone-200 dark:border-neutral-800 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-6 flex items-center justify-between border-b border-stone-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="font-display text-xl font-extrabold tracking-tight"
            >
              Nickel
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 text-neutral-500"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-4 space-y-1">
            {navItems.map((item) => (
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
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-stone-100 dark:hover:bg-neutral-800/70 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-stone-200 dark:border-neutral-800 space-y-2">
          <a
            href={getWhatsAppSupportUrl(account?.accountNumber)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-stone-100 dark:hover:bg-neutral-800"
          >
            <MessageCircle className="h-4 w-4 text-[#25D366] shrink-0" />
            <span className="truncate">WhatsApp Care</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-100 dark:hover:bg-neutral-800"
          >
            <Home className="h-4 w-4" />
            <span>Public Website</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white dark:bg-[#13161D] border-b border-stone-200 dark:border-neutral-800 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-stone-200 dark:border-neutral-800"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="text-sm font-semibold">
                {account ? `${account.firstName} ${account.lastName}` : firebaseUser?.displayName || 'Nickel Client'}
              </div>
              <div className="text-xs text-neutral-500 font-mono">
                {account?.accountNumber || 'Loading...'} · {account?.status || 'ACTIVE'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleBalance}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-neutral-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              {hideBalance ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{hideBalance ? 'Show Balance' : 'Hide Balance'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-stone-200 dark:border-neutral-700 hover:bg-stone-100 dark:hover:bg-neutral-800"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#FFE000]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSimModalOpen(true)}
              disabled={!account || account.status !== 'ACTIVE'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200] whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Operation</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1180px] w-full mx-auto">
          {loading || !account ? (
            <div className="space-y-4">
              <div className="h-36 rounded-2xl bg-stone-200 dark:bg-neutral-800 animate-pulse" />
              <div className="h-64 rounded-2xl bg-stone-200 dark:bg-neutral-800 animate-pulse" />
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 rounded-2xl bg-[#111318] text-white p-7 flex flex-col justify-between border border-neutral-800">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs text-neutral-400 mb-1">
                            Available Balance · Status: {account.status}
                          </div>
                          <div className="font-display text-4xl font-extrabold font-mono tabular-nums tracking-tight">
                            {formatEuros(account.balanceCents, hideBalance)}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-1 rounded-md">
                          LIVE SYNC
                        </span>
                      </div>

                      <div className="mt-8 pt-5 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-[11px] text-neutral-400">French IBAN (FR76)</div>
                          <div className="font-mono text-xs sm:text-sm text-neutral-200 mt-0.5">
                            {hideBalance ? 'FR76 •••• •••• •••• •••• •••• •••' : account.iban}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(account.iban);
                            pushToast('success', 'IBAN copied to clipboard.');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-800 text-xs font-medium text-neutral-200 hover:bg-neutral-700"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy IBAN</span>
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-sm font-semibold">Nickel Mastercard</span>
                          <span className="text-xs font-mono text-neutral-500">
                            {account.cardFrozen ? 'FROZEN' : 'ACTIVE'} · •••• {account.cardLast4}
                          </span>
                        </div>
                        <div className={`rounded-xl p-5 ${cardBg}`}>
                          <div className="flex justify-between items-center mb-6">
                            <span className="font-display font-extrabold">Nickel</span>
                            <span className="text-xs font-mono">
                              {account.cardTier === 'MY_NIVELLE' ? 'MY NICKEL' : account.cardTier}
                            </span>
                          </div>
                          <div className="font-mono text-sm tracking-widest">
                            5355 •••• •••• {account.cardLast4}
                          </div>
                        </div>
                      </div>
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleCardPatch({ cardFrozen: !account.cardFrozen })}
                          className="flex-1 py-2 rounded-lg border border-stone-300 dark:border-neutral-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-neutral-800"
                        >
                          {account.cardFrozen ? 'Unfreeze Card' : 'Freeze Card'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('card')}
                          className="flex-1 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold hover:bg-[#efd200]"
                        >
                          Card Details
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Action Shortcuts */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Top Up / Cash Deposit', sub: 'Instant credit', type: 'DEPOSIT' as const, party: 'Tabac Saint-Lazare', desc: 'Partner Cash Deposit', cat: 'Cash Point Deposit' },
                      { label: 'Send SEPA Transfer', sub: 'IBAN-to-IBAN', type: 'SEPA_TRANSFER' as const, party: 'Atelier Nord', desc: 'SEPA Bank Transfer', cat: 'Family & Transfers' },
                      { label: 'Card Payment', sub: 'POS or online', type: 'CARD_PAYMENT' as const, party: 'Monoprix Paris', desc: 'Contactless Card Payment', cat: 'Groceries' },
                      { label: 'Cash Withdrawal', sub: 'Partner point / ATM', type: 'WITHDRAWAL' as const, party: 'Tabac République', desc: 'Counter Cash Withdrawal', cat: 'ATM & Cash' },
                    ].map((quick) => (
                      <button
                        key={quick.label}
                        type="button"
                        onClick={() => {
                          setSimType(quick.type);
                          setSimParty(quick.party);
                          setSimDesc(quick.desc);
                          setSimCat(quick.cat);
                          setSimAmount(quick.type === 'SEPA_TRANSFER' ? '150' : '45');
                          setSimModalOpen(true);
                        }}
                        className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 text-left hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
                      >
                        <div className="text-xs font-semibold text-neutral-950 dark:text-white">{quick.label}</div>
                        <div className="text-[11px] text-neutral-500 mt-1">{quick.sub}</div>
                      </button>
                    ))}
                  </div>

                  {/* Recent Transactions */}
                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 overflow-hidden">
                    <div className="px-6 py-4 border-b border-stone-200 dark:border-neutral-800 flex items-center justify-between">
                      <h2 className="font-display font-bold text-base">Recent Transactions</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('transactions')}
                        className="text-xs font-semibold text-neutral-700 dark:text-[#FFE000] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="divide-y divide-stone-200 dark:divide-neutral-800">
                      {transactions.slice(0, 6).map((tx) => {
                        const isCredit = tx.type === 'DEPOSIT';
                        return (
                          <div key={tx.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-9 w-9 rounded-lg bg-stone-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                                {isCredit ? (
                                  <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <ArrowUpRight className="h-4 w-4 text-neutral-600 dark:text-neutral-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate">{tx.merchantOrCounterparty}</div>
                                <div className="text-xs text-neutral-500 truncate">
                                  {formatTxDateDisplay(tx)} · {tx.description} · <StatusTextBadge status={tx.status} />
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`font-mono text-sm font-bold tabular-nums ${
                                  isCredit ? 'text-emerald-600 dark:text-emerald-400' : ''
                                }`}
                              >
                                {isCredit ? '+' : '-'}
                                {formatEuros(tx.amountCents, hideBalance)}
                              </div>
                              <div className="text-[11px] font-mono text-neutral-500">{tx.txCode}</div>
                            </div>
                          </div>
                        );
                      })}
                      {transactions.length === 0 && (
                        <div className="px-6 py-10 text-center text-sm text-neutral-500">
                          No transactions recorded yet. Top up your account or send a SEPA transfer above.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TRANSACTIONS */}
              {activeTab === 'transactions' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-2xl font-bold">Transaction History</h1>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        value={txQuery}
                        onChange={(e) => setTxQuery(e.target.value)}
                        placeholder="Search ID, merchant..."
                        className="rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs"
                      />
                      <select
                        value={txTypeFilter}
                        onChange={(e) => setTxTypeFilter(e.target.value)}
                        className="rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs"
                      >
                        <option value="ALL">All Types</option>
                        <option value="DEPOSIT">Deposit</option>
                        <option value="CARD_PAYMENT">Card Payment</option>
                        <option value="SEPA_TRANSFER">SEPA Transfer</option>
                        <option value="WITHDRAWAL">Withdrawal</option>
                        <option value="BALANCE_ADJUSTMENT">Balance Adjustment</option>
                      </select>
                      <select
                        value={txStatusFilter}
                        onChange={(e) => setTxStatusFilter(e.target.value)}
                        className="rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs"
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="APPROVED">Approved</option>
                        <option value="PENDING">Pending</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="border-b border-stone-200 dark:border-neutral-800 bg-stone-50 dark:bg-neutral-950/60 text-xs font-semibold text-neutral-500">
                          <th className="py-3 px-4">Ref ID</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Counterparty & Description</th>
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-neutral-800 text-sm">
                        {filteredTransactions.map((tx) => (
                          <tr key={tx.id} className="hover:bg-stone-50 dark:hover:bg-neutral-800/40">
                            <td className="py-3 px-4 font-mono text-xs">{tx.txCode}</td>
                            <td className="py-3 px-4 font-mono text-xs text-neutral-500 whitespace-nowrap">
                              {formatTxDateDisplay(tx)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium">{tx.merchantOrCounterparty}</div>
                              <div className="text-xs text-neutral-500">{tx.description}</div>
                            </td>
                            <td className="py-3 px-4 text-xs text-neutral-600 dark:text-neutral-400">
                              {tx.type.replace('_', ' ')}
                            </td>
                            <td className="py-3 px-4">
                              <StatusTextBadge status={tx.status} />
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                              {tx.type === 'DEPOSIT' ? '+' : '-'}
                              {formatEuros(tx.amountCents, hideBalance)}
                            </td>
                          </tr>
                        ))}
                        {filteredTransactions.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-neutral-500">
                              No transactions match the current filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SPENDING STATISTICS */}
              {activeTab === 'spending' && (
                <div className="space-y-6">
                  <h1 className="font-display text-2xl font-bold">Spending Statistics</h1>
                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-5">
                    <h2 className="font-semibold text-sm text-neutral-600 dark:text-neutral-400">
                      Approved Outflows by Category
                    </h2>
                    {spendingByCategory.length === 0 ? (
                      <p className="text-sm text-neutral-500 py-6">
                        No approved spending transactions recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {spendingByCategory.map((item) => (
                          <div key={item.category}>
                            <div className="flex justify-between text-sm mb-1.5">
                              <span className="font-medium">{item.category}</span>
                              <span className="font-mono font-semibold tabular-nums">
                                {formatEuros(item.cents, hideBalance)} · {item.pct}%
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-stone-100 dark:bg-neutral-800 overflow-hidden">
                              <div
                                className="h-full bg-[#FFE000] rounded-full"
                                style={{ width: `${Math.max(4, item.pct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MY CARD */}
              {activeTab === 'card' && (
                <div className="space-y-6">
                  <h1 className="font-display text-2xl font-bold">My Payment Card</h1>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-6 flex flex-col items-center gap-4">
                      <div
                        onClick={() => setCardFlipped((v) => !v)}
                        className={`w-full max-w-[390px] aspect-[1.586/1] rounded-2xl p-6 flex flex-col justify-between shadow-lg cursor-pointer transition-transform hover:-translate-y-0.5 ${cardBg}`}
                      >
                        {!cardFlipped ? (
                          <>
                            <div className="flex items-center justify-between">
                              <span className="font-display text-xl font-extrabold">Nickel</span>
                              <span className="text-xs font-mono">
                                {account.cardFrozen
                                  ? 'FROZEN'
                                  : account.cardTier === 'MY_NIVELLE'
                                  ? 'MY NICKEL'
                                  : account.cardTier}
                              </span>
                            </div>
                            <div className="font-mono text-lg tracking-widest">
                              5355 4910 8821 {account.cardLast4}
                            </div>
                            <div className="flex justify-between items-end text-xs">
                              <div>
                                <div className="opacity-70">CARDHOLDER</div>
                                <div className="font-semibold uppercase">
                                  {account.firstName} {account.lastName}
                                </div>
                              </div>
                              <div>
                                <div className="opacity-70">EXP</div>
                                <div className="font-mono font-semibold">{account.cardExpiry}</div>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="h-9 bg-black/80 -mx-6 mt-2" />
                            <div className="flex items-center justify-between bg-white/90 text-neutral-950 rounded-lg px-4 py-2.5 font-mono text-sm">
                              <span>Security CVV</span>
                              <span className="font-bold">{account.cardCvv}</span>
                            </div>
                            <div className="text-[11px] opacity-75">
                              Click card to view front · Keep your CVV confidential
                            </div>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setCardFlipped((v) => !v)}
                        className="text-xs font-semibold text-neutral-600 dark:text-[#FFE000] hover:underline"
                      >
                        {cardFlipped ? 'Show Front of Card' : 'Flip Card for CVV'}
                      </button>
                    </div>

                    <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-5">
                      <h2 className="font-display font-bold text-lg">Card Controls</h2>
                      <div className="space-y-4">
                        <label className="flex items-center justify-between cursor-pointer">
                          <div>
                            <div className="text-sm font-medium">Freeze Card</div>
                            <div className="text-xs text-neutral-500">Blocks all new card purchases immediately</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={account.cardFrozen}
                            onChange={(e) => handleCardPatch({ cardFrozen: e.target.checked })}
                            className="h-4 w-4 accent-[#FFE000]"
                          />
                        </label>
                        <label className="flex items-center justify-between cursor-pointer">
                          <div>
                            <div className="text-sm font-medium">Contactless Payments</div>
                            <div className="text-xs text-neutral-500">Tap-to-pay at neighborhood terminals</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={account.contactlessEnabled}
                            onChange={(e) => handleCardPatch({ contactlessEnabled: e.target.checked })}
                            className="h-4 w-4 accent-[#FFE000]"
                          />
                        </label>
                        <label className="flex items-center justify-between cursor-pointer">
                          <div>
                            <div className="text-sm font-medium">Online &amp; E-Commerce Payments</div>
                            <div className="text-xs text-neutral-500">Allow online and recurring card payments</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={account.onlinePaymentsEnabled}
                            onChange={(e) => handleCardPatch({ onlinePaymentsEnabled: e.target.checked })}
                            className="h-4 w-4 accent-[#FFE000]"
                          />
                        </label>
                      </div>

                      <div className="pt-4 border-t border-stone-200 dark:border-neutral-800">
                        <label className="block text-xs font-medium text-neutral-500 mb-2">
                          Monthly Card Spending Limit ({formatEuros(account.monthlyLimitCents)})
                        </label>
                        <div className="grid grid-cols-4 gap-2 mb-4">
                          {[100000, 250000, 500000, 1000000].map((lim) => (
                            <button
                              key={lim}
                              type="button"
                              onClick={() => handleCardPatch({ monthlyLimitCents: lim })}
                              className={`py-2 px-2 rounded-lg text-xs font-mono font-semibold border ${
                                account.monthlyLimitCents === lim
                                  ? 'bg-[#FFE000] text-neutral-950 border-[#FFE000]'
                                  : 'border-stone-300 dark:border-neutral-700'
                              }`}
                            >
                              {(lim / 100).toLocaleString('en-US')} €
                            </button>
                          ))}
                        </div>

                        <label className="block text-xs font-medium text-neutral-500 mb-2">
                          Card Finish
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(['CLASSIC', 'MY_NIVELLE', 'CHROME', 'METAL'] as const).map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => handleCardPatch({ cardTier: tier })}
                              className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                                account.cardTier === tier
                                  ? 'bg-[#FFE000] text-neutral-950 border-[#FFE000]'
                                  : 'border-stone-300 dark:border-neutral-700'
                              }`}
                            >
                              {tier === 'MY_NIVELLE' ? 'MY NICKEL' : tier}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ACCOUNT PROFILE & RIB */}
              {activeTab === 'profile' && (
                <div className="space-y-6 max-w-2xl">
                  <h1 className="font-display text-2xl font-bold">Account Profile &amp; French RIB</h1>
                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-500">Account ID</span>
                      <span className="font-mono font-semibold">{account.accountNumber}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-500">French IBAN</span>
                      <span className="font-mono font-semibold">{account.iban}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-500">BIC / SWIFT</span>
                      <span className="font-mono">{account.bic}</span>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-4"
                  >
                    <h2 className="font-display font-bold text-base">Contact &amp; Residential Address</h2>
                    <div>
                      <label className="block text-xs font-medium mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Street Address</label>
                      <input
                        type="text"
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Postal Code</label>
                        <input
                          type="text"
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">City</label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-5 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm"
                    >
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </form>
                </div>
              )}

              {/* NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-5 max-w-2xl">
                  <div className="flex items-center justify-between">
                    <h1 className="font-display text-2xl font-bold">Notifications</h1>
                    <button
                      type="button"
                      onClick={handleMarkNotificationsRead}
                      className="text-xs font-semibold text-neutral-700 dark:text-[#FFE000] hover:underline"
                    >
                      Mark all as read
                    </button>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 divide-y divide-stone-200 dark:divide-neutral-800">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-5 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold">
                            {n.title} {!n.isRead && <span className="text-xs text-amber-600 ml-1">(New)</span>}
                          </div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">{n.message}</p>
                        </div>
                        <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                          {n.createdAt.slice(0, 10)}
                        </span>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <div className="p-10 text-center text-sm text-neutral-500">No notifications yet.</div>
                    )}
                  </div>
                </div>
              )}

              {/* SETTINGS */}
              {activeTab === 'settings' && (
                <div className="space-y-6 max-w-xl">
                  <h1 className="font-display text-2xl font-bold">Workspace Settings</h1>
                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold">Color Theme</div>
                        <div className="text-xs text-neutral-500">Switch between crisp light and dark workspace</div>
                      </div>
                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="px-4 py-2 rounded-lg border border-stone-300 dark:border-neutral-700 text-xs font-semibold"
                      >
                        {theme === 'dark' ? 'Use Light Mode' : 'Use Dark Mode'}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <h2 className="font-display font-bold text-base">Account Security</h2>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      Signed in with verified account <span className="font-mono font-semibold">{account.email}</span>. Profile, card controls, and transaction updates are saved automatically to the cloud database.
                    </p>
                  </div>
                </div>
              )}

              {/* HELP */}
              {activeTab === 'help' && (
                <div className="space-y-6 max-w-2xl">
                  <h1 className="font-display text-2xl font-bold">Customer Help &amp; Support</h1>

                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 font-display font-bold text-base">
                        <MessageCircle className="h-4 w-4 text-[#25D366]" />
                        <span>WhatsApp Bank Support</span>
                      </div>
                      <p className="text-sm text-neutral-600 dark:text-neutral-400">
                        Direct WhatsApp customer care line:{' '}
                        <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                          {WHATSAPP_SUPPORT_DISPLAY}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => window.Tawk_API?.maximize?.()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFE000] hover:bg-[#efd200] text-neutral-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>Live Chat</span>
                      </button>
                      <a
                        href={getWhatsAppSupportUrl(account.accountNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1fb858] text-neutral-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Chat on WhatsApp</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 space-y-4">
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      Need help with a transfer, card control, or pending compliance review? Send a message to Nickel Support.
                    </p>
                    <textarea
                      rows={4}
                      value={helpMessage}
                      onChange={(e) => setHelpMessage(e.target.value)}
                      placeholder="Describe your question..."
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 p-3 text-sm"
                    />
                    <button
                      type="button"
                      disabled={sendingHelp || helpMessage.trim().length < 10 || !firebaseUser}
                      onClick={async () => {
                        if (!firebaseUser) return;
                        setSendingHelp(true);
                        try {
                          await submitSupportInquiry(firebaseUser.uid, {
                            name: `${account.firstName} ${account.lastName}`,
                            email: account.email,
                            topic: 'Customer Dashboard Support',
                            message: helpMessage,
                          });
                          setHelpMessage('');
                          pushToast('success', 'Support request recorded.');
                        } catch (err: any) {
                          pushToast('error', err.message);
                        } finally {
                          setSendingHelp(false);
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm disabled:opacity-50"
                    >
                      {sendingHelp ? 'Sending...' : 'Send Support Request'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* New Banking Operation Modal */}
      {simModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">New Banking Operation</h3>
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSimulateTx} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Operation Type</label>
                <select
                  value={simType}
                  onChange={(e) => setSimType(e.target.value as any)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                >
                  <option value="DEPOSIT">Top Up / Cash Deposit (+)</option>
                  <option value="SEPA_TRANSFER">SEPA Bank Transfer (-)</option>
                  <option value="CARD_PAYMENT">Card Payment (-)</option>
                  <option value="WITHDRAWAL">Partner Cash Withdrawal (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Amount (EUR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="25000"
                  required
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  {simType === 'SEPA_TRANSFER' ? 'Beneficiary Name' : 'Merchant or Counterparty'}
                </label>
                <input
                  type="text"
                  required
                  value={simParty}
                  onChange={(e) => setSimParty(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              {simType === 'SEPA_TRANSFER' && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Recipient IBAN (optional)
                  </label>
                  <input
                    type="text"
                    value={simRecipientIban}
                    onChange={(e) => setSimRecipientIban(e.target.value)}
                    placeholder="FR76 1759 0001 ..."
                    className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Description / Reference</label>
                <input
                  type="text"
                  required
                  value={simDesc}
                  onChange={(e) => setSimDesc(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                <input
                  type="checkbox"
                  checked={simRequireApproval}
                  onChange={(e) => setSimRequireApproval(e.target.checked)}
                  className="accent-[#FFE000]"
                />
                <span>Hold for compliance review before settlement</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSimModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 dark:border-neutral-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={simBusy}
                  className="px-5 py-2 rounded-lg bg-[#FFE000] text-neutral-950 text-xs font-semibold"
                >
                  {simBusy ? 'Processing...' : 'Confirm Operation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
