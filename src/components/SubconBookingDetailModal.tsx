import { CalendarDays, CarFront, FileText, Lock, MapPin, Phone, User, X } from 'lucide-react';
import { computeSubconBookingSplit } from '../analyticsUtils';
import type { Booking, Vehicle } from '../types';
import {
  formatDateTimePHT,
  formatDestinationLabel,
  formatDuration,
  formatPHP,
  getBookingDisplayStatus,
  getPaymentStatusLabel,
} from '../utils';
import { StatusBadge } from './StatusBadge';

interface SubconBookingDetailModalProps {
  booking: Booking;
  vehicle: Vehicle | undefined;
  onOpenAgreement: (booking: Booking) => void;
  onClose: () => void;
}

export function SubconBookingDetailModal({
  booking,
  vehicle,
  onOpenAgreement,
  onClose,
}: SubconBookingDetailModalProps) {
  const split = computeSubconBookingSplit(booking);
  const displayStatus = getBookingDisplayStatus(booking);
  const paymentLabel = getPaymentStatusLabel(booking);
  const sourceLabel =
    split.source === 'online'
      ? 'RJEY Online Website · 8% commission'
      : 'RJEY Admin · 8% commission';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181412]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subcon-booking-detail-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[#e9e1da] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#edf0f3] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="subcon-booking-detail-title"
                className="text-lg font-bold tracking-[-0.02em] text-[#262321]"
              >
                {booking.customer}
              </h2>
              <span className="inline-flex items-center rounded border border-[#f0d0b9] bg-[#fff4ec] px-2 py-0.5 text-[11px] font-semibold text-[#a3370c]">
                {sourceLabel}
              </span>
            </div>
            <p className="font-mono-tabular mt-0.5 text-xs text-[#667085]">
              {booking.reference} · Managed by RJEY (view-only)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#667085] transition hover:bg-[#f5f2ee] hover:text-[#262321]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Read-only notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-[#e9e1da] bg-[#faf7f4] px-3.5 py-2.5 text-xs text-[#5c6575]">
            <Lock size={14} className="mt-0.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
            <span>
              This booking was created via{' '}
              <strong className="text-[#262321]">
                {split.source === 'online' ? 'RJEY Online Website' : 'RJEY Admin'}
              </strong>{' '}
              and is managed by RJEY. Contact RJEY if any schedule or payment changes are
              needed.
            </span>
          </div>

          {/* Status & Vehicle */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#edf0f3] bg-white p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#667085]">
                <CarFront size={14} aria-hidden="true" />
                Assigned vehicle
              </div>
              <div className="font-semibold text-[#262321]">
                {vehicle?.name || 'Assigned vehicle'}
              </div>
              <div className="font-mono-tabular mt-0.5 text-xs text-[#667085]">
                {vehicle?.plate || 'No plate'}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <StatusBadge value={displayStatus} />
                <StatusBadge value={paymentLabel} />
              </div>
            </div>

            <div className="rounded-xl border border-[#edf0f3] bg-white p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#667085]">
                <CalendarDays size={14} aria-hidden="true" />
                Rental schedule (PHT)
              </div>
              <div className="tabular-nums text-xs font-semibold text-[#262321]">
                Pickup: {formatDateTimePHT(booking.start)}
              </div>
              <div className="tabular-nums mt-1 text-xs font-semibold text-[#262321]">
                Return: {formatDateTimePHT(booking.end)}
              </div>
              <div className="mt-1.5 text-xs text-[#667085]">
                {formatDuration(booking.start, booking.end)} ·{' '}
                {booking.options.drive === 'driver'
                  ? 'With driver'
                  : booking.options.handoff === 'delivery'
                  ? 'Self-drive · Delivery'
                  : 'Self-drive · Pickup'}{' '}
                · {formatDestinationLabel(booking.options.destination)}
              </div>
            </div>
          </div>

          {/* Renter Details */}
          <div className="rounded-xl border border-[#edf0f3] bg-white p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center gap-2 text-[#344054]">
              <User size={13} className="shrink-0 text-[#87909d]" aria-hidden="true" />
              <span className="font-semibold text-[#262321]">{booking.customer}</span>
            </div>
            {booking.phone && (
              <div className="flex items-center gap-2 text-[#5c6575]">
                <Phone size={13} className="shrink-0 text-[#87909d]" aria-hidden="true" />
                <span className="font-mono-tabular">{booking.phone}</span>
              </div>
            )}
            {booking.address && (
              <div className="flex items-center gap-2 text-[#5c6575]">
                <MapPin size={13} className="shrink-0 text-[#87909d]" aria-hidden="true" />
                <span>{booking.address}</span>
              </div>
            )}
            {booking.options.pinLabel && (
              <div className="pl-5 text-[#667085]">
                Handoff pin: {booking.options.pinLabel}
              </div>
            )}
          </div>

          {/* Commission & Payout Breakdown */}
          <div className="rounded-xl border border-[#f0d0b9] bg-[#fff8f3] p-4 space-y-2 text-sm">
            <div className="text-xs font-bold uppercase tracking-[0.06em] text-[#8c3b12]">
              Payment &amp; 8% Commission Split
            </div>
            <div className="flex items-center justify-between text-xs text-[#5c6575]">
              <span>Booking total</span>
              <span className="tabular-nums font-semibold text-[#262321]">
                {formatPHP(split.billedTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#5c6575]">
              <span>Collected so far</span>
              <span className="tabular-nums font-semibold text-[#262321]">
                {formatPHP(split.grossCollected)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#a3370c]">
              <span>RJEY 8% commission (on collected)</span>
              <span className="tabular-nums font-semibold">
                −{formatPHP(split.rjeyCommission)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#f0d0b9] pt-2 text-sm font-bold text-[#078461]">
              <span>Your net payout (92%)</span>
              <span className="tabular-nums">{formatPHP(split.partnerNet)}</span>
            </div>
            {split.balance > 0 && booking.status !== 'Cancelled' && (
              <div className="flex items-center justify-between text-xs font-semibold text-[#b75b13]">
                <span>Remaining renter balance</span>
                <span className="tabular-nums">{formatPHP(split.balance)}</span>
              </div>
            )}
          </div>

          {booking.notes && (
            <div className="rounded-xl border border-[#edf0f3] bg-[#fafbfc] p-3.5 text-xs text-[#455164]">
              <div className="mb-1 font-semibold text-[#344054]">Booking notes</div>
              <p className="whitespace-pre-wrap leading-relaxed">{booking.notes}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0f3] bg-[#faf7f4] px-5 py-3.5">
          <button
            type="button"
            onClick={() => onOpenAgreement(booking)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e9e1da] bg-white px-3.5 text-xs font-semibold text-[#a3370c] transition hover:bg-[#fff4ec]"
          >
            <FileText size={14} aria-hidden="true" />
            View / Print agreement
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center rounded-lg bg-[#262321] px-4 text-xs font-semibold text-white transition hover:bg-[#3a3430]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
