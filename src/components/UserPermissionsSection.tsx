import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CarFront,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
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
import {
  FIREBASE_AUTH_PROVIDERS_URL,
  getFriendlyPortalAuthError,
  isEmailPasswordDisabledError,
  isValidPortalUsername,
  normalizePortalUsername,
  provisionPortalAuthUser,
} from '../firebase';
import type {
  AccessControlState,
  PermissionKey,
  StaffAccount,
  SubconAccount,
  UserAccount,
  Vehicle,
} from '../types';
import { getManilaNowInput } from '../utils';

interface UserPermissionsSectionProps {
  vehicles: Vehicle[];
  accessControl: AccessControlState;
  staffAccounts: StaffAccount[];
  subconAccounts: SubconAccount[];
  adminLoginHref: string;
  onUpdateAccessControl: (next: AccessControlState) => void;
  onSaveStaffAccount: (account: StaffAccount) => Promise<void>;
  onDeleteStaffAccount: (uid: string) => Promise<void>;
  onSaveSubconAccount: (account: SubconAccount) => Promise<void>;
  onDeleteSubconAccount: (uid: string) => Promise<void>;
  onRequestSwitchUser: (userId?: string) => void;
  onToast: (message: string) => void;
}

export function UserPermissionsSection({
  vehicles,
  accessControl,
  staffAccounts,
  subconAccounts,
  adminLoginHref,
  onUpdateAccessControl,
  onSaveStaffAccount,
  onDeleteStaffAccount,
  onSaveSubconAccount,
  onDeleteSubconAccount,
  onRequestSwitchUser,
  onToast,
}: UserPermissionsSectionProps) {
  const adminUser = accessControl.users.find((u) => u.role === 'admin')!;
  const localEmployees = accessControl.users.filter((u) => u.role === 'employee');
  const activeUser = accessControl.users.find(
    (u) => u.id === accessControl.activeUserId
  );

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const subconVehicles = useMemo(
    () => vehicles.filter((v) => v.ownership === 'subcon'),
    [vehicles]
  );
  const ownedVehicles = useMemo(
    () => vehicles.filter((v) => v.ownership !== 'subcon'),
    [vehicles]
  );

  const [copiedLink, setCopiedLink] = useState(false);

  // Admin modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminName, setAdminName] = useState(adminUser.name);
  const [adminUsername, setAdminUsername] = useState(adminUser.username);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinConfirm, setAdminPinConfirm] = useState('');
  const [adminError, setAdminError] = useState('');

  // Cloud Staff modal state (Username + Passcode, no email verification)
  const [staffModal, setStaffModal] = useState<{
    open: boolean;
    editing?: StaffAccount;
  }>({ open: false });
  const [staffName, setStaffName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffActive, setStaffActive] = useState(true);
  const [staffPerms, setStaffPerms] = useState<Record<PermissionKey, boolean>>({
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
  });
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [staffNeedsAuthSetup, setStaffNeedsAuthSetup] = useState(false);

  // Subcon Partner modal state (Username + Passcode, no email verification)
  const [subconModal, setSubconModal] = useState<{
    open: boolean;
    editing?: SubconAccount;
  }>({ open: false });
  const [subName, setSubName] = useState('');
  const [subUsername, setSubUsername] = useState('');
  const [subPassword, setSubPassword] = useState('');
  const [showSubPassword, setShowSubPassword] = useState(false);
  const [subVehicleIds, setSubVehicleIds] = useState<string[]>([]);
  const [subActive, setSubActive] = useState(true);
  const [subNotes, setSubNotes] = useState('');
  const [subSaving, setSubSaving] = useState(false);
  const [subError, setSubError] = useState('');
  const [subNeedsAuthSetup, setSubNeedsAuthSetup] = useState(false);

  // Legacy local quick-switch employee modal state
  const [localEmpModal, setLocalEmpModal] = useState<{
    open: boolean;
    editing?: UserAccount;
  }>({ open: false });
  const [localEmpName, setLocalEmpName] = useState('');
  const [localEmpUsername, setLocalEmpUsername] = useState('');
  const [localEmpPin, setLocalEmpPin] = useState('');
  const [localEmpActive, setLocalEmpActive] = useState(true);
  const [localEmpPerms, setLocalEmpPerms] = useState<Record<PermissionKey, boolean>>({
    ...DEFAULT_EMPLOYEE_PERMISSIONS,
  });
  const [localEmpError, setLocalEmpError] = useState('');

  // Unified delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'staff'; item: StaffAccount }
    | { kind: 'subcon'; item: SubconAccount }
    | { kind: 'local'; item: UserAccount }
    | null
  >(null);

  const handleCopyLoginLink = async () => {
    try {
      await navigator.clipboard.writeText(adminLoginHref);
      setCopiedLink(true);
      onToast('Admin & partner login link copied.');
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      onToast(adminLoginHref);
    }
  };

  // --- Admin PIN handlers ---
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
    onToast(adminPin ? 'Admin profile and PIN updated.' : 'Admin profile updated.');
  };

  const handleRemoveAdminPin = () => {
    const updatedUsers = accessControl.users.map((u) =>
      u.id === adminUser.id ? { ...u, pinSalt: '', pinHash: '', hasPin: false } : u
    );
    onUpdateAccessControl({ ...accessControl, users: updatedUsers });
    setAdminModalOpen(false);
    onToast('Admin PIN removed.');
  };

  // --- Cloud Staff (Employee) handlers ---
  const openAddStaff = () => {
    setStaffName('');
    setStaffUsername('');
    setStaffPassword('');
    setShowStaffPassword(false);
    setStaffActive(true);
    setStaffPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS, settings: false });
    setStaffError('');
    setStaffNeedsAuthSetup(false);
    setStaffModal({ open: true });
  };

  const openEditStaff = (acc: StaffAccount) => {
    setStaffName(acc.name);
    setStaffUsername(acc.username);
    setStaffPassword('');
    setShowStaffPassword(false);
    setStaffActive(acc.active);
    setStaffPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS, ...acc.permissions, settings: false });
    setStaffError('');
    setStaffNeedsAuthSetup(false);
    setStaffModal({ open: true, editing: acc });
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError('');
    setStaffNeedsAuthSetup(false);

    const trimmedName = staffName.trim();
    const cleanUsername = normalizePortalUsername(staffUsername);
    const cleanedPerms: Record<PermissionKey, boolean> = {
      ...staffPerms,
      settings: false, // Settings remains Admin-only
    };

    if (!trimmedName) {
      setStaffError('Enter the employee’s full name.');
      return;
    }
    if (!staffModal.editing) {
      if (!isValidPortalUsername(cleanUsername)) {
        setStaffError(
          'Enter a valid username (letters, numbers, dots, hyphens, or an email—no spaces).'
        );
        return;
      }
      if (staffPassword.length < 6) {
        setStaffError('Set a passcode of at least 6 characters.');
        return;
      }
    }
    if (staffActive && !Object.values(cleanedPerms).some(Boolean)) {
      setStaffError('Enable at least one permission for this employee.');
      return;
    }

    setStaffSaving(true);
    try {
      let uid = staffModal.editing?.id || '';
      if (!staffModal.editing) {
        uid = await provisionPortalAuthUser(cleanUsername, staffPassword);
      }
      const nextAccount: StaffAccount = {
        id: uid,
        username: staffModal.editing ? staffModal.editing.username : cleanUsername,
        name: trimmedName,
        active: staffActive,
        permissions: cleanedPerms,
        createdAt: staffModal.editing?.createdAt || getManilaNowInput(),
      };
      await onSaveStaffAccount(nextAccount);
      setStaffModal({ open: false });
    } catch (err) {
      setStaffNeedsAuthSetup(isEmailPasswordDisabledError(err));
      setStaffError(getFriendlyPortalAuthError(err));
    } finally {
      setStaffSaving(false);
    }
  };

  const handleToggleStaffActive = async (acc: StaffAccount) => {
    await onSaveStaffAccount({ ...acc, active: !acc.active });
  };

  // --- Subcon Partner handlers ---
  const openAddSubcon = () => {
    setSubName('');
    setSubUsername('');
    setSubPassword('');
    setShowSubPassword(false);
    setSubVehicleIds([]);
    setSubActive(true);
    setSubNotes('');
    setSubError('');
    setSubNeedsAuthSetup(false);
    setSubconModal({ open: true });
  };

  const openEditSubcon = (acc: SubconAccount) => {
    setSubName(acc.name);
    setSubUsername(acc.username);
    setSubPassword('');
    setShowSubPassword(false);
    setSubVehicleIds(acc.vehicleIds.filter((id) => vehicleMap.has(id)));
    setSubActive(acc.active);
    setSubNotes(acc.notes || '');
    setSubError('');
    setSubNeedsAuthSetup(false);
    setSubconModal({ open: true, editing: acc });
  };

  const toggleSubVehicle = (vehicleId: string) => {
    setSubVehicleIds((prev) =>
      prev.includes(vehicleId)
        ? prev.filter((id) => id !== vehicleId)
        : prev.length < 30
        ? [...prev, vehicleId]
        : prev
    );
  };

  const handleSaveSubcon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubError('');
    setSubNeedsAuthSetup(false);

    const trimmedName = subName.trim();
    const cleanUsername = normalizePortalUsername(subUsername);

    if (!trimmedName) {
      setSubError('Enter the subcon partner’s name.');
      return;
    }
    if (!subconModal.editing) {
      if (!isValidPortalUsername(cleanUsername)) {
        setSubError(
          'Enter a valid username (e.g. jake or jakelawrenceosela8@gmail.com — no spaces).'
        );
        return;
      }
      if (subPassword.length < 6) {
        setSubError('Set a passcode of at least 6 characters.');
        return;
      }
    }
    if (subVehicleIds.length === 0) {
      setSubError('Select at least one vehicle assigned to this subcon partner.');
      return;
    }

    setSubSaving(true);
    try {
      let uid = subconModal.editing?.id || '';
      if (!subconModal.editing) {
        uid = await provisionPortalAuthUser(cleanUsername, subPassword);
      }
      const nextAccount: SubconAccount = {
        id: uid,
        username: subconModal.editing ? subconModal.editing.username : cleanUsername,
        name: trimmedName,
        vehicleIds: subVehicleIds,
        active: subActive,
        notes: subNotes.trim() || undefined,
        createdAt: subconModal.editing?.createdAt || getManilaNowInput(),
      };
      await onSaveSubconAccount(nextAccount);
      setSubconModal({ open: false });
    } catch (err) {
      setSubNeedsAuthSetup(isEmailPasswordDisabledError(err));
      setSubError(getFriendlyPortalAuthError(err));
    } finally {
      setSubSaving(false);
    }
  };

  const handleToggleSubconActive = async (acc: SubconAccount) => {
    await onSaveSubconAccount({ ...acc, active: !acc.active });
  };

  // --- Legacy Local Employee Quick-Switch handlers ---
  const openEditLocalEmployee = (user: UserAccount) => {
    setLocalEmpName(user.name);
    setLocalEmpUsername(user.username);
    setLocalEmpPin('');
    setLocalEmpActive(user.active);
    setLocalEmpPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS, ...user.permissions });
    setLocalEmpError('');
    setLocalEmpModal({ open: true, editing: user });
  };

  const handleSaveLocalEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalEmpError('');
    if (!localEmpName.trim()) {
      setLocalEmpError('Enter the employee’s full name.');
      return;
    }
    if (localEmpPin && !/^\d{4,6}$/.test(localEmpPin)) {
      setLocalEmpError('PIN must be 4 to 6 digits.');
      return;
    }
    const editing = localEmpModal.editing;
    if (!editing) return;

    let pinSalt = editing.pinSalt;
    let pinHash = editing.pinHash;
    let hasPin = editing.hasPin;
    if (localEmpPin) {
      pinSalt = generateSalt();
      pinHash = await hashPin(localEmpPin, pinSalt);
      hasPin = true;
    }
    const updatedUsers = accessControl.users.map((u) =>
      u.id === editing.id
        ? {
            ...u,
            name: localEmpName.trim(),
            username: localEmpUsername.trim().toLowerCase(),
            pinSalt,
            pinHash,
            hasPin,
            active: localEmpActive,
            permissions: { ...localEmpPerms },
          }
        : u
    );
    const activeUserId =
      accessControl.activeUserId === editing.id && !localEmpActive
        ? adminUser.id
        : accessControl.activeUserId;
    onUpdateAccessControl({ users: updatedUsers, activeUserId });
    onToast(`Updated local profile for ${localEmpName.trim()}.`);
    setLocalEmpModal({ open: false });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'staff') {
      await onDeleteStaffAccount(deleteTarget.item.id);
    } else if (deleteTarget.kind === 'subcon') {
      await onDeleteSubconAccount(deleteTarget.item.id);
    } else {
      const updatedUsers = accessControl.users.filter(
        (u) => u.id !== deleteTarget.item.id
      );
      const activeUserId =
        accessControl.activeUserId === deleteTarget.item.id
          ? adminUser.id
          : accessControl.activeUserId;
      onUpdateAccessControl({ users: updatedUsers, activeUserId });
      onToast(`Removed ${deleteTarget.item.name}.`);
    }
    setDeleteTarget(null);
  };

  const staffPermOptions = PERMISSION_META.filter((p) => p.key !== 'settings');

  return (
    <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            User permissions &amp; partner accounts
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Create standalone username + passcode logins for employees and subcon vehicle partners—no email verification required.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddSubcon}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e6b99f] bg-[#fff7f2] px-3.5 text-[13px] font-semibold text-[#a3370c] transition hover:bg-[#ffecdf]"
          >
            <CarFront size={15} aria-hidden="true" />
            Add subcon partner
          </button>
          <button
            type="button"
            onClick={openAddStaff}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c3430c] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#a93411]"
          >
            <UserPlus size={15} aria-hidden="true" />
            Add employee
          </button>
        </div>
      </div>

      {/* Shareable Portal Login URL Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e9e1da] bg-[#faf7f4] px-5 py-3">
        <div className="min-w-0">
          <span className="block text-[11px] font-bold tracking-[0.06em] text-[#887a70]">
            ADMIN, EMPLOYEE &amp; SUBCON LOGIN LINK
          </span>
          <a
            href={adminLoginHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 block truncate text-xs font-semibold text-[#c3430c] hover:underline"
          >
            {adminLoginHref}
          </a>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyLoginLink()}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
        >
          {copiedLink ? (
            <>
              <Check size={13} className="text-[#078461]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy size={13} aria-hidden="true" />
              Copy login link
            </>
          )}
        </button>
      </div>

      {/* Single Admin Account */}
      <div className="border-t border-[#e9e1da] px-5 py-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
            <ShieldCheck size={14} className="text-[#c3430c]" aria-hidden="true" />
            ADMIN ACCESS (GOOGLE SIGN-IN)
          </div>
          {localEmployees.length > 0 && (
            <button
              type="button"
              onClick={() => onRequestSwitchUser()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#475467] hover:text-[#c3430c]"
            >
              <ArrowLeftRight size={13} aria-hidden="true" />
              Quick-switch profile
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6dad0] bg-[#fcfaf8] p-4">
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
                  {adminUser.hasPin ? 'Quick-switch PIN set' : 'Google sign-in protected'}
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
            {adminUser.hasPin ? 'Edit / change PIN' : 'Set quick-switch PIN'}
          </button>
        </div>
      </div>

      {/* Subcon Partner Accounts (Vehicle-Scoped) */}
      <div className="border-t border-[#e9e1da] px-5 py-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
            <CarFront size={14} className="text-[#c3430c]" aria-hidden="true" />
            SUBCON PARTNER ACCOUNTS ({subconAccounts.length})
          </div>
          <span className="text-xs text-[#667085]">
            Bookings &amp; blocked dates for assigned unit(s) only · all RJEY reports hidden
          </span>
        </div>

        {subconAccounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d9d1c9] bg-[#fcfaf8] px-4 py-7 text-center">
            <CarFront size={22} className="text-[#9aa4b3]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#262321]">
              No subcon partner accounts yet
            </p>
            <p className="mt-0.5 max-w-md text-xs text-[#667085]">
              Grant a subcon vehicle owner a username and passcode to check, add, or edit bookings
              and block unavailable dates strictly for their assigned vehicle(s).
            </p>
            <button
              type="button"
              onClick={openAddSubcon}
              className="mt-3.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e6b99f] bg-white px-3.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
            >
              <CarFront size={14} aria-hidden="true" />
              Add first subcon partner
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#edf0f3] overflow-hidden rounded-xl border border-[#e9e1da]">
            {subconAccounts.map((partner) => {
              const assignedNames = partner.vehicleIds
                .map((vid) => vehicleMap.get(vid))
                .filter((v): v is Vehicle => Boolean(v))
                .map((v) => `${v.name}${v.plate ? ` (${v.plate})` : ''}`);

              return (
                <div
                  key={partner.id}
                  className="flex flex-col gap-3 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fff1e4] text-xs font-bold text-[#a3370c]">
                        {partner.name.charAt(0).toUpperCase()}
                      </div>
                      <strong className="truncate text-sm font-semibold text-[#262321]">
                        {partner.name}
                      </strong>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                          partner.active
                            ? 'border-[#a6dfc4] bg-[#dff6e9] text-[#076347]'
                            : 'border-[#d7dde5] bg-[#edf0f4] text-[#505d6b]'
                        }`}
                      >
                        {partner.active ? 'Active' : 'Paused'}
                      </span>
                      <span className="text-xs font-medium text-[#667085]">
                        @{partner.username}
                      </span>
                    </div>
                    <p className="mt-1.5 pl-10 text-xs text-[#475467]">
                      <span className="font-semibold text-[#262321]">
                        Assigned ({partner.vehicleIds.length}):
                      </span>{' '}
                      {assignedNames.length > 0
                        ? assignedNames.join(' · ')
                        : 'Assigned vehicle removed — click Edit to reassign'}
                    </p>
                    {partner.notes && (
                      <p className="mt-0.5 pl-10 text-xs text-[#667085]">
                        {partner.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-10 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleSubconActive(partner)}
                      className="min-h-[34px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                    >
                      {partner.active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSubcon(partner)}
                      aria-label={`Assign vehicles for ${partner.name}`}
                      title="Edit partner & assigned vehicles"
                      className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e6b99f] bg-[#fff7f2] px-2.5 text-xs font-semibold text-[#a3370c] hover:bg-[#ffecdf]"
                    >
                      <CarFront size={13} aria-hidden="true" />
                      Vehicles
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'subcon', item: partner })}
                      aria-label={`Remove ${partner.name}`}
                      title="Remove partner access"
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
      </div>

      {/* Employee Cloud Accounts (Username + Passcode) */}
      <div className="border-t border-[#e9e1da] px-5 py-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
            <Users size={14} className="text-[#667085]" aria-hidden="true" />
            EMPLOYEE ACCOUNTS ({staffAccounts.length})
          </div>
          <span className="text-xs text-[#667085]">
            Username &amp; passcode sign-in on any device · custom permissions
          </span>
        </div>

        {staffAccounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#d9d1c9] bg-[#fcfaf8] px-4 py-7 text-center">
            <Users size={22} className="text-[#9aa4b3]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#262321]">
              No employee logins yet
            </p>
            <p className="mt-0.5 max-w-md text-xs text-[#667085]">
              Create staff accounts with a username and passcode—no email verification needed.
              Choose exactly which tabs and actions each employee can access.
            </p>
            <button
              type="button"
              onClick={openAddStaff}
              className="mt-3.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e9e1da] bg-white px-3.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
            >
              <UserPlus size={14} aria-hidden="true" />
              Create first employee
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#edf0f3] overflow-hidden rounded-xl border border-[#e9e1da]">
            {staffAccounts.map((emp) => {
              const allowedLabels = staffPermOptions
                .filter((p) => emp.permissions[p.key])
                .map((p) => p.label);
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
                      <span className="text-xs font-medium text-[#667085]">
                        @{emp.username}
                      </span>
                    </div>
                    <p className="mt-1.5 pl-10 text-xs text-[#667085]">
                      <span className="font-semibold text-[#344054]">
                        {allowedLabels.length}/{staffPermOptions.length} allowed:
                      </span>{' '}
                      {allowedLabels.length > 0 ? allowedLabels.join(' · ') : 'None'}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-10 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleStaffActive(emp)}
                      className="min-h-[34px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                    >
                      {emp.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditStaff(emp)}
                      aria-label={`Edit ${emp.name}`}
                      title="Edit permissions"
                      className="inline-grid h-[34px] w-[34px] place-items-center rounded-lg border border-[#d9dde5] bg-white text-[#606979] hover:bg-[#f7f8fa] hover:text-[#262321]"
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'staff', item: emp })}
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

        {/* Legacy device-only quick-switch employee profiles (only shown if already created) */}
        {localEmployees.length > 0 && (
          <div className="mt-5 border-t border-[#efe9e3] pt-4">
            <div className="mb-2 text-[11px] font-bold tracking-[0.08em] text-[#887a70]">
              SHARED-DEVICE QUICK-SWITCH PROFILES ({localEmployees.length})
            </div>
            <div className="divide-y divide-[#edf0f3] overflow-hidden rounded-xl border border-[#e9e1da]">
              {localEmployees.map((emp) => {
                const enabledCount = countEnabledPermissions(emp);
                const isCurrent = activeUser?.id === emp.id;
                return (
                  <div
                    key={emp.id}
                    className="flex flex-col gap-2 bg-[#fcfaf8] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-semibold text-[#262321]">
                          {emp.name}
                        </strong>
                        {isCurrent && (
                          <span className="rounded border border-[#a6dfc4] bg-[#dff6e9] px-1.5 py-0.5 text-[11px] font-semibold text-[#076347]">
                            Active
                          </span>
                        )}
                        <span className="text-xs text-[#667085]">
                          {enabledCount}/{PERMISSION_META.length} permissions
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {emp.active && !isCurrent && (
                        <button
                          type="button"
                          onClick={() => onRequestSwitchUser(emp.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#e9e1da] bg-white px-2.5 text-xs font-semibold text-[#c3430c] hover:bg-[#fff4ec]"
                        >
                          <ArrowLeftRight size={12} aria-hidden="true" />
                          Use
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditLocalEmployee(emp)}
                        aria-label={`Edit ${emp.name}`}
                        className="inline-grid h-[32px] w-[32px] place-items-center rounded-lg border border-[#d9dde5] bg-white text-[#606979] hover:text-[#262321]"
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'local', item: emp })}
                        aria-label={`Remove ${emp.name}`}
                        className="inline-grid h-[32px] w-[32px] place-items-center rounded-lg border border-[#f2c3cb] bg-white text-[#b51f37] hover:bg-[#ffe6eb]"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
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
                  Manage display name and optional quick-switch PIN on shared devices.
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

      {/* Add / Edit Subcon Partner Modal */}
      {subconModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subcon-modal-title"
          onClick={() => !subSaving && setSubconModal({ open: false })}
        >
          <div
            className="max-h-[calc(100dvh-32px)] w-full max-w-[540px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="subcon-modal-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
                >
                  {subconModal.editing ? 'Edit subcon partner' : 'Add subcon partner account'}
                </h3>
                <p className="mt-0.5 text-xs text-[#667085]">
                  Partner logs in with username &amp; passcode (no email verification needed) to manage bookings and block unavailable dates strictly for their assigned vehicle(s).
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={subSaving}
                onClick={() => setSubconModal({ open: false })}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveSubcon} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  Partner name
                  <input
                    type="text"
                    required
                    autoFocus
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="e.g. Jake Lawrence"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#344054]">
                  Login username
                  <input
                    type="text"
                    required
                    disabled={Boolean(subconModal.editing)}
                    value={subUsername}
                    onChange={(e) => setSubUsername(e.target.value)}
                    placeholder="e.g. jake or email"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321] disabled:bg-[#f7f8fa] disabled:text-[#667085]"
                  />
                </label>
              </div>

              {!subconModal.editing && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#344054]">
                    Passcode (min 6 characters)
                    <div className="relative mt-1">
                      <input
                        type={showSubPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={subPassword}
                        onChange={(e) => setSubPassword(e.target.value)}
                        placeholder="e.g. sonet2026"
                        className="min-h-[40px] w-full rounded-lg border border-[#d8dde5] pl-3 pr-9 text-sm font-normal text-[#262321]"
                      />
                      <button
                        type="button"
                        aria-label={showSubPassword ? 'Hide passcode' : 'Show passcode'}
                        onClick={() => setShowSubPassword((v) => !v)}
                        className="absolute inset-y-0 right-1 grid w-8 place-items-center text-[#667085] hover:text-[#262321]"
                      >
                        {showSubPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </label>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#344054]">
                      <input
                        type="checkbox"
                        checked={subActive}
                        onChange={(e) => setSubActive(e.target.checked)}
                        className="h-4 w-4 accent-[#c3430c]"
                      />
                      Account active
                    </label>
                  </div>
                </div>
              )}

              {subconModal.editing && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#344054]">
                  <input
                    type="checkbox"
                    checked={subActive}
                    onChange={(e) => setSubActive(e.target.checked)}
                    className="h-4 w-4 accent-[#c3430c]"
                  />
                  Account active
                </label>
              )}

              {/* Multi-select Assigned Vehicles */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[#667085]">
                    Vehicles allowed for bookings ({subVehicleIds.length} selected)
                  </span>
                  {subVehicleIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSubVehicleIds([])}
                      className="text-xs font-semibold text-[#667085] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="mb-2 text-[11px] text-[#667085]">
                  Check which vehicle(s) this partner can view, create/edit bookings for, and block unavailable dates.
                </p>

                {vehicles.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#d9d1c9] bg-[#fcfaf8] p-4 text-xs text-[#667085]">
                    Add vehicles in the Fleet tab first before assigning them to a subcon partner.
                  </p>
                ) : (
                  <div className="max-h-[240px] space-y-3 overflow-y-auto rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-3">
                    {subconVehicles.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#a3370c]">
                          Subcon units ({subconVehicles.length})
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {subconVehicles.map((v) => {
                            const checked = subVehicleIds.includes(v.id);
                            return (
                              <label
                                key={v.id}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                                  checked
                                    ? 'border-[#e6b99f] bg-[#fff7f2]'
                                    : 'border-[#e9e1da] bg-white hover:bg-[#fcfaf8]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSubVehicle(v.id)}
                                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#c3430c]"
                                />
                                <span className="min-w-0">
                                  <strong className="block truncate font-semibold text-[#262321]">
                                    {v.name}
                                  </strong>
                                  <small className="text-[#667085]">
                                    {v.plate || 'No plate'} · {v.type}
                                  </small>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {ownedVehicles.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#667085]">
                          Owned fleet units ({ownedVehicles.length})
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {ownedVehicles.map((v) => {
                            const checked = subVehicleIds.includes(v.id);
                            return (
                              <label
                                key={v.id}
                                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
                                  checked
                                    ? 'border-[#e6b99f] bg-[#fff7f2]'
                                    : 'border-[#e9e1da] bg-white hover:bg-[#fcfaf8]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSubVehicle(v.id)}
                                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#c3430c]"
                                />
                                <span className="min-w-0">
                                  <strong className="block truncate font-semibold text-[#262321]">
                                    {v.name}
                                  </strong>
                                  <small className="text-[#667085]">
                                    {v.plate || 'No plate'} · {v.type}
                                  </small>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <label className="block text-xs font-semibold text-[#344054]">
                Notes (optional)
                <input
                  type="text"
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                  placeholder="e.g. Owner of Kia Sonet, contact 09XX..."
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                />
              </label>

              {subError && (
                <div role="alert" className="rounded-lg bg-[#fff0f2] px-3.5 py-2.5 text-xs text-[#b42336]">
                  <p className="flex items-start gap-1.5 font-medium">
                    <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{subError}</span>
                  </p>
                  {subNeedsAuthSetup && (
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#c3430c] underline"
                    >
                      Open Firebase Sign-in Method settings
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#e9e1da] pt-4">
                <button
                  type="button"
                  disabled={subSaving}
                  onClick={() => setSubconModal({ open: false })}
                  className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={subSaving}
                  className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411] disabled:opacity-60"
                >
                  {subSaving
                    ? 'Saving…'
                    : subconModal.editing
                    ? 'Save changes'
                    : 'Create subcon account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Employee Cloud Account Modal */}
      {staffModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
          onClick={() => !staffSaving && setStaffModal({ open: false })}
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
                  {staffModal.editing ? 'Edit employee access' : 'Add employee account'}
                </h3>
                <p className="mt-0.5 text-xs text-[#667085]">
                  Employee logs in using username &amp; passcode—no email verification required.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={staffSaving}
                onClick={() => setStaffModal({ open: false })}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  Employee name
                  <input
                    type="text"
                    required
                    autoFocus
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#344054]">
                  Login username
                  <input
                    type="text"
                    required
                    disabled={Boolean(staffModal.editing)}
                    value={staffUsername}
                    onChange={(e) => setStaffUsername(e.target.value)}
                    placeholder="e.g. maria"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321] disabled:bg-[#f7f8fa] disabled:text-[#667085]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!staffModal.editing && (
                  <label className="block text-xs font-semibold text-[#344054]">
                    Passcode (min 6 characters)
                    <div className="relative mt-1">
                      <input
                        type={showStaffPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={staffPassword}
                        onChange={(e) => setStaffPassword(e.target.value)}
                        placeholder="e.g. maria123"
                        className="min-h-[40px] w-full rounded-lg border border-[#d8dde5] pl-3 pr-9 text-sm font-normal text-[#262321]"
                      />
                      <button
                        type="button"
                        aria-label={showStaffPassword ? 'Hide passcode' : 'Show passcode'}
                        onClick={() => setShowStaffPassword((v) => !v)}
                        className="absolute inset-y-0 right-1 grid w-8 place-items-center text-[#667085] hover:text-[#262321]"
                      >
                        {showStaffPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </label>
                )}
                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#344054]">
                    <input
                      type="checkbox"
                      checked={staffActive}
                      onChange={(e) => setStaffActive(e.target.checked)}
                      className="h-4 w-4 accent-[#c3430c]"
                    />
                    Account active
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0d6c4] bg-[#fff8f3] px-3.5 py-2.5 text-xs text-[#6d3818]">
                <span>
                  Employees have access across all vehicles. To limit a user to view, create, and edit bookings for <strong>specific vehicle(s) only</strong>, use a Subcon Partner account.
                </span>
                {!staffModal.editing && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubName(staffName);
                      setSubUsername(staffUsername);
                      setSubPassword(staffPassword);
                      setShowSubPassword(showStaffPassword);
                      setSubVehicleIds([]);
                      setSubActive(staffActive);
                      setSubNotes('');
                      setSubError('');
                      setSubNeedsAuthSetup(false);
                      setStaffModal({ open: false });
                      setSubconModal({ open: true });
                    }}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border border-[#e6b99f] bg-white px-2.5 text-xs font-semibold text-[#a3370c] hover:bg-[#ffecdf]"
                  >
                    <CarFront size={13} aria-hidden="true" />
                    Switch to Subcon partner
                  </button>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[#667085]">
                    Allowed permissions
                  </span>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        setStaffPerms({ ...DEFAULT_EMPLOYEE_PERMISSIONS, settings: false })
                      }
                      className="text-[#c3430c] hover:underline"
                    >
                      Staff preset
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setStaffPerms({
                          ...(Object.fromEntries(
                            PERMISSION_META.map((p) => [p.key, p.key !== 'settings'])
                          ) as Record<PermissionKey, boolean>),
                        })
                      }
                      className="text-[#475467] hover:underline"
                    >
                      Select all
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {staffPermOptions.map((perm) => (
                    <label
                      key={perm.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                        staffPerms[perm.key]
                          ? 'border-[#e6b99f] bg-[#fff7f2]'
                          : 'border-[#e9e1da] bg-white hover:bg-[#faf8f6]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={staffPerms[perm.key]}
                        onChange={() =>
                          setStaffPerms((prev) => ({
                            ...prev,
                            [perm.key]: !prev[perm.key],
                          }))
                        }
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

              {staffError && (
                <div role="alert" className="rounded-lg bg-[#fff0f2] px-3.5 py-2.5 text-xs text-[#b42336]">
                  <p className="flex items-start gap-1.5 font-medium">
                    <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{staffError}</span>
                  </p>
                  {staffNeedsAuthSetup && (
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-[#c3430c] underline"
                    >
                      Open Firebase Sign-in Method settings
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#e9e1da] pt-4">
                <button
                  type="button"
                  disabled={staffSaving}
                  onClick={() => setStaffModal({ open: false })}
                  className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={staffSaving}
                  className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411] disabled:opacity-60"
                >
                  {staffSaving
                    ? 'Saving…'
                    : staffModal.editing
                    ? 'Save permissions'
                    : 'Create employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Legacy Local Quick-Switch Employee Modal */}
      {localEmpModal.open && localEmpModal.editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setLocalEmpModal({ open: false })}
        >
          <div
            className="max-h-[calc(100dvh-32px)] w-full max-w-[520px] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-[#262321]">
                Edit quick-switch profile
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setLocalEmpModal({ open: false })}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSaveLocalEmployee} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#344054]">
                  Name
                  <input
                    type="text"
                    required
                    value={localEmpName}
                    onChange={(e) => setLocalEmpName(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal text-[#262321]"
                  />
                </label>
                <label className="block text-xs font-semibold text-[#344054]">
                  Reset 4–6 digit PIN (optional)
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={localEmpPin}
                    onChange={(e) => setLocalEmpPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] px-3 text-sm font-normal tracking-widest text-[#262321]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PERMISSION_META.map((perm) => (
                  <label
                    key={perm.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e9e1da] p-2.5 text-xs font-medium text-[#262321]"
                  >
                    <input
                      type="checkbox"
                      checked={localEmpPerms[perm.key]}
                      onChange={() =>
                        setLocalEmpPerms((prev) => ({
                          ...prev,
                          [perm.key]: !prev[perm.key],
                        }))
                      }
                      className="h-4 w-4 accent-[#c3430c]"
                    />
                    {perm.label}
                  </label>
                ))}
              </div>
              {localEmpError && (
                <p role="alert" className="rounded-lg bg-[#fff0f2] px-3 py-2 text-xs text-[#b42336]">
                  {localEmpError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLocalEmpModal({ open: false })}
                  className="min-h-[40px] rounded-lg border border-[#d9dde5] px-4 text-sm font-semibold text-[#344054]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white"
                >
                  Save profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation */}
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
              Remove {deleteTarget.item.name}?
            </h3>
            <p className="mt-1.5 text-sm text-[#667085]">
              {deleteTarget.kind === 'subcon'
                ? 'This subcon partner will immediately lose access to their assigned vehicle bookings. Existing bookings and vehicles are not affected.'
                : 'This employee will lose access immediately. Existing bookings and vehicle records are not affected.'}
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
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] rounded-lg bg-[#d4253a] px-4 text-sm font-semibold text-white hover:bg-[#b51f37]"
              >
                Remove access
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
