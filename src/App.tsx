import React from 'react';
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

function AppRouter() {
  const { route } = useApp();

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
