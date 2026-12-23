import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  KeyRound,
  Lock,
  Pencil,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  PERMISSION_META,
  countEnabledPermissions,
  generateSalt,
  hashPin,
} from '../authUtils';
import type { AccessControlState, PermissionKey, UserAccount } from '../types';

interface UserPermissionsSectionProps {
  accessControl: AccessControlState;
  onUpdateAccessControl: (next: AccessControlState) => void;
  onRequestSwitchUser: (userId?: string) => void;
  onToast: (message: string) => void;
}

export function UserPermissionsSection({
  accessControl,
  onUpdateAccessControl,
  onRequestSwitchUser,
  onToast,
}: UserPermissionsSectionProps) {
  const adminUser = accessControl.users.find((u) => u.role === 'admin')!;
  const employees = accessControl.users.filter((u) => u.role === 'employee');
  const activeUser = accessControl.users.find(
    (u) => u.id === accessControl.activeUserId
  );

  // Admin modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminName, setAdminName] = useState(adminUser.name);
  const [adminUsername, setAdminUsername] = useState(adminUser.username);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');
  const [adminError, setAdminError] = useState('');

  // Employee modal state
  const [employeeModal, setEmployeeModal] = useState<{
    open: boolean;
    editing?: UserAccount;
  }>({ open: false });
  const [empName, setEmpName] = useState('');
  const [empUsername, setEmpUsername] = useState('');
  const [empPin, setEmpPin] = useState('');
  const [empActive, setEmpActive] = useState(true);
  const [empPerms, setEmpPerms] = useState<Record<PermissionKey, boolean>>({
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
  });
  const [empError, setEmpError] = useState('');

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);

  const openAdminModal = () => {
    setAdminName(adminUser.name);
    setAdminUsername(adminUser.username);
    setAdminPin('');
    setAdminPinConfirm('');
    setAdminError('');
    setAdminModalOpen(true);
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    if (!adminName.trim()) {
      setAdminError('Enter an Admin display name.');
      return;
    }
    if (adminPin && !/^\d{4,6}$/.test(adminPin)) {
      setAdminError('Admin PIN must be 4 to 6 digits.');
      return;
    }
    if (adminPin && adminPin !== adminPinConfirm) {
      setAdminError('PIN entries do not match.');
      return;
    }

    let pinSalt = adminUser.pinSalt;
    let pinHash = adminUser.pinHash;
    let hasPin = adminUser.hasPin;

    if (adminPin) {
      pinSalt = generateSalt();
      pinHash = await hashPin(adminPin, pinSalt);
      hasPin = true;
    }

    const updatedUsers = accessControl.users.map((u) =>
      u.id === adminUser.id
        ? {
            ...u,
            name: adminName.trim(),
            username: adminUsername.trim() || 'admin',
            pinSalt,
            pinHash,
            hasPin,
          }
        : u
    );

    onUpdateAccessControl({ ...accessControl, users: updatedUsers });
    setAdminModalOpen(false);
    onToast(
      adminPin
        ? 'Admin profile and PIN updated.'
        : 'Admin profile updated.'
    );
  };

  const handleRemoveAdminPin = () => {
    const updatedUsers = accessControl.users.map((u) =>
      u.id === adminUser.id
        ? { ...u, pinSalt: '', pinHash: '', hasPin: false }
        : u
    );
    onUpdateAccessControl({ ...accessControl, users: updatedUsers });
    setAdminModalOpen(false);
    onToast('Admin PIN removed.');
  };

  const openAddEmployee = () => {
    setEmpName('');
    setEmpUsername('');
    setEmpPin('');
    setEmpActive(true);
    setEmpPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS });
    setEmpError('');
    setEmployeeModal({ open: true });
  };

  const openEditEmployee = (user: UserAccount) => {
    setEmpName(user.name);
    setEmpUsername(user.username);
    setEmpPin('');
    setEmpActive(user.active);
    setEmpPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS, ...user.permissions });
    setEmpError('');
    setEmployeeModal({ open: true, editing: user });
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmpError('');
    if (!empName.trim()) {
      setEmpError('Enter the employee’s full name.');
      return;
    }
    if (empPin && !/^\d{4,6}$/.test(empPin)) {
      setEmpError('PIN must be 4 to 6 digits.');
      return;
    }
    if (
      empActive &&
      !Object.values(empPerms).some(Boolean)
    ) {
      setEmpError('Enable at least one permission for this employee.');
      return;
    }

    const editing = employeeModal.editing;
    let pinSalt = editing?.pinSalt || '';
    let pinHash = editing?.pinHash || '';
    let hasPin = editing?.hasPin || false;

    if (empPin) {
      pinSalt = generateSalt();
      pinHash = await hashPin(empPin, pinSalt);
      hasPin = true;
    }

    if (editing) {
      const updatedUsers = accessControl.users.map((u) =>
        u.id === editing.id
          ? {
              ...u,
              name: empName.trim(),
              username: empUsername.trim().toLowerCase(),
              pinSalt,
              pinHash,
              hasPin,
              active: empActive,
              permissions: { ...empPerms },
            }
          : u
      );
      const activeUserId =
        accessControl.activeUserId === editing.id && !empActive
          ? adminUser.id
          : accessControl.activeUserId;
      onUpdateAccessControl({ users: updatedUsers, activeUserId });
      onToast(`Updated access for ${empName.trim()}.`);
    } else {
      const newEmployee: UserAccount = {
        id: `emp-${Date.now()}`,
        name: empName.trim(),
        username: empUsername.trim().toLowerCase(),
        role: 'employee',
        pinSalt,
        pinHash,
        hasPin,
        active: empActive,
        permissions: { ...empPerms },
        createdAt: new Date().toISOString(),
      };
      onUpdateAccessControl({
        ...accessControl,
        users: [...accessControl.users, newEmployee],
      });
      onToast(`Added employee ${newEmployee.name}.`);
    }
    setEmployeeModal({ open: false });
  };

  const handleToggleEmployeeActive = (user: UserAccount) => {
    const nextActive = !user.active;
    const updatedUsers = accessControl.users.map((u) =>
      u.id === user.id ? { ...u, active: nextActive } : u
    );
    const activeUserId =
      !nextActive && accessControl.activeUserId === user.id
        ? adminUser.id
        : accessControl.activeUserId;
    onUpdateAccessControl({ users: updatedUsers, activeUserId });
    onToast(
      nextActive ? `${user.name} enabled.` : `${user.name} disabled.`
    );
  };

  const handleConfirmDeleteEmployee = () => {
    if (!deleteTarget) return;
    const updatedUsers = accessControl.users.filter(
      (u) => u.id !== deleteTarget.id
    );
    const activeUserId =
      accessControl.activeUserId === deleteTarget.id
        ? adminUser.id
        : accessControl.activeUserId;
    onUpdateAccessControl({ users: updatedUsers, activeUserId });
    onToast(`Removed ${deleteTarget.name}.`);
    setDeleteTarget(null);
  };

  const togglePerm = (key: PermissionKey) => {
    setEmpPerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            User permissions
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            One locked Admin account for full control, plus employee accounts with custom access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRequestSwitchUser()}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3.5 text-[13px] font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            <ArrowLeftRight size={14} aria-hidden="true" />
            Switch user
          </button>
          <button
            type="button"
            onClick={openAddEmployee}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c3430c] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#a93411]"
          >
            <UserPlus size={15} aria-hidden="true" />
            Add employee
          </button>
        </div>
      </div>

      {/* Single Admin Account */}
      <div className="border-t border-[#e9e1da] bg-[#faf7f4] px-5 py-4">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
          <ShieldCheck size={14} className="text-[#c3430c]" aria-hidden="true" />
          ADMIN ACCESS (1 OF 1)
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6dad0] bg-white p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#211d1b] text-sm font-bold text-[#ffb47e]">
              {adminUser.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="truncate text-sm font-bold text-[#262321]">
                  {adminUser.name}
                </strong>
                <span className="rounded border border-[#f0c79c] bg-[#fff1dd] px-1.5 py-0.5 text-[11px] font-semibold text-[#985408]">
                  Admin
                </span>
                {activeUser?.id === adminUser.id && (
                  <span className="rounded border border-[#a6dfc4] bg-[#dff6e9] px-1.5 py-0.5 text-[11px] font-semibold text-[#076347]">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#667085]">
                <span>Full access ({PERMISSION_META.length}/{PERMISSION_META.length} permissions)</span>
                <span className="inline-flex items-center gap-1">
                  <Lock size={12} aria-hidden="true" />
                  {adminUser.hasPin ? 'PIN protected' : 'No PIN set yet'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openAdminModal}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
          >
            <KeyRound size={14} aria-hidden="true" />
            {adminUser.hasPin ? 'Edit / change PIN' : 'Set Admin PIN'}
          </button>
        </div>

        {!adminUser.hasPin && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-[#985408]">
            <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
            Set an Admin PIN so employees cannot switch back into Admin access without it.
          </p>
        )}
      </div>

      {/* Employee Accounts */}
      <div className="border-t border-[#e9e1da] px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
            <Users size={14} className="text-[#667085]" aria-hidden="true" />
            EMPLOYEE ACCESS ({employees.length})
          </div>
        </div>

        {employees.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d9d1c9] bg-[#fcfaf8] px-4 py-8 text-center">
            <Users size={22} className="text-[#9aa4b3]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#262321]">
              No employee accounts yet
            </p>
            <p className="mt-0.5 max-w-sm text-xs text-[#667085]">
              Create staff logins with restricted access—for example, allow creating bookings
              and checking GPS while hiding Payments, Settings, and cancellations.
            </p>
            <button
              type="button"
              onClick={openAddEmployee}
              className="mt-3.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e9e1da] bg-white px-3.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
            >
              <UserPlus size={14} aria-hidden="true" />
              Create first employee
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#edf0f3] overflow-hidden rounded-xl border border-[#e9e1da]">
            {employees.map((emp) => {
              const enabledCount = countEnabledPermissions(emp);
              const isCurrent = activeUser?.id === emp.id;
              return (
                <div
                  key={emp.id}
                  className="flex flex-col gap-3 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#f3efea] text-xs font-bold text-[#3a302b]">
                        {emp.name.charAt(0).toUpperCase()}
                      </div>
                      <strong className="truncate text-sm font-semibold text-[#262321]">
                        {emp.name}
                      </strong>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                          emp.active
                            ? 'border-[#b9d3fa] bg-[#e4efff] text-[#1958a6]'
                            : 'border-[#d7dde5] bg-[#edf0f4] text-[#505d6b]'
                        }`}
                      >
                        {emp.active ? 'Employee' : 'Disabled'}
                      </span>
                      {isCurrent && (
                        <span className="rounded border border-[#a6dfc4] bg-[#dff6e9] px-1.5 py-0.5 text-[11px] font-semibold text-[#076347]">
                          Active
                        </span>
                      )}
                      {emp.hasPin && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#667085]">
                          <Lock size={11} aria-hidden="true" />
                          PIN
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
                      <span className="mr-1 text-xs text-[#667085]">
                        {enabledCount}/{PERMISSION_META.length} allowed:
                      </span>
                      {PERMISSION_META.filter((p) => emp.permissions[p.key]).map(
                        (p) => (
                          <span
                            key={p.key}
                            className="rounded bg-[#f3efea] px-1.5 py-0.5 text-[11px] font-medium text-[#4a403a]"
                          >
                            {p.label}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-10 sm:pl-0">
                    {emp.active && !isCurrent && (
                      <button
                        type="button"
                        onClick={() => onRequestSwitchUser(emp.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#e9e1da] bg-white px-2.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
                      >
                        <ArrowLeftRight size={12} aria-hidden="true" />
                        Use
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleEmployeeActive(emp)}
                      className="min-h-[34px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                    >
                      {emp.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditEmployee(emp)}
                      aria-label={`Edit ${emp.name}`}
                      title="Edit permissions"
                      className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg border border-[#d9dde5] bg-white text-[#606979] hover:bg-[#f7f8fa] hover:text-[#262321]"
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(emp)}
                      aria-label={`Delete ${emp.name}`}
                      title="Remove employee"
                      className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg border border-[#f2c3cb] bg-white text-[#b51f37] hover:bg-[#ffe6eb]"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-3 text-xs text-[#667085]">
          Accounts and PINs are saved locally in this browser with hashed PIN protection.
        </p>
      </div>

      {/* Admin Edit / PIN Modal */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          onClick={() => setAdminModalOpen(false)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="admin-modal-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
                >
                  Admin account settings
                </h3>
                <p className="mt-0.5 text-xs text-[#667085]">
                  There is one locked Admin account with full access to everything.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setAdminModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveAdmin} className="mt-4 space-y-3.5">
              <label className="block text-xs font-semibold text-[#344054]">
                Display name
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#344054]">
                Username
                <input
                  type="text"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="admin"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  {adminUser.hasPin ? 'New PIN (optional)' : 'Set 4–6 digit PIN'}
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal tracking-widest text-[#262321]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#344054]">
                  Confirm PIN
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={adminPinConfirm}
                    onChange={(e) =>
                      setAdminPinConfirm(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="••••"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal tracking-widest text-[#262321]"
                  />
                </label>
              </div>

              {adminError && (
                <p role="alert" className="rounded-lg bg-[#fff0f2] px-3 py-2 text-xs text-[#b42336]">
                  {adminError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {adminUser.hasPin ? (
                  <button
                    type="button"
                    onClick={handleRemoveAdminPin}
                    className="text-xs font-semibold text-[#b51f37] hover:underline"
                  >
                    Remove PIN
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminModalOpen(false)}
                    className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411]"
                  >
                    Save Admin
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {employeeModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
          onClick={() => setEmployeeModal({ open: false })}
        >
          <div
            className="max-h-[calc(100dvh-32px)] w-full max-w-[540px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="employee-modal-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
                >
                  {employeeModal.editing ? 'Edit employee access' : 'Add employee user'}
                </h3>
                <p className="mt-0.5 text-xs text-[#667085]">
                  Choose which parts of the workspace this staff member can access.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setEmployeeModal({ open: false })}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  Employee name
                  <input
                    type="text"
                    required
                    autoFocus
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#344054]">
                  Username (optional)
                  <input
                    type="text"
                    value={empUsername}
                    onChange={(e) => setEmpUsername(e.target.value)}
                    placeholder="e.g. maria"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  {employeeModal.editing?.hasPin
                    ? 'Reset 4–6 digit PIN (optional)'
                    : 'Login PIN (4–6 digits, optional)'}
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={empPin}
                    onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal tracking-widest text-[#262321]"
                  />
                </label>
                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#344054]">
                    <input
                      type="checkbox"
                      checked={empActive}
                      onChange={(e) => setEmpActive(e.target.checked)}
                      className="h-4 w-4 accent-[#c3430c]"
                    />
                    Account active
                  </label>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[#667085]">
                    Allowed permissions
                  </span>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setEmpPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS })}
                      className="text-[#c3430c] hover:underline"
                    >
                      Staff preset
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEmpPerms(
                          Object.fromEntries(
                            PERMISSION_META.map((p) => [p.key, true])
                          ) as Record<PermissionKey, boolean>
                        )
                      }
                      className="text-[#475467] hover:underline"
                    >
                      Select all
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {PERMISSION_META.map((perm) => (
                    <label
                      key={perm.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                        empPerms[perm.key]
                          ? 'border-[#e6b99f] bg-[#fff7f2]'
                          : 'border-[#e9e1da] bg-white hover:bg-[#faf8f6]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={empPerms[perm.key]}
                        onChange={() => togglePerm(perm.key)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#c3430c]"
                      />
                      <span className="min-w-0">
                        <strong className="block text-xs font-semibold text-[#262321]">
                          {perm.label}
                        </strong>
                        <small className="mt-0.5 block text-[11px] leading-snug text-[#667085]">
                          {perm.description}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {empError && (
                <p role="alert" className="rounded-lg bg-[#fff0f2] px-3 py-2 text-xs text-[#b42336]">
                  {empError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#e9e1da] pt-4">
                <button
                  type="button"
                  onClick={() => setEmployeeModal({ open: false })}
                  className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411]"
                >
                  {employeeModal.editing ? 'Save permissions' : 'Create employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Employee Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-[400px] rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#262321]">
              Remove {deleteTarget.name}?
            </h3>
            <p className="mt-1.5 text-sm text-[#667085]">
              This employee will lose access immediately. Bookings and vehicle records are not affected.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteEmployee}
                className="min-h-[40px] rounded-lg bg-[#d4253a] px-4 text-sm font-semibold text-white hover:bg-[#b51f37]"
              >
                Remove employee
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
