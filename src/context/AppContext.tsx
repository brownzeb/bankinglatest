import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  ensureFreshVerifiedAuthToken,
  loadFirebasePreferences,
  signOutFirebase,
  syncFirebasePreferences,
} from '../lib/firebase';
import { resolveAdminRecord } from '../lib/firestoreService';
import { AdminRecord, AuthUser, CustomerAccount } from '../types/banking';

export type AppRoute =
  | '/'
  | '/about'
  | '/offers'
  | '/cards'
  | '/services'
  | '/help'
  | '/contact'
  | '/login'
  | '/register'
  | '/reset-password'
  | '/dashboard'
  | '/admin/login'
  | '/admin';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  balanceHidden: boolean;
  toggleBalanceHidden: () => void;
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  customerAccount: CustomerAccount | null;
  setCustomerAccount: (acc: CustomerAccount | null) => void;
  customerUser: AuthUser | null;
  adminRecord: AdminRecord | null;
  setAdminRecord: (adm: AdminRecord | null) => void;
  signOutAll: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: number) => void;
}

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/about',
  '/offers',
  '/cards',
  '/services',
  '/help',
  '/contact',
  '/login',
  '/register',
  '/reset-password',
  '/dashboard',
  '/admin/login',
  '/admin',
];

function parseRoute(pathname: string): AppRoute {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (VALID_ROUTES.includes(clean as AppRoute)) {
    return clean as AppRoute;
  }
  return '/';
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [customerAccount, setCustomerAccount] = useState<CustomerAccount | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      if (!user) {
        setCustomerAccount(null);
        setAdminRecord(null);
        setBalanceHidden(false);
        setAuthReady(true);
        return;
      }
      setAdminRecord(null);
      if (user.emailVerified) {
        try {
          const verifiedReady = await ensureFreshVerifiedAuthToken(user).catch(() => false);
          if (!active || !verifiedReady) {
            if (active) setAuthReady(true);
            return;
          }
          const [prefs, adm] = await Promise.all([
            loadFirebasePreferences(user.uid).catch(() => null),
            resolveAdminRecord(user).catch(() => null),
          ]);
          if (!active) return;
          if (prefs) {
            setTheme(prefs.theme);
            setBalanceHidden(prefs.balanceHidden);
          }
          if (adm) {
            setAdminRecord(adm);
          }
        } catch {
          // Non-fatal if preference or admin doc doesn't exist yet
        }
      }
      if (active) {
        setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const navigate = useCallback((to: AppRoute) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (firebaseUser) {
        syncFirebasePreferences(balanceHidden, next).catch(() => {});
      }
      return next;
    });
  }, [firebaseUser, balanceHidden]);

  const toggleBalanceHidden = useCallback(() => {
    setBalanceHidden((prev) => {
      const next = !prev;
      if (firebaseUser) {
        syncFirebasePreferences(next, theme).catch(() => {});
      }
      return next;
    });
  }, [firebaseUser, theme]);

  const signOutAll = useCallback(async () => {
    await signOutFirebase().catch(() => {});
    setCustomerAccount(null);
    setAdminRecord(null);
    setBalanceHidden(false);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const customerUser: AuthUser | null = customerAccount
    ? {
        id: customerAccount.id,
        email: customerAccount.email,
        firstName: customerAccount.firstName,
        lastName: customerAccount.lastName,
        phone: customerAccount.phone,
        role: 'CUSTOMER',
        isActive: customerAccount.isActive,
        createdAt: customerAccount.createdAt,
      }
    : firebaseUser && firebaseUser.emailVerified && !adminRecord
    ? {
        id: firebaseUser.uid,
        email: firebaseUser.email || '',
        firstName: (firebaseUser.displayName || 'Nickel').split(' ')[0],
        lastName: (firebaseUser.displayName || '').split(' ').slice(1).join(' '),
        phone: '',
        role: 'CUSTOMER',
        isActive: true,
        createdAt: new Date().toISOString(),
      }
    : null;

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        theme,
        toggleTheme,
        balanceHidden,
        toggleBalanceHidden,
        authReady,
        firebaseUser,
        customerAccount,
        setCustomerAccount,
        customerUser,
        adminRecord,
        setAdminRecord,
        signOutAll,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
