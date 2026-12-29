import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Phone,
  Upload,
  X,
} from 'lucide-react';
import {
  BUSINESS_PROFILE,
  DEFAULT_AGREEMENT_TERMS,
  RESERVATION_FEE_AMOUNT,
} from '../constants';
import type {
  Booking,
  DestinationMode,
  DriveMode,
  HandoffMode,
  PaymentQrConfig,
  ServiceFees,
  Vehicle,
} from '../types';
import {
  buildAgreementFromBooking,
  calculateBookingPrice,
  formatDateTimePHT,
  formatDestinationLabel,
  formatDuration,
  formatPHP,
  formatVehicleTypeLabel,
  generateBookingReference,
  getManilaNowInput,
  getUnavailableOverlap,
  hasBookingOverlap,
  hasMaintenanceOverlap,
  tokenizeAgreementParagraph,
} from '../utils';
import { VehicleThumb } from './VehicleThumb';

interface CustomerReservationModalProps {
  vehicle: Vehicle;
  start: string;
  end: string;
  initialDestination: DestinationMode;
  serviceFees: ServiceFees;
  paymentQr: PaymentQrConfig;
  existingBookings?: Booking[];
  lastBookingSeqByYear?: Record<string, number>;
  onSubmitBooking: (booking: Booking) => Promise<void> | void;
  onClose: () => void;
}

const STEPS = [
  { label: 'Rental', title: 'Rental options', description: 'Choose how you want to use the vehicle.' },
  { label: 'Details', title: 'Customer details', description: 'Enter the renter’s contact information.' },
  { label: 'Documents', title: 'Required documents', description: 'Upload identification and billing proof.' },
  { label: 'Payment', title: 'Reservation payment', description: 'Attach proof of the ₱500 reservation fee.' },
  { label: 'Review', title: 'Review and confirm', description: 'Check your booking details before submitting.' },
];

export function CustomerReservationModal({
  vehicle,
  start,
  end,
  initialDestination,
  serviceFees,
  paymentQr,
  existingBookings = [],
  lastBookingSeqByYear,
  onSubmitBooking,
  onClose,
}: CustomerReservationModalProps) {
  const [step, setStep] = useState(0);
  const [drive, setDrive] = useState<DriveMode>('self');
  const [handoff, setHandoff] = useState<HandoffMode>('pickup');
  const [destination, setDestination] = useState<DestinationMode>(initialDestination);
  const [alternateDriver, setAlternateDriver] = useState(false);
  const [pinLabel, setPinLabel] = useState('');

  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [validIdNumber, setValidIdNumber] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [altDriverName, setAltDriverName] = useState('');
  const [altDriverLicense, setAltDriverLicense] = useState('');
  const [notes, setNotes] = useState('');

  const [idFileName, setIdFileName] = useState('');
  const [licenseFileName, setLicenseFileName] = useState('');
  const [billingFileName, setBillingFileName] = useState('');
  const [paymentFileName, setPaymentFileName] = useState('');

  const [agreedTerms, setAgreedTerms] = useState(false);
  const [showFullAgreement, setShowFullAgreement] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState<Booking | null>(null);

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

  const pricing = useMemo(
    () => calculateBookingPrice(vehicle, start, end, options, serviceFees),
    [vehicle, start, end, options, serviceFees]
  );

  const handleNext = () => {
    setError('');
    if (step === 0) {
      if ((drive === 'driver' || handoff === 'delivery') && !pinLabel.trim()) {
        setError('Please enter your pickup or delivery landmark / address.');
        return;
      }
    }
    if (step === 1) {
      if (!customer.trim()) {
        setError('Enter your full name.');
        return;
      }
      if (!phone.trim() || phone.replace(/\D/g, '').length < 7) {
        setError('Enter a valid mobile number so RJEY can contact you.');
        return;
      }
      if (!address.trim()) {
        setError('Enter your home address.');
        return;
      }
      if (drive === 'self' && alternateDriver && !altDriverName.trim()) {
        setError('Enter the designated alternate driver’s name.');
        return;
      }
    }
    if (step === 2) {
      if (!idFileName && !validIdNumber.trim()) {
        setError('Upload a valid ID image or enter your ID / license details.');
        return;
      }
    }
    if (step === 3) {
      if (!paymentFileName) {
        setError('Attach your ₱500 reservation payment screenshot before continuing.');
        return;
      }
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleConfirm = async () => {
    setError('');
    if (!agreedTerms) {
      setError('Please confirm that you have read and agree to the Vehicle Use Agreement.');
      return;
    }
    if (submitting) return;
    if (
      hasMaintenanceOverlap(vehicle, start, end) ||
      getUnavailableOverlap(vehicle, start, end) ||
      hasBookingOverlap(existingBookings, vehicle.id, start, end)
    ) {
      setError(
        'This vehicle is no longer available for the selected schedule. Please close and choose another date or car.'
      );
      return;
    }

    const reference = generateBookingReference(
      start,
      existingBookings,
      lastBookingSeqByYear
    );
    const docSummary = [
      idFileName ? `ID: ${idFileName}` : '',
      licenseFileName ? `License: ${licenseFileName}` : '',
      billingFileName ? `Billing: ${billingFileName}` : '',
      validIdNumber ? `ID #: ${validIdNumber}` : '',
      licenseNumber ? `License #: ${licenseNumber}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const newBooking: Booking = {
      id: `bk-${Date.now()}`,
      reference,
      vehicleId: vehicle.id,
      customer: customer.trim(),
      phone: phone.trim(),
      address: address.trim(),
      start,
      end,
      status: 'Reserved',
      options,
      baseRate: pricing.baseRate,
      driverFee: pricing.driverFee,
      deliveryFee: pricing.deliveryFee,
      northLuzonFee: pricing.northLuzonFee,
      total: pricing.total,
      paid: RESERVATION_FEE_AMOUNT,
      verification: 'Pending',
      reservationFeePaid: true,
      receiptName: paymentFileName,
      notes: [
        'Online reservation submitted by customer.',
        docSummary,
        notes.trim(),
      ]
        .filter(Boolean)
        .join('\n'),
      createdAt: getManilaNowInput(),
    };

    const agreement = buildAgreementFromBooking(newBooking, vehicle);
    agreement.details.user.validId = validIdNumber.trim();
    agreement.details.user.license = licenseNumber.trim();
    if (drive === 'self' && alternateDriver) {
      agreement.details.driver.name = altDriverName.trim();
      agreement.details.driver.license = altDriverLicense.trim();
    }
    newBooking.agreement = agreement;

    try {
      setSubmitting(true);
      await onSubmitBooking(newBooking);
      setSubmittedBooking(newBooking);
    } catch {
      setError(
        'Could not submit your reservation right now. Please try again or call RJEY directly.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101827]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reserve-modal-title"
    >
      <div className="max-h-[calc(100dvh-24px)] w-full max-w-[720px] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#e9e1da] bg-white px-6 py-4">
          <div>
            <h2
              id="reserve-modal-title"
              className="text-[21px] font-bold tracking-[-0.02em] text-[#242121]"
            >
              {submittedBooking ? 'Reservation submitted' : 'Reserve your car'}
            </h2>
            <p className="mt-0.5 text-xs text-[#68615c]">
              {submittedBooking
                ? `Reference ${submittedBooking.reference} · Pending verification`
                : `${vehicle.name} · ${formatDuration(start, end)} (${pricing.billingLabel})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reservation dialog"
            className="grid h-9 w-9 place-items-center rounded-lg text-[#606979] hover:bg-[#f0f1f5] hover:text-[#242121]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {submittedBooking ? (
          <div className="space-y-5 p-6 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#dff6e9] text-[#076347]">
              <CheckCircle2 size={30} aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[#242121]">
                Thank you, {submittedBooking.customer}!
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#68615c]">
                Your booking request has been saved and sent to the{' '}
                <strong>RJEY Car Rental Services</strong> owner workspace for receipt and
                document verification.
              </p>
            </div>

            <div className="mx-auto max-w-md space-y-2 rounded-xl border border-[#e8e0d9] bg-[#faf7f4] p-4 text-left text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Reference</span>
                <strong className="font-mono-tabular text-[#c3430c]">
                  {submittedBooking.reference}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Vehicle</span>
                <strong className="text-[#242121]">{vehicle.name}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Pickup (PHT)</span>
                <span className="tabular-nums text-[#242121]">
                  {formatDateTimePHT(submittedBooking.start)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Return (PHT)</span>
                <span className="tabular-nums text-[#242121]">
                  {formatDateTimePHT(submittedBooking.end)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#e8e0d9] pt-2">
                <span className="text-[#68615c]">Rental total</span>
                <strong className="tabular-nums text-[#242121]">
                  {formatPHP(submittedBooking.total)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Reservation fee (pending review)</span>
                <strong className="tabular-nums text-[#078461]">
                  {formatPHP(RESERVATION_FEE_AMOUNT)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#68615c]">Remaining balance upon pickup</span>
                <strong className="tabular-nums text-[#b75b13]">
                  {formatPHP(Math.max(0, submittedBooking.total - RESERVATION_FEE_AMOUNT))}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <a
                href={`tel:${BUSINESS_PROFILE.tel}`}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#d9d1cb] bg-white px-4 text-sm font-semibold text-[#242121] hover:bg-[#faf6f2]"
              >
                <Phone size={15} aria-hidden="true" />
                Call {BUSINESS_PROFILE.phone}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-lg bg-[#c3430c] px-5 text-sm font-semibold text-white hover:bg-[#a93411]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 p-5 sm:p-6">
            {/* Step Progress */}
            <div className="rounded-xl border border-[#e5dfda] bg-white p-3.5">
              <div className="mb-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#615750]">
                  Step {step + 1} of {STEPS.length}
                </span>
                <strong className="font-bold text-[#a13b14]">{STEPS[step].title}</strong>
              </div>
              <ol className="flex items-start gap-1">
                {STEPS.map((s, idx) => {
                  const done = idx < step;
                  const current = idx === step;
                  return (
                    <li
                      key={s.label}
                      className="relative flex flex-1 flex-col items-center gap-1 text-center"
                    >
                      {idx < STEPS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-[14px] left-[calc(50%+15px)] right-[calc(15px-50%)] h-[2px] ${
                            done ? 'bg-[#c3430c]' : 'bg-[#e7dfd9]'
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${
                          current
                            ? 'border-[#c3430c] bg-[#c3430c] text-white ring-4 ring-[#f8dfcc]'
                            : done
                            ? 'border-[#eac5ad] bg-[#fff0e6] text-[#ba3d0e]'
                            : 'border-[#ddd5cf] bg-[#f6f3f0] text-[#737373]'
                        }`}
                      >
                        {done ? <Check size={13} aria-hidden="true" /> : idx + 1}
                      </span>
                      <span
                        className={`whitespace-nowrap text-[11px] ${
                          current ? 'font-bold text-[#a13b14]' : 'text-[#737373]'
                        }`}
                      >
                        {s.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Trip Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e3d9d0] bg-[#faf7f4] p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <VehicleThumb vehicle={vehicle} className="h-[46px] w-[62px]" />
                <div className="min-w-0">
                  <strong className="block truncate text-sm font-bold text-[#242121]">
                    {vehicle.name}
                  </strong>
                  <span className="tabular-nums block text-xs text-[#665d56]">
                    {formatDateTimePHT(start)} — {formatDateTimePHT(end)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <small className="block text-[11px] text-[#665d56]">Rental total</small>
                <strong className="tabular-nums text-lg font-extrabold text-[#a43d13]">
                  {formatPHP(pricing.total)}
                </strong>
              </div>
            </div>

            {/* Step Content */}
            <div className="space-y-4 pt-1">
              <div>
                <h3 className="text-lg font-bold tracking-[-0.02em] text-[#242121]">
                  {STEPS[step].title}
                </h3>
                <p className="text-sm text-[#68615c]">{STEPS[step].description}</p>
              </div>

              {step === 0 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#344054]">
                      Driving option
                      <select
                        value={drive}
                        onChange={(e) => setDrive(e.target.value as DriveMode)}
                        className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                      >
                        <option value="self">Self-drive</option>
                        <option value="driver">
                          With driver (+{formatPHP(serviceFees.driver)}/day)
                        </option>
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-[#344054]">
                      Trip destination
                      <select
                        value={destination}
                        onChange={(e) => setDestination(e.target.value as DestinationMode)}
                        className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                      >
                        <option value="standard">South Luzon</option>
                        <option value="bicol">Bicol Region</option>
                        <option value="north">North Luzon</option>
                      </select>
                    </label>
                  </div>

                  {drive === 'self' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-[#344054]">
                        Vehicle handover
                        <select
                          value={handoff}
                          onChange={(e) => setHandoff(e.target.value as HandoffMode)}
                          className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                        >
                          <option value="pickup">Garage pickup — Free (Mayao Crossing)</option>
                          <option value="delivery">
                            Delivery to my location (+{formatPHP(serviceFees.delivery)})
                          </option>
                        </select>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2.5 self-end rounded-lg border border-[#e5dfda] bg-[#faf7f4] p-3 text-xs">
                        <input
                          type="checkbox"
                          checked={alternateDriver}
                          onChange={(e) => setAlternateDriver(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-[#c3430c]"
                        />
                        <span>
                          <strong className="block text-[#242121]">
                            Add alternate driver
                          </strong>
                          <span className="text-[#68615c]">Include a second licensed driver.</span>
                        </span>
                      </label>
                    </div>
                  )}

                  {(drive === 'driver' || handoff === 'delivery') && (
                    <label className="block text-xs font-semibold text-[#344054]">
                      Pickup or delivery landmark / address
                      <input
                        type="text"
                        value={pinLabel}
                        onChange={(e) => setPinLabel(e.target.value)}
                        placeholder="e.g. SM City Lucena main entrance, Tayabas Plaza"
                        className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                      />
                    </label>
                  )}

                  <div className="space-y-1.5 rounded-xl border border-[#e8e0d9] bg-[#faf7f4] p-4 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#68615c]">
                        Base rental ({pricing.billingLabel})
                      </span>
                      <strong className="tabular-nums text-[#242121]">
                        {formatPHP(pricing.baseRate)}
                      </strong>
                    </div>
                    {pricing.driverFee > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#68615c]">Driver fee</span>
                        <strong className="tabular-nums">{formatPHP(pricing.driverFee)}</strong>
                      </div>
                    )}
                    {pricing.deliveryFee > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#68615c]">Delivery fee</span>
                        <strong className="tabular-nums">{formatPHP(pricing.deliveryFee)}</strong>
                      </div>
                    )}
                    {pricing.northLuzonFee > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#68615c]">North Luzon surcharge</span>
                        <strong className="tabular-nums">
                          {formatPHP(pricing.northLuzonFee)}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#344054]">
                    Full name
                    <input
                      type="text"
                      value={customer}
                      onChange={(e) => setCustomer(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#344054]">
                    Mobile number
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09XX XXX XXXX"
                      className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#344054] sm:col-span-2">
                    Complete home address
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street, Barangay, City, Province"
                      className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#344054]">
                    Valid ID type & number
                    <input
                      type="text"
                      value={validIdNumber}
                      onChange={(e) => setValidIdNumber(e.target.value)}
                      placeholder="e.g. PhilSys / Passport"
                      className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#344054]">
                    Driver’s license no. (self-drive)
                    <input
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="Optional for with-driver"
                      className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                    />
                  </label>
                  {drive === 'self' && alternateDriver && (
                    <>
                      <label className="block text-xs font-semibold text-[#344054]">
                        Alternate driver name
                        <input
                          type="text"
                          value={altDriverName}
                          onChange={(e) => setAltDriverName(e.target.value)}
                          placeholder="Full name"
                          className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-[#344054]">
                        Alternate driver license no.
                        <input
                          type="text"
                          value={altDriverLicense}
                          onChange={(e) => setAltDriverLicense(e.target.value)}
                          placeholder="License number"
                          className="mt-1.5 min-h-[43px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                        />
                      </label>
                    </>
                  )}
                  <label className="block text-xs font-semibold text-[#344054] sm:col-span-2">
                    Trip notes / itinerary (optional)
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Airport flight number, destination, or special requests…"
                      className="mt-1.5 w-full rounded-lg border border-[#d8dbe0] bg-white px-3 py-2 text-sm font-normal text-[#242121]"
                    />
                  </label>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-[#68615c]">
                    Upload clear photos of your valid ID, driver’s license (for self-drive),
                    and proof of billing matching your name and address.
                  </p>
                  {[
                    {
                      label: 'Valid government ID',
                      value: idFileName,
                      onChange: (name: string) => setIdFileName(name),
                    },
                    {
                      label: 'Driver’s license',
                      value: licenseFileName,
                      onChange: (name: string) => setLicenseFileName(name),
                    },
                    {
                      label: 'Proof of billing (Meralco, water, bank)',
                      value: billingFileName,
                      onChange: (name: string) => setBillingFileName(name),
                    },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[#d5cbc2] bg-[#faf8f5] px-4 py-3 text-sm transition hover:border-[#c3430c]"
                    >
                      <div className="min-w-0">
                        <strong className="block text-sm font-semibold text-[#242121]">
                          {item.label}
                        </strong>
                        <span className="mt-0.5 block truncate text-xs text-[#68615c]">
                          {item.value || 'Choose JPG, PNG, or WebP file'}
                        </span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#d9d1cb] bg-white px-3 py-1.5 text-xs font-semibold text-[#c3430c]">
                        <Upload size={13} aria-hidden="true" />
                        {item.value ? 'Change' : 'Upload'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => item.onChange(e.target.files?.[0]?.name || '')}
                        className="hidden"
                      />
                    </label>
                  ))}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="rounded-[9px] border border-[#e8c4a4] bg-[#fff6ed] px-4 py-3 text-[13px] leading-relaxed text-[#743a18]">
                    <strong className="mb-1 block">Reservation fee policy</strong>
                    <ul className="list-disc space-y-1 pl-5">
                      <li>
                        The ₱{RESERVATION_FEE_AMOUNT} reservation fee is deducted from the
                        total rental cost after verification.
                      </li>
                      <li>
                        The reservation fee is{' '}
                        <strong className="text-[#a32720]">NOT refundable</strong> if the
                        booking is cancelled.
                      </li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#e8e0d9] bg-[#faf8f5] p-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
                    <div className="mx-auto grid h-[160px] w-[160px] place-items-center overflow-hidden rounded-xl border border-[#e0d8d1] bg-white p-2 text-center">
                      {paymentQr.imageDataUrl ? (
                        <img
                          src={paymentQr.imageDataUrl}
                          alt="RJEY GCash / Maya / QR Ph payment code"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="space-y-1 px-2 text-xs text-[#68615c]">
                          <strong className="block text-[#242121]">GCash / Maya / QR Ph</strong>
                          <span className="block">Send ₱{RESERVATION_FEE_AMOUNT} to</span>
                          <span className="font-mono-tabular block font-bold text-[#c3430c]">
                            {BUSINESS_PROFILE.phone}
                          </span>
                          <span className="block text-[10px]">
                            (Upload a QR image in Owner Settings)
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      <strong className="block text-sm font-bold text-[#242121]">
                        Pay ₱{RESERVATION_FEE_AMOUNT} reservation fee
                      </strong>
                      <p className="text-xs leading-relaxed text-[#68615c]">
                        Scan the payment QR or send to <strong>{BUSINESS_PROFILE.phone}</strong>,
                        then upload your transaction screenshot below.
                      </p>
                      <label className="block text-xs font-semibold text-[#344054]">
                        Payment proof screenshot
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) =>
                            setPaymentFileName(e.target.files?.[0]?.name || '')
                          }
                          className="mt-1.5 block w-full rounded-lg border border-[#d8dbe0] bg-white p-2 text-xs font-normal"
                        />
                      </label>
                      {paymentFileName && (
                        <p className="text-xs font-semibold text-[#078461]">
                          Attached: {paymentFileName}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <div className="space-y-2 rounded-xl border border-[#e8e0d9] bg-[#faf7f4] p-4 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#68615c]">Vehicle</span>
                      <strong className="text-[#242121]">
                        {vehicle.name} ({formatVehicleTypeLabel(vehicle.type, vehicle.seats)})
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#68615c]">Renter</span>
                      <strong className="text-[#242121]">
                        {customer} · {phone}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#68615c]">Service</span>
                      <span className="text-[#242121]">
                        {drive === 'driver'
                          ? 'With driver'
                          : handoff === 'delivery'
                          ? 'Self-drive · Delivery'
                          : 'Self-drive · Pickup'}
                        {' · '}
                        {formatDestinationLabel(destination)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#68615c]">Payment screenshot</span>
                      <span className="truncate text-[#078461]">
                        {paymentFileName || 'Not attached'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 border-t border-[#e8e0d9] pt-2">
                      <span className="font-semibold text-[#242121]">Total rental</span>
                      <strong className="tabular-nums text-base text-[#a43d13]">
                        {formatPHP(pricing.total)}
                      </strong>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#e8e0d9] bg-white">
                    <button
                      type="button"
                      onClick={() => setShowFullAgreement((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-[#a13b14]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={14} aria-hidden="true" />
                        {showFullAgreement
                          ? 'Hide Vehicle Use Agreement terms'
                          : 'Read Vehicle Use Agreement terms (Sections 3–10)'}
                      </span>
                      <span>{showFullAgreement ? '−' : '+'}</span>
                    </button>
                    {showFullAgreement && (
                      <div className="max-h-[210px] space-y-2.5 overflow-y-auto border-t border-[#e8e0d9] p-4 font-serif text-xs leading-relaxed text-[#242121]">
                        {DEFAULT_AGREEMENT_TERMS.map((term) => (
                          <div key={term.number}>
                            <strong className="block font-bold">
                              {term.number}. {term.title}
                            </strong>
                            {term.paragraphs.map((p, i) => (
                              <p key={i} className="mt-0.5">
                                {tokenizeAgreementParagraph(p).map((seg, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className={`${seg.red ? 'text-[#a32720]' : ''} ${
                                      seg.bold ? 'font-bold' : ''
                                    }`}
                                  >
                                    {seg.text}
                                  </span>
                                ))}
                              </p>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-[#fff8f3] p-3 text-xs leading-relaxed text-[#3a281d]">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#c3430c]"
                    />
                    <span>
                      I acknowledge that I have read and agree to the{' '}
                      <strong>RJEY Vehicle Use Agreement</strong> and understand the ₱500
                      reservation fee is non-refundable if cancelled.
                    </span>
                  </label>
                </div>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-[#fff0f2] px-3 py-2.5 text-sm text-[#b42336]"
              >
                <AlertCircle size={16} aria-hidden="true" />
                {error}
              </p>
            )}

            {/* Wizard Actions */}
            <div className="flex items-center justify-between gap-3 border-t border-[#e5dfda] pt-4">
              <button
                type="button"
                onClick={step === 0 ? onClose : () => { setError(''); setStep((s) => s - 1); }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[9px] border border-[#d9d1cb] bg-white px-4 text-sm font-bold text-[#4e433b] hover:bg-[#faf5f1]"
              >
                <ArrowLeft size={15} aria-hidden="true" />
                {step === 0 ? 'Cancel' : 'Back'}
              </button>

              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[44px] min-w-[140px] items-center justify-center gap-1.5 rounded-[9px] bg-[#c3430c] px-5 text-sm font-bold text-white hover:bg-[#a7370c]"
                >
                  Continue
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={submitting}
                  className="inline-flex min-h-[44px] min-w-[170px] items-center justify-center gap-1.5 rounded-[9px] bg-[#c3430c] px-5 text-sm font-bold text-white hover:bg-[#a7370c] disabled:opacity-60"
                >
                  {submitting ? 'Submitting…' : 'Submit reservation'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
