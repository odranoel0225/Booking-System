import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLOCK_LIST_REASON_LABELS,
  buildRenterLookupLinks,
  findBlockListMatches,
  formatProofLinkLabel,
} from '../blockListUtils';
import { RESERVATION_FEE_AMOUNT } from '../constants';
import type {
  BlockListEntry,
  Booking,
  BookingStatus,
  DestinationMode,
  DriveMode,
  HandoffMode,
  ServiceFees,
  Vehicle,
  VerificationStatus,
} from '../types';
import {
  addMinutesToManilaInput,
  calculateBookingPrice,
  formatDateTimePHT,
  formatDuration,
  formatPHP,
  generateBookingReference,
  getManilaNowInput,
  getUnavailableOverlap,
  hasBookingOverlap,
  hasMaintenanceOverlap,
} from '../utils';

interface BookingModalProps {
  booking?: Booking;
  preselectedVehicleId?: string;
  vehicles: Vehicle[];
  existingBookings: Booking[];
  serviceFees: ServiceFees;
  lastBookingSeqByYear?: Record<string, number>;
  allowCancelStatus?: boolean;
  blockList?: BlockListEntry[];
  showExternalChecks?: boolean;
  onSave: (booking: Booking) => void;
  onCancelBooking?: (bookingId: string) => void;
  onDelete?: (bookingId: string) => void;
  onOpenAgreement?: (booking: Booking) => void;
  onClose: () => void;
}

export function BookingModal({
  booking,
  preselectedVehicleId,
  vehicles,
  existingBookings,
  serviceFees,
  lastBookingSeqByYear,
  allowCancelStatus = true,
  blockList,
  showExternalChecks = false,
  onSave,
  onCancelBooking,
  onDelete,
  onOpenAgreement,
  onClose,
}: BookingModalProps) {
  const isNew = !booking;
  const nowInput = getManilaNowInput();
  const defaultStart = addMinutesToManilaInput(nowInput, 60);
  const defaultEnd = addMinutesToManilaInput(defaultStart, 1440);

  const [vehicleId, setVehicleId] = useState(
    booking?.vehicleId || preselectedVehicleId || vehicles[0]?.id || ''
  );
  const [customer, setCustomer] = useState(booking?.customer || '');
  const [phone, setPhone] = useState(booking?.phone || '');
  const [address, setAddress] = useState(booking?.address || '');

  const blockListMatches = useMemo(() => {
    if (!blockList || blockList.length === 0) return [];
    return findBlockListMatches(blockList, {
      name: customer,
      phone,
      idNumber: booking?.agreement?.details?.user?.license,
    });
  }, [blockList, customer, phone, booking?.agreement?.details?.user?.license]);
  const [start, setStart] = useState(booking?.start || defaultStart);
  const [end, setEnd] = useState(booking?.end || defaultEnd);
  const [status, setStatus] = useState<BookingStatus>(booking?.status || 'Reserved');
  const [drive, setDrive] = useState<DriveMode>(booking?.options.drive || 'self');
  const [handoff, setHandoff] = useState<HandoffMode>(
    booking?.options.handoff || 'pickup'
  );
  const [alternateDriver, setAlternateDriver] = useState(
    booking?.options.alternateDriver || false
  );
  const [destination, setDestination] = useState<DestinationMode>(
    booking?.options.destination || 'standard'
  );
  const [pinLabel, setPinLabel] = useState(booking?.options.pinLabel || '');
  const [useOverride, setUseOverride] = useState(
    typeof booking?.priceOverride === 'number'
  );
  const [overrideInput, setOverrideInput] = useState(
    typeof booking?.priceOverride === 'number' ? String(booking.priceOverride) : ''
  );
  const [useDriverOverride, setUseDriverOverride] = useState(
    typeof booking?.driverFeeOverride === 'number'
  );
  const [driverOverrideInput, setDriverOverrideInput] = useState(
    typeof booking?.driverFeeOverride === 'number' ? String(booking.driverFeeOverride) : ''
  );
  const [paidInput, setPaidInput] = useState(
    booking ? String(booking.paid) : String(RESERVATION_FEE_AMOUNT)
  );
  const [reservationFeePaid, setReservationFeePaid] = useState(
    booking?.reservationFeePaid ?? true
  );
  const [verification, setVerification] = useState<VerificationStatus>(
    booking?.verification || 'Verified'
  );
  const [receiptName, setReceiptName] = useState(booking?.receiptName || '');
  const [notes, setNotes] = useState(booking?.notes || '');
  const [error, setError] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === vehicleId),
    [vehicles, vehicleId]
  );

  const options = useMemo(
    () => ({
      drive,
      handoff: drive === 'self' ? handoff : undefined,
      alternateDriver: drive === 'self' ? alternateDriver : false,
      destination,
      pinLabel: pinLabel.trim() || undefined,
    }),
    [drive, handoff, alternateDriver, destination, pinLabel]
  );

  const overrideValue =
    useOverride && overrideInput.trim() !== '' && Number.isFinite(Number(overrideInput))
      ? Number(overrideInput)
      : undefined;

  const driverOverrideValue =
    drive === 'driver' &&
    useDriverOverride &&
    driverOverrideInput.trim() !== '' &&
    Number.isFinite(Number(driverOverrideInput)) &&
    Number(driverOverrideInput) >= 0
      ? Number(driverOverrideInput)
      : undefined;

  const pricing = useMemo(
    () =>
      calculateBookingPrice(
        selectedVehicle,
        start,
        end,
        options,
        serviceFees,
        overrideValue,
        driverOverrideValue
      ),
    [selectedVehicle, start, end, options, serviceFees, overrideValue, driverOverrideValue]
  );

  const overlap = useMemo(() => {
    if (!vehicleId || !start || !end || end <= start) return undefined;
    return hasBookingOverlap(existingBookings, vehicleId, start, end, booking?.id);
  }, [existingBookings, vehicleId, start, end, booking?.id]);

  const maintenanceConflict = useMemo(() => {
    if (!selectedVehicle || !start || !end || end <= start) return false;
    return hasMaintenanceOverlap(selectedVehicle, start, end);
  }, [selectedVehicle, start, end]);

  const unavailableConflict = useMemo(() => {
    if (!selectedVehicle || !start || !end || end <= start) return undefined;
    return getUnavailableOverlap(selectedVehicle, start, end);
  }, [selectedVehicle, start, end]);

  const paidNum = Math.max(0, Number(paidInput) || 0);
  const balanceDue = Math.max(0, pricing.total - paidNum);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedVehicle) {
      setError('Please add and select a vehicle first.');
      return;
    }
    if (!customer.trim()) {
      setError('Enter the customer name.');
      return;
    }
    if (!start || !end || end <= start) {
      setError('Return date and time must be after pickup.');
      return;
    }
    if (status !== 'Cancelled' && overlap) {
      setError(
        `This vehicle overlaps with ${overlap.reference} (${overlap.customer}). Adjust the schedule or choose another unit.`
      );
      return;
    }
    if (status !== 'Cancelled' && maintenanceConflict && selectedVehicle) {
      setError(
        selectedVehicle.maintenanceEnd
          ? `${selectedVehicle.name} is under maintenance until ${formatDateTimePHT(
              selectedVehicle.maintenanceEnd
            )}. Choose later dates or another unit.`
          : `${selectedVehicle.name} is currently marked under maintenance for those dates.`
      );
      return;
    }
    if (status !== 'Cancelled' && unavailableConflict && selectedVehicle) {
      setError(
        `${selectedVehicle.name} is blocked from ${formatDateTimePHT(
          unavailableConflict.start
        )} to ${formatDateTimePHT(unavailableConflict.end)}${
          unavailableConflict.reason ? ` (${unavailableConflict.reason})` : ''
        }. Choose different dates or another unit.`
      );
      return;
    }

    const nextBooking: Booking = {
      id: booking?.id || `bk-${Date.now()}`,
      reference:
        booking?.reference ||
        generateBookingReference(start, existingBookings, lastBookingSeqByYear),
      vehicleId,
      customer: customer.trim(),
      phone: phone.trim(),
      address: address.trim(),
      start,
      end,
      status,
      options,
      baseRate: pricing.baseRate,
      driverFee: pricing.driverFee,
      deliveryFee: pricing.deliveryFee,
      northLuzonFee: pricing.northLuzonFee,
      priceOverride: overrideValue,
      driverFeeOverride: drive === 'driver' ? driverOverrideValue : undefined,
      total: pricing.total,
      paid: paidNum,
      verification,
      reservationFeePaid,
      receiptName: receiptName || undefined,
      notes: notes.trim(),
      agreement: booking?.agreement,
      bookingSource: booking?.bookingSource,
      createdByUid: booking?.createdByUid,
      createdAt: booking?.createdAt || getManilaNowInput(),
    };

    onSave(nextBooking);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="max-h-[calc(100dvh-32px)] w-full max-w-[740px] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e9e1da] bg-white px-6 py-5">
          <div>
            <h2
              id="booking-modal-title"
              className="text-[22px] font-bold tracking-[-0.02em] text-[#262321]"
            >
              {isNew ? 'New booking' : `Edit ${booking.reference}`}
            </h2>
            <p className="mt-0.5 text-sm text-[#667085]">
              Schedule dates in Philippine time (PHT) with automatic rate calculation.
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Vehicle & Status */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-semibold text-[#344054]">
              Vehicle
              <select
                required
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                {vehicles.length === 0 && <option value="">No vehicles available</option>}
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.plate || 'No plate'}) — {formatPHP(v.rate)}/day
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Booking status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              >
                <option value="Reserved">Reserved</option>
                <option value="Active">Active (On rent)</option>
                <option value="Completed">Completed</option>
                {(allowCancelStatus || booking?.status === 'Cancelled') && (
                  <option value="Cancelled">Cancelled</option>
                )}
              </select>
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Pickup date & time (PHT)
              <input
                required
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Return date & time (PHT)
              <input
                required
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
          </div>

          {selectedVehicle && start && end && end > start && (
            <div
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-semibold ${
                (overlap || maintenanceConflict || unavailableConflict) &&
                status !== 'Cancelled'
                  ? 'bg-[#fff0f2] text-[#b42336]'
                  : 'bg-[#eef9f0] text-[#1f6a3b]'
              }`}
            >
              {overlap && status !== 'Cancelled' ? (
                <>
                  <AlertCircle size={15} aria-hidden="true" />
                  Schedule conflict with {overlap.reference} ({overlap.customer})
                </>
              ) : maintenanceConflict && status !== 'Cancelled' ? (
                <>
                  <AlertCircle size={15} aria-hidden="true" />
                  Under maintenance
                  {selectedVehicle.maintenanceEnd
                    ? ` until ${formatDateTimePHT(selectedVehicle.maintenanceEnd)}`
                    : selectedVehicle.maintenanceStart
                    ? ` starting ${formatDateTimePHT(selectedVehicle.maintenanceStart)}`
                    : ''}
                  {selectedVehicle.maintenanceNote
                    ? ` · ${selectedVehicle.maintenanceNote}`
                    : ''}
                </>
              ) : unavailableConflict && status !== 'Cancelled' ? (
                <>
                  <AlertCircle size={15} aria-hidden="true" />
                  Blocked / unavailable ({formatDateTimePHT(unavailableConflict.start)} →{' '}
                  {formatDateTimePHT(unavailableConflict.end)})
                  {unavailableConflict.reason ? ` · ${unavailableConflict.reason}` : ''}
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Available · {formatDuration(start, end)} ({pricing.billingLabel})
                </>
              )}
            </div>
          )}

          {/* Rental Options */}
          <div className="space-y-3 rounded-xl border border-[#e9e1da] bg-[#faf7f3] p-4">
            <h3 className="text-sm font-bold text-[#262321]">Rental options</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-[#344054]">
                Driving mode
                <select
                  value={drive}
                  onChange={(e) => setDrive(e.target.value as DriveMode)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
                >
                  <option value="self">Self-drive</option>
                  <option value="driver">With driver (+{formatPHP(serviceFees.driver)}/day)</option>
                </select>
              </label>
              {drive === 'self' && (
                <label className="block text-xs font-semibold text-[#344054]">
                  Handover
                  <select
                    value={handoff}
                    onChange={(e) => setHandoff(e.target.value as HandoffMode)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
                  >
                    <option value="pickup">Garage pickup (Free)</option>
                    <option value="delivery">
                      Delivery (+{formatPHP(serviceFees.delivery)})
                    </option>
                  </select>
                </label>
              )}
              <label className="block text-xs font-semibold text-[#344054]">
                Destination
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value as DestinationMode)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
                >
                  <option value="standard">South Luzon</option>
                  <option value="bicol">Bicol Region</option>
                  <option value="north">North Luzon</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              {drive === 'self' && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#344054]">
                  <input
                    type="checkbox"
                    checked={alternateDriver}
                    onChange={(e) => setAlternateDriver(e.target.checked)}
                    className="h-4 w-4 accent-[#c3430c]"
                  />
                  Include designated alternate driver on agreement
                </label>
              )}
              {(drive === 'driver' || handoff === 'delivery') && (
                <input
                  type="text"
                  value={pinLabel}
                  onChange={(e) => setPinLabel(e.target.value)}
                  placeholder="Delivery or pickup landmark / pin label"
                  className="min-h-[38px] flex-1 rounded-lg border border-[#d8dde5] bg-white px-3 text-xs text-[#262321]"
                />
              )}
            </div>
          </div>

          {/* Customer Details */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-[13px] font-semibold text-[#344054]">
              <span className="flex items-center justify-between gap-2">
                <span>Customer name</span>
                {showExternalChecks && customer.trim().length >= 3 && (
                  <a
                    href={buildRenterLookupLinks(customer).facebookScamPosts}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#184ea6] hover:underline"
                  >
                    <ExternalLink size={11} aria-hidden="true" />
                    Check on FB
                  </a>
                )}
              </span>
              <input
                required
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Full name"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
            <label className="block text-[13px] font-semibold text-[#344054]">
              Mobile number
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09XX XXX XXXX"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>

            {blockListMatches.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-[#f2b8c2] bg-[#fff2f4] p-3.5 sm:col-span-2"
              >
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.04em] text-[#a61b2e]">
                  <AlertTriangle size={15} aria-hidden="true" />
                  Block List Warning — {blockListMatches.length} watchlist match
                  {blockListMatches.length === 1 ? '' : 'es'} detected
                </div>
                <div className="mt-2 space-y-2">
                  {blockListMatches.slice(0, 3).map(({ entry, matchReasons }) => (
                    <div
                      key={entry.id}
                      className="rounded-lg border border-[#f5d0d7] bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-[#262321]">
                          {entry.fullName}
                          <span className="ml-2 font-semibold text-[#b42336]">
                            · {BLOCK_LIST_REASON_LABELS[entry.reason]}
                          </span>
                        </div>
                        <span className="rounded bg-[#fff0f2] px-1.5 py-0.5 text-[10px] font-bold text-[#b42336]">
                          {matchReasons.join(' + ')}
                        </span>
                      </div>
                      {entry.notes && (
                        <p className="mt-1 text-[#5c6575]">{entry.notes}</p>
                      )}
                      {(entry.proofLinks || []).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {(entry.proofLinks || []).map((url, idx) => (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#184ea6] hover:underline"
                            >
                              <ExternalLink size={11} aria-hidden="true" />
                              {formatProofLinkLabel(url)}
                              {(entry.proofLinks?.length || 0) > 1 ? ` #${idx + 1}` : ''}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <label className="block text-[13px] font-semibold text-[#344054] sm:col-span-2">
              Home address
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Barangay, City, Province"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
              />
            </label>
          </div>

          {/* Reservation Fee Policy */}
          <div className="rounded-[9px] border border-[#e8c4a4] bg-[#fff6ed] px-4 py-3 text-[13px] leading-relaxed text-[#743a18]">
            <strong className="mb-1 block">Reservation fee policy</strong>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                The ₱{RESERVATION_FEE_AMOUNT} reservation fee is deducted from the total rental
                cost.
              </li>
              <li>
                The reservation fee is{' '}
                <strong className="text-[#a32720]">NOT refundable</strong> if the booking is
                cancelled.
              </li>
            </ul>
          </div>

          {/* Pricing Breakdown & Payment */}
          <div className="space-y-3 rounded-xl border border-[#dce1e7] bg-[#f8fafc] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-[#455164]">Base rental ({pricing.billingLabel})</span>
              <strong className="tabular-nums text-[#262321]">
                {formatPHP(pricing.baseRate)}
              </strong>
            </div>
            {(drive === 'driver' || pricing.driverFee > 0) && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#455164]">
                  Driver fee{typeof driverOverrideValue === 'number' ? ' (Custom)' : ''}
                </span>
                <strong className="tabular-nums text-[#262321]">
                  {formatPHP(pricing.driverFee)}
                </strong>
              </div>
            )}
            {pricing.deliveryFee > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#455164]">Delivery fee</span>
                <strong className="tabular-nums text-[#262321]">
                  {formatPHP(pricing.deliveryFee)}
                </strong>
              </div>
            )}
            {pricing.northLuzonFee > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#455164]">North Luzon surcharge</span>
                <strong className="tabular-nums text-[#262321]">
                  {formatPHP(pricing.northLuzonFee)}
                </strong>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#455164]">
                <input
                  type="checkbox"
                  checked={useOverride}
                  onChange={(e) => setUseOverride(e.target.checked)}
                  className="h-4 w-4 accent-[#c3430c]"
                />
                Override base rental rate manually
              </label>
              {useOverride && (
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={overrideInput}
                  onChange={(e) => setOverrideInput(e.target.value)}
                  placeholder="Custom base rental amount (PHP)"
                  className="tabular-nums min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm text-[#262321]"
                />
              )}
            </div>

            {drive === 'driver' && (
              <div className="space-y-2 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#455164]">
                  <input
                    type="checkbox"
                    checked={useDriverOverride}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setUseDriverOverride(checked);
                      if (checked && driverOverrideInput.trim() === '') {
                        setDriverOverrideInput(String(pricing.driverFee));
                      }
                    }}
                    className="h-4 w-4 accent-[#c3430c]"
                  />
                  Override driver fee manually
                </label>
                {useDriverOverride && (
                  <input
                    type="number"
                    min={0}
                    max={5000000}
                    step="0.01"
                    value={driverOverrideInput}
                    onChange={(e) => setDriverOverrideInput(e.target.value)}
                    placeholder="Custom flat driver fee (PHP)"
                    className="tabular-nums min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm text-[#262321]"
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-[#dce1e7] pt-3 sm:grid-cols-3">
              <div className="rounded-lg bg-white p-3">
                <small className="block text-xs text-[#667085]">Total rental</small>
                <strong className="tabular-nums mt-0.5 block text-lg text-[#262321]">
                  {formatPHP(pricing.total)}
                </strong>
              </div>
              <label className="block text-xs font-semibold text-[#344054]">
                Amount paid (₱)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={paidInput}
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="tabular-nums mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm font-normal text-[#262321]"
                />
              </label>
              <div className="rounded-lg bg-white p-3">
                <small className="block text-xs text-[#667085]">Balance due</small>
                <strong
                  className={`tabular-nums mt-0.5 block text-lg ${
                    balanceDue > 0 ? 'text-[#b75b13]' : 'text-[#078461]'
                  }`}
                >
                  {formatPHP(balanceDue)}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#344054]">
                Receipt / document verification
                <select
                  value={verification}
                  onChange={(e) => setVerification(e.target.value as VerificationStatus)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#d8dde5] bg-white px-2.5 text-sm font-normal text-[#262321]"
                >
                  <option value="Verified">Verified</option>
                  <option value="Pending">Pending verification</option>
                  <option value="Rejected">Rejected</option>
                  <option value="None">Not required</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#344054]">
                Attach receipt filename (optional)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setReceiptName(e.target.files?.[0]?.name || '')}
                  className="mt-1 block w-full rounded-lg border border-[#d8dde5] bg-white px-2 py-1.5 text-xs font-normal text-[#344054]"
                />
              </label>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#344054]">
              <input
                type="checkbox"
                checked={reservationFeePaid}
                onChange={(e) => setReservationFeePaid(e.target.checked)}
                className="h-4 w-4 accent-[#c3430c]"
              />
              ₱{RESERVATION_FEE_AMOUNT} reservation fee collected and deducted
            </label>
          </div>

          <label className="block text-[13px] font-semibold text-[#344054]">
            Notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Trip itinerary, payment references, special instructions…"
              className="mt-1.5 w-full rounded-lg border border-[#d8dde5] bg-white px-3 py-2 text-sm font-normal text-[#262321]"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-[#fff0f2] px-3 py-2.5 text-sm text-[#b42336]"
            >
              <AlertCircle size={16} aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#e9e1da] bg-white pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {!isNew && onCancelBooking && booking.status !== 'Cancelled' && (
                confirmCancel ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onCancelBooking(booking.id)}
                      className="min-h-[40px] rounded-lg bg-[#c3430c] px-3 text-xs font-semibold text-white hover:bg-[#a93411]"
                    >
                      Confirm cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="min-h-[40px] rounded-lg border border-[#d9dde5] px-3 text-xs font-semibold text-[#344054]"
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      setConfirmCancel(true);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#f0c79c] bg-white px-3 text-xs font-semibold text-[#985408] hover:bg-[#fff8ee]"
                  >
                    <Ban size={14} aria-hidden="true" />
                    Cancel booking
                  </button>
                )
              )}
              {!isNew && onDelete && (
                confirmDelete ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onDelete(booking.id)}
                      className="min-h-[40px] rounded-lg bg-[#d4253a] px-3 text-xs font-semibold text-white"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[40px] rounded-lg border border-[#d9dde5] px-3 text-xs font-semibold text-[#344054]"
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancel(false);
                      setConfirmDelete(true);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#f2c3cb] bg-white px-3 text-xs font-semibold text-[#d4253a] hover:bg-[#fff5f6]"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                )
              )}
              {!isNew && onOpenAgreement && (
                <button
                  type="button"
                  onClick={() => onOpenAgreement(booking)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e9e1da] bg-white px-3 text-xs font-semibold text-[#a3370c] hover:bg-[#fff4ec]"
                >
                  <FileText size={14} aria-hidden="true" />
                  Open agreement
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-lg border border-[#d9dde5] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411]"
              >
                {isNew ? 'Save booking' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
