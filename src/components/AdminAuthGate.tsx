import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_AUTH_PROVIDERS_URL,
} from '../firebase';

interface AdminAuthGateProps {
  user: User | null;
  authError: string;
  needsAuthSetup?: boolean;
  signingIn: boolean;
  onSignInGoogle: () => void;
  onSignInUsername: (username: string, password: string) => void;
  onSignOut: () => void;
  bookingSiteHref: string;
}

export function AdminAuthGate({
  user,
  authError,
  needsAuthSetup = false,
  signingIn,
  onSignInGoogle,
  onSignInUsername,
  onSignOut,
  bookingSiteHref,
}: AdminAuthGateProps) {
  const isUnauthorizedUser = Boolean(user);
  const [loginTab, setLoginTab] = useState<'admin' | 'portal'>('admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handlePortalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    onSignInUsername(username, password);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f5f1] px-4 py-10 text-[#262321]">
      <div className="w-full max-w-[440px] rounded-2xl border border-[#e9e1da] bg-white p-7 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full">
            <img
              src="/rjey-logo.svg"
              alt="R-JEY Car Rental Services logo"
              width={56}
              height={56}
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="block text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[#262321]">
              R<span className="text-[#c3430c]">JEY</span>
            </span>
            <small className="mt-1 block text-xs font-semibold text-[#667085]">
              Admin, Staff &amp; Partner Portal
            </small>
          </div>
        </div>

        <div className="mt-6 border-t border-[#efe7df] pt-6">
          {isUnauthorizedUser ? (
            <>
              <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-[#fff0f2] px-3 py-1.5 text-xs font-semibold text-[#b42336]">
                <ShieldAlert size={15} aria-hidden="true" />
                Account not authorized
              </div>
              <h1 className="text-xl font-bold tracking-[-0.02em] text-[#262321]">
                Sign in with an authorized account
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#667085]">
                Currently signed in as{' '}
                <strong className="text-[#262321]">{user?.email || 'unknown account'}</strong>.
                Admins should sign in with their owner Google account ({BOOTSTRAPPED_ADMIN_EMAIL}),
                or sign out to log in as an Employee or Subcon Partner with a username and passcode.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={signingIn}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white transition hover:bg-[#a93411] disabled:opacity-60"
                >
                  {signingIn ? 'Signing in…' : 'Switch Google account'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                >
                  <LogOut size={15} aria-hidden="true" />
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Role Login Switcher */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-1">
                <button
                  type="button"
                  onClick={() => setLoginTab('admin')}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition ${
                    loginTab === 'admin'
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  Admin (Google)
                </button>
                <button
                  type="button"
                  onClick={() => setLoginTab('portal')}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition ${
                    loginTab === 'portal'
                      ? 'bg-white text-[#262321] shadow-sm'
                      : 'text-[#667085] hover:text-[#262321]'
                  }`}
                >
                  Employee / Subcon
                </button>
              </div>

              {loginTab === 'portal' ? (
                <form onSubmit={handlePortalSubmit} className="mt-5 space-y-3.5">
                  <div>
                    <h1 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                      Employee &amp; Subcon Partner Login
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-[#667085]">
                      Sign in with the username and passcode provided by RJEY admin. No email
                      verification required.
                    </p>
                  </div>

                  <label className="block text-xs font-semibold text-[#344054]">
                    Username
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-[#344054]">
                    Passcode
                    <div className="relative mt-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your passcode"
                        className="min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white pl-3 pr-10 text-sm font-normal text-[#262321]"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute inset-y-0 right-1 grid w-9 place-items-center text-[#667085] hover:text-[#262321]"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-lg bg-[#fff0f2] px-3 py-2.5 text-xs font-medium text-[#b42336]"
                    >
                      <p>{authError}</p>
                      {needsAuthSetup && (
                        <a
                          href={FIREBASE_AUTH_PROVIDERS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#c3430c] underline"
                        >
                          Enable Email/Password in Firebase Console
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411] disabled:opacity-60"
                  >
                    <KeyRound size={15} aria-hidden="true" />
                    {signingIn ? 'Signing in…' : 'Sign in'}
                  </button>
                </form>
              ) : (
                <div className="mt-5">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-[#fff3e8] px-3 py-1.5 text-xs font-semibold text-[#a3370c]">
                    <Cloud size={15} aria-hidden="true" />
                    Owner Cloud Workspace
                  </div>
                  <h1 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
                    Admin Google Sign-In
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#667085]">
                    Sign in with your RJEY owner Google account to manage the full fleet,
                    bookings, payments, expenses, user permissions, and storefront settings.
                  </p>
                  {authError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-lg bg-[#fff0f2] px-3 py-2 text-xs font-medium text-[#b42336]"
                    >
                      {authError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    disabled={signingIn}
                    className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411] disabled:opacity-60"
                  >
                    {signingIn ? 'Opening Google sign-in…' : 'Sign in with Google'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-[#efe7df] pt-4 text-xs text-[#667085]">
          <span>Looking to rent a vehicle?</span>
          <a
            href={bookingSiteHref}
            className="inline-flex items-center gap-1 font-semibold text-[#c3430c] hover:underline"
          >
            Back to booking site
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
