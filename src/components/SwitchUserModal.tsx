import { useState } from 'react';
import { AlertCircle, Lock, ShieldCheck, User, X } from 'lucide-react';
import { verifyPin } from '../authUtils';
import type { UserAccount } from '../types';

interface SwitchUserModalProps {
  users: UserAccount[];
  activeUserId: string;
  initialTargetUserId?: string;
  onSwitch: (userId: string) => void;
  onClose: () => void;
}

export function SwitchUserModal({
  users,
  activeUserId,
  initialTargetUserId,
  onSwitch,
  onClose,
}: SwitchUserModalProps) {
  const activeUsers = users.filter((u) => u.active);
  const initialTarget = initialTargetUserId
    ? activeUsers.find((u) => u.id === initialTargetUserId) || null
    : null;

  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(initialTarget);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleChoose = (user: UserAccount) => {
    setError('');
    setPin('');
    if (user.id === activeUserId) {
      onClose();
      return;
    }
    if (!user.hasPin) {
      onSwitch(user.id);
      return;
    }
    setSelectedUser(user);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setError('');
    if (!pin) {
      setError('Enter the PIN to switch to this account.');
      return;
    }
    setChecking(true);
    const ok = await verifyPin(pin, selectedUser.pinSalt, selectedUser.pinHash);
    setChecking(false);
    if (!ok) {
      setError('Incorrect PIN. Please try again.');
      return;
    }
    onSwitch(selectedUser.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-user-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="switch-user-title"
              className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
            >
              {selectedUser ? `Enter PIN for ${selectedUser.name}` : 'Switch user'}
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              {selectedUser
                ? 'This account is protected with a PIN.'
                : 'Select Admin or an active employee profile.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {selectedUser ? (
          <form onSubmit={handleVerify} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-[#344054]">
              4–6 digit PIN
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d8dde5] px-3 text-center text-lg font-semibold tracking-[0.4em] text-[#262321] focus:border-[#c3430c] focus:outline-none"
              />
            </label>
            {error && (
              <p role="alert" className="flex items-center gap-1.5 rounded-lg bg-[#fff0f2] px-3 py-2 text-xs text-[#b42336]">
                <AlertCircle size={14} aria-hidden="true" />
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedUser(null);
                  setPin('');
                  setError('');
                }}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={checking}
                className="min-h-[40px] rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411] disabled:opacity-60"
              >
                {checking ? 'Checking…' : 'Unlock'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-2">
            {activeUsers.map((user) => {
              const isCurrent = user.id === activeUserId;
              const isAdmin = user.role === 'admin';
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => handleChoose(user)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                    isCurrent
                      ? 'border-[#e6b99f] bg-[#fff7f2]'
                      : 'border-[#e9e1da] bg-white hover:border-[#c3430c]/50 hover:bg-[#faf8f6]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        isAdmin
                          ? 'bg-[#211d1b] text-[#ffb47e]'
                          : 'bg-[#edf2f7] text-[#344054]'
                      }`}
                    >
                      {isAdmin ? (
                        <ShieldCheck size={17} aria-hidden="true" />
                      ) : (
                        <User size={17} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <strong className="block truncate text-sm font-semibold text-[#262321]">
                        {user.name}
                      </strong>
                      <small className="block text-xs text-[#667085]">
                        {isAdmin ? 'Admin access' : 'Employee access'}
                        {isCurrent ? ' · Current' : ''}
                      </small>
                    </div>
                  </div>
                  {user.hasPin && !isCurrent && (
                    <Lock size={14} className="shrink-0 text-[#88919e]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
