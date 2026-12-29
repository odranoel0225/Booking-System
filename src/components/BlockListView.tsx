import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldBan,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BLOCK_LIST_REASON_LABELS,
  BLOCK_LIST_REASON_OPTIONS,
  buildRenterLookupLinks,
  findBlockListMatches,
  formatProofLinkLabel,
} from '../blockListUtils';
import type { BlockListEntry, BlockListReason } from '../types';
import { exportToCsv, formatShortDate } from '../utils';
import { BlockListModal } from './BlockListModal';

interface BlockListViewProps {
  entries: BlockListEntry[];
  canEdit: boolean;
  canDelete: boolean;
  currentUserLabel?: string;
  onSaveEntry: (entry: BlockListEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onToast: (message: string) => void;
}

export function BlockListView({
  entries,
  canEdit,
  canDelete,
  currentUserLabel,
  onSaveEntry,
  onDeleteEntry,
  onToast,
}: BlockListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState<'all' | BlockListReason>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium'>('all');
  const [modalState, setModalState] = useState<{
    open: boolean;
    entry?: BlockListEntry;
    initialName?: string;
  }>({ open: false });
  const [pendingDelete, setPendingDelete] = useState<BlockListEntry | null>(null);

  const trimmedQuery = searchQuery.trim();
  const lookupLinks = useMemo(
    () => buildRenterLookupLinks(trimmedQuery),
    [trimmedQuery]
  );

  // Instant smart match check against the saved RJEY Block List
  const smartMatches = useMemo(() => {
    if (trimmedQuery.length < 3) return [];
    const digitsOnly = trimmedQuery.replace(/\D+/g, '');
    return findBlockListMatches(entries, {
      name: trimmedQuery,
      phone: digitsOnly.length >= 7 ? digitsOnly : undefined,
      idNumber: trimmedQuery.length >= 5 ? trimmedQuery : undefined,
    });
  }, [entries, trimmedQuery]);

  const filteredEntries = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    const qDigits = trimmedQuery.replace(/\D+/g, '');
    return entries.filter((entry) => {
      if (reasonFilter !== 'all' && entry.reason !== reasonFilter) return false;
      if (severityFilter !== 'all' && entry.severity !== severityFilter) return false;
      if (!q) return true;
      const hay = [
        entry.fullName,
        entry.aliases || '',
        entry.phone || '',
        entry.idNumber || '',
        entry.address || '',
        entry.sourceLabel || '',
        entry.notes || '',
        BLOCK_LIST_REASON_LABELS[entry.reason] || '',
      ]
        .join(' ')
        .toLowerCase();
      if (hay.includes(q)) return true;
      if (qDigits.length >= 4 && (entry.phone || '').replace(/\D+/g, '').includes(qDigits)) {
        return true;
      }
      return false;
    });
  }, [entries, trimmedQuery, reasonFilter, severityFilter]);

  const stats = useMemo(() => {
    const highRisk = entries.filter((e) => e.severity === 'high').length;
    const caution = entries.filter((e) => e.severity === 'medium').length;
    const withLinks = entries.filter((e) => (e.proofLinks?.length || 0) > 0).length;
    const rentTangaySangla = entries.filter(
      (e) => e.reason === 'rent_tangay' || e.reason === 'rent_sangla'
    ).length;
    return {
      total: entries.length,
      highRisk,
      caution,
      withLinks,
      rentTangaySangla,
    };
  }, [entries]);

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) {
      onToast('No Block List records to export.');
      return;
    }
    const headers = [
      'Full Name',
      'Aliases / FB Name',
      'Phone',
      'ID / License No.',
      'Risk Level',
      'Incident Category',
      'Incident Date',
      'Source / FB Group',
      'Saved Proof Links',
      'Notes',
    ];
    const rows = filteredEntries.map((e) => [
      e.fullName,
      e.aliases || '',
      e.phone || '',
      e.idNumber || '',
      e.severity === 'high' ? 'High Risk - Do Not Rent' : 'Caution',
      BLOCK_LIST_REASON_LABELS[e.reason] || e.reason,
      e.incidentDate || '',
      e.sourceLabel || '',
      (e.proofLinks || []).join(' | '),
      e.notes || '',
    ]);
    exportToCsv('rjey-block-list.csv', [headers, ...rows]);
    onToast(`Exported ${filteredEntries.length} Block List records.`);
  };

  return (
    <div className="space-y-5">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
            Renter Block List
          </h1>
          <p className="mt-1.5 text-[15px] text-[#667085]">
            Screen renters against your private watchlist and run 1-click Philippines Facebook
            &amp; Google checks for rent-tangay, rent-sangla, unpaid rentals, or scams.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-4 py-2 text-sm font-semibold text-[#344054] transition hover:border-[#aeb4bf] hover:bg-[#f7f8fa]"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                setModalState({
                  open: true,
                  initialName: trimmedQuery.length >= 2 ? trimmedQuery : undefined,
                })
              }
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a93411]"
            >
              <Plus size={18} aria-hidden="true" />
              Add to Block List
            </button>
          )}
        </div>
      </div>

      {/* Primary Renter Screening & 1-Click Facebook / Google Check Panel */}
      <section className="rounded-[13px] border border-[#e9e1da] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-[-0.02em] text-[#262321]">
              Screen a renter (Internal Watchlist + Facebook PH Lookup)
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Enter a full name, FB alias, mobile number, or license number to check your saved
              Block List and open direct Facebook &amp; Google PH searches in your browser.
            </p>
          </div>
          {trimmedQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#667085] hover:text-[#262321]"
            >
              <X size={14} aria-hidden="true" />
              Clear search
            </button>
          )}
        </div>

        <div className="mt-3.5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#8a94a6]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Type renter name, FB alias, phone (09XX...), or Driver's License #..."
              className="min-h-[46px] w-full rounded-xl border border-[#d8dde5] bg-[#faf9f7] py-2.5 pr-10 pl-10 text-sm text-[#262321] placeholder:text-[#8a94a6] focus:border-[#c3430c] focus:bg-white focus:outline-none"
            />
            {trimmedQuery && (
              <button
                type="button"
                aria-label="Clear search text"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#8a94a6] hover:text-[#262321]"
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {canEdit && trimmedQuery.length >= 2 && (
            <button
              type="button"
              onClick={() => setModalState({ open: true, initialName: trimmedQuery })}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#f2c3cb] bg-[#fff5f6] px-4 text-xs font-bold text-[#b42336] transition hover:bg-[#ffe8ec]"
            >
              <ShieldBan size={15} aria-hidden="true" />
              Flag “{trimmedQuery.slice(0, 22)}
              {trimmedQuery.length > 22 ? '…' : ''}”
            </button>
          )}
        </div>

        {/* Instant Internal Match Status Banner */}
        {trimmedQuery.length >= 3 && (
          <div className="mt-3.5">
            {smartMatches.length > 0 ? (
              <div className="rounded-xl border border-[#f2b8c2] bg-[#fff2f4] p-3.5">
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#a61b2e]">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>
                    WATCHLIST MATCH: {smartMatches.length} record
                    {smartMatches.length === 1 ? '' : 's'} found in RJEY Block List
                  </span>
                </div>
                <div className="mt-2 space-y-2">
                  {smartMatches.slice(0, 3).map(({ entry, matchReasons }) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f5d0d7] bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#262321]">{entry.fullName}</span>
                        <span className="mx-1.5 text-[#9aa4b3]">·</span>
                        <span className="font-semibold text-[#b42336]">
                          {BLOCK_LIST_REASON_LABELS[entry.reason]}
                        </span>
                        <span className="ml-2 rounded bg-[#fff0f2] px-1.5 py-0.5 text-[10px] font-bold text-[#b42336]">
                          {matchReasons.join(' + ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(entry.proofLinks || []).slice(0, 2).map((url, idx) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#1d5fbf] hover:underline"
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                            {formatProofLinkLabel(url)}
                            {(entry.proofLinks?.length || 0) > 1 ? ` #${idx + 1}` : ''}
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c6ead9] bg-[#f2fbf6] px-3.5 py-2.5 text-xs font-medium text-[#0c6b49]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  No match in your saved RJEY Block List for “{trimmedQuery}”. Run a 1-click
                  Facebook / Google check below to inspect public PH posts.
                </span>
              </div>
            )}
          </div>
        )}

        {/* 1-Click External Facebook & Google PH Search Buttons */}
        <div className="mt-4 border-t border-[#edf0f3] pt-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#667085]">
              1-Click Philippines Public Post Check
              {trimmedQuery ? ` for “${trimmedQuery}”` : ' (Type a renter name above)'}
            </span>
            <span className="text-[11px] text-[#778091]">
              Opens in a new tab using your own Facebook browser login
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <a
              href={lookupLinks.facebookScamPosts}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#c8dbfa] bg-[#eef5ff] px-3 py-2 text-xs font-bold text-[#184ea6] transition hover:bg-[#dfeaff]"
            >
              <ExternalLink size={14} aria-hidden="true" />
              FB Posts (Rent-Tangay / Scam)
            </a>
            <a
              href={lookupLinks.facebookAllPosts}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#d8dde5] bg-white px-3 py-2 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              <ExternalLink size={14} aria-hidden="true" />
              FB All Posts (Name Only)
            </a>
            <a
              href={lookupLinks.googleFacebookPh}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#d8dde5] bg-white px-3 py-2 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              <Globe size={14} aria-hidden="true" />
              Google → Public FB Posts
            </a>
            <a
              href={lookupLinks.googleWebPh}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#d8dde5] bg-white px-3 py-2 text-xs font-semibold text-[#344054] transition hover:bg-[#f7f8fa]"
            >
              <Globe size={14} aria-hidden="true" />
              Google → PH Web &amp; News
            </a>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-4">
          <div className="text-xs font-semibold text-[#667085]">Saved Block List</div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#262321]">
            {stats.total}
          </div>
          <div className="mt-0.5 text-xs text-[#778091]">
            Auto-checked on every booking
          </div>
        </div>
        <div className="rounded-[13px] border border-[#f4c7cf] bg-[#fff5f6] p-4">
          <div className="text-xs font-semibold text-[#9c2033]">High Risk (Do Not Rent)</div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#b42336]">
            {stats.highRisk}
          </div>
          <div className="mt-0.5 text-xs text-[#9c2033]/80">
            {stats.rentTangaySangla} rent-tangay / rent-sangla
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-4">
          <div className="text-xs font-semibold text-[#667085]">Caution / Verify</div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#b75b13]">
            {stats.caution}
          </div>
          <div className="mt-0.5 text-xs text-[#778091]">
            Require extra ID &amp; deposit
          </div>
        </div>
        <div className="rounded-[13px] border border-[#e9e1da] bg-white p-4">
          <div className="text-xs font-semibold text-[#667085]">With Proof / FB Links</div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#262321]">
            {stats.withLinks}
          </div>
          <div className="mt-0.5 text-xs text-[#778091]">
            Saved Facebook &amp; reference URLs
          </div>
        </div>
      </div>

      {/* Saved Block List Records Table */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by incident category"
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value as 'all' | BlockListReason)}
              className="min-h-[36px] rounded-lg border border-[#d8dde5] bg-white px-3 text-xs font-semibold text-[#344054]"
            >
              <option value="all">All incident types ({entries.length})</option>
              {BLOCK_LIST_REASON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by risk level"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as 'all' | 'high' | 'medium')
              }
              className="min-h-[36px] rounded-lg border border-[#d8dde5] bg-white px-3 text-xs font-semibold text-[#344054]"
            >
              <option value="all">All risk levels</option>
              <option value="high">High Risk — Do Not Rent</option>
              <option value="medium">Caution — Verify</option>
            </select>
          </div>
          <span className="text-xs font-medium text-[#667085]">
            Showing {filteredEntries.length} of {entries.length} record
            {entries.length === 1 ? '' : 's'}
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center px-4 py-10 text-center">
            <ShieldBan size={28} className="mb-2.5 text-[#9aa4b3]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#262321]">
              {entries.length === 0
                ? 'Your Block List is empty'
                : 'No matching Block List records'}
            </h3>
            <p className="mt-1 mb-4 max-w-md text-sm text-[#667085]">
              {entries.length === 0
                ? 'Save renters with verified bad records (rent-tangay, rent-sangla, unpaid balance, or confirmed Facebook scammer warnings) along with proof links so RJEY automatically alerts you on future bookings.'
                : 'Try clearing your search or category filter, or use the 1-click Facebook lookup buttons above.'}
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setModalState({
                    open: true,
                    initialName: trimmedQuery.length >= 2 ? trimmedQuery : undefined,
                  })
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
              >
                <Plus size={16} aria-hidden="true" />
                Add first record
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-3 pl-5 pr-4">Renter &amp; identifiers</th>
                  <th className="px-4 py-3">Incident &amp; risk</th>
                  <th className="px-4 py-3">Notes &amp; source</th>
                  <th className="px-4 py-3">Saved proof / FB links</th>
                  <th className="py-3 pl-4 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {filteredEntries.map((entry) => {
                  const isHigh = entry.severity === 'high';
                  const quickFb = buildRenterLookupLinks(entry.fullName).facebookScamPosts;
                  return (
                    <tr key={entry.id} className="align-top transition-colors hover:bg-[#fafbfc]">
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="font-bold text-[#262321]">{entry.fullName}</div>
                        {entry.aliases && (
                          <div className="mt-0.5 text-xs text-[#667085]">
                            AKA / FB: {entry.aliases}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#475467]">
                          {entry.phone && (
                            <span className="tabular-nums inline-flex items-center gap-1">
                              <Phone size={11} aria-hidden="true" />
                              {entry.phone}
                            </span>
                          )}
                          {entry.idNumber && (
                            <span className="tabular-nums inline-flex items-center gap-1">
                              <UserCheck size={11} aria-hidden="true" />
                              ID: {entry.idNumber}
                            </span>
                          )}
                        </div>
                        {entry.address && (
                          <div className="mt-0.5 text-xs text-[#778091]">{entry.address}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            isHigh
                              ? 'border border-[#f3c0c9] bg-[#fff0f2] text-[#b42336]'
                              : 'border border-[#f3d8b0] bg-[#fff6e8] text-[#9b520d]'
                          }`}
                        >
                          <ShieldAlert size={12} aria-hidden="true" />
                          {isHigh ? 'Do Not Rent' : 'Caution'}
                        </span>
                        <div className="mt-1.5 text-xs font-semibold text-[#262321]">
                          {BLOCK_LIST_REASON_LABELS[entry.reason]}
                        </div>
                        {entry.incidentDate && (
                          <div className="tabular-nums mt-0.5 text-xs text-[#667085]">
                            Date: {formatShortDate(entry.incidentDate)}
                          </div>
                        )}
                      </td>

                      <td className="max-w-[280px] px-4 py-3.5">
                        {entry.sourceLabel && (
                          <div className="text-xs font-semibold text-[#475467]">
                            {entry.sourceLabel}
                          </div>
                        )}
                        <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-[#5c6575]">
                          {entry.notes || 'No extra notes recorded.'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          {(entry.proofLinks || []).length > 0 ? (
                            (entry.proofLinks || []).map((url, idx) => (
                              <a
                                key={url}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-[210px] items-center gap-1.5 rounded-md border border-[#d4e3fc] bg-[#f3f7ff] px-2.5 py-1 text-xs font-semibold text-[#184ea6] hover:bg-[#e5efff]"
                              >
                                <Link2 size={12} className="shrink-0" aria-hidden="true" />
                                <span className="truncate">
                                  {formatProofLinkLabel(url)}
                                  {(entry.proofLinks?.length || 0) > 1 ? ` #${idx + 1}` : ''}
                                </span>
                                <ExternalLink size={11} className="shrink-0" aria-hidden="true" />
                              </a>
                            ))
                          ) : (
                            <span className="text-xs text-[#9aa4b3]">No link saved</span>
                          )}
                          <a
                            href={quickFb}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#667085] hover:text-[#184ea6] hover:underline"
                          >
                            <ExternalLink size={11} aria-hidden="true" />
                            Search name on FB
                          </a>
                        </div>
                      </td>

                      <td className="py-3.5 pl-4 pr-5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setModalState({ open: true, entry })}
                              aria-label={`Edit ${entry.fullName}`}
                              title="Edit record"
                              className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#606979] transition hover:bg-[#f0f1f5] hover:text-[#262321]"
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(entry)}
                              aria-label={`Delete ${entry.fullName}`}
                              title="Delete record"
                              className="inline-grid h-8 w-8 place-items-center rounded-lg text-[#b42336] transition hover:bg-[#fff0f2]"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Internal Privacy & Verification Note */}
      <div className="rounded-xl border border-[#e9e1da] bg-[#faf7f4] px-4 py-3 text-xs leading-relaxed text-[#5c6575]">
        <strong className="text-[#262321]">Internal Admin/Staff Watchlist Only:</strong> This
        Block List is private to RJEY Admin and authorized employees and is never shown publicly.
        Always confirm by <strong>mobile number or valid Government ID/License</strong> alongside
        the name to avoid false matches with renters who share a similar name.
      </div>

      {/* Add / Edit Modal */}
      {modalState.open && (
        <BlockListModal
          entry={modalState.entry}
          initialName={modalState.initialName}
          canDelete={canDelete}
          createdByLabel={currentUserLabel}
          onSave={(saved) => {
            setModalState({ open: false });
            onSaveEntry(saved);
          }}
          onDelete={(id) => {
            setModalState({ open: false });
            onDeleteEntry(id);
          }}
          onClose={() => setModalState({ open: false })}
        />
      )}

      {/* Confirm Delete Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#262321]">Remove from Block List?</h3>
            <p className="mt-2 text-sm text-[#667085]">
              Remove <strong className="text-[#262321]">{pendingDelete.fullName}</strong> from
              your RJEY Block List? Future bookings for this renter will no longer show a
              watchlist alert.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  onDeleteEntry(id);
                }}
                className="min-h-[40px] rounded-lg bg-[#b42336] px-4 text-sm font-semibold text-white hover:bg-[#931c2c]"
              >
                Remove record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
