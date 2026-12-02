import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Shield, UserPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { signInWithGoogleAndSync } from '../../lib/firebase';
import {
  findOrCreateCustomerForUser,
  resolveAdminRecord,
  seedInitialDatabaseOnce,
} from '../../lib/firestoreService';

export function CustomerLoginPage() {
  const {
    navigate,
    authReady,
    firebaseUser,
    setCustomerAccount,
    signOutAll,
    pushToast,
  } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      const account = await findOrCreateCustomerForUser(user);
      setCustomerAccount(account);
      pushToast('success', `Welcome back, ${account.firstName}.`);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinueExisting = async () => {
    if (!firebaseUser) return;
    setError('');
    setLoading(true);
    try {
      const account = await findOrCreateCustomerForUser(firebaseUser);
      setCustomerAccount(account);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Unable to load customer profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-[#0D0F13] flex flex-col justify-center px-6 py-12">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Nickel website</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm">
          <div className="font-display text-2xl font-extrabold text-neutral-950 dark:text-white mb-1">
            Client Space
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            Sign in with your Google Account to access your live Nickel account, French IBAN, and real-time card controls.
          </p>

          {error && (
            <div className="mb-5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {authReady && firebaseUser ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-stone-50 dark:bg-neutral-950 border border-stone-200 dark:border-neutral-800 p-4 text-sm">
                <div className="text-xs text-neutral-500">Signed in as</div>
                <div className="font-semibold text-neutral-950 dark:text-white mt-0.5">
                  {firebaseUser.displayName || firebaseUser.email}
                </div>
                <div className="text-xs text-neutral-500 font-mono">{firebaseUser.email}</div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleContinueExisting}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
              >
                {loading ? 'Opening Dashboard...' : 'Continue to Client Space'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  await signOutAll();
                  await handleGoogleSignIn();
                }}
                className="w-full py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-50 dark:hover:bg-neutral-800/60 transition-colors"
              >
                Switch Google Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={loading || !authReady}
              onClick={handleGoogleSignIn}
              className="w-full py-3.5 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}

          <div className="mt-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
            New to Nickel?{' '}
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="font-semibold text-neutral-950 dark:text-[#FFE000] hover:underline"
            >
              Open an account in 5 minutes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CustomerRegisterPage() {
  const { navigate, setCustomerAccount, pushToast } = useApp();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!acceptedTerms) {
      setError('Please accept the Nickel General Terms & Conditions.');
      return;
    }
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      const account = await findOrCreateCustomerForUser(user, {
        firstName,
        lastName,
        phone,
        addressLine,
        postalCode,
        city,
      });
      setCustomerAccount(account);
      pushToast('success', 'Your Nickel account is ready!');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Unable to open account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-[#0D0F13] flex flex-col justify-center px-6 py-12">
      <div className="max-w-lg w-full mx-auto">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Nickel website</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <UserPlus className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
            <h1 className="font-display text-2xl font-extrabold text-neutral-950 dark:text-white">
              Open a Nickel Account
            </h1>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            Receive an instant French IBAN (FR76) and Mastercard backed by your real-time Nickel profile.
          </p>

          {error && (
            <div className="mb-5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">First Name</label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Last Name</label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Phone Number</label>
              <input
                type="tel"
                required
                placeholder="+33 6 12 34 56 78"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Street Address</label>
              <input
                type="text"
                required
                placeholder="18 Rue de Rivoli"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Postal Code</label>
                <input
                  type="text"
                  required
                  placeholder="75004"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">City</label>
                <input
                  type="text"
                  required
                  placeholder="Paris"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-400 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 accent-[#FFE000]"
              />
              <span>
                I accept the Nickel General Terms &amp; Conditions and Privacy Policy for my account and payment card.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
            >
              {loading ? 'Creating Account...' : 'Create Account with Google'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="font-semibold text-neutral-950 dark:text-[#FFE000] hover:underline"
            >
              Sign in here
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PasswordResetPage() {
  const { navigate } = useApp();

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-[#0D0F13] flex flex-col justify-center px-6 py-12">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Client Login</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
            <h1 className="font-display text-2xl font-extrabold">Google Account Security</h1>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Nickel uses verified Google Sign-In for account authentication. Manage or recover your password directly through your Google Account settings.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm"
          >
            Go to Sign In
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const {
    navigate,
    authReady,
    firebaseUser,
    setAdminRecord,
    signOutAll,
    pushToast,
  } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let active = true;
    resolveAdminRecord(firebaseUser)
      .then(async (adm) => {
        if (!active || !adm) return;
        await seedInitialDatabaseOnce(adm).catch(() => {});
        setAdminRecord(adm);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, setAdminRecord]);

  const handleGoogleAdminLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      const adm = await resolveAdminRecord(user);
      if (!adm) {
        setError(`Account ${user.email} does not have administrator privileges.`);
        return;
      }
      await seedInitialDatabaseOnce(adm);
      setAdminRecord(adm);
      pushToast('success', `Admin session active (${adm.role}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Administrator sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F13] text-white flex flex-col justify-center px-6 py-12">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-400 hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to public site</span>
        </button>

        <div className="rounded-2xl bg-[#151821] border border-neutral-800 p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#FFE000] text-neutral-950 flex items-center justify-center">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold">Nickel Admin Console</h1>
              <p className="text-xs text-neutral-400">
                Nickel Operations &amp; Compliance · Real-Time Database
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-950/60 border border-red-900 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          {authReady && firebaseUser ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-neutral-900 border border-neutral-800 p-4 text-xs space-y-1">
                <div className="text-neutral-400">Authenticated Google Account</div>
                <div className="font-semibold text-white text-sm">{firebaseUser.email}</div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError('');
                  setLoading(true);
                  try {
                    const adm = await resolveAdminRecord(firebaseUser);
                    if (!adm) {
                      setError(`Account ${firebaseUser.email} does not have administrator privileges.`);
                      return;
                    }
                    await seedInitialDatabaseOnce(adm);
                    setAdminRecord(adm);
                    navigate('/admin');
                  } catch (err: any) {
                    setError(err.message);
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Verifying...' : 'Enter Admin Console'}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  await signOutAll();
                  await handleGoogleAdminLogin();
                }}
                className="w-full py-2.5 rounded-xl border border-neutral-700 text-xs font-medium text-neutral-300 hover:bg-neutral-800"
              >
                Sign in with a different Google account
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={loading || !authReady}
              onClick={handleGoogleAdminLogin}
              className="w-full py-3.5 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>{loading ? 'Verifying...' : 'Sign In with Google'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
