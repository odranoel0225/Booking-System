import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Link2,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLOCK_LIST_REASON_OPTIONS,
  formatProofLinkLabel,
  normalizeSafeProofUrl,
} from '../blockListUtils';
import type { BlockListEntry, BlockListReason, BlockListSeverity } from '../types';
import { getManilaNowInput, getManilaTodayDate } from '../utils';

interface BlockListModalProps {
  entry?: BlockListEntry;
  initialName?: string;
  initialPhone?: string;
  canDelete?: boolean;
  createdByLabel?: string;
  onSave: (entry: BlockListEntry) => void;
  onDelete?: (entryId: string) => void;
  onClose: () => void;
}

export function BlockListModal({
  entry,
  initialName,
  initialPhone,
  canDelete = false,
  createdByLabel,
  onSave,
  onDelete,
  onClose,
}: BlockListModalProps) {
  const isNew = !entry;
  const [fullName, setFullName] = useState(entry?.fullName || initialName || '');
  const [aliases, setAliases] = useState(entry?.aliases || '');
  const [phone, setPhone] = useState(entry?.phone || initialPhone || '');
  const [idNumber, setIdNumber] = useState(entry?.idNumber || '');
  const [address, setAddress] = useState(entry?.address || '');
  const [reason, setReason] = useState<BlockListReason>(entry?.reason || 'rent_tangay');
  const [severity, setSeverity] = useState<BlockListSeverity>(entry?.severity || 'high');
  const [incidentDate, setIncidentDate] = useState(
    entry?.incidentDate || getManilaTodayDate()
  );
  const [sourceLabel, setSourceLabel] = useState(
    entry?.sourceLabel || 'Facebook Car Rental Watch Group'
  );
  const [proofLinks, setProofLinks] = useState<string[]>(entry?.proofLinks || []);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [notes, setNotes] = useState(entry?.notes || '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleAddLink = () => {
    setLinkError('');
    if (!linkDraft.trim()) return;
    if (proofLinks.length >= 10) {
      setLinkError('Maximum of 10 saved links per entry.');
      return;
    }
    const normalized = normalizeSafeProofUrl(linkDraft);
    if (!normalized) {
      setLinkError('Enter a valid Facebook or web URL (e.g. https://facebook.com/...).');
      return;
    }
    if (proofLinks.includes(normalized)) {
      setLinkError('This link is already added.');
      return;
    }
    setProofLinks((prev) => [...prev, normalized]);
    setLinkDraft('');
  };

  const handleRemoveLink = (url: string) => {
    setProofLinks((prev) => prev.filter((item) => item !== url));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError('Enter the renter’s full name.');
      return;
    }

    // Automatically include any valid URL still sitting in the link draft box
    let finalLinks = [...proofLinks];
    if (linkDraft.trim()) {
      const normalized = normalizeSafeProofUrl(linkDraft);
      if (!normalized) {
        setLinkError('Enter a valid Facebook or web URL before saving, or clear the link field.');
        return;
      }
      if (!finalLinks.includes(normalized) && finalLinks.length < 10) {
        finalLinks = [...finalLinks, normalized];
      }
    }

    const nextEntry: BlockListEntry = {
      id: entry?.id || `blk-${Date.now()}`,
      fullName: fullName.trim(),
      aliases: aliases.trim() || undefined,
      phone: phone.trim() || undefined,
      idNumber: idNumber.trim() || undefined,
      address: address.trim() || undefined,
      reason,
      severity,
      incidentDate: incidentDate.trim() || undefined,
      sourceLabel: sourceLabel.trim() || undefined,
      proofLinks: finalLinks.length > 0 ? finalLinks : undefined,
      notes: notes.trim(),
      createdBy: entry?.createdBy || createdByLabel || undefined,
      createdAt: entry?.createdAt || getManilaNowInput(),
    };

    onSave(nextEntry);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-list-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[calc(100dvh-32px)] w-full max-w-[660px] overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e9e1da] bg-white px-6 py-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#b42336]">
              <ShieldAlert size={14} aria-hidden="true" />
              Internal Risk Watchlist
            </div>
            <h2
              id="block-list-modal-title"
              className="mt-1 text-[21px] font-bold tracking-[-0.02em] text-[#262321]"
            >
              {isNew ? 'Add renter to Block List' : `Edit ${entry.fullName}`}
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Save verified bad-record details and Facebook post links so RJEY flags matching
              bookings automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-9 w-9 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#262321]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-semibold text-[#344054]">
              Renter full name *
              <input
                required
                type="text"
                maxLength={160}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              FB name / Aliases (optional)
              <input
                type="text"
                maxLength={200}
                value={aliases}
                onChange={(e) => setAliases(e.target.value)}
                placeholder="e.g. JDC, Juan Cruz (comma-separated)"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>

            <label className="block text-[13px] font-semibold text-[#344054]">
              Mobile number (helps avoid false name matches)
              <input
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09XX XXX XXXX"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Driver’s License / Gov ID No. (optional)
              <input
                type="text"
                maxLength={80}
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                placeholder="e.g. D01-23-456789"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>

            <label className="block text-[13px] font-semibold text-[#344054]">
              Incident category *
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as BlockListReason)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                {BLOCK_LIST_REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Risk level *
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as BlockListSeverity)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                <option value="high">High Risk — Do Not Rent</option>
                <option value="medium">Caution — Extra Verification Needed</option>
              </select>
            </label>

            <label className="block text-[13px] font-semibold text-[#344054]">
              Incident / Post date
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Source / FB Group name
              <input
                type="text"
                maxLength={120}
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                placeholder="e.g. PH Car Rental Scammer Watch, RJEY Direct"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>

            <label className="block text-[13px] font-semibold text-[#344054] sm:col-span-2">
              City / Address (optional)
              <input
                type="text"
                maxLength={240}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Cavite / Quezon City / Laguna"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
          </div>

          {/* Saved Facebook / Reference Proof Links */}
          <div className="space-y-2.5 rounded-xl border border-[#e9e1da] bg-[#faf7f4] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#5c6575]">
                <Link2 size={14} aria-hidden="true" />
                Saved Facebook post / proof links ({proofLinks.length}/10)
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={linkDraft}
                onChange={(e) => {
                  setLinkDraft(e.target.value);
                  setLinkError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="Paste Facebook post URL (https://www.facebook.com/...)"
                className="min-h-[40px] flex-1 rounded-lg border border-[#d8dde5] bg-white px-3 text-xs text-[#262321]"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#262321] px-3.5 text-xs font-semibold text-white hover:bg-[#3a3330]"
              >
                <Plus size={14} aria-hidden="true" />
                Add link
              </button>
            </div>
            {linkError && (
              <p className="text-xs font-medium text-[#b42336]">{linkError}</p>
            )}
            {proofLinks.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {proofLinks.map((url) => (
                  <li
                    key={url}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#e9e1da] bg-white px-3 py-2 text-xs"
                  >
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-medium text-[#1d5fbf] hover:underline"
                    >
                      <ExternalLink size={13} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {formatProofLinkLabel(url)} — {url}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(url)}
                      aria-label="Remove link"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[#b42336] hover:bg-[#fff0f2]"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="block text-[13px] font-semibold text-[#344054]">
            Incident summary &amp; verification notes
            <textarea
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What happened (e.g. Unreturned Vios in Cavite, unpaid ₱6,500 balance, police blotter #, Facebook warning details)..."
              className="mt-1.5 w-full rounded-lg border border-[#d8dde5] bg-white px-3 py-2.5 text-sm font-normal text-[#262321]"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-1.5 rounded-lg bg-[#fff0f2] px-3 py-2 text-xs font-medium text-[#b42336]"
            >
              <AlertCircle size={14} aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e9e1da] pt-4">
            <div>
              {!isNew && canDelete && onDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#b42336]">
                      Remove record?
                    </span>
                    <button
                      type="button"
                      onClick={() => onDelete(entry.id)}
                      className="min-h-[36px] rounded-lg bg-[#b42336] px-3 text-xs font-semibold text-white hover:bg-[#931c2c]"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[36px] rounded-lg border border-[#d9dde5] bg-white px-2.5 text-xs font-semibold text-[#344054]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#f2c3cb] px-3 text-xs font-semibold text-[#b42336] hover:bg-[#fff0f2]"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete record
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#a93411]"
              >
                {isNew ? 'Save to Block List' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
