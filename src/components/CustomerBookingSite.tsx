import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CarFront,
  Check,
  Clock,
  ExternalLink,
  Home,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Plane,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BUSINESS_DIRECTIONS_URL,
  BUSINESS_MAP_EMBED_URL,
  BUSINESS_MAPS_URL,
  BUSINESS_PROFILE,
  HERO_BANNER_FONTS,
  HERO_BANNER_PRESETS,
  RESERVATION_FEE_AMOUNT,
  SAMPLE_IMAGE_PATHS,
  normalizeHeroBanner,
} from '../constants';
import type {
  Booking,
  DestinationMode,
  HeroBannerConfig,
  HeroBannerSize,
  PaymentQrConfig,
  ServiceFees,
  Vehicle,
} from '../types';
import {
  addDaysToDateStr,
  calculateBookingPrice,
  formatDateTimePHT,
  formatDuration,
  formatPHP,
  formatVehicleTypeLabel,
  getManilaNowInput,
  getManilaTodayDate,
  getNorthBicolRate,
  getUnavailableOverlap,
  hasBookingOverlap,
  hasMaintenanceOverlap,
  isFullDayOnlyDestination,
} from '../utils';
import { CustomerReservationModal } from './CustomerReservationModal';

interface CustomerBookingSiteProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  serviceFees: ServiceFees;
  paymentQr: PaymentQrConfig;
  heroBanner?: HeroBannerConfig;
  onlineBookingEnabled: boolean;
  lastBookingSeqByYear?: Record<string, number>;
  loading?: boolean;
  onSubmitBooking: (booking: Booking) => Promise<void> | void;
  onOpenOwnerPortal: () => void;
}

const HERO_HEADLINE_SIZE_CLASSES: Record<HeroBannerSize, string> = {
  compact: 'text-[clamp(2rem,4vw,3.15rem)]',
  standard: 'text-[clamp(2.35rem,4.7vw,3.85rem)]',
  large: 'text-[clamp(2.65rem,5.4vw,4.55rem)]',
};

export function CustomerBookingSite({
  vehicles,
  bookings,
  serviceFees,
  paymentQr,
  heroBanner,
  onlineBookingEnabled,
  lastBookingSeqByYear,
  loading = false,
  onSubmitBooking,
  onOpenOwnerPortal,
}: CustomerBookingSiteProps) {
  const banner = normalizeHeroBanner(heroBanner);
  const bannerFont = HERO_BANNER_FONTS[banner.font] || HERO_BANNER_FONTS.jakarta;
  const bannerSrc =
    banner.presetImage === 'custom' && banner.customImageDataUrl
      ? banner.customImageDataUrl
      : banner.presetImage === 'coastal'
      ? HERO_BANNER_PRESETS.coastal.src
      : HERO_BANNER_PRESETS.showroom.src;
  const bannerAlt =
    banner.presetImage === 'coastal'
      ? HERO_BANNER_PRESETS.coastal.alt
      : banner.presetImage === 'showroom'
      ? HERO_BANNER_PRESETS.showroom.alt
      : 'RJEY Car Rental Services featured banner';
  const bannerOverlayAlpha = Math.max(0, Math.min(85, banner.overlayOpacity)) / 100;
  const isBannerCentered = banner.align === 'center';
  const isBannerTop = banner.layout === 'top';
  const today = getManilaTodayDate();
  const minNow = getManilaNowInput();
  const defaultPickup = `${addDaysToDateStr(today, 1)}T09:00`;
  const defaultReturn = `${addDaysToDateStr(today, 2)}T09:00`;

  const [pickup, setPickup] = useState(defaultPickup);
  const [dropoff, setDropoff] = useState(defaultReturn);
  const [destination, setDestination] = useState<DestinationMode>('standard');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [hasSearched, setHasSearched] = useState(true);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);
  const [scheduleHighlighted, setScheduleHighlighted] = useState(false);
  const pickupInputRef = useRef<HTMLInputElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const focusSchedule = () => {
    document.getElementById('schedule')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    setScheduleHighlighted(true);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setScheduleHighlighted(false);
    }, 2400);
    window.setTimeout(() => {
      pickupInputRef.current?.focus({ preventScroll: true });
    }, 380);
  };

  const publicVehicles = useMemo(
    () => vehicles.filter((v) => !v.draft && v.onlineBooking),
    [vehicles]
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(publicVehicles.map((v) => v.type)))],
    [publicVehicles]
  );

  const scheduleValid = Boolean(pickup && dropoff && dropoff > pickup);

  const filteredVehicles = useMemo(
    () =>
      publicVehicles.filter(
        (v) => categoryFilter === 'All' || v.type === categoryFilter
      ),
    [publicVehicles, categoryFilter]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setHasSearched(true);
    document.getElementById('available')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#f8f5f1] text-[#242121]">
      {/* Site Header */}
      <header className="sticky top-0 z-30 border-b border-[#e8e0d9] bg-white">
        <div className="mx-auto flex h-[76px] w-[min(1200px,calc(100%-32px))] items-center justify-between gap-4 sm:w-[min(1200px,calc(100%-64px))]">
          <button
            type="button"
            onClick={() =>
              document.getElementById('top')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="flex shrink-0 items-center gap-2.5 text-left leading-none"
            aria-label="RJEY Car Rental Services home"
          >
            <div className="h-[52px] w-[52px] shrink-0 overflow-hidden rounded-full">
              <img
                src="/rjey-logo.svg"
                alt="RJEY Car Rental Services logo"
                width={52}
                height={52}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <span className="block text-[22px] font-black tracking-[-0.04em] text-[#242121]">
                R<span className="text-[#c3430c]">JEY</span>
              </span>
              <small className="mt-1 block text-[9.5px] font-extrabold tracking-[0.14em] text-[#68615c]">
                CAR RENTAL SERVICES
              </small>
            </div>
          </button>

          <nav
            className="flex items-center gap-4 sm:gap-6"
            aria-label="Customer navigation"
          >
            <button
              type="button"
              onClick={() =>
                document.getElementById('location')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hidden items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#465161] transition hover:text-[#c3430c] sm:inline-flex"
            >
              <MapPin size={15} aria-hidden="true" />
              Find us
            </button>
            <a
              href={`tel:${BUSINESS_PROFILE.tel}`}
              className="hidden items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#465161] transition hover:text-[#c3430c] md:inline-flex"
            >
              <Phone size={15} aria-hidden="true" />
              {BUSINESS_PROFILE.phone}
            </a>
            <button
              type="button"
              onClick={onOpenOwnerPortal}
              className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d8dbe0] bg-white px-3.5 text-sm font-semibold text-[#344054] transition hover:border-[#c3430c] hover:text-[#c3430c]"
            >
              <Lock size={15} aria-hidden="true" />
              <span>Admin Sign In</span>
            </button>
            <button
              type="button"
              onClick={focusSchedule}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white transition hover:bg-[#a93411]"
            >
              <CarFront size={16} aria-hidden="true" />
              Book a car
            </button>
          </nav>
        </div>
      </header>

      <main id="top">
        {/* Hero + Overlapping Schedule Search */}
        <section
          className="mx-auto w-[min(1200px,calc(100%-32px))] pt-6 sm:w-[min(1200px,calc(100%-64px))]"
          aria-labelledby="heroTitle"
        >
          <div
            className={`relative overflow-hidden rounded-[21px] bg-[#10151b] px-7 text-white sm:px-12 ${
              isBannerTop
                ? 'flex min-h-[430px] flex-col justify-start pt-9 pb-52 sm:min-h-[500px] sm:pt-11 sm:pb-64'
                : 'flex min-h-[380px] items-center pt-11 pb-24'
            } ${isBannerCentered ? 'text-center' : 'text-left'}`}
          >
            {!heroFailed && (
              <img
                src={bannerSrc}
                alt={bannerAlt}
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className={`absolute inset-0 h-full w-full object-cover ${
                  banner.presetImage === 'showroom'
                    ? 'object-bottom'
                    : 'object-center'
                }`}
              />
            )}
            <div
              className="absolute inset-0"
              aria-hidden="true"
              style={{
                background: isBannerTop
                  ? `linear-gradient(180deg, rgba(10,15,21,${Math.min(
                      0.92,
                      bannerOverlayAlpha + 0.32
                    )}) 0%, rgba(10,15,21,${bannerOverlayAlpha}) 44%, rgba(10,15,21,${Math.max(
                      0.1,
                      bannerOverlayAlpha * 0.4
                    )}) 100%)`
                  : `linear-gradient(90deg, rgba(10,15,21,${Math.min(
                      0.95,
                      bannerOverlayAlpha + 0.38
                    )}) 0%, rgba(10,15,21,${bannerOverlayAlpha}) 60%, rgba(10,15,21,0.12) 100%)`,
              }}
            />

            <div
              className={`relative z-10 w-full ${
                isBannerCentered ? 'mx-auto max-w-[760px]' : 'max-w-[580px]'
              }`}
              style={{ color: banner.textColor }}
            >
              <div
                className={`flex flex-wrap items-center gap-3 text-sm font-semibold ${
                  isBannerCentered ? 'justify-center' : 'justify-start'
                }`}
              >
                {banner.eyebrow && (
                  <span className="inline-flex items-center gap-1.5 opacity-95">
                    <MapPin size={15} aria-hidden="true" />
                    {banner.eyebrow}
                  </span>
                )}
                {banner.badgeText && (
                  <span
                    className="inline-flex items-center rounded border px-2.5 py-0.5 text-xs font-bold tracking-[0.02em]"
                    style={{
                      borderColor: banner.accentColor,
                      color: banner.accentColor,
                      backgroundColor: 'rgba(10,15,21,0.48)',
                    }}
                  >
                    {banner.badgeText}
                  </span>
                )}
              </div>

              <h1
                id="heroTitle"
                className={`mt-3.5 mb-3 font-extrabold leading-[1.03] tracking-[-0.035em] [text-wrap:balance] ${
                  HERO_HEADLINE_SIZE_CLASSES[banner.headlineSize]
                } ${bannerFont.uppercase ? 'uppercase tracking-[0.03em]' : ''}`}
                style={{ fontFamily: bannerFont.family }}
              >
                {banner.headlineLine1 && (
                  <>
                    {banner.headlineLine1}
                    <br />
                  </>
                )}
                {banner.headlineLine2}{' '}
                {banner.accentWord && (
                  <em className="not-italic" style={{ color: banner.accentColor }}>
                    {banner.accentWord}
                  </em>
                )}
              </h1>

              {banner.subtitle && (
                <p className="text-lg opacity-90">{banner.subtitle}</p>
              )}

              {(banner.featureText || banner.ctaText) && (
                <div
                  className={`mt-4 flex flex-wrap items-center gap-5 text-sm font-medium opacity-95 ${
                    isBannerCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  {banner.featureText && (
                    <span className="inline-flex items-center gap-1.5">
                      <Check
                        size={15}
                        style={{ color: banner.accentColor }}
                        aria-hidden="true"
                      />
                      {banner.featureText}
                    </span>
                  )}
                  {banner.ctaText && (
                    <a
                      href={`tel:${BUSINESS_PROFILE.tel}`}
                      className="inline-flex items-center gap-1.5 underline underline-offset-4 transition hover:opacity-80"
                    >
                      <Phone size={14} aria-hidden="true" />
                      {banner.ctaText}
                    </a>
                  )}
                </div>
              )}
            </div>

            {banner.showImageCaption && (
              <div className="absolute right-5 bottom-4 z-10 rounded bg-[#101820]/60 px-2.5 py-1 text-[11px] text-white/90">
                Illustrative vehicle image
              </div>
            )}
          </div>

          {/* Search Panel */}
          <form
            id="schedule"
            onSubmit={handleSearch}
            className={`relative z-20 mx-3 -mt-12 scroll-mt-24 overflow-hidden rounded-2xl border-2 bg-white p-5 transition-all duration-300 sm:mx-7 sm:p-6 ${
              scheduleHighlighted
                ? 'border-[#c3430c] shadow-[0_22px_50px_rgba(195,67,12,0.20)] ring-4 ring-[#ff9b54]/45'
                : 'border-[#e5bfa5] shadow-[0_18px_42px_rgba(36,24,18,0.14)]'
            }`}
          >
            <div
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#c3430c] via-[#e2631f] to-[#ff9b54]"
              aria-hidden="true"
            />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1e4] text-[#c3430c]">
                  <CalendarDays size={20} aria-hidden="true" />
                </span>
                <div>
                  <strong className="block text-[18px] font-extrabold tracking-[-0.02em] text-[#242121]">
                    Set your rental schedule
                  </strong>
                  <span className="block text-xs font-medium text-[#68615c]">
                    Start here to see exact availability and live rates · Philippine time (UTC+8)
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#c3430c]">
                Step 1 of 2
              </span>
            </div>

            <div className="grid grid-cols-1 items-end gap-3.5 md:grid-cols-[1fr_1fr_1fr_auto]">
              <label className="block text-xs font-semibold text-[#364354]">
                Pickup date &amp; time
                <input
                  ref={pickupInputRef}
                  type="datetime-local"
                  step={60}
                  min={minNow}
                  required
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  className="tabular-nums mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121] focus:border-[#c3430c] focus:outline-none focus:ring-2 focus:ring-[#ff9b54]/35"
                />
              </label>
              <label className="block text-xs font-semibold text-[#364354]">
                Return date &amp; time
                <input
                  type="datetime-local"
                  step={60}
                  min={pickup || minNow}
                  required
                  value={dropoff}
                  onChange={(e) => setDropoff(e.target.value)}
                  className="tabular-nums mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#364354]">
                Trip destination
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value as DestinationMode)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#d8dbe0] bg-white px-3 text-sm font-normal text-[#242121]"
                >
                  <option value="standard">South Luzon</option>
                  <option value="bicol">Bicol Region</option>
                  <option value="north">North Luzon</option>
                </select>
              </label>
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#c3430c] px-5 text-sm font-bold text-white transition hover:bg-[#a93411]"
              >
                <Search size={16} aria-hidden="true" />
                Check availability
              </button>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs text-[#68615c]">
              <Clock size={14} aria-hidden="true" />
              <strong className="tabular-nums text-[#242121]">
                {scheduleValid ? formatDuration(pickup, dropoff) : '—'}
              </strong>{' '}
              rental duration
              <span aria-hidden="true">·</span>
              <span>
                {isFullDayOnlyDestination(destination)
                  ? `${destination === 'north' ? 'North Luzon' : 'Bicol Region'} uses 24h rate only (no 12h rate)`
                  : 'Full 24h periods + 12h rate for remaining time up to 12h'}
              </span>
            </div>
          </form>
        </section>

        {/* Fleet Results */}
        <section
          id="available"
          className="mx-auto w-[min(1200px,calc(100%-32px))] scroll-mt-24 pt-14 sm:w-[min(1200px,calc(100%-64px))]"
          aria-labelledby="carsHeading"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="carsHeading"
                className="text-[28px] font-extrabold tracking-[-0.03em] text-[#242121]"
              >
                Choose your car
              </h2>
              <p className="mt-1 text-sm text-[#68615c]">
                {onlineBookingEnabled
                  ? 'Live rates calculated from your pickup and return schedule.'
                  : 'Online reservations are currently paused by the owner.'}
              </p>
            </div>

            {categories.length > 2 && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#ede7e0] p-1">
                {categories.map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      categoryFilter === cat
                        ? 'bg-white text-[#242121] shadow-sm'
                        : 'text-[#68615c] hover:text-[#242121]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!onlineBookingEnabled && (
            <div className="mb-5 rounded-xl border border-[#e8c4a4] bg-[#fff6ed] px-5 py-4 text-sm text-[#743a18]">
              Online bookings are temporarily paused. Please call{' '}
              <a href={`tel:${BUSINESS_PROFILE.tel}`} className="font-bold underline">
                {BUSINESS_PROFILE.phone}
              </a>{' '}
              to check vehicle availability directly.
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-[340px] animate-pulse rounded-2xl border border-[#e8e0d9] bg-white p-4"
                >
                  <div className="h-44 rounded-xl bg-[#f1ece6]" />
                  <div className="mt-4 h-5 w-2/3 rounded bg-[#f1ece6]" />
                  <div className="mt-2 h-4 w-1/2 rounded bg-[#f5f1ec]" />
                  <div className="mt-6 h-10 rounded-lg bg-[#f1ece6]" />
                </div>
              ))}
            </div>
          ) : !hasSearched || !scheduleValid ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e8e0d9] bg-white px-6 py-16 text-center">
              <CarFront size={28} className="mb-3 text-[#9aa4b3]" aria-hidden="true" />
              <h3 className="text-lg font-bold text-[#242121]">
                Find your available rental
              </h3>
              <p className="mt-1 text-sm text-[#68615c]">
                Set a valid pickup and return time above to search.
              </p>
            </div>
          ) : filteredVehicles.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e8e0d9] bg-white px-6 py-16 text-center">
              <CarFront size={28} className="mb-3 text-[#9aa4b3]" aria-hidden="true" />
              <h3 className="text-lg font-bold text-[#242121]">
                No cars listed for online booking
              </h3>
              <p className="mt-1 text-sm text-[#68615c]">
                Call {BUSINESS_PROFILE.phone} for upcoming availability.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredVehicles.map((vehicle) => {
                const isMaintenance = hasMaintenanceOverlap(vehicle, pickup, dropoff);
                const unavailableRange = getUnavailableOverlap(vehicle, pickup, dropoff);
                const conflict = hasBookingOverlap(bookings, vehicle.id, pickup, dropoff);
                const available = !isMaintenance && !unavailableRange && !conflict;
                const price = calculateBookingPrice(
                  vehicle,
                  pickup,
                  dropoff,
                  {
                    drive: 'self',
                    handoff: 'pickup',
                    alternateDriver: false,
                    destination,
                  },
                  serviceFees
                );
                const imgSrc =
                  vehicle.photoDataUrl ||
                  (vehicle.sampleImage ? SAMPLE_IMAGE_PATHS[vehicle.sampleImage]?.src : '');

                return (
                  <article
                    key={vehicle.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#e8e0d9] bg-white transition hover:border-[#d2c5b8]"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#efeae4]">
                      {imgSrc ? (
                        <img
                          src={imgSrc}
                          alt={vehicle.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-[#9aa4b3]">
                          <CarFront size={40} aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-medium text-[#68615c]">
                            {formatVehicleTypeLabel(vehicle.type, vehicle.seats)}
                          </div>
                          <h3 className="mt-0.5 text-lg font-bold tracking-[-0.02em] text-[#242121]">
                            {vehicle.name}
                          </h3>
                        </div>
                        <span
                          className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${
                            available
                              ? 'bg-[#dff6e9] text-[#076347]'
                              : unavailableRange && !isMaintenance && !conflict
                              ? 'bg-[#ffedd5] text-[#9a3412]'
                              : 'bg-[#fff0cb] text-[#875400]'
                          }`}
                        >
                          {available
                            ? 'Available'
                            : isMaintenance
                            ? 'Maintenance'
                            : unavailableRange
                            ? 'Unavailable'
                            : 'Booked'}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#68615c]">
                        <span className="inline-flex items-center gap-1">
                          <Users size={13} aria-hidden="true" />
                          {vehicle.seats || '5'} seats
                        </span>
                        {vehicle.color && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{vehicle.color}</span>
                          </>
                        )}
                      </div>

                      {isMaintenance && vehicle.maintenanceEnd && (
                        <div className="mt-2.5 rounded-lg border border-[#f2d38a] bg-[#fffaf0] px-2.5 py-1.5 text-[11px] font-medium text-[#875400]">
                          Under repair until {formatDateTimePHT(vehicle.maintenanceEnd)} —
                          available for later dates
                        </div>
                      )}

                      {!isMaintenance && unavailableRange && (
                        <div className="mt-2.5 rounded-lg border border-[#fdba74] bg-[#fff7ed] px-2.5 py-1.5 text-[11px] font-medium text-[#9a3412]">
                          Unavailable {formatDateTimePHT(unavailableRange.start)} –{' '}
                          {formatDateTimePHT(unavailableRange.end)} — choose other dates
                        </div>
                      )}

                      <div className="mt-auto pt-4">
                        <div className="flex items-end justify-between gap-2 border-t border-[#efeae4] pt-3.5">
                          <div>
                            <div className="text-[11px] text-[#68615c]">
                              {price.billingLabel}
                            </div>
                            <strong className="tabular-nums text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-[#242121]">
                              {formatPHP(price.total)}
                            </strong>
                            <div className="tabular-nums mt-0.5 text-[11px] text-[#68615c]">
                              {isFullDayOnlyDestination(destination) ? (
                                <>
                                  {formatPHP(getNorthBicolRate(vehicle))}/24h ·{' '}
                                  {destination === 'north' ? 'North Luzon' : 'Bicol'}
                                </>
                              ) : (
                                <>
                                  {formatPHP(vehicle.rate)}/24h
                                  {vehicle.rate12 > 0
                                    ? ` · ${formatPHP(vehicle.rate12)}/12h`
                                    : ''}
                                </>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!available || !onlineBookingEnabled}
                            onClick={() => setSelectedVehicle(vehicle)}
                            className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-lg bg-[#c3430c] px-4 text-sm font-bold text-white transition hover:bg-[#a93411] disabled:bg-[#d8cfc7]"
                          >
                            {available ? 'Reserve' : 'Unavailable'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Reassurance Strip */}
        <section className="mx-auto mt-14 w-[min(1200px,calc(100%-32px))] sm:w-[min(1200px,calc(100%-64px))]">
          <div className="grid grid-cols-1 gap-5 rounded-2xl border border-[#e8e0d9] bg-white p-6 md:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1e4] text-[#c3430c]">
                <ShieldCheck size={20} aria-hidden="true" />
              </div>
              <div>
                <strong className="block text-sm font-bold text-[#242121]">
                  Exact-time availability
                </strong>
                <p className="mt-1 text-xs leading-relaxed text-[#68615c]">
                  Reservations are checked again when you book.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1e4] text-[#c3430c]">
                <Lock size={20} aria-hidden="true" />
              </div>
              <div>
                <strong className="block text-sm font-bold text-[#242121]">
                  Private booking details
                </strong>
                <p className="mt-1 text-xs leading-relaxed text-[#68615c]">
                  Your contact details go only to RJEY Car Rental Services.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1e4] text-[#c3430c]">
                <Wallet size={20} aria-hidden="true" />
              </div>
              <div>
                <strong className="block text-sm font-bold text-[#242121]">
                  ₱{RESERVATION_FEE_AMOUNT} reservation fee
                </strong>
                <p className="mt-1 text-xs leading-relaxed text-[#68615c]">
                  Pay using the displayed QR and submit proof. The fee is deducted after
                  verification.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Why Choose RJEY & Location */}
        <section
          className="mx-auto mt-14 w-[min(1200px,calc(100%-32px))] space-y-8 sm:w-[min(1200px,calc(100%-64px))]"
          aria-labelledby="whyHeading"
        >
          <div className="grid grid-cols-1 gap-8 rounded-2xl border border-[#e8e0d9] bg-white p-6 sm:p-8 md:grid-cols-2">
            <div>
              <h2
                id="whyHeading"
                className="text-2xl font-extrabold tracking-[-0.03em] text-[#242121]"
              >
                Why choose RJEY?
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-[#364354]">
                {BUSINESS_PROFILE.benefits.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check size={16} className="shrink-0 text-[#078461]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#242121]">
                Perfect for
              </h2>
              <ul className="mt-4 grid grid-cols-1 gap-2.5 text-sm text-[#364354] sm:grid-cols-2">
                {[
                  { label: 'Business trips', Icon: Briefcase },
                  { label: 'Staycations', Icon: Home },
                  { label: 'Daily transportation', Icon: CarFront },
                  { label: 'Airport pickups', Icon: Plane },
                ].map(({ label, Icon }) => (
                  <li
                    key={label}
                    className="flex items-center gap-2.5 rounded-xl bg-[#faf7f4] px-3.5 py-3 font-medium"
                  >
                    <Icon size={16} className="shrink-0 text-[#c3430c]" aria-hidden="true" />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-[#68615c]">
                Select self-drive or with driver when you reserve. Delivery is also available.
              </p>
            </div>
          </div>

          {/* Location Card with Google Maps Embed */}
          <section
            id="location"
            className="grid scroll-mt-24 grid-cols-1 overflow-hidden rounded-2xl border border-[#e8e0d9] bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
            aria-labelledby="locationHeading"
          >
            <div className="flex flex-col justify-center p-7 sm:p-9">
              <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-[#fff1e4] text-[#c3430c]">
                <MapPin size={22} aria-hidden="true" />
              </span>
              <h2
                id="locationHeading"
                className="text-2xl font-extrabold tracking-[-0.03em] text-[#242121]"
              >
                Find us in Lucena City
              </h2>
              <strong className="mt-3 block text-base font-bold text-[#242121]">
                {BUSINESS_PROFILE.name}
              </strong>
              <address className="mt-1 not-italic text-sm leading-relaxed text-[#68615c]">
                {BUSINESS_PROFILE.address}
              </address>
              <a
                href={`tel:${BUSINESS_PROFILE.tel}`}
                className="mt-3 inline-flex w-fit items-center gap-2 text-sm font-bold text-[#c3430c] hover:underline"
              >
                <Phone size={15} aria-hidden="true" />
                {BUSINESS_PROFILE.phone}
              </a>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <a
                  href={BUSINESS_DIRECTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#c3430c] px-4 text-sm font-semibold text-white hover:bg-[#a93411]"
                >
                  <Navigation size={15} aria-hidden="true" />
                  Get directions
                </a>
                <a
                  href={BUSINESS_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#d8dbe0] bg-white px-4 text-sm font-semibold text-[#344054] hover:bg-[#f7f8fa]"
                >
                  View on Google Maps
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </div>
            </div>
            <iframe
              className="min-h-[320px] w-full border-0 lg:min-h-[380px]"
              title="RJEY Car Rental Services — Google Maps location"
              src={BUSINESS_MAP_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </section>
        </section>
      </main>

      {/* Footer */}
      <footer className="mx-auto mt-14 flex w-[min(1200px,calc(100%-32px))] flex-wrap items-center justify-between gap-4 border-t border-[#e8e0d9] py-8 text-xs text-[#68615c] sm:w-[min(1200px,calc(100%-64px))]">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 overflow-hidden rounded-full">
            <img
              src="/rjey-logo.svg"
              alt="R-JEY Car Rental Services logo"
              width={40}
              height={40}
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="block text-base font-black tracking-[-0.03em] text-[#242121]">
              R<span className="text-[#c3430c]">JEY</span>
            </span>
            <small className="block text-[9px] font-extrabold tracking-[0.14em] text-[#68615c]">
              CAR RENTAL SERVICES
            </small>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <span>
            Lucena City, Quezon ·{' '}
            <a
              href={`tel:${BUSINESS_PROFILE.tel}`}
              className="font-semibold text-[#242121] hover:underline"
            >
              {BUSINESS_PROFILE.phone}
            </a>
          </span>
          <button
            type="button"
            onClick={onOpenOwnerPortal}
            className="font-semibold text-[#c3430c] underline underline-offset-2 hover:text-[#a93411]"
          >
            Admin &amp; Partner Login
          </button>
        </div>
      </footer>

      {selectedVehicle && (
        <CustomerReservationModal
          vehicle={selectedVehicle}
          start={pickup}
          end={dropoff}
          initialDestination={destination}
          serviceFees={serviceFees}
          paymentQr={paymentQr}
          existingBookings={bookings}
          lastBookingSeqByYear={lastBookingSeqByYear}
          onSubmitBooking={onSubmitBooking}
          onClose={() => setSelectedVehicle(null)}
        />
      )}
    </div>
  );
}
