export type NavTab =
  | 'Overview'
  | 'Fleet'
  | 'Bookings'
  | 'GPS tracking'
  | 'Payments'
  | 'Settings';

export type VehicleCategory =
  | 'Sedan'
  | 'SUV'
  | 'MPV'
  | 'Van'
  | 'Hatchback'
  | 'Pickup'
  | 'Other';

export type VehicleOwnership = 'owned' | 'subcon';
export type VehicleCondition = 'Ready' | 'Maintenance';
export type VehicleRentalStatus =
  | 'Available'
  | 'On rent'
  | 'Reserved'
  | 'Maintenance'
  | 'Draft';

export type SampleImageKey =
  | 'veloz'
  | 'xpander'
  | 'xpander-cross'
  | 'xpander-cross-white'
  | 'vios'
  | 'vios-2026'
  | 'honda-city'
  | 'veloz-black'
  | 'sonet'
  | 'hiace';

export interface Vehicle {
  id: string;
  name: string;
  plate: string;
  year?: string;
  color?: string;
  type: VehicleCategory | string;
  ownership: VehicleOwnership;
  seats?: string;
  rate12: number;
  rate: number;
  rateNorthBicol?: number;
  condition: VehicleCondition;
  maintenanceStart?: string;
  maintenanceEnd?: string;
  maintenanceNote?: string;
  draft: boolean;
  onlineBooking: boolean;
  sampleImage?: SampleImageKey;
  photoDataUrl?: string;
  imei: string;
  traccarId: string;
  location: string;
  locationUpdated: string;
  lat?: number;
  lng?: number;
  speedKph?: number;
  notes: string;
}

export type BookingStatus = 'Reserved' | 'Active' | 'Completed' | 'Cancelled';
export type DriveMode = 'self' | 'driver';
export type HandoffMode = 'pickup' | 'delivery';
export type DestinationMode = 'standard' | 'bicol' | 'north';
export type VerificationStatus = 'None' | 'Pending' | 'Verified' | 'Rejected';

export interface RentalOptions {
  drive: DriveMode;
  handoff?: HandoffMode;
  alternateDriver: boolean;
  destination: DestinationMode;
  pinLabel?: string;
  locationNote?: string;
}

export interface PartyDetails {
  address: string;
  validId: string;
  license: string;
  expiry: string;
}

export interface DriverDetails extends PartyDetails {
  name: string;
  contact: string;
}

export interface AgreementTerm {
  number: number;
  title: string;
  paragraphs: string[];
}

export interface AgreementOwner {
  name: string;
  address: string;
  contact: string;
  place: string;
}

export interface AgreementRecord {
  version: 1;
  documentDate: string;
  driving: 'self' | 'designated' | 'provided';
  customer: string;
  phone: string;
  start: string;
  end: string;
  vehicle: {
    name: string;
    plate: string;
    year: string;
    color: string;
  };
  owner: AgreementOwner;
  details: {
    user: PartyDetails;
    driver: DriverDetails;
  };
  terms: AgreementTerm[];
  updatedAt: string;
}

export interface Booking {
  id: string;
  reference: string;
  vehicleId: string;
  customer: string;
  phone: string;
  address: string;
  start: string; // YYYY-MM-DDTHH:mm (Asia/Manila)
  end: string;   // YYYY-MM-DDTHH:mm (Asia/Manila)
  status: BookingStatus;
  options: RentalOptions;
  baseRate: number;
  driverFee: number;
  deliveryFee: number;
  northLuzonFee: number;
  priceOverride?: number;
  total: number;
  paid: number;
  verification: VerificationStatus;
  reservationFeePaid: boolean;
  receiptName?: string;
  notes: string;
  agreement?: AgreementRecord;
  createdAt: string;
}

export interface CategoryRate {
  rate12: number;
  rate: number;
  rateNorthBicol?: number;
}

export type CategoryRatesMap = Record<string, CategoryRate>;

export interface ServiceFees {
  driver: number;
  delivery: number;
  northLuzon: number;
}

export interface TraccarConfig {
  serverUrl: string;
  connected: boolean;
  lastChecked?: string;
}

export interface PaymentQrConfig {
  configured: boolean;
  imageDataUrl?: string;
  updatedAt?: string;
}

export type UserRole = 'admin' | 'employee';

export type PermissionKey =
  | 'overview'
  | 'fleetView'
  | 'fleetEdit'
  | 'bookingsCreateEdit'
  | 'bookingsCancelDelete'
  | 'gpsTracking'
  | 'payments'
  | 'settings';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  pinSalt: string;
  pinHash: string;
  hasPin: boolean;
  active: boolean;
  permissions: Record<PermissionKey, boolean>;
  createdAt: string;
}

export interface AccessControlState {
  users: UserAccount[];
  activeUserId: string;
}

export type HeroBannerFont =
  | 'jakarta'
  | 'montserrat'
  | 'poppins'
  | 'playfair'
  | 'bebas';

export type HeroBannerSize = 'compact' | 'standard' | 'large';
export type HeroBannerAlign = 'left' | 'center';
export type HeroBannerPreset = 'showroom' | 'coastal' | 'custom';
export type HeroBannerLayout = 'top' | 'middle';

export interface HeroBannerConfig {
  presetImage: HeroBannerPreset;
  customImageDataUrl?: string;
  eyebrow: string;
  badgeText: string;
  headlineLine1: string;
  headlineLine2: string;
  accentWord: string;
  subtitle: string;
  featureText: string;
  ctaText: string;
  font: HeroBannerFont;
  headlineSize: HeroBannerSize;
  align: HeroBannerAlign;
  layout: HeroBannerLayout;
  textColor: string;
  accentColor: string;
  overlayOpacity: number;
  showImageCaption: boolean;
}

export interface WorkspaceState {
  vehicles: Vehicle[];
  bookings: Booking[];
  categoryRates: CategoryRatesMap;
  serviceFees: ServiceFees;
  onlineBookingEnabled: boolean;
  traccar: TraccarConfig;
  paymentQr: PaymentQrConfig;
  heroBanner?: HeroBannerConfig;
  accessControl?: AccessControlState;
  usingSampleData: boolean;
}

export type PaymentPeriod =
  | 'all'
  | 'today'
  | 'week'
  | 'month'
  | 'year'
  | 'date'
  | 'range';
