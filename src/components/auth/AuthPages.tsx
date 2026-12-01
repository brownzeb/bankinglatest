import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Shield, UserPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { signInWithGoogleAndSync } from '../../lib/firebase';

export function CustomerLoginPage() {
  const { navigate, apiFetch, setCustomerSession, pushToast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCustomerSession(data.token, data.user);
      pushToast('success', `Welcome back, ${data.user.firstName}.`);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSync = async () => {
    try {
      const user = await signInWithGoogleAndSync();
      pushToast('success', `Google profile synced (${user.email}).`);
    } catch (err: any) {
      pushToast('error', err.message || 'Google sign-in cancelled.');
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
            Sign in to your Nickel everyday banking account.
          </p>

          {error && (
            <div className="mb-5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.fr"
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => navigate('/reset-password')}
                  className="text-xs font-medium text-neutral-600 dark:text-[#FFE000] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-stone-200 dark:border-neutral-800 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleSync}
              className="w-full py-2.5 px-4 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-50 dark:hover:bg-neutral-800/60 transition-colors"
            >
              Sync Preferences with Google Account
            </button>
          </div>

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
  const { navigate, apiFetch, setCustomerSession, pushToast } = useApp();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Nickel General Terms & Conditions.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          password,
          confirmPassword,
          acceptedTerms,
        }),
      });
      setCustomerSession(data.token, data.user);
      pushToast('success', 'Your Nickel account is ready!');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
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
            Receive an instant French IBAN (FR76) and Mastercard, ready to fund and use right away.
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
              <label className="block text-xs font-medium mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
              />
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
              {loading ? 'Creating Account...' : 'Create Account'}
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
  const { navigate, apiFetch, pushToast } = useApp();
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/request-reset', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (res.resetCode) {
        setIssuedCode(res.resetCode);
        setCode(res.resetCode);
      }
      setStep('confirm');
      pushToast('info', res.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/confirm-reset', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword, confirmPassword }),
      });
      pushToast('success', 'Password reset complete. You can now sign in.');
      navigate('/login');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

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

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm">
          <div className="flex items-center gap-2.5 mb-2">
            <KeyRound className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
            <h1 className="font-display text-2xl font-extrabold">Reset Customer Password</h1>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
            Request a one-time verification code to securely set a new account password.
          </p>

          {error && (
            <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Customer Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm"
              >
                {loading ? 'Generating Code...' : 'Request Reset Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              {issuedCode && (
                <div className="rounded-lg bg-stone-100 dark:bg-neutral-800 px-3.5 py-2.5 text-xs">
                  One-Time Verification Code:{' '}
                  <span className="font-mono font-bold">{issuedCode}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1.5">One-Time Reset Code</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm"
              >
                {loading ? 'Updating Password...' : 'Confirm Password Reset'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const { navigate, apiFetch, setAdminSession, pushToast } = useApp();
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('Super');
  const [lastName, setLastName] = useState('Administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch<{ needsSetup: boolean; suggestedEmail: string }>('/api/admin/bootstrap-status')
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        if (res.needsSetup && res.suggestedEmail) {
          setEmail(res.suggestedEmail);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAdminSession(data.token, data.user);
      pushToast('success', `Admin session active (${data.user.role}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ email, firstName, lastName, password, confirmPassword }),
      });
      setAdminSession(data.token, data.user);
      pushToast('success', 'Super Admin account initialized and signed in.');
      navigate('/admin');
    } catch (err: any) {
      setError(err.message);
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

        <div className="rounded-2xl bg-[#151821] border border-neutral-800 p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-9 w-9 rounded-xl bg-[#FFE000] text-neutral-950 flex items-center justify-center">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold">
                {needsSetup ? 'Initialize Super Admin' : 'Nickel Admin Console'}
              </h1>
              <p className="text-xs text-neutral-400">
                Nickel Operations &amp; Compliance · Role-Based Access
              </p>
            </div>
          </div>

          {checking ? (
            <div className="py-10 text-center text-sm text-neutral-400">
              Checking console status...
            </div>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
              <div className="rounded-lg bg-neutral-900 border border-neutral-800 p-3.5 text-xs text-neutral-300 leading-relaxed">
                First-run setup: configure your Super Admin credentials once. After setup, this initializer locks permanently.
              </div>
              {error && (
                <div className="rounded-lg bg-red-950/60 border border-red-900 px-3.5 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-neutral-300 mb-1">First Name</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-300 mb-1">Last Name</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-neutral-300 mb-1">Super Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-300 mb-1">Initial Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-300 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors"
              >
                {loading ? 'Initializing Console...' : 'Claim & Enter Admin Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              {error && (
                <div className="rounded-lg bg-red-950/60 border border-red-900 px-3.5 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operations@nickel.fr"
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2"
              >
                <Lock className="h-4 w-4" />
                <span>{loading ? 'Verifying...' : 'Sign In to Admin Console'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
