import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MailCheck,
  Shield,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  registerEmailPasswordAccount,
  reloadCurrentAuthUser,
  resendVerificationEmailForCurrentUser,
  sendAdminPasswordReset,
  signInOrActivateDesignatedAdminWithEmailPassword,
  signInWithEmailPasswordAndSync,
  signInWithGoogleAndSync,
  syncUserDocument,
} from '../../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  deletePendingOnboarding,
  findOrCreateCustomerForUser,
  resolveAdminRecord,
  savePendingOnboarding,
} from '../../lib/firestoreService';
import { CardTier } from '../../types/banking';
import firebaseConfig from '../../../firebase-applet-config.json';

interface PendingCustomerOnboarding {
  firstName: string;
  lastName: string;
  phone: string;
  addressLine: string;
  postalCode: string;
  city: string;
  cardTier: CardTier;
}

export function CustomerLoginPage() {
  const {
    navigate,
    authReady,
    firebaseUser,
    adminRecord,
    setCustomerAccount,
    signOutAll,
    pushToast,
  } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
  const isEmailPasswordDisabledError = error.includes('Email & Password sign-in is not yet enabled');
  const isUnverifiedSession = Boolean(authReady && firebaseUser && !firebaseUser.emailVerified);

  const handleGoogleSignIn = async () => {
    setError('');
    setInfoMsg('');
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

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const user = await signInWithEmailPasswordAndSync(email, password);
      if (!user.emailVerified) {
        setInfoMsg(
          `Your email (${user.email}) is not verified yet. Please click the verification link sent to your inbox, then press "I've Verified — Open Client Space".`
        );
        return;
      }
      const account = await findOrCreateCustomerForUser(user);
      setCustomerAccount(account);
      pushToast('success', `Welcome back, ${account.firstName}.`);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Email & password sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await sendAdminPasswordReset(email);
      setInfoMsg(
        `Password reset link sent to ${email.trim()}. Check your inbox (and spam folder), reset your password, then sign in below.`
      );
      setForgotMode(false);
    } catch (err: any) {
      setError(err.message || 'Unable to send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndOpen = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const reloaded = await reloadCurrentAuthUser();
      if (!reloaded) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!reloaded.emailVerified) {
        setError(
          `Email ${reloaded.email} is still not verified. Please click the verification link in your inbox, then try again.`
        );
        return;
      }
      await syncUserDocument(reloaded);
      const account = await findOrCreateCustomerForUser(reloaded);
      setCustomerAccount(account);
      pushToast('success', `Welcome, ${account.firstName}.`);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Unable to verify and open client space.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinueExisting = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await syncUserDocument(firebaseUser);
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

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm space-y-5">
          <div>
            <div className="font-display text-2xl font-extrabold text-neutral-950 dark:text-white mb-1">
              Client Space
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Sign in with Email &amp; Password or your Google Account to access your live Nickel balance, French IBAN, and card controls.
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-xs text-red-700 dark:text-red-300 space-y-2.5">
              <div>{error}</div>
              {isEmailPasswordDisabledError && (
                <div className="pt-2 border-t border-red-200 dark:border-red-900/60 space-y-2 text-[11px]">
                  <div>
                    You can enable Email/Password in Firebase Console or sign in immediately with Google:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold hover:bg-[#efd200]"
                    >
                      <span>Firebase Sign-in Providers</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGoogleSignIn}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                    >
                      <span>Use Google Sign-In Now</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              {infoMsg}
            </div>
          )}

          {isUnverifiedSession && firebaseUser ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-stone-50 dark:bg-neutral-950 border border-amber-300 dark:border-amber-800/60 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                  <MailCheck className="h-4 w-4 shrink-0" />
                  <span>Email Verification Required</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Signed in as <span className="font-mono font-semibold">{firebaseUser.email}</span>. Open the verification link sent to your inbox before entering your account.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleVerifyAndOpen}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{loading ? 'Checking verification...' : "I've Verified — Open Client Space"}</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError('');
                    setInfoMsg('');
                    setLoading(true);
                    try {
                      await resendVerificationEmailForCurrentUser();
                      setInfoMsg(`Verification email re-sent to ${firebaseUser.email}.`);
                    } catch (err: any) {
                      setError(err.message || 'Unable to resend verification email.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium hover:bg-stone-50 dark:hover:bg-neutral-800"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError('');
                    setInfoMsg('');
                    await signOutAll();
                  }}
                  className="py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-50 dark:hover:bg-neutral-800"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : authReady && firebaseUser && firebaseUser.emailVerified ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-stone-50 dark:bg-neutral-950 border border-stone-200 dark:border-neutral-800 p-4 text-sm">
                <div className="text-xs text-neutral-500">
                  Signed in as{adminRecord ? ' (Admin Session)' : ''}
                </div>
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
                  setError('');
                  setInfoMsg('');
                  await signOutAll();
                }}
                className="w-full py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-50 dark:hover:bg-neutral-800/60 transition-colors"
              >
                Switch Account (Sign Out)
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {forgotMode ? (
                <form onSubmit={handleSendPasswordReset} className="space-y-3">
                  <div className="text-xs text-neutral-600 dark:text-neutral-400">
                    Enter your customer email address to receive a password reset link.
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="client@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Sending Reset Link...' : 'Send Password Reset Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForgotMode(false)}
                    className="w-full py-2 text-xs text-neutral-500 hover:text-neutral-950 dark:hover:text-white"
                  >
                    Back to Sign In
                  </button>
                </form>
              ) : (
                <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="client@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium">Password</label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setError('');
                          setInfoMsg('');
                        }}
                        className="text-xs font-medium text-neutral-700 dark:text-[#FFE000] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 pl-3.5 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading || !authReady}
                    className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Lock className="h-4 w-4" />
                    <span>{loading ? 'Signing in...' : 'Sign In with Email & Password'}</span>
                  </button>
                </form>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-stone-200 dark:border-neutral-800" />
                <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-neutral-400">
                  or
                </span>
                <div className="flex-grow border-t border-stone-200 dark:border-neutral-800" />
              </div>

              <button
                type="button"
                disabled={loading || !authReady}
                onClick={handleGoogleSignIn}
                className="w-full py-3 rounded-xl border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold text-sm hover:bg-stone-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
              >
                {loading ? 'Connecting...' : 'Sign in with Google'}
              </button>
            </div>
          )}

          <div className="pt-2 text-center text-xs text-neutral-600 dark:text-neutral-400">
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
  const {
    navigate,
    authReady,
    firebaseUser,
    adminRecord,
    setCustomerAccount,
    signOutAll,
    pushToast,
  } = useApp();

  const [authMethod, setAuthMethod] = useState<'email_password' | 'google'>('email_password');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [cardTier, setCardTier] = useState<CardTier>('CLASSIC');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [pendingOnboarding, setPendingOnboarding] = useState<PendingCustomerOnboarding | null>(null);

  const isUnverifiedSession = Boolean(authReady && firebaseUser && !firebaseUser.emailVerified);
  const isVerifiedExistingSession = Boolean(authReady && firebaseUser && firebaseUser.emailVerified);
  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
  const isEmailPasswordDisabledError = error.includes('Email & Password sign-in is not yet enabled');

  const validateProfileFields = (): PendingCustomerOnboarding | null => {
    const fn = firstName.trim().slice(0, 60);
    const ln = lastName.trim().slice(0, 60);
    const ph = phone.trim().slice(0, 30);
    const addr = addressLine.trim().slice(0, 140);
    const pc = postalCode.trim().slice(0, 20);
    const ct = city.trim().slice(0, 80);

    if (!fn || !ln) {
      setError('First name and last name are required.');
      return null;
    }
    if (!ph || ph.length < 6) {
      setError('Please enter a valid phone number.');
      return null;
    }
    if (!addr || !pc || !ct) {
      setError('Please enter your street address, postal code, and city.');
      return null;
    }
    if (!acceptedTerms) {
      setError('Please accept the Nickel General Terms & Conditions.');
      return null;
    }
    return {
      firstName: fn,
      lastName: ln,
      phone: ph,
      addressLine: addr,
      postalCode: pc,
      city: ct,
      cardTier,
    };
  };

  const handleGoogleRegistration = async () => {
    setError('');
    setInfoMsg('');
    const profile = validateProfileFields();
    if (!profile) return;

    setLoading(true);
    try {
      const user =
        isVerifiedExistingSession && firebaseUser && !adminRecord
          ? firebaseUser
          : await signInWithGoogleAndSync();
      const account = await findOrCreateCustomerForUser(user, profile);
      setCustomerAccount(account);
      pushToast('success', 'Your Nickel customer account is active!');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Unable to open customer account.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (authMethod === 'google') {
      await handleGoogleRegistration();
      return;
    }

    const profile = validateProfileFields();
    if (!profile) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      setPendingOnboarding(profile);
      const user = await registerEmailPasswordAccount({
        email: cleanEmail,
        password,
        firstName: profile.firstName,
        lastName: profile.lastName,
      });
      await savePendingOnboarding(user.uid, {
        kind: 'CUSTOMER',
        ...profile,
      });
      setInfoMsg(
        `Account created for ${user.email}. Click the verification link sent to your inbox, then press "I've Verified — Open My Account" below.`
      );
      pushToast('info', `Verification email sent to ${user.email}.`);
    } catch (err: any) {
      setError(err.message || 'Unable to create customer account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndActivateCustomer = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const reloaded = await reloadCurrentAuthUser();
      if (!reloaded) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!reloaded.emailVerified) {
        setError(
          `Email ${reloaded.email} is not verified yet. Please click the verification link in your inbox (check spam if needed), then try again.`
        );
        return;
      }
      await syncUserDocument(reloaded);
      const account = await findOrCreateCustomerForUser(reloaded, pendingOnboarding || undefined);
      setCustomerAccount(account);
      pushToast('success', 'Your Nickel customer account is active!');
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Unable to activate your customer account.');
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

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm space-y-5">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <UserPlus className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
              <h1 className="font-display text-2xl font-extrabold text-neutral-950 dark:text-white">
                Open a Nickel Account
              </h1>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Create your customer profile to get an instant French IBAN (FR76) and Mastercard synced in real time with Nickel Operations.
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 text-xs text-red-700 dark:text-red-300 space-y-2.5">
              <div>{error}</div>
              {isEmailPasswordDisabledError && (
                <div className="pt-2 border-t border-red-200 dark:border-red-900/60 space-y-2 text-[11px]">
                  <div>
                    Enable Email/Password in Firebase Console or create your customer account immediately using Google Sign-In with the profile details you entered:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold hover:bg-[#efd200]"
                    >
                      <span>Firebase Sign-in Providers</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(firebaseProvidersUrl).then(() => {
                          pushToast('info', 'Firebase Console URL copied.');
                        }).catch(() => {});
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Copy URL</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGoogleRegistration}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                    >
                      <span>Create Account with Google Now</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              {infoMsg}
            </div>
          )}

          {isUnverifiedSession && firebaseUser ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-stone-50 dark:bg-neutral-950 border border-amber-300 dark:border-amber-800/60 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                  <MailCheck className="h-4 w-4 shrink-0" />
                  <span>Verify Your Email to Activate Your Customer Account</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Verification link sent to <span className="font-mono font-semibold">{firebaseUser.email}</span>. Click that link in your email inbox, then press the button below to activate your account and appear in Nickel Operations.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleVerifyAndActivateCustomer}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{loading ? 'Activating Account...' : "I've Verified — Open My Account"}</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError('');
                    setInfoMsg('');
                    setLoading(true);
                    try {
                      await resendVerificationEmailForCurrentUser();
                      setInfoMsg(`Verification email re-sent to ${firebaseUser.email}.`);
                    } catch (err: any) {
                      setError(err.message || 'Unable to resend verification email.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium hover:bg-stone-50 dark:hover:bg-neutral-800"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError('');
                    setInfoMsg('');
                    setPendingOnboarding(null);
                    if (firebaseUser) {
                      await deletePendingOnboarding(firebaseUser.uid).catch(() => {});
                    }
                    await signOutAll();
                  }}
                  className="py-2.5 rounded-xl border border-stone-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-stone-50 dark:hover:bg-neutral-800"
                >
                  Use Another Email
                </button>
              </div>
            </div>
          ) : (
            <>
              {isVerifiedExistingSession && firebaseUser && (
                <div className="rounded-xl bg-stone-50 dark:bg-neutral-950 border border-stone-200 dark:border-neutral-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="text-neutral-500">
                      Signed in as{adminRecord ? ' (Admin)' : ''}
                    </div>
                    <div className="font-mono font-semibold text-neutral-950 dark:text-white truncate">
                      {firebaseUser.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={async () => {
                      setError('');
                      setInfoMsg('');
                      await signOutAll();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-neutral-700 font-semibold hover:bg-white dark:hover:bg-neutral-900 shrink-0"
                  >
                    Sign Out to Register New Customer
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 rounded-xl bg-stone-100 dark:bg-neutral-950 p-1 border border-stone-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email_password');
                    setError('');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    authMethod === 'email_password'
                      ? 'bg-[#FFE000] text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('google');
                    setError('');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    authMethod === 'google'
                      ? 'bg-[#FFE000] text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  Google Account
                </button>
              </div>

              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">First Name</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      placeholder="Camille"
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
                      maxLength={60}
                      placeholder="Laurent"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>
                </div>

                {authMethod === 'email_password' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1.5">Email Address</label>
                      <input
                        type="email"
                        required
                        maxLength={200}
                        autoComplete="email"
                        placeholder="client@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Password (min. 8 chars)</label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Create password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 pl-3.5 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1.5">Confirm Password</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Re-enter password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      placeholder="+33 6 12 34 56 78"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Card Plan</label>
                    <select
                      value={cardTier}
                      onChange={(e) => setCardTier(e.target.value as CardTier)}
                      className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    >
                      <option value="CLASSIC">Classic (€25/year)</option>
                      <option value="MY_NIVELLE">My Nickel (€35/year)</option>
                      <option value="CHROME">Chrome (€55/year)</option>
                      <option value="METAL">Metal (€105/year)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Street Address</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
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
                      maxLength={20}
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
                      maxLength={80}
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
                  disabled={loading || !authReady}
                  className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors disabled:opacity-50"
                >
                  {loading
                    ? 'Creating Account...'
                    : authMethod === 'email_password'
                    ? 'Create Account with Email & Password'
                    : isVerifiedExistingSession && !adminRecord && firebaseUser
                    ? `Save Customer Profile (${firebaseUser.email})`
                    : 'Create Account with Google'}
                </button>

                {authMethod === 'email_password' && (
                  <>
                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-stone-200 dark:border-neutral-800" />
                      <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-neutral-400">
                        or
                      </span>
                      <div className="flex-grow border-t border-stone-200 dark:border-neutral-800" />
                    </div>
                    <button
                      type="button"
                      disabled={loading || !authReady}
                      onClick={handleGoogleRegistration}
                      className="w-full py-2.5 rounded-xl border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
                    >
                      Create Account with Google Instead
                    </button>
                  </>
                )}
              </form>
            </>
          )}

          <div className="pt-2 text-center text-xs text-neutral-600 dark:text-neutral-400">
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
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSent(false);
    setLoading(true);
    try {
      await sendAdminPasswordReset(email);
      setSent(true);
    } catch (err: any) {
      setError(err.message || 'Unable to send password reset email.');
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
          <span>Back to Sign In</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
            <h1 className="font-display text-2xl font-extrabold">Password Reset</h1>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Enter your account email address to receive a Firebase password reset link. Google-authenticated accounts manage passwords directly in Google Account settings.
          </p>

          {error && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {sent && (
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              Password reset email sent to {email.trim()}. Check your inbox and spam folder.
            </div>
          )}

          <form onSubmit={handleReset} className="space-y-3">
            <input
              type="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-stone-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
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
    adminRecord,
    setAdminRecord,
    signOutAll,
    pushToast,
  } = useApp();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    let active = true;
    resolveAdminRecord(firebaseUser)
      .then((adm) => {
        if (active && adm) setAdminRecord(adm);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, setAdminRecord]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const { user, createdNew } = await signInOrActivateDesignatedAdminWithEmailPassword(
        email,
        password,
        BOOTSTRAPPED_ADMIN_EMAIL
      );
      if (!user.emailVerified) {
        setInfoMsg(
          createdNew
            ? `Admin account initialized. Click the verification link sent to ${user.email}, then press Continue below.`
            : `Please click the verification link sent to ${user.email}, then press Continue below.`
        );
        return;
      }
      const adm = await resolveAdminRecord(user);
      if (!adm) {
        setError(`Account ${user.email} does not have administrator access.`);
        return;
      }
      setAdminRecord(adm);
      pushToast('success', 'Signed in to Admin Console.');
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await sendAdminPasswordReset(email);
      setInfoMsg(`Password reset link sent to ${email.trim()}.`);
      setForgotMode(false);
    } catch (err: any) {
      setError(err.message || 'Unable to send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      const adm = await resolveAdminRecord(user);
      if (!adm) {
        setError(`Account ${user.email} does not have administrator access.`);
        return;
      }
      setAdminRecord(adm);
      pushToast('success', 'Signed in to Admin Console.');
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndContinue = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const reloaded = await reloadCurrentAuthUser();
      if (!reloaded) {
        setError('Session expired. Please sign in again.');
        return;
      }
      if (!reloaded.emailVerified) {
        setError(`Email ${reloaded.email} is still unverified. Check your inbox and try again.`);
        return;
      }
      await syncUserDocument(reloaded);
      const adm = await resolveAdminRecord(reloaded);
      if (!adm) {
        setError(`Account ${reloaded.email} does not have administrator access.`);
        return;
      }
      setAdminRecord(adm);
      pushToast('success', 'Signed in to Admin Console.');
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Unable to verify administrator session.');
    } finally {
      setLoading(false);
    }
  };

  const isUnverifiedSession = Boolean(authReady && firebaseUser && !firebaseUser.emailVerified);
  const isActiveAdminSession = Boolean(authReady && firebaseUser && firebaseUser.emailVerified && adminRecord);
  const isNonAdminSignedIn = Boolean(authReady && firebaseUser && firebaseUser.emailVerified && !adminRecord);

  return (
    <div className="min-h-screen bg-[#0D0F13] text-white flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-[440px] rounded-2xl bg-[#14171F] border border-white/[0.08] p-8 shadow-2xl shadow-black/40">
        {/* Card Brand Header */}
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#FFE000] flex items-center justify-center shrink-0">
            <Shield className="h-5 w-5 text-neutral-950" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="font-display text-[17px] font-bold tracking-tight text-white leading-snug">
              Nickel Admin Console
            </div>
            <div className="text-xs text-neutral-400 mt-0.5 truncate">
              Nickel Operations &amp; Compliance · Real-Time Database
            </div>
          </div>
        </div>

        <div className="border-t border-white/[0.07] my-6" />

        <div className="mb-5">
          <h1 className="font-display text-[22px] font-bold tracking-tight text-white">
            Admin Sign In
          </h1>
          <p className="text-[13px] text-neutral-400 mt-1">
            Access your admin dashboard
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-950/60 border border-red-900/80 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed">
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 rounded-lg bg-amber-950/50 border border-amber-700/60 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed">
            {infoMsg}
          </div>
        )}

        {isUnverifiedSession && firebaseUser && (
          <div className="space-y-3.5">
            <p className="text-xs text-neutral-300 leading-relaxed">
              Signed in as <span className="font-mono text-white">{firebaseUser.email}</span>. Verify your email address to continue.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={handleVerifyAndContinue}
              className="w-full py-2.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#f0d300] transition-colors disabled:opacity-50"
            >
              {loading ? 'Checking...' : "I've Verified — Continue"}
            </button>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError('');
                  setInfoMsg('');
                  setLoading(true);
                  try {
                    await resendVerificationEmailForCurrentUser();
                    setInfoMsg(`Verification email re-sent to ${firebaseUser.email}.`);
                  } catch (err: any) {
                    setError(err.message || 'Unable to resend verification email.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="text-neutral-300 hover:text-white transition-colors"
              >
                Resend email
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError('');
                  setInfoMsg('');
                  await signOutAll();
                }}
                className="text-neutral-400 hover:text-white transition-colors"
              >
                Sign out
              </button>
            </div>
          </div>
        )}

        {isActiveAdminSession && adminRecord && (
          <div className="space-y-4">
            <div className="text-xs text-neutral-300">
              Signed in as <span className="font-mono text-white">{adminRecord.email}</span>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => navigate('/admin')}
                className="flex-1 py-2.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#f0d300] transition-colors"
              >
                Open Console
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError('');
                  setInfoMsg('');
                  await signOutAll();
                }}
                className="px-4 py-2.5 rounded-lg border border-white/10 bg-[#181B24] text-xs font-medium text-neutral-200 hover:bg-[#1F232E] transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        {isNonAdminSignedIn && firebaseUser && (
          <div className="space-y-3.5">
            <p className="text-xs text-neutral-400 leading-relaxed">
              Signed in as <span className="font-mono text-white">{firebaseUser.email}</span>, which does not have admin access.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setError('');
                setInfoMsg('');
                await signOutAll();
              }}
              className="w-full py-2.5 rounded-lg border border-white/10 bg-[#181B24] text-xs font-semibold text-white hover:bg-[#1F232E] transition-colors"
            >
              Sign Out to Switch Account
            </button>
          </div>
        )}

        {!isUnverifiedSession && !isActiveAdminSession && !isNonAdminSignedIn && (
          <div>
            {forgotMode ? (
              <form onSubmit={handleSendPasswordReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-200 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="admin@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#1B1E28] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFE000]/70 focus:ring-1 focus:ring-[#FFE000]/60 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#f0d300] transition-colors disabled:opacity-50"
                >
                  {loading ? 'Sending...' : 'Send Reset Link'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError('');
                  }}
                  className="w-full py-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
                >
                  Back to sign in
                </button>
              </form>
            ) : (
              <form onSubmit={handleEmailSignIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-200 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="admin@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#1B1E28] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFE000]/70 focus:ring-1 focus:ring-[#FFE000]/60 transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-neutral-200">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setError('');
                        setInfoMsg('');
                      }}
                      className="text-xs font-medium text-[#FFE000] hover:text-[#efd200] transition-colors"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#1B1E28] pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#FFE000]/70 focus:ring-1 focus:ring-[#FFE000]/60 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !authReady}
                  className="w-full py-2.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#f0d300] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" strokeWidth={2} />
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            )}

            <div className="relative flex items-center my-5">
              <div className="flex-grow border-t border-white/[0.08]" />
              <span className="shrink mx-3 text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
                OR
              </span>
              <div className="flex-grow border-t border-white/[0.08]" />
            </div>

            <button
              type="button"
              disabled={loading || !authReady}
              onClick={handleGoogleAdminLogin}
              className="w-full py-2.5 rounded-lg border border-white/10 bg-[#181B24] hover:bg-[#1F232E] text-white font-medium text-sm transition-colors disabled:opacity-50"
            >
              Sign In with Google
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => navigate('/')}
        className="mt-6 text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
      >
        Back to website
      </button>
    </div>
  );
}
