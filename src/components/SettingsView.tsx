import { useEffect, useState } from 'react';
import {
  CarFront,
  CloudUpload,
  Download,
  ExternalLink,
  MapPin,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BUSINESS_MAPS_URL,
  BUSINESS_PROFILE,
  NORTH_LUZON_SURCHARGE_PER_DAY,
  VEHICLE_CATEGORIES,
} from '../constants';
import type {
  AccessControlState,
  CategoryRatesMap,
  HeroBannerConfig,
  NavTab,
  PaymentQrConfig,
  ServiceFees,
  StaffAccount,
  SubconAccount,
  Vehicle,
} from '../types';
import { getNorthBicolRate } from '../utils';
import { BannerSettingsSection } from './BannerSettingsSection';
import { StatusBadge } from './StatusBadge';
import { UserPermissionsSection } from './UserPermissionsSection';

interface SettingsViewProps {
  vehicles: Vehicle[];
  categoryRates: CategoryRatesMap;
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  paymentQr: PaymentQrConfig;
  heroBanner: HeroBannerConfig;
  accessControl: AccessControlState;
  staffAccounts: StaffAccount[];
  subconAccounts: SubconAccount[];
  adminLoginHref: string;
  usingSampleData: boolean;
  onSaveCategoryRates: (rates: CategoryRatesMap) => void;
  onSaveServiceFees: (fees: ServiceFees) => void;
  onToggleOnlineBooking: () => void;
  onUpdatePaymentQr: (qr: PaymentQrConfig) => void;
  onSaveHeroBanner: (banner: HeroBannerConfig) => void;
  onUpdateAccessControl: (next: AccessControlState) => void;
  onSaveStaffAccount: (account: StaffAccount) => Promise<void>;
  onDeleteStaffAccount: (uid: string) => Promise<void>;
  onSaveSubconAccount: (account: SubconAccount) => Promise<void>;
  onDeleteSubconAccount: (uid: string) => Promise<void>;
  onRequestSwitchUser: (userId?: string) => void;
  onLoadSampleData: () => void;
  onClearWorkspace: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  localBackupSummary?: { vehicleCount: number; bookingCount: number } | null;
  onUploadLocalBackupToCloud?: () => Promise<void>;
  cloudBusy?: boolean;
  bookingSiteHref: string;
  onNavigate: (tab: NavTab) => void;
  onToast: (message: string) => void;
}

export function SettingsView({
  vehicles,
  categoryRates,
  serviceFees,
  onlineBookingEnabled,
  paymentQr,
  heroBanner,
  accessControl,
  staffAccounts,
  subconAccounts,
  adminLoginHref,
  usingSampleData,
  onSaveCategoryRates,
  onSaveServiceFees,
  onToggleOnlineBooking,
  onUpdatePaymentQr,
  onSaveHeroBanner,
  onUpdateAccessControl,
  onSaveStaffAccount,
  onDeleteStaffAccount,
  onSaveSubconAccount,
  onDeleteSubconAccount,
  onRequestSwitchUser,
  onLoadSampleData,
  onClearWorkspace,
  onExportBackup,
  onImportBackup,
  localBackupSummary,
  onUploadLocalBackupToCloud,
  cloudBusy = false,
  bookingSiteHref,
  onNavigate,
  onToast,
}: SettingsViewProps) {
  const buildRateDraft = () =>
    Object.fromEntries(
      VEHICLE_CATEGORIES.map((cat) => {
        const current = categoryRates[cat] || { rate12: 0, rate: 0 };
        return [
          cat,
          {
            rate12: String(current.rate12 ?? 0),
            rate: String(current.rate ?? 0),
            rateNorthBicol: String(getNorthBicolRate(current)),
          },
        ];
      })
    );

  const [rateDraft, setRateDraft] = useState<
    Record<string, { rate12: string; rate: string; rateNorthBicol: string }>
  >(buildRateDraft);
  const [rateError, setRateError] = useState('');
  const [driverDraft, setDriverDraft] = useState(String(serviceFees.driver));
  const [deliveryDraft, setDeliveryDraft] = useState(String(serviceFees.delivery));
  const [feeError, setFeeError] = useState('');
  const [qrError, setQrError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setRateDraft(buildRateDraft());
  }, [categoryRates]);

  useEffect(() => {
    setDriverDraft(String(serviceFees.driver));
  }, [serviceFees.driver]);

  useEffect(() => {
    setDeliveryDraft(String(serviceFees.delivery));
  }, [serviceFees.delivery]);

  const handleRatesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRateError('');
    const parsed: CategoryRatesMap = {};
    for (const cat of VEHICLE_CATEGORIES) {
      const r12 = Number(rateDraft[cat]?.rate12);
      const r24 = Number(rateDraft[cat]?.rate);
      const rNB = Number(rateDraft[cat]?.rateNorthBicol);
      if (
        !Number.isFinite(r12) ||
        !Number.isFinite(r24) ||
        !Number.isFinite(rNB) ||
        r12 < 0 ||
        r24 < 0 ||
        rNB < 0
      ) {
        setRateError('Enter valid non-negative peso amounts.');
        return;
      }
      if (r12 > r24) {
        setRateError(`${cat}: the 12-hour rate cannot exceed the 24-hour rate.`);
        return;
      }
      parsed[cat] = { rate12: r12, rate: r24, rateNorthBicol: rNB };
    }
    onSaveCategoryRates(parsed);
    onToast('Vehicle category rates saved.');
  };

  const handleFeesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeeError('');
    const driver = Number(driverDraft);
    const delivery = Number(deliveryDraft);
    if (!Number.isFinite(driver) || driver < 0 || driver > 500000) {
      setFeeError('Enter a valid non-negative default driver fee (up to ₱500,000).');
      return;
    }
    if (!Number.isFinite(delivery) || delivery < 0 || delivery > 500000) {
      setFeeError('Enter a valid non-negative delivery fee (up to ₱500,000).');
      return;
    }
    onSaveServiceFees({
      driver,
      delivery,
      northLuzon: NORTH_LUZON_SURCHARGE_PER_DAY,
    });
    onToast('Rental service fees saved.');
  };

  const handleQrUpload = (file: File | undefined) => {
    if (!file) return;
    setQrError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setQrError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 1024 * 1024) {
      setQrError('QR image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdatePaymentQr({
          configured: true,
          imageDataUrl: reader.result,
          updatedAt: new Date().toISOString(),
        });
        onToast('Payment QR image saved.');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#262321] sm:text-[32px]">
          Settings
        </h1>
        <p className="mt-1.5 text-[15px] text-[#667085]">
          User permissions, business profile, default category pricing, service fees, payment QR, and workspace data.
        </p>
      </div>

      {/* User Permissions */}
      <UserPermissionsSection
        vehicles={vehicles}
        accessControl={accessControl}
        staffAccounts={staffAccounts}
        subconAccounts={subconAccounts}
        adminLoginHref={adminLoginHref}
        onUpdateAccessControl={onUpdateAccessControl}
        onSaveStaffAccount={onSaveStaffAccount}
        onDeleteStaffAccount={onDeleteStaffAccount}
        onSaveSubconAccount={onSaveSubconAccount}
        onDeleteSubconAccount={onDeleteSubconAccount}
        onRequestSwitchUser={onRequestSwitchUser}
        onToast={onToast}
      />

      {/* Booking Site Banner */}
      <BannerSettingsSection
        banner={heroBanner}
        onSave={onSaveHeroBanner}
        onToast={onToast}
      />

      {/* Business Profile */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Business profile
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              Company details shown on the customer booking website.
            </p>
          </div>
          <CarFront size={24} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
        </div>

        <div className="bg-gradient-to-r from-[#241d19] to-[#3a2319] px-6 py-6 text-white">
          <strong className="block text-[22px] font-bold tracking-[-0.02em]">
            {BUSINESS_PROFILE.name}
          </strong>
          <p className="mt-1.5 text-sm text-[#ffd6b4]">{BUSINESS_PROFILE.tagline}</p>
        </div>

        <div className="divide-y divide-[#e9e1da]">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <strong className="block text-sm font-semibold text-[#262321]">
                Business address
              </strong>
              <small className="mt-1 block text-[13px] text-[#667085]">
                {BUSINESS_PROFILE.address}
              </small>
            </div>
            <a
              href={BUSINESS_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3.5 text-[13px] font-semibold text-[#344054] hover:bg-[#f7f8fa]"
            >
              <MapPin size={15} aria-hidden="true" />
              Google Maps
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
          <div className="px-5 py-4">
            <strong className="block text-sm font-semibold text-[#262321]">
              Contact number
            </strong>
            <small className="mt-1 block text-[13px]">
              <a
                href={`tel:${BUSINESS_PROFILE.tel}`}
                className="font-semibold text-[#c3430c] hover:underline"
              >
                {BUSINESS_PROFILE.phone}
              </a>
            </small>
          </div>
          <div className="px-5 py-4">
            <strong className="block text-sm font-semibold text-[#262321]">
              Rental services
            </strong>
            <small className="mt-1 block text-[13px] text-[#667085]">
              {BUSINESS_PROFILE.services}
            </small>
          </div>
          <div className="px-5 py-4">
            <strong className="block text-sm font-semibold text-[#262321]">
              Business highlights
            </strong>
            <small className="mt-1 block text-[13px] leading-relaxed text-[#667085]">
              {BUSINESS_PROFILE.benefits.join(' · ')}
            </small>
          </div>
          <div className="px-5 py-4">
            <strong className="block text-sm font-semibold text-[#262321]">
              Common trips
            </strong>
            <small className="mt-1 block text-[13px] text-[#667085]">
              {BUSINESS_PROFILE.uses.join(' · ')}
            </small>
          </div>
        </div>
      </section>

      {/* Category Rates */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Vehicle category rates
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Defaults populate new vehicles and when you change category. South Luzon supports 12h &amp; 24h rates. North Luzon and Bicol Region use their 24-hour rate only (default +₱700 above South Luzon, no 12-hour rate).
          </p>
        </div>
        <form onSubmit={handleRatesSubmit} className="space-y-4 px-5 pb-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#e9e1da] bg-[#f7f8fa] text-xs font-semibold text-[#687284]">
                  <th className="py-2.5 pl-3 pr-4">Category</th>
                  <th className="px-3 py-2.5">South Luzon 12h (₱)</th>
                  <th className="px-3 py-2.5">South Luzon 24h (₱)</th>
                  <th className="py-2.5 pl-3 pr-3">North Luzon / Bicol 24h (₱)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf0f3] text-sm">
                {VEHICLE_CATEGORIES.map((cat) => (
                  <tr key={cat}>
                    <th scope="row" className="py-2.5 pl-3 pr-4 font-semibold text-[#262321]">
                      {cat}
                    </th>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`${cat} South Luzon 12-hour price`}
                        type="number"
                        min={0}
                        max={1000000}
                        step="0.01"
                        value={rateDraft[cat]?.rate12 ?? '0'}
                        onChange={(e) =>
                          setRateDraft((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], rate12: e.target.value },
                          }))
                        }
                        className="tabular-nums min-h-[38px] w-full max-w-[160px] rounded-lg border border-[#dce1e7] bg-white px-3 text-sm text-[#262321]"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        aria-label={`${cat} South Luzon 24-hour price`}
                        type="number"
                        min={0}
                        max={1000000}
                        step="0.01"
                        value={rateDraft[cat]?.rate ?? '0'}
                        onChange={(e) =>
                          setRateDraft((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], rate: e.target.value },
                          }))
                        }
                        className="tabular-nums min-h-[38px] w-full max-w-[160px] rounded-lg border border-[#dce1e7] bg-white px-3 text-sm text-[#262321]"
                      />
                    </td>
                    <td className="py-2 pl-3 pr-3">
                      <input
                        aria-label={`${cat} North Luzon and Bicol 24-hour price`}
                        type="number"
                        min={0}
                        max={1000000}
                        step="0.01"
                        value={rateDraft[cat]?.rateNorthBicol ?? '0'}
                        onChange={(e) =>
                          setRateDraft((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], rateNorthBicol: e.target.value },
                          }))
                        }
                        className="tabular-nums min-h-[38px] w-full max-w-[160px] rounded-lg border border-[#e6b99f] bg-[#fffaf6] px-3 text-sm text-[#262321]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rateError && (
            <p role="alert" className="rounded-lg bg-[#fff0f2] px-3 py-2 text-sm text-[#b42336]">
              {rateError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#667085]">
              Use ₱0 if a category does not have a default rate yet.
            </p>
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
            >
              Save category rates
            </button>
          </div>
        </form>
      </section>

      {/* Service Fees */}
      <section className="rounded-[13px] border border-[#e9e1da] bg-white p-5">
        <div className="mb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Rental service fees
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Default driver fee applies per started 24-hour period for South Luzon, Bicol Region,
            and North Luzon trips (and can be overridden per booking). Delivery is charged once
            per booking. Existing bookings keep their original fees.
          </p>
        </div>
        <form onSubmit={handleFeesSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#344054]">
              With driver fee (₱ / day)
              <input
                type="number"
                min={0}
                max={500000}
                step="0.01"
                required
                value={driverDraft}
                onChange={(e) => setDriverDraft(e.target.value)}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm text-[#262321]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#344054]">
              Delivery fee (₱)
              <input
                type="number"
                min={0}
                max={500000}
                step="0.01"
                required
                value={deliveryDraft}
                onChange={(e) => setDeliveryDraft(e.target.value)}
                className="tabular-nums mt-1.5 min-h-[42px] w-full rounded-lg border border-[#d8dde5] bg-white px-3 text-sm text-[#262321]"
              />
            </label>
          </div>
          {feeError && (
            <p role="alert" className="rounded-lg bg-[#fff0f2] px-3 py-2 text-sm text-[#b42336]">
              {feeError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[42px] rounded-lg bg-[#c3430c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a93411]"
          >
            Save service fees
          </button>
        </form>
      </section>

      {/* Reservation Payment QR */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
              Reservation payment QR
            </h2>
            <p className="mt-1 text-[13px] text-[#667085]">
              ₱500 reservation fee · deducted after receipt is verified.
            </p>
          </div>
          <StatusBadge value={paymentQr.configured ? 'Configured' : 'Pending'} />
        </div>
        <div className="grid grid-cols-1 gap-6 border-t border-[#e9e1da] p-5 md:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#e6e9ef] bg-[#fafbfc] p-4 text-center">
            {paymentQr.imageDataUrl ? (
              <img
                src={paymentQr.imageDataUrl}
                alt="Payment QR preview"
                className="h-[164px] w-[164px] rounded-lg bg-white object-contain"
              />
            ) : (
              <div className="grid h-[164px] w-[164px] place-items-center rounded-lg border border-dashed border-[#c7cfd9] bg-white text-xs text-[#667085]">
                No QR uploaded
              </div>
            )}
            <small className="mt-2.5 text-xs text-[#667085]">
              {paymentQr.configured ? 'Current payment QR' : 'Upload GCash / Maya / QR Ph'}
            </small>
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-[#262321]">
              Upload your GCash, Maya or QR Ph image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleQrUpload(e.target.files?.[0])}
                className="mt-2 block w-full max-w-md rounded-lg border border-[#dbe0e8] bg-white p-2 text-xs text-[#344054]"
              />
            </label>
            <p className="text-xs leading-relaxed text-[#667085]">
              JPG, PNG, or WebP · maximum 1 MB. Use a QR you have verified belongs to your
              business. Stored locally in this browser.
            </p>
            {qrError && (
              <p role="alert" className="text-xs font-medium text-[#b42336]">
                {qrError}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {paymentQr.configured && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdatePaymentQr({ configured: false });
                    onToast('Payment QR removed.');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#f2c3cb] bg-white px-3 text-xs font-semibold text-[#d4253a] hover:bg-[#fff5f6]"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Remove QR
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs text-[#667085]">
                <Upload size={13} aria-hidden="true" /> Saves automatically on upload
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Bookings & GPS Integration */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Customer bookings & GPS
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Online reservation availability and tracker portal shortcuts.
          </p>
        </div>
        <div className="divide-y divide-[#e9e1da] border-t border-[#e9e1da]">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <strong className="block text-sm font-semibold text-[#262321]">
                Public booking website
              </strong>
              <small className="mt-0.5 block text-[13px] text-[#667085]">
                Preview and share the customer storefront. Submitted bookings appear in
                Bookings for payment and document verification.
              </small>
            </div>
            <a
              href={bookingSiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#c3430c] px-3.5 text-[13px] font-semibold text-white hover:bg-[#a93411]"
            >
              Open booking site
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <strong className="block text-sm font-semibold text-[#262321]">
                Accept online reservations
              </strong>
              <small className="mt-0.5 block text-[13px] text-[#667085]">
                {onlineBookingEnabled
                  ? 'Open · ready, listed vehicles are bookable'
                  : 'Paused · new online reservations are blocked'}
              </small>
            </div>
            <button
              type="button"
              onClick={onToggleOnlineBooking}
              className="min-h-[38px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3.5 text-[13px] font-semibold text-[#344054] hover:bg-[#f7f8fa]"
            >
              {onlineBookingEnabled ? 'Pause bookings' : 'Open bookings'}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <strong className="block text-sm font-semibold text-[#262321]">
                DAGPS tracking portal
              </strong>
              <small className="mt-0.5 block text-[13px] text-[#667085]">
                Access your existing DAGPS account directly; passwords are not stored here.
              </small>
            </div>
            <a
              href={BUSINESS_PROFILE.dagpsPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3.5 text-[13px] font-semibold text-[#344054] hover:bg-[#f7f8fa]"
            >
              Open portal
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <strong className="block text-sm font-semibold text-[#262321]">
                Traccar connection
              </strong>
              <small className="mt-0.5 block text-[13px] text-[#667085]">
                Configure the private GPS server and match tracker IDs.
              </small>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('GPS tracking')}
              className="min-h-[38px] whitespace-nowrap rounded-lg border border-[#d9dde5] bg-white px-3.5 text-[13px] font-semibold text-[#344054] hover:bg-[#f7f8fa]"
            >
              Tracker setup
            </button>
          </div>
        </div>
      </section>

      {/* Workspace Data */}
      <section className="overflow-hidden rounded-[13px] border border-[#e9e1da] bg-white">
        <div className="px-5 pt-5 pb-4">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#262321]">
            Cloud workspace &amp; backups
          </h2>
          <p className="mt-1 text-[13px] text-[#667085]">
            Records are synced live in your shared Firebase cloud database and reflected
            immediately on your published booking site.{' '}
            {usingSampleData ? 'Currently showing sample fleet records.' : 'Using live fleet data.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-[#e9e1da] px-5 py-4">
          <button
            type="button"
            disabled={cloudBusy}
            onClick={onExportBackup}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa] disabled:opacity-60"
          >
            <Download size={15} aria-hidden="true" />
            Export JSON backup
          </button>
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#c3430c] px-3.5 text-sm font-semibold text-white hover:bg-[#a93411]">
            <Upload size={15} aria-hidden="true" />
            <span>{cloudBusy ? 'Syncing…' : 'Import JSON backup to Cloud'}</span>
            <input
              type="file"
              accept=".json,application/json"
              disabled={cloudBusy}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  void onImportBackup(file);
                }
              }}
            />
          </label>
          {localBackupSummary && onUploadLocalBackupToCloud && (
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => void onUploadLocalBackupToCloud()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e8b89a] bg-[#fff5ec] px-3.5 text-sm font-semibold text-[#a3370c] hover:bg-[#ffead9] disabled:opacity-60"
            >
              <CloudUpload size={15} aria-hidden="true" />
              Upload this browser’s local data ({localBackupSummary.vehicleCount} cars,{' '}
              {localBackupSummary.bookingCount} bookings)
            </button>
          )}
          <button
            type="button"
            disabled={cloudBusy}
            onClick={onLoadSampleData}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d9dde5] bg-white px-3.5 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa] disabled:opacity-60"
          >
            <RotateCcw size={15} aria-hidden="true" />
            Load sample fleet
          </button>
          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => {
                  onClearWorkspace();
                  setConfirmClear(false);
                }}
                className="min-h-[40px] rounded-lg bg-[#d4253a] px-3.5 text-sm font-semibold text-white hover:bg-[#b51f37] disabled:opacity-60"
              >
                Confirm clear all
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] rounded-lg border border-[#d9dde5] bg-white px-3 text-sm font-semibold text-[#344054]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#f2c3cb] bg-white px-3.5 text-sm font-semibold text-[#d4253a] hover:bg-[#fff5f6] disabled:opacity-60"
            >
              <Trash2 size={15} aria-hidden="true" />
              Clear all records
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
