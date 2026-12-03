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
  ShieldPlus,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  createSecondaryAdminAuthAccount,
  registerEmailPasswordAccount,
  reloadCurrentAuthUser,
  resendVerificationEmailForCurrentUser,
  sendAdminPasswordReset,
  signInWithEmailPasswordAndSync,
  signInWithGoogleAndSync,
  syncUserDocument,
} from '../../lib/firebase';
import {
  adminUpsertAdminRecord,
  claimPrimaryAdminAccount,
  findOrCreateCustomerForUser,
  isPrimaryAdminClaimed,
  resolveAdminRecord,
} from '../../lib/firestoreService';
import firebaseConfig from '../../../firebase-applet-config.json';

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
          onClick={() => navigate('/admin/login')}
          className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Admin Login</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-neutral-900 border border-stone-200 dark:border-neutral-800 p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-neutral-950 dark:text-[#FFE000]" />
            <h1 className="font-display text-2xl font-extrabold">Password Reset</h1>
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Enter your administrator email address to receive a Firebase password reset link. Google-authenticated accounts manage passwords directly in Google Account settings.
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
              placeholder="admin@company.com"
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

  const [mode, setMode] = useState<'signin' | 'create_primary'>('signin');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Sign In form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  // Create Primary Admin form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [primaryEmail, setPrimaryEmail] = useState('');
  const [primaryPassword, setPrimaryPassword] = useState('');
  const [primaryConfirmPassword, setPrimaryConfirmPassword] = useState('');
  const [showPrimaryPassword, setShowPrimaryPassword] = useState(false);

  // Track claim availability for verified users
  const [primaryClaimed, setPrimaryClaimed] = useState<boolean | null>(null);
  const [pendingPrimaryNames, setPendingPrimaryNames] = useState<{
    firstName: string;
    lastName: string;
  } | null>(null);

  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setPrimaryClaimed(null);
      return;
    }
    let active = true;
    resolveAdminRecord(firebaseUser)
      .then((adm) => {
        if (!active) return;
        if (adm) setAdminRecord(adm);
      })
      .catch(() => {});

    isPrimaryAdminClaimed()
      .then((claimed) => {
        if (active) setPrimaryClaimed(claimed);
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
      const user = await signInWithEmailPasswordAndSync(email, password);
      if (!user.emailVerified) {
        setInfoMsg(
          `Your email (${user.email}) is not verified yet. Please check your inbox and click the verification link, then click "I've Verified — Continue".`
        );
        return;
      }
      const adm = await resolveAdminRecord(user);
      if (!adm) {
        const claimed = await isPrimaryAdminClaimed().catch(() => true);
        if (!claimed) {
          setInfoMsg(
            `Signed in as ${user.email}, which does not have an admin role yet. Primary Admin setup is still available below.`
          );
        } else {
          setError(`Account ${user.email} does not have active administrator privileges.`);
        }
        return;
      }
      setAdminRecord(adm);
      pushToast('success', `Admin session active (${adm.role}).`);
      navigate('/admin');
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

  const handleGoogleAdminLogin = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      const adm = await resolveAdminRecord(user);
      if (!adm) {
        const claimed = await isPrimaryAdminClaimed().catch(() => true);
        if (!claimed) {
          setInfoMsg(
            `Signed in with Google (${user.email}). Primary Admin has not been initialized yet — you can claim Primary Admin access below.`
          );
        } else {
          setError(`Account ${user.email} does not have active administrator privileges.`);
        }
        return;
      }
      setAdminRecord(adm);
      pushToast('success', `Admin session active (${adm.role}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Administrator sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePrimaryAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const fn = firstName.trim();
    const ln = lastName.trim();
    const em = primaryEmail.trim().toLowerCase();
    if (!fn || !ln || !em.includes('@')) {
      setError('First name, last name, and a valid email address are required.');
      return;
    }
    if (primaryPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (primaryPassword !== primaryConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      // If an active SUPER_ADMIN is already signed in, create the new Primary Admin
      // directly via the secondary auth provisioning app without signing out!
      if (firebaseUser && firebaseUser.emailVerified && adminRecord?.role === 'SUPER_ADMIN') {
        const created = await createSecondaryAdminAuthAccount({
          email: em,
          password: primaryPassword,
          firstName: fn,
          lastName: ln,
        });
        await adminUpsertAdminRecord(
          adminRecord,
          {
            uid: created.uid,
            email: created.email,
            firstName: created.firstName,
            lastName: created.lastName,
            role: 'SUPER_ADMIN',
            isActive: true,
          },
          true
        );
        pushToast(
          'success',
          `Primary Admin (${created.email}) created.${created.verificationSent ? ' Verification email sent.' : ''}`
        );
        setInfoMsg(
          `Primary Admin ${created.email} has been created with SUPER_ADMIN privileges. They must open the verification email sent to ${created.email} once before signing in.`
        );
        setFirstName('');
        setLastName('');
        setPrimaryEmail('');
        setPrimaryPassword('');
        setPrimaryConfirmPassword('');
        return;
      }

      // First-time / self-service Primary Admin registration
      setPendingPrimaryNames({ firstName: fn, lastName: ln });
      const user = await registerEmailPasswordAccount({
        email: em,
        password: primaryPassword,
        firstName: fn,
        lastName: ln,
      });
      setInfoMsg(
        `Account created for ${user.email}. We sent a verification link to your inbox — click the link in that email, then press "I've Verified — Activate Primary Admin" below.`
      );
      pushToast('info', `Verification email sent to ${user.email}.`);
    } catch (err: any) {
      setError(err.message || 'Unable to create Primary Admin account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndActivate = async () => {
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
          `Email ${reloaded.email} is still not verified. Please click the verification link in your email inbox (check spam if needed), then try again.`
        );
        return;
      }
      await syncUserDocument(reloaded);
      let adm = await resolveAdminRecord(reloaded);
      if (!adm) {
        adm = await claimPrimaryAdminAccount(reloaded, pendingPrimaryNames || undefined);
      }
      setAdminRecord(adm);
      pushToast('success', `Primary Admin activated (${adm.email}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Unable to verify and activate administrator account.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimWithExistingVerified = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const adm = await claimPrimaryAdminAccount(
        firebaseUser,
        pendingPrimaryNames ||
          (firstName.trim() || lastName.trim()
            ? { firstName: firstName.trim(), lastName: lastName.trim() }
            : undefined)
      );
      setAdminRecord(adm);
      pushToast('success', `Primary Admin activated (${adm.email}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Unable to claim Primary Admin access.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCreatePrimaryAdmin = async () => {
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const user = await signInWithGoogleAndSync();
      let adm = await resolveAdminRecord(user);
      if (!adm) {
        adm = await claimPrimaryAdminAccount(
          user,
          firstName.trim() || lastName.trim()
            ? { firstName: firstName.trim(), lastName: lastName.trim() }
            : undefined
        );
      }
      setAdminRecord(adm);
      pushToast('success', `Primary Admin activated (${adm.email}).`);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Unable to create Primary Admin with Google.');
    } finally {
      setLoading(false);
    }
  };

  const isUnverifiedSession = Boolean(authReady && firebaseUser && !firebaseUser.emailVerified);
  const isActiveAdminSession = Boolean(authReady && firebaseUser && firebaseUser.emailVerified && adminRecord);
  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
  const isEmailPasswordDisabledError = error.includes('Email & Password sign-in is not yet enabled');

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

        <div className="rounded-2xl bg-[#151821] border border-neutral-800 p-7 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#FFE000] text-neutral-950 flex items-center justify-center shrink-0">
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
            <div className="rounded-lg bg-red-950/60 border border-red-900 px-3.5 py-3 text-xs text-red-200 leading-relaxed space-y-2.5">
              <div>{error}</div>
              {isEmailPasswordDisabledError && (
                <div className="pt-2 border-t border-red-900/60 space-y-2 text-[11px] text-neutral-300">
                  <div>
                    Only the Firebase project owner can enable Email/Password inside Firebase Console (app code cannot override it). You can either:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold hover:bg-[#efd200]"
                    >
                      <span>Open Firebase Sign-in Providers</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(firebaseProvidersUrl).then(() => {
                          pushToast('info', 'Firebase Console URL copied.');
                        }).catch(() => {});
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-200 hover:bg-neutral-800"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Copy URL</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={
                        mode === 'create_primary'
                          ? handleGoogleCreatePrimaryAdmin
                          : handleGoogleAdminLogin
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-[#FFE000] font-semibold hover:bg-neutral-800"
                    >
                      <span>Use Google Sign-In Now</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg bg-amber-950/50 border border-amber-700/60 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed">
              {infoMsg}
            </div>
          )}

          {/* Unverified Email/Password Session Panel */}
          {isUnverifiedSession && firebaseUser && (
            <div className="space-y-4">
              <div className="rounded-xl bg-neutral-900 border border-amber-700/50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                  <MailCheck className="h-4 w-4 shrink-0" />
                  <span>Email Verification Required</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Signed in as <span className="font-mono font-semibold text-white">{firebaseUser.email}</span>. Click the verification link sent to your inbox before activating admin console access.
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleVerifyAndActivate}
                className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{loading ? 'Checking verification...' : "I've Verified — Activate Console"}</span>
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
                  className="py-2.5 rounded-xl border border-neutral-700 text-xs font-medium text-neutral-200 hover:bg-neutral-800 disabled:opacity-50"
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
                  className="py-2.5 rounded-xl border border-neutral-700 text-xs font-medium text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-50"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {/* Main Tabs for Sign In & Create Primary Admin */}
          {!isUnverifiedSession && (
            <>
              <div className="grid grid-cols-2 rounded-xl bg-neutral-900 p-1 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setInfoMsg('');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'signin'
                      ? 'bg-[#FFE000] text-neutral-950'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Admin Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('create_primary');
                    setError('');
                    setInfoMsg('');
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    mode === 'create_primary'
                      ? 'bg-[#FFE000] text-neutral-950'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Create Primary Admin
                </button>
              </div>

              {isActiveAdminSession && adminRecord && (
                <div className="rounded-xl bg-emerald-950/40 border border-emerald-800/60 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-emerald-300 font-semibold">
                        Active Admin Session ({adminRecord.role})
                      </div>
                      <div className="text-neutral-300 font-mono mt-0.5">{adminRecord.email}</div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => navigate('/admin')}
                      className="flex-1 py-2.5 rounded-lg bg-[#FFE000] text-neutral-950 font-semibold text-xs hover:bg-[#efd200] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Enter Admin Console</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={async () => {
                        setError('');
                        setInfoMsg('');
                        await signOutAll();
                      }}
                      className="px-3 py-2.5 rounded-lg border border-neutral-700 text-xs text-neutral-300 hover:bg-neutral-800"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}

              {/* Verified non-admin user: offer one-time Primary Admin claim if unclaimed */}
              {authReady &&
                firebaseUser &&
                firebaseUser.emailVerified &&
                !adminRecord && (
                  <div className="rounded-xl bg-neutral-900 border border-neutral-800 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-400">
                        Signed in as <span className="text-white font-mono">{firebaseUser.email}</span>
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          setError('');
                          setInfoMsg('');
                          await signOutAll();
                        }}
                        className="text-neutral-300 hover:text-white underline shrink-0"
                      >
                        Sign out
                      </button>
                    </div>
                    {primaryClaimed === false && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleClaimWithExistingVerified}
                        className="w-full py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-xs font-semibold text-[#FFE000] flex items-center justify-center gap-1.5"
                      >
                        <ShieldPlus className="h-3.5 w-3.5" />
                        <span>Claim Primary Admin with This Account</span>
                      </button>
                    )}
                  </div>
                )}

              {mode === 'signin' && (
                <div className="space-y-4">
                  {forgotMode ? (
                    <form onSubmit={handleSendPasswordReset} className="space-y-3">
                      <div className="text-xs text-neutral-300">
                        Enter your admin email address to receive a password reset link.
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                          Admin Email
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="admin@company.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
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
                        className="w-full py-2 text-xs text-neutral-400 hover:text-white"
                      >
                        Back to Email &amp; Password Sign In
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="admin@company.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-medium text-neutral-300">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotMode(true);
                              setError('');
                              setInfoMsg('');
                            }}
                            className="text-xs text-[#FFE000] hover:underline"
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
                            className="w-full rounded-lg border border-neutral-700 bg-neutral-900 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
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

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-neutral-800" />
                    <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-neutral-500">
                      or
                    </span>
                    <div className="flex-grow border-t border-neutral-800" />
                  </div>

                  <button
                    type="button"
                    disabled={loading || !authReady}
                    onClick={handleGoogleAdminLogin}
                    className="w-full py-3 rounded-xl border border-neutral-700 bg-neutral-900 text-white font-semibold text-sm hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>Sign In with Google</span>
                  </button>
                </div>
              )}

              {mode === 'create_primary' && (
                <form onSubmit={handleCreatePrimaryAdmin} className="space-y-3.5">
                  <div className="rounded-xl bg-neutral-900/90 border border-neutral-800 p-3 text-xs text-neutral-300 leading-relaxed">
                    {adminRecord?.role === 'SUPER_ADMIN'
                      ? 'Creating a Primary Admin (SUPER_ADMIN) grants full console access. Your current Super Admin session will remain active.'
                      : 'Create the Primary Admin (SUPER_ADMIN) account with email and password. A one-time verification email will be sent before activation.'}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                        First Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        placeholder="Thomas"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                        Last Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        placeholder="Pascal"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Primary Admin Email
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={200}
                      placeholder="primary-admin@company.com"
                      value={primaryEmail}
                      onChange={(e) => setPrimaryEmail(e.target.value)}
                      className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Password (min. 8 characters)
                    </label>
                    <div className="relative">
                      <input
                        type={showPrimaryPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Create strong password"
                        value={primaryPassword}
                        onChange={(e) => setPrimaryPassword(e.target.value)}
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 pl-3.5 pr-10 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPrimaryPassword((s) => !s)}
                        aria-label={showPrimaryPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white"
                      >
                        {showPrimaryPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      type={showPrimaryPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Re-enter password"
                      value={primaryConfirmPassword}
                      onChange={(e) => setPrimaryConfirmPassword(e.target.value)}
                      className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FFE000]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !authReady}
                    className="w-full py-3 rounded-xl bg-[#FFE000] text-neutral-950 font-semibold text-sm hover:bg-[#efd200] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ShieldPlus className="h-4 w-4" />
                    <span>{loading ? 'Creating Primary Admin...' : 'Create Primary Admin'}</span>
                  </button>

                  {!(firebaseUser && firebaseUser.emailVerified && adminRecord?.role === 'SUPER_ADMIN') && (
                    <>
                      <div className="relative flex items-center py-0.5">
                        <div className="flex-grow border-t border-neutral-800" />
                        <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-neutral-500">
                          or
                        </span>
                        <div className="flex-grow border-t border-neutral-800" />
                      </div>
                      <button
                        type="button"
                        disabled={loading || !authReady}
                        onClick={handleGoogleCreatePrimaryAdmin}
                        className="w-full py-2.5 rounded-xl border border-neutral-700 bg-neutral-900 text-white font-semibold text-xs hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <span>Create Primary Admin with Google</span>
                      </button>
                    </>
                  )}
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
