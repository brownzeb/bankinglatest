import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth, syncFirebasePreferences } from '../lib/firebase';
import { AuthUser } from '../types/banking';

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
  customerToken: string | null;
  customerUser: AuthUser | null;
  setCustomerSession: (token: string | null, user: AuthUser | null) => void;
  adminToken: string | null;
  adminUser: AuthUser | null;
  setAdminSession: (token: string | null, user: AuthUser | null) => void;
  firebaseUser: FirebaseUser | null;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: number) => void;
  apiFetch: <T = any>(
    url: string,
    options?: RequestInit & { token?: string | null }
  ) => Promise<T>;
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
  // Tokens strictly held in React memory — never in localStorage or sessionStorage
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customerUser, setCustomerUser] = useState<AuthUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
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
    if (firebaseUser) {
      syncFirebasePreferences(false, theme).catch(() => {});
    }
  }, [theme, firebaseUser]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  const navigate = useCallback((to: AppRoute) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setCustomerSession = useCallback((token: string | null, user: AuthUser | null) => {
    setCustomerToken(token);
    setCustomerUser(user);
  }, []);

  const setAdminSession = useCallback((token: string | null, user: AuthUser | null) => {
    setAdminToken(token);
    setAdminUser(user);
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

  const apiFetch = useCallback(
    async <T = any>(
      url: string,
      options: RequestInit & { token?: string | null } = {}
    ): Promise<T> => {
      const { token, headers, ...rest } = options;
      const mergedHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(headers as Record<string, string> | undefined),
      };
      if (token) {
        mergedHeaders.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(url, {
        ...rest,
        headers: mergedHeaders,
      });

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/csv')) {
        if (!res.ok) throw new Error('Export failed');
        return (await res.text()) as unknown as T;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        theme,
        toggleTheme,
        customerToken,
        customerUser,
        setCustomerSession,
        adminToken,
        adminUser,
        setAdminSession,
        firebaseUser,
        toasts,
        pushToast,
        dismissToast,
        apiFetch,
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
