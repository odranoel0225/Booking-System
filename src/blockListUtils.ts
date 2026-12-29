import type { BlockListEntry, BlockListReason } from './types';

export const BLOCK_LIST_REASON_LABELS: Record<BlockListReason, string> = {
  rent_tangay: 'Rent-Tangay / Carnapping',
  rent_sangla: 'Rent-Sangla / Pawned Unit',
  unpaid_rental: 'Unpaid Rental / Balance',
  scam_fake_id: 'Scammer / Fake ID',
  unit_damage: 'Vehicle Damage / Abuse',
  late_return: 'Severe Late Return',
  other: 'Other Bad Record',
};

export const BLOCK_LIST_REASON_OPTIONS: Array<{
  value: BlockListReason;
  label: string;
}> = [
  { value: 'rent_tangay', label: 'Rent-Tangay / Carnapping' },
  { value: 'rent_sangla', label: 'Rent-Sangla / Pawned Unit' },
  { value: 'unpaid_rental', label: 'Unpaid Rental / Balance' },
  { value: 'scam_fake_id', label: 'Scammer / Fake ID' },
  { value: 'unit_damage', label: 'Vehicle Damage / Abuse' },
  { value: 'late_return', label: 'Severe Late Return / Unreachable' },
  { value: 'other', label: 'Other Bad Record' },
];

/**
 * Validates and normalizes an external proof/reference URL so only safe http(s)
 * links can be stored or rendered as clickable anchors.
 */
export function normalizeSafeProofUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Allow pasting facebook.com/... or fb.com/... or www.... without protocol
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString().slice(0, 600);
  } catch {
    return null;
  }
}

export function formatProofLinkLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host.includes('facebook.com') || host === 'fb.com' || host === 'fb.watch' || host.includes('m.facebook.com')) {
      return 'Facebook Post';
    }
    if (host.includes('tiktok.com')) return 'TikTok Post';
    if (host.includes('messenger.com')) return 'Messenger Link';
    return host;
  } catch {
    return 'Proof Link';
  }
}

export interface ExternalLookupLinks {
  facebookScamPosts: string;
  facebookAllPosts: string;
  googleFacebookPh: string;
  googleWebPh: string;
}

/**
 * Builds 1-click search URLs that run in the admin's own browser session
 * (including logged-in Facebook groups and public posts across the Philippines).
 */
export function buildRenterLookupLinks(rawQuery: string): ExternalLookupLinks {
  const q = rawQuery.trim();
  const safeName = q || 'car rental scammer philippines';
  return {
    facebookScamPosts: `https://www.facebook.com/search/posts/?q=${encodeURIComponent(
      `${safeName} rent tangay OR rent sangla OR scammer OR car rental`
    )}`,
    facebookAllPosts: `https://www.facebook.com/search/posts/?q=${encodeURIComponent(
      safeName
    )}`,
    googleFacebookPh: `https://www.google.com/search?q=${encodeURIComponent(
      `site:facebook.com "${safeName}" ("rent tangay" OR "rent sangla" OR "scammer" OR "car rental" OR "bogus renter")`
    )}`,
    googleWebPh: `https://www.google.com/search?q=${encodeURIComponent(
      `"${safeName}" ("rent tangay" OR "rent sangla" OR "car rental scam" OR "bogus renter") Philippines`
    )}`,
  };
}

function normalizeNameText(raw: string | undefined): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhoneDigits(raw: string | undefined): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  // Normalize PH numbers (+639XXXXXXXXX or 09XXXXXXXXX -> last 10 digits)
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

function normalizeIdCode(raw: string | undefined): string {
  return (raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function namesMatch(candidate: string, target: string): boolean {
  const a = normalizeNameText(candidate);
  const b = normalizeNameText(target);
  if (a.length < 3 || b.length < 3) return false;
  if (a === b) return true;

  const tokensA = a.split(' ').filter((t) => t.length >= 2);
  const tokensB = b.split(' ').filter((t) => t.length >= 2);
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    const allAInB = tokensA.every((t) => setB.has(t));
    const allBInA = tokensB.every((t) => setA.has(t));
    if (allAInB || allBInA) return true;
  }

  return false;
}

export interface BlockListMatch {
  entry: BlockListEntry;
  matchReasons: string[];
}

/**
 * Checks a renter's name, phone number, or ID/license number against the saved
 * RJEY Block List and returns all matching entries with why they matched.
 */
export function findBlockListMatches(
  entries: BlockListEntry[],
  subject: { name?: string; phone?: string; idNumber?: string }
): BlockListMatch[] {
  if (!entries.length) return [];
  const subPhone = normalizePhoneDigits(subject.phone);
  const subId = normalizeIdCode(subject.idNumber);
  const subName = (subject.name || '').trim();
  if (!subName && subPhone.length < 7 && subId.length < 5) return [];

  const matches: BlockListMatch[] = [];

  for (const entry of entries) {
    const reasons: string[] = [];

    if (subPhone.length >= 7) {
      const entryPhone = normalizePhoneDigits(entry.phone);
      if (entryPhone.length >= 7 && entryPhone === subPhone) {
        reasons.push('Phone match');
      }
    }

    if (subId.length >= 5) {
      const entryId = normalizeIdCode(entry.idNumber);
      if (entryId.length >= 5 && entryId === subId) {
        reasons.push('ID/License match');
      }
    }

    if (subName.length >= 3) {
      if (namesMatch(subName, entry.fullName)) {
        reasons.push('Name match');
      } else if (entry.aliases) {
        const aliasParts = entry.aliases
          .split(/[,;/|]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (aliasParts.some((alias) => namesMatch(subName, alias))) {
          reasons.push('Alias match');
        }
      }
    }

    if (reasons.length > 0) {
      matches.push({ entry, matchReasons: reasons });
    }
  }

  return matches.sort((a, b) => {
    if (a.entry.severity !== b.entry.severity) {
      return a.entry.severity === 'high' ? -1 : 1;
    }
    return b.matchReasons.length - a.matchReasons.length;
  });
}
