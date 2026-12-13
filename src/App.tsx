
import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ConfirmDialog';
import { PublicLayout } from './components/public/PublicLayout';
import {
  AboutPage,
  CardsPage,
  ContactPage,
  HelpPage,
  HomePage,
  OffersPage,
  ServicesPage,
} from './components/public/PublicPages';
import {
  AdminLoginPage,
  CustomerLoginPage,
  CustomerRegisterPage,
  PasswordResetPage,
} from './components/auth/AuthPages';
import { CustomerDashboard } from './components/dashboard/CustomerDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';

declare global {
  interface Window {
    Tawk_API?: {
      onLoad?: () => void;
      showWidget?: () => void;
      hideWidget?: () => void;
      maximize?: () => void;
      toggle?: () => void;
    };
    Tawk_LoadStart?: Date;
  }
}

function AppRouter() {
  const { route } = useApp();

  // Initialize Tawk.to live chat
  useEffect(() => {
    window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://embed.tawk.to/6b1dc0378899fc43c475b208/1k9m3dn34';
    script.charset = 'UTF-8';
    script.setAttribute('crossorigin', '*');

    document.head.appendChild(script);

    return () => {
      // Keep the chat script loaded during route changes.
    };
  }, []);

  // Show or hide chat depending on the current page
  useEffect(() => {
    const isAdminRoute =
      route === '/admin' || route === '/admin/login';

    const applyVisibility = () => {
      try {
        if (isAdminRoute) {
          window.Tawk_API?.hideWidget?.();
        } else {
          window.Tawk_API?.showWidget?.();
        }
      } catch {
        // Ignore while Tawk.to is initializing
      }
    };

    applyVisibility();

    if (window.Tawk_API) {
      window.Tawk_API.onLoad = applyVisibility;
    }
  }, [route]);

  if (route === '/dashboard') {
    return <CustomerDashboard />;
  }

  if (route === '/admin') {
    return <AdminDashboard />;
  }

  if (route === '/admin/login') {
    return <AdminLoginPage />;
  }

  if (route === '/login') {
    return <CustomerLoginPage />;
  }

  if (route === '/register') {
    return <CustomerRegisterPage />;
  }

  if (route === '/reset-password') {
    return <PasswordResetPage />;
  }

  return (
    <PublicLayout>
      {route === '/' && <HomePage />}
      {route === '/about' && <AboutPage />}
      {route === '/offers' && <OffersPage />}
      {route === '/cards' && <CardsPage />}
      {route === '/services' && <ServicesPage />}
      {route === '/help' && <HelpPage />}
      {route === '/contact' && <ContactPage />}
    </PublicLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}
